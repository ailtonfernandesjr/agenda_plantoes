import * as D from './datas.js';
import { reais, reaisCurto, paraCampo, lerReais, resumo, porLocal, situacao } from './dinheiro.js';
import { criarEstado, novoId, normalizar } from './estado.js';
import { buscarLocais, rotas, tempo, TIPOS_LOCAL } from './locais.js';
import { lerLista } from './colar.js';
import { criarSincronia } from './sincronia.js';
import { PROJETO } from './config.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ic = (n) => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const plural = (n, um, muitos) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : muitos}`;
const horasTxt = (h) => `${h.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}h`;

const estado = criarEstado(localStorage);
const sinc = criarSincronia(estado, () => { topo(); if (ui.aba === 'ajustes') atualizarSincronia(); }, PROJETO);
localStorage.removeItem('plantoes.sync');
let base = [];                       // locais do CNES
const ui = { aba: 'calendario', mes: D.hoje().slice(0, 7), dia: D.hoje(), filtro: 'proximos', busca: '', tipo: '', finMes: D.hoje().slice(0, 7) };

// ---------- Locais ----------
let memoLocais = null;
function locais() {
  if (memoLocais) return memoLocais;
  const meus = estado.dados.locais, r = base.map((l) => (meus[l.id] && !meus[l.id].del ? { ...l, ...meus[l.id], editado: true } : l));
  for (const l of Object.values(meus)) if (l.tipo === 'meu' && !l.del) r.push(l);
  return (memoLocais = r);
}
const localDe = (p) => locais().find((l) => l.id === p.localId) ?? (estado.dados.locais[p.localId]?.nome ? estado.dados.locais[p.localId] : undefined);
const nomeCurto = (l) => l.apelido || l.nome;
const nomeLocal = (p) => { const l = localDe(p); return l ? nomeCurto(l) : p.localNome; };
const usos = () => { const u = {}; for (const p of estado.plantoes()) u[p.localId] = (u[p.localId] ?? 0) + 1; return u; };

