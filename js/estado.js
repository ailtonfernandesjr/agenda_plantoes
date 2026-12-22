// Dados do app. Cada registro leva "upd" (quando mudou) e "del" (excluído), o que
// permite juntar as versões do computador e do iPhone sem perder nada.
const CHAVE = 'plantoes.v1';
const TIPOS = ['plantoes', 'locais'];
export const vazio = () => ({ v: 1, plantoes: {}, locais: {} });

export function normalizar(d) {
  const r = vazio();
  for (const t of TIPOS) {
    for (const [id, x] of Object.entries(d?.[t] ?? {})) {
      if (!x || typeof x !== 'object' || typeof x.upd !== 'number') continue;
      if (t === 'plantoes' && !x.del && !(/^\d{4}-\d\d-\d\d$/.test(x.data) && /^\d\d:\d\d$/.test(x.inicio) && x.horas > 0)) continue;
      r[t][id] = { ...x, id };
    }
  }
  return r;
}

/** Junta duas versões: em cada registro vale a alteração mais recente. */
export function juntar(a, b) {
  const r = vazio();
  for (const t of TIPOS) {
    for (const id of new Set([...Object.keys(a[t]), ...Object.keys(b[t])])) {
      const x = a[t][id], y = b[t][id];
      r[t][id] = !y ? x : !x ? y : x.upd !== y.upd ? (x.upd > y.upd ? x : y) : (canonico(x) >= canonico(y) ? x : y);
    }
  }
  return r;
}
const canonico = (o) => JSON.stringify(o, Object.keys(o).sort());
export const iguais = (a, b) => TIPOS.every((t) => {
  const ka = Object.keys(a[t]);
  return ka.length === Object.keys(b[t]).length && ka.every((id) => b[t][id] && canonico(a[t][id]) === canonico(b[t][id]));
});

export function criarEstado(armazem) {
  let dados = vazio();
  try { dados = normalizar(JSON.parse(armazem.getItem(CHAVE))); } catch { /* primeira vez ou dado ilegível */ }
  const feitos = [], desfeitos = [], ouvintes = [];

  const salvar = (origem) => { armazem.setItem(CHAVE, JSON.stringify(dados)); ouvintes.forEach((f) => f(origem)); };
  const gravar = (mudancas) => mudancas.map(({ tipo, id, novo }) => {
    const antes = dados[tipo][id];
    const upd = Math.max(Date.now(), (antes?.upd ?? 0) + 1);
    dados[tipo][id] = novo ? { ...novo, id, upd } : { ...antes, id, upd, del: true };
    return { tipo, id, novo: antes && !antes.del ? antes : null };
  });
  const trocar = (de, para) => {
    const x = de.pop();
    if (!x) return null;
    para.push({ rotulo: x.rotulo, mudancas: gravar(x.mudancas) });
    salvar('local');
    return x.rotulo;
  };

  return {
    get dados() { return dados; },
    ouvir: (f) => ouvintes.push(f),
    plantoes: () => Object.values(dados.plantoes).filter((p) => !p.del).sort((a, b) => (a.data + a.inicio).localeCompare(b.data + b.inicio)),
    plantao: (id) => { const p = dados.plantoes[id]; return p && !p.del ? p : undefined; },
    /** mudancas: [{ tipo, id, novo }], com novo = null para excluir. Vale como uma única ação para desfazer. */
    aplicar(mudancas, rotulo) {
      feitos.push({ rotulo, mudancas: gravar(mudancas) });
      if (feitos.length > 50) feitos.shift();
      desfeitos.length = 0;
      salvar('local');
    },
    desfazer: () => trocar(feitos, desfeitos),
    refazer: () => trocar(desfeitos, feitos),
    get podeDesfazer() { return feitos.at(-1)?.rotulo; },
    get podeRefazer() { return desfeitos.at(-1)?.rotulo; },
    receber(outros, origem) { const n = juntar(dados, normalizar(outros)); if (!iguais(n, dados)) { dados = n; salvar(origem); } },
  };
}
export const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
