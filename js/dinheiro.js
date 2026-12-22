import { fim } from './datas.js';

const formato = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
/** Valores são guardados em centavos (inteiros). */
export const reais = (centavos) => formato.format((centavos || 0) / 100).replace(/,00$/, '');
export const reaisCurto = (c) => c >= 1000000 ? `${(c / 100000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}k` : Math.round(c / 100).toLocaleString('pt-BR');
export const paraCampo = (c) => c == null ? '' : (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: c % 100 ? 2 : 0 });

/** "1.200,50", "1200", "1.200", "R$ 1200.5" -> centavos. Vazio -> null; inválido -> NaN. */
export function lerReais(texto) {
  let t = String(texto ?? '').replace(/R\$|\s/gi, '');
  t = t.replace(/[,.]$/, '');                                // ainda digitando os centavos
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : NaN;
}

export function resumo(plantoes, agora = new Date()) {
  const r = { total: 0, recebido: 0, pendente: 0, futuro: 0, horas: 0, qtd: plantoes.length, semValor: 0 };
  for (const p of plantoes) {
    const v = p.valor || 0;
    r.total += v; r.horas += p.horas;
    if (p.valor == null) r.semValor++;
    if (p.recebidoEm) r.recebido += v;
    else if (fim(p) <= agora) r.pendente += v;
    else r.futuro += v;
  }
  return r;
}

export function porLocal(plantoes, nome) {
  const m = new Map();
  for (const p of plantoes) {
    const k = p.localId || p.localNome;
    if (!m.has(k)) m.set(k, { id: k, nome: nome(p), lista: [] });
    m.get(k).lista.push(p);
  }
  return [...m.values()].map((x) => ({ id: x.id, nome: x.nome, ...resumo(x.lista) })).sort((a, b) => b.total - a.total || b.horas - a.horas);
}

/** Feito e ainda não recebido, ou com data combinada de pagamento vencida. */
export function situacao(p, hojeIso, agora = new Date()) {
  if (p.recebidoEm) return 'recebido';
  if (p.previsto && p.previsto < hojeIso) return 'atrasado';
  return fim(p) <= agora ? 'pendente' : 'futuro';
}

// ---- O de costume em cada local ----
/** O valor que mais se repete; no empate, o mais recente. */
function comum(lista) {
  const n = new Map();
  for (const x of lista) n.set(x, (n.get(x) ?? 0) + 1);
  const max = Math.max(...n.values());
  return lista.filter((x) => n.get(x) === max).at(-1);
}
export function horarioPadrao(plantoes, localId) {
  const x = comum(plantoes.filter((p) => p.localId === localId).map((p) => `${p.inicio}|${p.horas}`));
  return x ? { inicio: x.split('|')[0], horas: Number(x.split('|')[1]) } : null;
}
/** Valor de costume para a mesma duração naquele local, em centavos. */
export const valorPadrao = (plantoes, localId, horas) => comum(plantoes.filter((p) => p.localId === localId && p.horas === horas && p.valor != null).map((p) => p.valor)) ?? null;
/** Sem valor de costume para essa duração, usa o valor por hora do plantão mais comum de lá. */
export function valorSugerido(plantoes, localId, horas) {
  const exato = valorPadrao(plantoes, localId, horas), h = horarioPadrao(plantoes, localId)?.horas;
  const v = exato ?? (h ? valorPadrao(plantoes, localId, h) : null);
  return v == null || exato != null ? v : horas > 0 ? Math.round(v / h * horas) : null;
}
/** Total e valor por hora andam juntos: o último digitado manda, o outro é calculado. */
export const porHora = (total, horas) => (total > 0 ? Math.round(total / horas) : null);
export const totalDe = (hora, horas) => (hora >= 0 && hora != null ? Math.round(hora * horas) : null);