// ---------- Moldura ----------
const ABAS = [['calendario', 'cal', 'Calendário'], ['plantoes', 'lista', 'Plantões'], ['financeiro', 'dinheiro', 'Financeiro'], ['locais', 'pino', 'Locais']];
function topo() {
  $('#abas').innerHTML = ABAS.map(([id, i, n]) => `<button data-acao="aba" data-aba="${id}" ${ui.aba === id ? 'aria-current="page"' : ''}>${ic(i)}<span>${n}</span></button>`).join('');
  const d = estado.podeDesfazer, r = estado.podeRefazer, f = sinc.st.fase;
  $('#topoAcoes').innerHTML = `
    <button class="icone" data-acao="desfazer" ${d ? '' : 'disabled'} aria-label="Desfazer${d ? `: ${esc(d)}` : ''}" title="Desfazer${d ? `: ${esc(d)}` : ''}">${ic('desfazer')}</button>
    <button class="icone" data-acao="refazer" ${r ? '' : 'disabled'} aria-label="Refazer${r ? `: ${esc(r)}` : ''}" title="Refazer${r ? `: ${esc(r)}` : ''}">${ic('refazer')}</button>
    <button class="icone ${ui.aba === 'ajustes' ? 'ativo' : ''}" data-acao="aba" data-aba="ajustes" aria-label="Ajustes e sincronização${f === 'erro' ? ' (com erro)' : ''}" title="Ajustes e sincronização">${ic('ajustes')}${f === 'desligado' ? '' : `<i class="ponto ${f}"></i>`}</button>`;
}
function desenhar() {
  topo();
  $('.novo').hidden = ui.aba === 'ajustes'; $('.novo').style.display = ui.aba === 'ajustes' ? 'none' : '';
  $('#tela').innerHTML = { calendario: telaCalendario, plantoes: telaPlantoes, financeiro: telaFinanceiro, locais: telaLocais, ajustes: telaAjustes }[ui.aba]();
  if (ui.aba === 'locais') listarLocais();
}
let relogio;
function avisar(texto, desfazer = false) {
  const a = $('#aviso');
  a.innerHTML = `<span class="cresce">${esc(texto)}</span>${desfazer ? '<button data-acao="desfazer">Desfazer</button>' : '<span style="width:8px"></span>'}`;
  // Um diálogo aberto fica acima da página; o aviso precisa ir junto para aparecer.
  ([...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body).append(a);
  a.classList.add('ver'); clearTimeout(relogio); relogio = setTimeout(() => a.classList.remove('ver'), 7000);
}
function mudar(mudancas, rotulo, texto) { estado.aplicar(mudancas, rotulo); avisar(texto, true); }

// ---------- Cartão ----------
const SELOS = { recebido: 'Recebido', pendente: 'A receber', atrasado: 'Pagamento atrasado', futuro: 'Agendado' };
function cartao(p, comData = true) {
  const s = situacao(p, D.hoje()), l = localDe(p);
  const f = D.feriadoEm(p.data);
  return `<article class="plantao" data-id="${esc(p.id)}">
    <div class="cab"><div class="cresce">
      ${comData ? `<p class="sub"><b class="num">${D.dataCurta(p.data)}</b> · ${D.DIAS[D.deIso(p.data).getDay()]}${f?.nacional ? ` · <span style="color:var(--feriado)">${esc(f.nome)}</span>` : ''}</p>` : ''}
      <h3>${esc(nomeLocal(p))}</h3>
      <p class="sub">${l?.cidade ? `${esc(l.cidade)} · ` : ''}${D.faixa(p)} (${horasTxt(p.horas)})</p>
      ${p.obs ? `<p class="sub" style="overflow-wrap:anywhere">${esc(p.obs)}</p>` : ''}
    </div><div class="valor num">${p.valor == null ? '<button class="bt contorno" data-acao="editar" data-foco="valor" style="font-size:.875rem;padding:4px 10px">Pôr valor</button>' : reais(p.valor)}</div></div>
    <div><span class="selo ${s}">${s === 'recebido' ? ic('ok') : ''}${SELOS[s]}${p.recebidoEm ? ` em ${D.dataCurta(p.recebidoEm)}` : p.previsto ? ` · previsto ${D.dataCurta(p.previsto)}` : ''}</span></div>
    <div class="acoes">
      ${l ? `<button class="bt" data-acao="rota" data-local="${esc(l.id)}">${ic('rota')}Rota</button>` : ''}
      <button class="bt" data-acao="receber" aria-pressed="${!!p.recebidoEm}">${p.recebidoEm ? 'Desmarcar' : `${ic('ok')}Já recebi`}</button>
      <span class="fim"><button class="icone" data-acao="editar" aria-label="Editar plantão" title="Editar">${ic('lapis')}</button><button class="icone" data-acao="excluir" aria-label="Excluir plantão" title="Excluir" style="color:var(--perigo)">${ic('lixo')}</button></span>
    </div></article>`;
}
const convite = () => `<div class="cartao pilha"><h3>Nenhum plantão cadastrado ainda</h3><p class="sub">Cadastre um por um ou cole a lista que você recebeu por mensagem.</p><div class="linha"><button class="bt forte" data-acao="colar">${ic('colar')}Colar lista</button><button class="bt" data-acao="novo">${ic('mais')}Cadastrar um</button></div></div>`;

// ---------- Calendário ----------
const navMes = (am, acao) => `<div class="mes-nav"><button class="icone" data-acao="${acao}" data-n="-1" aria-label="Mês anterior">${ic('esq')}</button><h2 class="maiuscula" aria-live="polite">${D.nomeMes(am)}</h2><button class="icone" data-acao="${acao}" data-n="1" aria-label="Próximo mês">${ic('dir')}</button>${am !== D.hoje().slice(0, 7) ? `<button class="bt" data-acao="${acao}" data-n="0">Hoje</button>` : ''}</div>`;
function telaCalendario() {
  const todos = estado.plantoes(), porDia = {}, cont = {};
  for (const p of todos) {
    (porDia[p.data] ??= []).push(p);
    const f = D.fim(p), df = D.iso(f);
    if (df > p.data && D.horaDe(f) !== '00:00') (cont[df] ??= []).push(p);
  }
  const hoje = D.hoje();
  const dias = D.gradeDoMes(ui.mes).map((s) => {
    const d = D.deIso(s), f = D.feriadoEm(s), ps = porDia[s] ?? [], cs = cont[s] ?? [];
    const cls = ['dia', !s.startsWith(ui.mes) && 'fora', d.getDay() === 0 && 'dom', f?.nacional && 'fer', s === hoje && 'hoje', s === ui.dia && 'sel'].filter(Boolean).join(' ');
    const fala = `${D.dataLonga(s)}${f ? `, ${f.nome}` : ''}${ps.length ? `, ${plural(ps.length, 'plantão', 'plantões')}` : ''}`;
    return `<button class="${cls}" data-acao="dia" data-dia="${s}" aria-label="${esc(fala)}" aria-pressed="${s === ui.dia}"><span class="n">${d.getDate()}</span>
      ${f ? `<span class="fnome ${f.nacional ? '' : 'fac'}">${esc(f.nome)}</span>` : ''}
      ${cs.map((p) => `<span class="pl cont ${D.turno(p)}">até ${D.horaBreve(D.horaDe(D.fim(p)))}</span>`).join('')}
      ${ps.map((p) => `<span class="pl ${D.turno(p)}">${p.recebidoEm ? '✓' : ''}${D.faixa(p).replace(/h/g, (_, i, t) => /\d/.test(t[i + 1] ?? '') ? ':' : '')} <span class="onde">${esc(nomeLocal(p).replace(/ \(.*?\)/g, ''))}</span></span>`).join('')}</button>`;
  }).join('');
  const fs = Object.entries(D.feriados(Number(ui.mes.slice(0, 4)))).filter(([s]) => s.startsWith(ui.mes)).sort();
  const r = resumo(todos.filter((p) => p.data.startsWith(ui.mes)));
  return `<div class="calendario"><section>${navMes(ui.mes, 'mes')}
    <div class="cal">${D.DIAS.map((n, i) => `<div class="sem ${i === 0 ? 'fds' : ''}"><span class="curto">${D.DIAS_CURTOS[i]}</span><span class="longo">${n}</span></div>`).join('')}${dias}</div>
    <div class="legenda"><span><i class="diurno"></i>Diurno</span><span><i class="noturno"></i>Noturno</span><span><i class="integral"></i>18h ou mais</span><span>✓ recebido</span><span><i style="background:var(--feriado-claro);border:1px solid var(--feriado)"></i>Feriado nacional</span></div>
    ${fs.length ? `<ul class="feriados">${fs.map(([s, f]) => `<li class="${f.nacional ? '' : 'fac'}"><b class="num">${Number(s.slice(8))}</b> ${esc(f.nome)} <span class="sub">(${D.DIAS[D.deIso(s).getDay()]}${f.nacional ? '' : ', ponto facultativo'})</span></li>`).join('')}</ul>` : ''}
    ${r.qtd ? `<p class="sub" style="margin-top:12px">No mês: ${plural(r.qtd, 'plantão', 'plantões')}, ${horasTxt(r.horas)}, ${reais(r.total)}</p>` : ''}
  </section><section class="painel-dia" id="painelDia" style="margin-top:20px">${painelDia(porDia[ui.dia] ?? [], cont[ui.dia] ?? [], todos.length)}</section></div>`;
}
function painelDia(ps, cs, total) {
  const f = D.feriadoEm(ui.dia);
  return `<div class="pilha"><div><h2 class="maiuscula">${D.dataLonga(ui.dia)}</h2>${f ? `<p style="color:${f.nacional ? 'var(--feriado)' : 'var(--tinta2)'};font-weight:600">${esc(f.nome)}${f.nacional ? ' (feriado nacional)' : ' (ponto facultativo)'}</p>` : ''}</div>
    ${cs.map((p) => `<p class="sub">Plantão da véspera em ${esc(nomeLocal(p))} termina às ${D.horaBreve(D.horaDe(D.fim(p)))}.</p>`).join('')}
    ${ps.map((p) => cartao(p, false)).join('')}
    ${!total ? convite() : `${ps.length ? '' : '<p class="sub">Nenhum plantão neste dia.</p>'}<button class="bt contorno" data-acao="novo" data-dia="${ui.dia}">${ic('mais')}Adicionar neste dia</button>`}</div>`;
}

// ---------- Lista ----------
const FILTROS = { proximos: ['Próximos', (p) => D.fim(p) > new Date()], pendentes: ['A receber', (p) => ['pendente', 'atrasado'].includes(situacao(p, D.hoje()))], recebidos: ['Recebidos', (p) => p.recebidoEm], semvalor: ['Sem valor', (p) => p.valor == null], todos: ['Todos', () => true] };
function telaPlantoes() {
  const todos = estado.plantoes();
  let l = todos.filter(FILTROS[ui.filtro][1]);
  if (ui.filtro === 'recebidos' || ui.filtro === 'todos') l = l.reverse();
  const grupos = new Map();
  for (const p of l) { const k = p.data.slice(0, 7); grupos.has(k) ? grupos.get(k).push(p) : grupos.set(k, [p]); }
  return `<div class="pilha estreita"><div class="linha"><h2 class="cresce">Plantões</h2><button class="bt" data-acao="colar">${ic('colar')}Colar lista</button></div>
    ${todos.length ? `<div class="filtros">${Object.entries(FILTROS).map(([k, [n, f]]) => `<button class="chip" data-acao="filtro" data-f="${k}" aria-pressed="${ui.filtro === k}">${n} <span class="num">${todos.filter(f).length}</span></button>`).join('')}</div>` : convite()}
    ${[...grupos].map(([k, ps]) => { const r = resumo(ps); return `<div class="grupo"><h3 class="maiuscula">${D.nomeMes(k)}</h3><span class="sub num">${horasTxt(r.horas)} · ${reais(r.total)}</span></div>${ps.map((p) => cartao(p)).join('')}`; }).join('')}
    ${todos.length && !l.length ? '<p class="vazio">Nenhum plantão neste filtro.</p>' : ''}</div>`;
}

// ---------- Financeiro ----------
function escala(max) {
  if (max <= 0) return 100000;
  const b = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 5, 10].map((x) => x * b).find((x) => x >= max);
}
function telaFinanceiro() {
  const todos = estado.plantoes(), doMes = todos.filter((p) => p.data.startsWith(ui.finMes)), r = resumo(doMes), ano = ui.finMes.slice(0, 4);
  const receber = r.pendente + r.futuro;
  const pend = todos.filter(FILTROS.pendentes[1]), rp = resumo(pend);
  const meses = Array.from({ length: 12 }, (_, i) => { const am = `${ano}-${String(i + 1).padStart(2, '0')}`; return { am, i, ...resumo(todos.filter((p) => p.data.startsWith(am))) }; });
  const topoEixo = escala(Math.max(...meses.map((m) => m.total))), totAno = resumo(todos.filter((p) => p.data.startsWith(ano)));
  const locs = porLocal(doMes, nomeLocal);
  return `<div class="pilha larga">${navMes(ui.finMes, 'finmes')}
    <div class="kpis" style="margin-top:-12px">
      <div class="kpi"><span class="sub">Total do mês</span><b class="num">${reais(r.total)}</b><span class="sub">${plural(r.qtd, 'plantão', 'plantões')}</span></div>
      <div class="kpi"><span class="sub"><i style="background:var(--serie-recebido)"></i>Recebido</span><b class="num">${reais(r.recebido)}</b><span class="sub">${r.total ? `${Math.round(r.recebido / r.total * 100)}% do mês` : ' '}</span></div>
      <div class="kpi"><span class="sub"><i style="background:var(--serie-receber)"></i>A receber</span><b class="num">${reais(receber)}</b><span class="sub">${r.pendente ? `${reais(r.pendente)} já trabalhados` : ' '}</span></div>
      <div class="kpi"><span class="sub">Horas</span><b class="num">${horasTxt(r.horas)}</b><span class="sub">${(() => { const c = doMes.filter((p) => p.valor != null), h = c.reduce((s, p) => s + p.horas, 0); return h ? `${reais(r.total / h)} por hora` : ' '; })()}</span></div>
    </div>
    ${r.semValor ? `<button class="nota" style="text-align:left" data-acao="irsemvalor">${plural(r.semValor, 'plantão deste mês está', 'plantões deste mês estão')} sem valor e não ${r.semValor === 1 ? 'entra' : 'entram'} na soma. <u>Ver</u></button>` : ''}
    <div class="fin"><section class="cartao"><h3>Seu ano de ${ano}</h3><p class="sub num">${reais(totAno.total)} em ${horasTxt(totAno.horas)}, pela data do plantão</p>
      <div class="graf">${[0, .5, 1].map((x) => `<div class="eixo" style="bottom:${x * 100}%"><span class="num">${reaisCurto(topoEixo * x)}</span></div>`).join('')}
        <div class="cols">${meses.map((m) => { const p = m.pendente + m.futuro, h = (v) => `height:${(v / topoEixo * 100).toFixed(2)}%`; return `<button class="col ${m.am === ui.finMes ? 'sel' : ''}" data-acao="finmes" data-am="${m.am}" aria-label="${D.MESES[m.i]}: recebido ${reais(m.recebido)}, a receber ${reais(p)}">${p ? `<span class="bar p" style="${h(p)}"></span>` : ''}${m.recebido ? `<span class="bar r" style="${h(m.recebido)}"></span>` : ''}<i class="rot" style="font-style:normal">${D.MESES[m.i][0].toUpperCase()}</i><i class="dica num" style="font-style:normal"><b class="maiuscula" style="display:block">${D.MESES[m.i]}</b>Recebido ${reais(m.recebido)}<br>A receber ${reais(p)}</i></button>`; }).join('')}</div></div>
      <div class="legenda"><span><i style="background:var(--serie-recebido)"></i>Recebido</span><span><i style="background:var(--serie-receber)"></i>A receber (R$)</span></div>
      <details><summary>Ver em tabela</summary><div class="rola"><table><tr><th>Mês</th><th>Horas</th><th>Recebido</th><th>A receber</th></tr>${meses.filter((m) => m.qtd).map((m) => `<tr><td>${D.MESES[m.i]}</td><td>${horasTxt(m.horas)}</td><td>${reais(m.recebido)}</td><td>${reais(m.pendente + m.futuro)}</td></tr>`).join('') || '<tr><td colspan="4">Sem plantões neste ano.</td></tr>'}</table></div></details>
    </section>
    <section class="cartao"><h3>Por local em ${D.nomeMes(ui.finMes)}</h3>${locs.length ? `<div class="rola"><table><tr><th>Local</th><th>Horas</th><th>Total</th><th>Falta</th></tr>${locs.map((x) => `<tr><td>${esc(x.nome)}</td><td>${horasTxt(x.horas)}</td><td>${reais(x.total)}</td><td>${reais(x.pendente + x.futuro)}</td></tr>`).join('')}</table></div>` : '<p class="vazio">Nenhum plantão neste mês.</p>'}</section></div>
    <section class="pilha"><div class="grupo"><h3>Trabalhados e ainda não recebidos</h3><span class="sub num">${reais(rp.total)}</span></div>
      ${pend.map((p) => cartao(p)).join('') || '<p class="sub">Nada pendente: nenhum plantão já feito está sem receber.</p>'}</section></div>`;
}

