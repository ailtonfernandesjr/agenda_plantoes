import { normalizar, juntar, iguais, vazio } from './estado.js';

export function criarSincronia(estado, aoMudar, projeto, buscar = (...a) => fetch(...a)) {
  const banco = `projects/${projeto}/databases/(default)/documents`, doc = `${banco}/plantoes/agenda`;
  let rodando = null, denovo = false, timer = null;
  const st = { fase: projeto ? 'parado' : 'desligado', erro: '', semRede: false, quando: null };
  const mudar = (x) => { Object.assign(st, x); aoMudar(st); };

  async function pedir(caminho, op) {
    let r;
    try { r = await buscar(`https://firestore.googleapis.com/v1/${caminho}`, { cache: 'no-store', ...op }); } catch { throw Object.assign(new Error('Sem internet.'), { semRede: true }); }
    const corpo = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, corpo, erro: corpo.error?.status, motivo: String(corpo.error?.message ?? '') };
  }
  function falha(r) {
    if (r.status === 403) return new Error('O Firestore recusou o acesso. Confira se as regras foram publicadas.');
    if (r.status === 429) return new Error('O limite gratuito de hoje foi atingido. Está tudo salvo neste aparelho e será enviado amanhã.');
    return new Error(`O Firestore respondeu com erro ${r.status}. ${r.motivo}`);
  }
  async function rodada() {
    for (let i = 0; i < 5; i++) {
      const r = await pedir(doc);
      let remoto = vazio(), currentDocument = { exists: false };
      if (r.ok) {
        try { remoto = normalizar(JSON.parse(r.corpo.fields.dados.stringValue)); } catch { throw new Error('Os dados da nuvem estão ilegíveis. Nada foi alterado neles.'); }
        currentDocument = { updateTime: r.corpo.updateTime };
      } else if (r.status !== 404) throw falha(r);
      else if (/database/i.test(r.motivo) && /does not exist/i.test(r.motivo)) throw new Error('O banco de dados ainda não foi criado no Firebase.');
      estado.receber(remoto, 'remoto');
      const junto = juntar(remoto, estado.dados);
      if (iguais(junto, remoto)) return;
      const w = await pedir(`${banco}:commit`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: [{ update: { name: doc, fields: { dados: { stringValue: JSON.stringify(junto) } } }, currentDocument }] }) });
      if (w.ok) return;
      if (!['FAILED_PRECONDITION', 'ALREADY_EXISTS', 'ABORTED', 'NOT_FOUND'].includes(w.erro)) throw falha(w);
      await new Promise((ok) => setTimeout(ok, 200 * (i + 1)));   // outro aparelho salvou antes: lê de novo e junta
    }
    throw new Error('Outro aparelho está salvando ao mesmo tempo. O app tenta de novo em instantes.');
  }

  function sincronizar() {
    if (!projeto) return Promise.resolve();
    clearTimeout(timer); timer = null;
    if (rodando) { denovo = true; return rodando; }
    mudar({ fase: 'rodando' });
    rodando = (async () => {
      try {
        do { denovo = false; await rodada(); } while (denovo);
        rodando = null; mudar({ fase: 'ok', erro: '', semRede: false, quando: Date.now() });
      } catch (e) { rodando = null; mudar({ fase: 'erro', erro: e.message, semRede: !!e.semRede }); }
    })();
    return rodando;
  }
  return {
    st, sincronizar,
    agendar() { if (projeto) { clearTimeout(timer); timer = setTimeout(sincronizar, 1000); } },
    /** Ao sair do app, envia já o que ainda estava esperando. */
    apressar() { if (timer) sincronizar(); },
  };
}