// ---------- Locais ----------
function telaLocais() {
  return `<div class="pilha estreita"><div class="linha"><h2 class="cresce">Locais</h2><button class="bt" data-acao="novolocal">${ic('mais')}Outro local</button></div>
    <input type="search" id="buscaLocal" placeholder="Hospital, UPA ou cidade" aria-label="Buscar local" value="${esc(ui.busca)}" autocomplete="off">
    <div class="filtros">${[['', 'Todos'], ...Object.entries(TIPOS_LOCAL)].map(([k, n]) => `<button class="chip" data-acao="tipolocal" data-t="${k}" aria-pressed="${ui.tipo === k}">${n}</button>`).join('')}</div>
    <div id="listaLocais"></div></div>`;
}
function acharLocais(q, tipo = '') {
  const u = usos(), ls = locais().filter((l) => !tipo || l.tipo === tipo);
  return q.trim() ? buscarLocais(ls, q, { usos: u, exato: true }) : [...ls].sort((a, b) => (u[b.id] ?? 0) - (u[a.id] ?? 0) || (b.tipo === 'meu') - (a.tipo === 'meu'));
}
const descreveLocal = (l) => `<p class="sub">${[l.cidade && `${l.cidade}${l.uf && l.uf !== 'PR' ? `/${l.uf}` : ''}`, TIPOS_LOCAL[l.tipo] + (l.rede ? ` ${l.rede}` : ''), l.min && l.cidade !== 'Maringá' && `cerca de ${tempo(l.min)} de Maringá`].filter(Boolean).map(esc).join(' · ')}</p>`;
function listarLocais() {
  const r = acharLocais(ui.busca, ui.tipo), max = 60;
  $('#listaLocais').innerHTML = r.length ? `<p class="sub">${plural(r.length, 'local', 'locais')}${r.length > max ? `, mostrando os ${max} primeiros` : ''}</p><div class="cartao" style="padding:2px 14px;margin-top:8px">${r.slice(0, max).map((l) => `<div class="local"><div class="cresce"><h3>${esc(nomeCurto(l))}</h3>${descreveLocal(l)}<p class="sub">${esc([l.end, l.bairro].filter(Boolean).join(', '))}${l.tel ? ` · <a href="tel:${l.tel.replace(/\D/g, '')}">${esc(l.tel)}</a>` : ''}</p></div><button class="icone" data-acao="editarlocal" data-local="${esc(l.id)}" aria-label="Ajustar ${esc(nomeCurto(l))}" title="Ajustar">${ic('lapis')}</button><button class="icone ativo" data-acao="rota" data-local="${esc(l.id)}" aria-label="Rota para ${esc(nomeCurto(l))}" title="Rota">${ic('rota')}</button></div>`).join('')}</div>` : '<div class="pilha"><p class="vazio">Nenhum local encontrado.</p><div><button class="bt" data-acao="novolocal">Cadastrar esse local</button></div></div>';
}

// ---------- Ajustes ----------
function telaAjustes() {
  return `<div class="pilha larga estreita"><h2>Ajustes</h2>
    <section class="cartao pilha"><h3>Seus dados</h3><div id="sincronia"></div></section>
    <section class="cartao pilha"><h3>Cópia de segurança</h3><p class="sub">Guarde um arquivo com todos os plantões e locais. Ao restaurar, os dados do arquivo são somados aos que já estão aqui.</p><div class="linha"><button class="bt" data-acao="exportar">Baixar cópia</button><button class="bt" data-acao="importar">Restaurar cópia</button><input type="file" id="arquivo" accept="application/json,.json" hidden></div></section>
    <section class="cartao pilha"><h3>Colocar na tela de início do iPhone</h3><p class="sub">Abra esta página no Safari, toque em Compartilhar e em “Adicionar à Tela de Início”. Depois é só usar pelo ícone.</p></section>
    <p class="sub">Locais: CNES, Ministério da Saúde${ui.gerado ? `, consulta de ${D.dataCurta(ui.gerado)}/${ui.gerado.slice(0, 4)}` : ''}. Tempos de viagem estimados pela distância entre as cidades.</p></div>`;
}
function atualizarSincronia() {
  const alvo = $('#sincronia'), s = sinc.st;
  if (!alvo) return;
  if (s.fase === 'desligado') { alvo.innerHTML = '<p>Por enquanto os plantões ficam salvos só neste aparelho. Falta ligar a nuvem.</p>'; return; }
  alvo.innerHTML = `<div class="pilha"><p>Tudo é salvo sozinho e aparece em qualquer aparelho que abrir este endereço.<br><span class="sub">${s.fase === 'rodando' ? 'Salvando…' : s.quando ? `Atualizado às ${new Date(s.quando).toLocaleTimeString('pt-BR', { timeStyle: 'short' })}` : ''}</span></p>${s.erro ? `<p class="erro" role="alert">${esc(s.erro)}</p>` : ''}<div><button class="bt" data-acao="sincronizar" ${s.fase === 'rodando' ? 'disabled' : ''}>Atualizar agora</button></div></div>`;
}

// ---------- Diálogos ----------
const cab = (id, t) => `<div class="dlg-cab"><h2 id="${id}">${t}</h2><button type="button" class="icone" data-acao="fechar" aria-label="Fechar">${ic('x')}</button></div>`;
function abrir(id, html) { const d = $(id); d.innerHTML = html; if (!d.open) d.showModal(); return d; }

function confirmar(titulo, texto, botao) {
  return new Promise((ok) => {
    const d = abrir('#dlgConfirma', `<div class="dlg-corpo" style="padding-top:20px"><h2 id="tituloConfirma">${esc(titulo)}</h2><p>${esc(texto)}</p><div class="linha"><button class="bt cresce" value="nao" autofocus>Cancelar</button><button class="bt perigo forte cresce" value="sim">${esc(botao)}</button></div></div>`);
    let sim = false;
    d.onclick = (e) => { const b = e.target.closest('button[value]'); if (b) { sim = b.value === 'sim'; d.close(); } };
    d.onclose = () => { d.onclick = d.onclose = null; ok(sim); };
  });
}
function abrirRota(l) {
  const r = rotas(l), op = (h, n) => `<a class="bt" href="${esc(h)}" target="_blank" rel="noopener" data-acao="fecharrota">${n}</a>`;
  abrir('#dlgRota', `${cab('tituloRota', 'Abrir rota em')}<div class="dlg-corpo"><p>${esc(nomeCurto(l))}<br><span class="sub">${esc(l.destino || [l.end, l.bairro, l.cidade && `${l.cidade} - ${l.uf}`].filter(Boolean).join(', '))}</span></p><div class="pilha">${op(r.google, 'Google Maps')}${op(r.waze, 'Waze')}${op(r.apple, 'Mapas da Apple')}</div><button class="bt contorno" data-acao="editarlocal" data-local="${esc(l.id)}">O endereço está errado?</button></div>`);
}

let aoEscolher = null;
function escolherLocal(f, q = '') {
  aoEscolher = f;
  abrir('#dlgEscolher', `${cab('tituloEscolher', 'Escolher local')}<div style="padding:4px 18px 8px"><input type="search" id="buscaEscolher" placeholder="Hospital, UPA ou cidade" aria-label="Buscar local" autocomplete="off" value="${esc(q)}"></div><div class="dlg-corpo" style="padding-top:0;gap:0" id="listaEscolher"></div>`);
  listarEscolher(); $('#buscaEscolher').focus();
}
function listarEscolher() {
  const r = acharLocais($('#buscaEscolher').value).slice(0, 40);
  $('#listaEscolher').innerHTML = `${r.map((l) => `<button type="button" class="local" data-acao="escolhido" data-local="${esc(l.id)}"><span class="cresce"><h3>${esc(nomeCurto(l))}</h3>${descreveLocal(l)}</span></button>`).join('')}<button type="button" class="bt" style="margin-top:14px" data-acao="novolocal">${ic('mais')}Cadastrar outro local</button>`;
}

let fLocal = null;
function formLocal(l) {
  fLocal = l ?? null;
  const meu = !l || l.tipo === 'meu', n = l ?? {};
  abrir('#dlgLocal', `<form id="formLocal">${cab('tituloLocal', l ? 'Ajustar local' : 'Novo local')}<div class="dlg-corpo">
    ${meu ? `<label class="campo"><span>Nome</span><input name="nome" required maxlength="120" value="${esc(n.nome)}"></label>
      <div class="duas"><label class="campo"><span>Cidade</span><input name="cidade" required maxlength="60" value="${esc(n.cidade)}"></label><label class="campo"><span>Estado</span><input name="uf" required maxlength="2" value="${esc(n.uf ?? 'PR')}"></label></div>
      <label class="campo"><span>Rua e número</span><input name="end" maxlength="160" value="${esc(n.end)}"></label>` : `<p>${esc(n.nome)}<br><span class="sub">${esc([n.end, n.bairro, `${n.cidade} - ${n.uf}`].filter(Boolean).join(', '))}</span></p>
      <label class="campo"><span>Como você chama esse local (opcional)</span><input name="apelido" maxlength="80" value="${esc(n.apelido)}"></label>`}
    <label class="campo"><span>Destino exato da rota (opcional)</span><input name="destino" maxlength="200" value="${esc(n.destino)}" placeholder="Endereço ou coordenadas"></label>
    <p class="sub">Se o mapa levar ao lugar errado, corrija aqui. No Google Maps, segure o dedo no ponto certo e copie as coordenadas, como -23.44728, -51.87510.</p></div>
    <div class="dlg-pe">${l && meu ? '<button type="button" class="bt perigo" data-acao="excluirlocal">Excluir</button>' : ''}<button class="bt forte">Salvar local</button></div></form>`);
}

const MODELOS = [['Manhã', '07:00', 6], ['Tarde', '13:00', 6], ['Diurno', '07:00', 12], ['Noturno', '19:00', 12], ['24h', '07:00', 24]];
let f = null;                         // plantão em edição
function formPlantao(p, foco) {
  f = p ? { ...p } : { data: ui.dia, inicio: '07:00', horas: 12, localId: null, valor: null, recebidoEm: null, previsto: null, obs: '' };
  abrir('#dlgForm', `<form id="formPlantao" novalidate>${cab('tituloForm', p ? 'Editar plantão' : 'Novo plantão')}<div class="dlg-corpo">
    <label class="campo"><span>Data</span><input type="date" name="data" value="${f.data}" required></label>
    <div class="campo"><span>Turno</span><div class="linha" id="modelos">${MODELOS.map(([n, i, h]) => `<button type="button" class="chip" data-acao="modelo" data-i="${i}" data-h="${h}">${n}</button>`).join('')}</div></div>
    <div class="duas"><label class="campo"><span>Início</span><input type="time" name="inicio" value="${f.inicio}" required></label><label class="campo"><span>Duração em horas</span><input name="horas" inputmode="decimal" value="${String(f.horas).replace('.', ',')}" required></label></div>
    <div class="linha" aria-label="Durações comuns">${[6, 8, 12, 24].map((h) => `<button type="button" class="chip" data-acao="duracao" data-h="${h}">${h}h</button>`).join('')}</div>
    <p class="sub" id="termina"></p><p class="nota" id="conflito" hidden></p>
    <div class="campo"><span>Local</span><button type="button" class="escolha" data-acao="escolherlocal" id="campoLocal"></button></div>
    <label class="campo"><span>Valor a receber (R$)</span><input name="valor" inputmode="decimal" placeholder="0,00" value="${paraCampo(f.valor)}"></label>
    <label class="marcar"><input type="checkbox" name="recebido" ${f.recebidoEm ? 'checked' : ''}>Já recebi este plantão</label>
    <div class="duas"><label class="campo" id="cRecebido"><span>Recebido em</span><input type="date" name="recebidoEm" value="${f.recebidoEm ?? D.hoje()}"></label><label class="campo"><span>Previsão de pagamento</span><input type="date" name="previsto" value="${f.previsto ?? ''}"></label></div>
    <label class="campo"><span>Observações</span><textarea name="obs" maxlength="500">${esc(f.obs)}</textarea></label></div>
    <div class="dlg-pe" style="flex-wrap:wrap"><p class="erro" id="erroForm" role="alert" style="width:100%"></p>${p ? '<button type="button" class="bt perigo" data-acao="excluirform">Excluir</button>' : ''}<button class="bt forte">Salvar plantão</button></div></form>`);
  atualizarForm();
  if (foco) $(`#formPlantao [name=${foco}]`).focus();
}
const lerHoras = (t) => { const n = Number(String(t).trim().replace(',', '.')); return n > 0 && n <= 72 ? n : NaN; };
function atualizarForm() {
  const x = $('#formPlantao'), d = { data: x.data.value, inicio: x.inicio.value, horas: lerHoras(x.horas.value) };
  const ok = d.data && d.inicio && !Number.isNaN(d.horas);
  document.querySelectorAll('#modelos .chip').forEach((b) => b.setAttribute('aria-pressed', b.dataset.i === d.inicio && Number(b.dataset.h) === d.horas));
  document.querySelectorAll('[data-acao=duracao]').forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.h) === d.horas));
  const t = ok && D.fim(d), fer = d.data && D.feriadoEm(d.data);
  $('#termina').textContent = ok ? `${D.dataLonga(d.data)}${fer ? ` (${fer.nome})` : ''}. Termina às ${D.horaBreve(D.horaDe(t))}${D.iso(t) !== d.data ? ` de ${D.dataCurta(D.iso(t))}` : ''}.` : '';
  const c = ok && estado.plantoes().find((p) => p.id !== f.id && D.conflita(p, d));
  $('#conflito').hidden = !c; if (c) $('#conflito').textContent = `Atenção: esse horário bate com o plantão de ${D.dataCurta(c.data)}, ${D.faixa(c)}, em ${nomeLocal(c)}.`;
  const l = f.localId && localDe(f);
  $('#campoLocal').innerHTML = `${ic('pino')}<span class="cresce">${f.localId ? `<b>${esc(l ? nomeCurto(l) : f.localNome)}</b>${l?.cidade ? `<br><span class="sub">${esc(l.cidade)}</span>` : ''}` : 'Escolher hospital, UPA ou outro local'}</span>${ic('dir')}`;
  $('#cRecebido').style.visibility = x.recebido.checked ? '' : 'hidden';
}
/** Sugere o valor do último plantão igual (mesmo local e duração). */
function sugerirValor() {
  const x = $('#formPlantao'); if (f.id || x.valor.value) return;
  const a = estado.plantoes().filter((p) => p.localId === f.localId && p.valor != null && p.horas === lerHoras(x.horas.value)).at(-1);
  if (a) x.valor.value = paraCampo(a.valor);
}
function salvarPlantao(x) {
  const horas = lerHoras(x.horas.value), valor = lerReais(x.valor.value);
  const erro = !x.data.value ? ['data', 'Escolha a data.'] : !x.inicio.value ? ['inicio', 'Informe a hora de início.'] : Number.isNaN(horas) ? ['horas', 'A duração deve ser um número entre 0 e 72 horas.'] : !f.localId ? ['', 'Escolha o local do plantão.'] : Number.isNaN(valor) ? ['valor', 'Valor inválido. Escreva como 1.200,00.'] : x.recebido.checked && !x.recebidoEm.value ? ['recebidoEm', 'Informe a data do recebimento.'] : null;
  x.querySelectorAll('[aria-invalid]').forEach((e) => e.removeAttribute('aria-invalid')); $('#campoLocal').classList.toggle('invalido', erro?.[0] === '');
  $('#erroForm').textContent = erro?.[1] ?? '';
  if (erro) { const c = erro[0] ? x[erro[0]] : $('#campoLocal'); if (erro[0]) c.setAttribute('aria-invalid', 'true'); c.focus(); return; }
  const id = f.id ?? novoId(), l = localDe(f);
  const novo = { data: x.data.value, inicio: x.inicio.value, horas, localId: f.localId, localNome: l ? nomeCurto(l) : f.localNome, valor, recebidoEm: x.recebido.checked ? x.recebidoEm.value : null, previsto: x.previsto.value || null, obs: x.obs.value.trim() };
  ui.dia = novo.data; ui.mes = novo.data.slice(0, 7);
  const era = f.id; $('#dlgForm').close();
  mudar([{ tipo: 'plantoes', id, novo }], era ? 'editar plantão' : 'novo plantão', era ? 'Plantão atualizado.' : 'Plantão salvo.');
}
async function excluirPlantao(p) {
  if (!await confirmar('Excluir este plantão?', `${D.dataCurta(p.data)}, ${D.faixa(p)}, ${nomeLocal(p)}${p.valor ? `, ${reais(p.valor)}` : ''}. Você ainda poderá desfazer.`, 'Excluir plantão')) return false;
  $('#dlgForm').close(); mudar([{ tipo: 'plantoes', id: p.id, novo: null }], 'excluir plantão', 'Plantão excluído.'); return true;
}
function receber(p) {
  const { recebidoEm } = p;
  mudar([{ tipo: 'plantoes', id: p.id, novo: { ...p, recebidoEm: recebidoEm ? null : D.hoje() } }], recebidoEm ? 'desmarcar recebimento' : 'marcar recebido', recebidoEm ? 'Voltou para a receber.' : 'Marcado como recebido hoje.');
}

// ---------- Colar lista ----------
let colados = [];
function formColar(texto = '') {
  colados = [];
  abrir('#dlgColar', `${cab('tituloColar', 'Colar lista de plantões')}<div class="dlg-corpo"><label class="campo"><span>Um plantão por linha: data, horário ou turno e local</span><textarea id="textoColar" rows="7" placeholder="03/02 - 7-13h - UPA Zona Norte Maringá&#10;10/02 - noturno - Santa Casa Maringá - R$ 1.200">${esc(texto)}</textarea></label><div><button class="bt" data-acao="lerlista">Ler lista</button></div><div id="lidos" class="pilha"></div></div><div class="dlg-pe"><button class="bt forte" data-acao="salvarcolados" disabled>Adicionar plantões</button></div>`);
  if (texto) lerColados();
}
function lerColados() {
  const r = lerLista($('#textoColar').value, locais(), { usos: usos() }), ja = estado.plantoes();
  colados = r.itens.map((i) => ({ ...i, repetido: ja.some((p) => p.data === i.data && p.inicio === i.inicio && p.localId === i.local?.id) })).map((i) => ({ ...i, usar: !i.repetido }));
  mostrarColados(r.ignoradas);
}
function mostrarColados(ignoradas) {
  if (ignoradas) $('#lidos').dataset.ign = JSON.stringify(ignoradas);
  const ign = JSON.parse($('#lidos').dataset.ign ?? '[]');
  $('#lidos').innerHTML = `${colados.length ? '<h3>Confira antes de adicionar</h3>' : '<p class="erro">Nenhuma linha com data foi encontrada.</p>'}${colados.map((i, n) => `<div class="item-colar"><input type="checkbox" data-n="${n}" class="usar" ${i.usar ? 'checked' : ''} aria-label="Adicionar este plantão"><div>
      <p><b class="num">${D.dataCurta(i.data)}/${i.data.slice(0, 4)}</b>, ${D.DIAS[D.deIso(i.data).getDay()]}<br>${D.faixa(i)} (${horasTxt(i.horas)})${i.valor ? ` · ${reais(i.valor)}` : ''}</p>
      ${i.supos ? '<p class="sub">Horário deduzido do turno.</p>' : ''}${i.repetido ? '<p class="sub">Já está cadastrado.</p>' : ''}
      <button type="button" class="escolha ${i.usar && !i.local ? 'invalido' : ''}" data-acao="localcolado" data-n="${n}">${ic('pino')}<span class="cresce">${i.local ? `${esc(nomeCurto(i.local))}<br><span class="sub">${esc(i.local.cidade)}</span>` : `Escolher local${i.lugar ? ` para “${esc(i.lugar)}”` : ''}`}</span></button></div></div>`).join('')}
    ${ign.length ? `<p class="nota">Não entendi: ${ign.map((l) => `“${esc(l)}”`).join(', ')}. Confira se a linha tem uma data como 24/12.</p>` : ''}`;
  const u = colados.filter((i) => i.usar), b = $('[data-acao=salvarcolados]');
  b.disabled = !u.length || u.some((i) => !i.local); b.textContent = u.length ? `Adicionar ${plural(u.length, 'plantão', 'plantões')}` : 'Adicionar plantões';
}
function salvarColados() {
  const u = colados.filter((i) => i.usar && i.local);
  ui.dia = u[0].data; ui.mes = ui.dia.slice(0, 7); $('#dlgColar').close();
  mudar(u.map((i) => ({ tipo: 'plantoes', id: novoId(), novo: { data: i.data, inicio: i.inicio, horas: i.horas, localId: i.local.id, localNome: nomeCurto(i.local), valor: i.valor, recebidoEm: null, previsto: null, obs: '' } })), 'adicionar lista', `${plural(u.length, 'plantão adicionado', 'plantões adicionados')}.`);
}

// ---------- Ações ----------
const acoes = {
  aba: (b) => { ui.aba = b.dataset.aba; desenhar(); if (ui.aba === 'ajustes') atualizarSincronia(); scrollTo(0, 0); },
  desfazer: () => { const r = estado.desfazer(); if (r) avisar(`Desfeito: ${r}.`); },
  refazer: () => { const r = estado.refazer(); if (r) avisar(`Refeito: ${r}.`, true); },
  mes: (b) => { const n = Number(b.dataset.n); ui.mes = n ? D.somaMes(ui.mes, n) : D.hoje().slice(0, 7); ui.dia = ui.mes === D.hoje().slice(0, 7) ? D.hoje() : `${ui.mes}-01`; desenhar(); },
  dia: (b) => { ui.dia = b.dataset.dia; ui.mes = ui.dia.slice(0, 7); desenhar(); $(`[data-dia="${ui.dia}"]`)?.focus({ preventScroll: true }); if (innerWidth < 900) $('#painelDia').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); },
  finmes: (b) => { const n = Number(b.dataset.n); ui.finMes = b.dataset.am ?? (n ? D.somaMes(ui.finMes, n) : D.hoje().slice(0, 7)); desenhar(); },
  irsemvalor: () => { ui.aba = 'plantoes'; ui.filtro = 'semvalor'; desenhar(); scrollTo(0, 0); },
  filtro: (b) => { ui.filtro = b.dataset.f; desenhar(); },
  novo: (b) => { if (b.dataset.dia) ui.dia = b.dataset.dia; formPlantao(); },
  editar: (b, p) => formPlantao(p, b.dataset.foco),
  excluir: (b, p) => excluirPlantao(p),
  excluirform: () => excluirPlantao(estado.plantao(f.id)),
  receber: (b, p) => receber(p),
  rota: (b) => abrirRota(localDe({ localId: b.dataset.local })),
  fecharrota: () => $('#dlgRota').close(),
  fechar: (b) => b.closest('dialog').close(),
  modelo: (b) => { const x = $('#formPlantao'); x.inicio.value = b.dataset.i; x.horas.value = b.dataset.h; atualizarForm(); if (f.localId) sugerirValor(); },
  duracao: (b) => { $('#formPlantao').horas.value = b.dataset.h; atualizarForm(); if (f.localId) sugerirValor(); },
  escolherlocal: () => escolherLocal((l) => { f.localId = l.id; f.localNome = nomeCurto(l); $('#campoLocal').classList.remove('invalido'); $('#erroForm').textContent = ''; atualizarForm(); sugerirValor(); }),
  localcolado: (b) => { const i = colados[b.dataset.n]; escolherLocal((l) => { const antes = i.lugar; for (const x of colados) if (x === i || (antes && x.lugar === antes)) x.local = l; mostrarColados(); }, i.local ? '' : i.lugar); },
  escolhido: (b) => { const l = localDe({ localId: b.dataset.local }); $('#dlgEscolher').close(); aoEscolher?.(l); },
  novolocal: () => formLocal(),
  editarlocal: (b) => { $('#dlgRota').close(); formLocal(localDe({ localId: b.dataset.local })); },
  excluirlocal: async () => {
    const l = fLocal, n = estado.plantoes().filter((p) => p.localId === l.id).length;
    if (await confirmar('Excluir este local?', `${nomeCurto(l)}.${n ? ` ${plural(n, 'plantão cadastrado nele continua', 'plantões cadastrados nele continuam')} na agenda.` : ''}`, 'Excluir local')) { $('#dlgLocal').close(); mudar([{ tipo: 'locais', id: l.id, novo: null }], 'excluir local', 'Local excluído.'); }
  },
  tipolocal: (b) => { ui.tipo = b.dataset.t; const x = $('.filtros').scrollLeft; desenhar(); $('.filtros').scrollLeft = x; },
  colar: () => formColar(),
  lerlista: lerColados,
  salvarcolados: salvarColados,
  sincronizar: () => sinc.sincronizar(),
  exportar: () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(estado.dados, null, 1)], { type: 'application/json' })); a.download = `plantoes-${D.hoje()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); },
  importar: () => $('#arquivo').click(),
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-acao]');
  if (b) { const id = b.closest('.plantao')?.dataset.id; acoes[b.dataset.acao]?.(b, id && estado.plantao(id)); } else if (e.target.matches('dialog') && e.target.matches('#dlgRota')) e.target.close();
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'buscaLocal') { ui.busca = e.target.value; listarLocais(); } else if (e.target.id === 'buscaEscolher') listarEscolher();
  else if (e.target.closest('#formPlantao')) atualizarForm();
  else if (e.target.matches('.usar')) { colados[e.target.dataset.n].usar = e.target.checked; mostrarColados(); }
});
document.addEventListener('change', async (e) => {
  if (e.target.id !== 'arquivo' || !e.target.files[0]) return;
  try {
    const d = JSON.parse(await e.target.files[0].text()); if (!d?.plantoes) throw 0;
    const n = Object.values(normalizar(d).plantoes).filter((p) => !p.del).length; estado.receber(d, 'local'); avisar(`Cópia restaurada: ${plural(n, 'plantão', 'plantões')} no arquivo.`);
  } catch { avisar('Esse arquivo não é uma cópia deste aplicativo.'); }
  e.target.value = '';
});
document.addEventListener('submit', (e) => {
  e.preventDefault(); const x = e.target;
  if (x.id === 'formPlantao') salvarPlantao(x);
  if (x.id === 'formLocal') {
    const v = (n) => x[n]?.value.trim() ?? '', id = fLocal?.id ?? `meu-${novoId()}`, meu = !fLocal || fLocal.tipo === 'meu';
    const novo = meu ? { tipo: 'meu', nome: v('nome'), cidade: v('cidade'), uf: v('uf').toUpperCase(), end: v('end'), destino: v('destino') } : (v('apelido') || v('destino') ? { apelido: v('apelido'), destino: v('destino') } : null);
    const criado = !fLocal; $('#dlgLocal').close();
    if (novo || fLocal?.editado) mudar([{ tipo: 'locais', id, novo }], criado ? 'novo local' : 'ajustar local', 'Local salvo.');
    if (criado && $('#dlgEscolher').open) { $('#dlgEscolher').close(); aoEscolher?.(localDe({ localId: id })); }
  }
});

estado.ouvir((origem) => { memoLocais = null; const y = scrollY; desenhar(); if (ui.aba === 'ajustes') atualizarSincronia(); scrollTo(0, y); if (origem === 'local') sinc.agendar(); });
addEventListener('storage', (e) => { if (e.key === 'plantoes.v1' && e.newValue) { try { estado.receber(JSON.parse(e.newValue), 'remoto'); } catch { /* ignora */ } } });
document.addEventListener('visibilitychange', () => { if (document.hidden) sinc.apressar(); else sinc.sincronizar(); });
setInterval(() => { if (!document.hidden) sinc.sincronizar(); }, 60000);
addEventListener('online', () => sinc.sincronizar());

function abrirPorLink() {
  const m = /^#colar=(.+)/.exec(location.hash); if (!m) return;
  history.replaceState(null, '', location.pathname);
  try { formColar(decodeURIComponent(m[1])); } catch { /* link quebrado */ }
}
addEventListener('hashchange', abrirPorLink);

try { const j = await (await fetch('dados/locais.json')).json(); base = j.locais; ui.gerado = j.gerado; } catch { avisar('Não foi possível carregar a lista de locais. Recarregue com internet.'); }
desenhar();
abrirPorLink();
sinc.sincronizar();
navigator.storage?.persist?.();
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  // Quando chega uma versão nova do app, recarrega sozinho (se não houver nada sendo preenchido).
  if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { if (!$('dialog[open]')) location.reload(); }, { once: true });
  navigator.serviceWorker.register('sw.js');
}
