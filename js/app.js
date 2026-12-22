import * as D from './datas.js';
import { reais, reaisCurto, paraCampo, lerReais, resumo, porLocal, horarioPadrao, valorPadrao, valorSugerido, porHora, totalDe } from './dinheiro.js';
import { criarEstado, novoId } from './estado.js';
import { buscarLocais, rotas, tempo, viagem, PARTIDA, TIPOS_LOCAL, nomeLimpo, etiqueta, semAcento } from './locais.js';
import { lerLista } from './colar.js';
import { criarSincronia } from './sincronia.js';
import { PROJETO } from './config.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ic = (n) => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const plural = (n, um, muitos) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : muitos}`;
const horario = (p) => `${D.faixa(p)} (plantão de ${horasTxt(p.horas)})`;
const horasTxt = (h) => `${h.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}h`;
const mesAtual = () => D.hoje().slice(0, 7);

const estado = criarEstado(localStorage);
const sinc = criarSincronia(estado, () => mostrarRede(), PROJETO);
localStorage.removeItem('plantoes.sync');
let base = [];                       // locais do CNES
const ui = { aba: 'agenda', mes: mesAtual(), busca: '', quantos: 40, grupo: 'proximos', tudo: false };

// ---------- Locais e cores ----------
let memoLocais = null, memoCores = null;
function locais() {
  if (memoLocais) return memoLocais;
  const meus = estado.dados.locais, r = base.map((l) => (meus[l.id] && !meus[l.id].del ? { ...l, ...meus[l.id], editado: true } : l));
  for (const l of Object.values(meus)) {
    if (l.tipo !== 'meu' || l.del) continue;
    const perto = base.find((b) => semAcento(b.cidade) === semAcento(l.cidade));   // sem coordenada própria: usa a da cidade
    r.push({ ...l, lat: perto?.lat, lon: perto?.lon });
  }
  for (const l of r) { l.dist = l.km = l.min = undefined; Object.assign(l, viagem(PARTIDA, l)); l.deVoce = ui.pos ? viagem(ui.pos, l) : {}; }
  return (memoLocais = r);
}
const localDe = (p) => locais().find((l) => l.id === p.localId) ?? (estado.dados.locais[p.localId]?.nome ? estado.dados.locais[p.localId] : undefined);
const nomeLocal = (p) => { const l = localDe(p); return l ? nomeLimpo(l) : p.localNome; };
const usos = () => { const u = {}; for (const p of estado.plantoes()) u[p.localId] = (u[p.localId] ?? 0) + 1; return u; };
const deVoce = (l) => (l.deVoce?.km ? ` (${l.deVoce.km} km de você)` : '');
const trajeto = (l) => (l?.min ? `${tempo(l.min)}, ${l.km} km${deVoce(l)}` : '');
const textoViagem = (l) => (l?.min ? `<b>${tempo(l.min)}</b>, ${l.km} km do Gran Tower${deVoce(l)}` : '');
const linhaViagem = (l) => `<p class="viagem" data-viagem="${esc(l.id)}">${textoViagem(l)}</p>`;
/** A posição fica só na memória deste aparelho: não é guardada nem enviada. */
let pediuPos = 0;
function localizar() {
  if (!navigator.geolocation || Date.now() - pediuPos < 120000) return;
  pediuPos = Date.now();
  navigator.geolocation.getCurrentPosition(({ coords: c }) => {
    ui.pos = { lat: c.latitude, lon: c.longitude }; memoLocais = null;
    for (const e of $$('dialog [data-viagem]')) e.innerHTML = textoViagem(localDe({ localId: e.dataset.viagem }));
    if ($('#dlgEscolher').open) listarEscolher();
    redesenhar();
  }, () => {}, { maximumAge: 300000, timeout: 10000 });
}
/** Cada local ganha uma cor, na ordem em que foi usado pela primeira vez (igual em todos os aparelhos). */
function cor(id) {
  if (!memoCores) { memoCores = new Map(); for (const p of estado.plantoes().sort((a, b) => (a.id < b.id ? -1 : 1))) if (!memoCores.has(p.localId)) memoCores.set(p.localId, memoCores.size % 8 + 1); }
  return `--c:var(--l${memoCores.get(id) ?? memoCores.size % 8 + 1})`;
}
/** Só mostra a cidade quando o nome não diz. */
const cidadeSeFalta = (l) => (l?.cidade && !semAcento(nomeLimpo(l)).includes(semAcento(l.cidade)) ? l.cidade : '');

// ---------- Moldura ----------
const ABAS = [['agenda', 'cal', 'Agenda'], ['financeiro', 'dinheiro', 'Financeiro'], ['locais', 'pino', 'Locais']];
function topo() {
  $('#abas').innerHTML = ABAS.map(([id, i, n]) => `<button data-acao="aba" data-aba="${id}" ${ui.aba === id ? 'aria-current="page"' : ''}>${ic(i)}<span>${n}</span></button>`).join('');
  const d = estado.podeDesfazer, agenda = ui.aba === 'agenda';
  $('#titulo').innerHTML = agenda
    ? `<div class="mes"><h1 aria-live="polite">${D.MESES[Number(ui.mes.slice(5)) - 1]}</h1><p>${ui.mes.slice(0, 4)}${ui.mes !== mesAtual() ? '<button class="volta" data-acao="mes" data-n="0">Hoje</button>' : ''}</p></div><span class="passa"><button class="icone" data-acao="mes" data-n="-1" aria-label="Mês anterior">${ic('esq')}</button><button class="icone" data-acao="mes" data-n="1" aria-label="Próximo mês">${ic('dir')}</button></span>`
    : `<h1>${ui.aba === 'locais' ? 'Locais' : 'Financeiro'}</h1>`;
  $('#topoAcoes').innerHTML = `<button class="icone" data-acao="desfazer" ${d ? `aria-label="Desfazer: ${esc(d)}" title="Desfazer: ${esc(d)}"` : 'style="visibility:hidden"'}>${ic('desfazer')}</button>${agenda ? `<button class="novo" data-acao="novo" aria-label="Novo plantão">${ic('mais')}<span>Plantão</span></button>` : ''}`;
}
/** Faixa fina no topo, só quando há algo a dizer. */
function mostrarRede() {
  const s = sinc.st, e = $('#rede');
  if (s.fase === 'rodando' && navigator.onLine) return;       // espera o resultado para não piscar
  e.textContent = !navigator.onLine || s.semRede ? 'Offline, atualiza quando a internet voltar' : s.fase === 'erro' ? 'A nuvem não respondeu. Está salvo neste aparelho e vou tentar de novo' : '';
}
function desenhar() {
  adiado = false;
  topo();
  $('#tela').innerHTML = { agenda: telaAgenda, financeiro: telaFinanceiro, locais: telaLocais }[ui.aba]();
  if (ui.aba === 'locais') listarLocais();
  caber();
}
/** Diminui a letra das etiquetas compridas até caberem no dia. */
function caber() {
  for (const e of $$('.dia .et, .dia .fer')) { e.style.fontSize = ''; let t = parseFloat(getComputedStyle(e).fontSize); while (e.scrollWidth > e.clientWidth && t > (e.className === 'et' ? 9.5 : 8)) e.style.fontSize = `${t -= .5}px`; }
}
// Redesenhar no meio de um toque ou de uma digitação faria perder o toque ou o texto: espera terminar.
let adiado = false, apertado = false, engolir = false;   // engolir: o toque era um arrasto, não um clique
const digitando = () => document.activeElement?.matches('#tela input');
const tentar = () => { if (adiado && !apertado && !digitando()) { const y = scrollY; desenhar(); scrollTo(0, y); } };
const redesenhar = () => { adiado = true; setTimeout(tentar); };
addEventListener('pointerdown', () => { apertado = true; }, true);
for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => setTimeout(() => { apertado = false; tentar(); }, 30), true);
addEventListener('focusout', () => setTimeout(tentar, 30));

const aviso = $('#aviso');
let relogio;
const porAviso = () => ($$('dialog[open]').at(-1) ?? document.body).append(aviso);   // um diálogo aberto fica por cima da página
function avisar(texto, volta = '') {
  aviso.innerHTML = `<span>${esc(texto)}</span>${volta ? `<button data-acao="${volta}">${volta === 'desfazer' ? 'Desfazer' : 'Refazer'}</button>` : ''}`;
  porAviso(); aviso.classList.add('ver'); clearTimeout(relogio); relogio = setTimeout(() => aviso.classList.remove('ver'), 5000);
}
document.addEventListener('close', porAviso, true);
function mudar(mudancas, rotulo, texto) { estado.aplicar(mudancas, rotulo); avisar(texto, 'desfazer'); }

// ---------- Linha de plantão ----------
function linha(p, { proximo = false, mes = false } = {}) {
  const l = localDe(p), d = D.deIso(p.data), feito = D.fim(p) <= new Date(), cid = cidadeSeFalta(l);
  const costume = p.valor == null ? valorPadrao(estado.plantoes(), p.localId, p.horas) : null, ano = p.data.slice(0, 4);
  return `<article class="plantao ${p.recebidoEm ? 'pago' : ''}" data-id="${esc(p.id)}" style="${cor(p.localId)}">
    <button class="abre" data-acao="abrir"><span class="quando"><b>${d.getDate()}</b><i>${mes ? D.MESES[d.getMonth()].slice(0, 3) + (ano === D.hoje().slice(0, 4) ? '' : `/${ano.slice(2)}`) : D.DIAS_CURTOS[d.getDay()]}</i></span>
      <span class="oque"><b>${esc(nomeLocal(p))}</b>${cid ? `<i>${esc(cid)}</i>` : ''}<i>${horario(p)}</i>${proximo ? `<i class="falta">${D.falta(p.data)}</i>` : ''}</span></button>
    <div class="lado"><label class="valor"><span>R$</span><input data-valor inputmode="decimal" enterkeyhint="done" autocomplete="off" placeholder="+ valor" aria-label="Valor do plantão de ${D.dataCurta(p.data)}" value="${paraCampo(p.valor)}"></label>
      ${costume != null ? `<button class="recebi" data-acao="usarvalor" data-v="${costume}">Usar ${reais(costume)}</button>` : ''}
      ${p.recebidoEm || (feito && costume == null) ? `<button class="recebi" data-acao="receber" aria-pressed="${!!p.recebidoEm}">${p.recebidoEm ? `${ic('ok')}Recebido` : 'Recebi'}</button>` : ''}
      ${proximo && l ? `<button class="recebi" data-acao="local" data-local="${esc(l.id)}">Rota${l.min ? `, ${tempo(l.deVoce.min ?? l.min)}` : ''}</button>` : ''}</div></article>`;
}

// ---------- Agenda ----------
function telaAgenda() {
  const todos = estado.plantoes(), doMes = todos.filter((p) => p.data.startsWith(ui.mes)), hoje = D.hoje();
  const dias = D.gradeDoMes(ui.mes).map((s) => {
    const ps = todos.filter((p) => p.data === s), fer = D.feriadoEm(s), fora = !s.startsWith(ui.mes);
    const fala = `${D.diaTitulo(s)}${fer ? `, ${fer.nome}` : ''}, ${ps.length ? ps.map((p) => `${nomeLocal(p)} ${D.faixa(p)}`).join(', ') : 'livre, adicionar plantão'}`;
    return `<button class="dia ${fora ? 'fora' : ''} ${ps.length ? 'tem' : ''} ${s === hoje ? 'hoje' : ''}" ${ps.length ? `style="${cor(ps[0].localId)}"` : ''} data-acao="dia" data-dia="${s}" aria-label="${esc(fala)}"><span class="cima"><span class="n">${Number(s.slice(8))}</span>${ps.length && ps.every((p) => p.recebidoEm) ? ic('ok') : ''}</span>${fer ? `<span class="fer">${esc(fer.curto)}</span>` : ''}
      ${ps.map((p) => { const l = localDe(p); return `<span class="pl" style="${cor(p.localId)}"><b class="et">${esc(l ? etiqueta(l) : p.localNome)}</b><i>${D.faixaMini(p)}</i></span>`; }).join('')}</button>`;
  }).join('');
  const r = resumo(doMes), prox = todos.find((p) => D.fim(p) > new Date())?.id;
  return `<div class="agenda"><section id="calendario"><div class="semana" aria-hidden="true">${D.DIAS_CURTOS.map((n) => `<span>${n}</span>`).join('')}</div><div class="cal">${dias}</div></section>
    <section class="lista">${doMes.length ? `<p class="soma"><span>${plural(r.qtd, 'plantão', 'plantões')}, ${horasTxt(r.horas)}</span>${r.total ? `<b>${reais(r.total)}</b>` : ''}</p>${doMes.map((p) => linha(p, { proximo: p.id === prox })).join('')}`
    : `<div class="nada"><h2>${todos.length ? 'Mês livre' : 'Sua agenda está vazia'}</h2><p>Toque em um dia para adicionar um plantão${todos.length ? '.' : ' ou cole a lista que você recebeu.'}</p>${todos.length ? '' : '<button class="bt forte" data-acao="colar">Colar lista</button>'}</div>`}</section></div>`;
}

// ---------- Financeiro ----------
const GRUPOS = {
  proximos: ['Próximos', (p) => !p.recebidoEm && D.fim(p) > new Date(), 'Nenhum plantão marcado.'],
  falta: ['Falta receber', (p) => !p.recebidoEm && D.fim(p) <= new Date(), 'Nada pendente. Todo plantão que você já fez está recebido.'],
};
/** Até 12 meses seguidos, terminando no último com plantão (ou no mês que vem). */
function mesesDoGrafico(todos) {
  const atual = mesAtual(), ult = todos.at(-1)?.data.slice(0, 7) ?? atual, pri = todos[0]?.data.slice(0, 7) ?? atual;
  let fim = D.somaMes(atual, 1); if (ult > fim) fim = ult < D.somaMes(atual, 11) ? ult : D.somaMes(atual, 11);
  const r = [fim]; while (r.length < 12 && (r.length < 6 || r[0] > pri)) r.unshift(D.somaMes(r[0], -1));
  return r;
}
function telaFinanceiro() {
  const todos = estado.plantoes(), [, teste, vazio] = GRUPOS[ui.grupo], lista = todos.filter(teste), r = resumo(lista), max6 = ui.tudo ? Infinity : 6;
  const meses = mesesDoGrafico(todos).map((am) => ({ am, nome: D.MESES[Number(am.slice(5)) - 1], ...resumo(todos.filter((p) => p.data.startsWith(am))) }));
  const max = Math.max(...meses.map((m) => m.total)), locs = porLocal(todos, nomeLocal), geral = resumo(todos).total;
  return `<div class="fin"><div>
    <div class="contas" role="group" aria-label="Mostrar">${Object.entries(GRUPOS).map(([k, [n, f]]) => { const ps = todos.filter(f); return `<button data-acao="grupo" data-g="${k}" aria-pressed="${ui.grupo === k}"><span>${n}</span><b>${reais(resumo(ps).total)}</b><i>${plural(ps.length, 'plantão', 'plantões')}</i></button>`; }).join('')}</div>
    <section class="lista">${r.semValor ? `<p class="sub">${plural(r.semValor, 'plantão sem valor, fora', 'plantões sem valor, fora')} da soma</p>` : ''}${lista.slice(0, max6).map((p) => linha(p, { mes: true })).join('') || `<p class="sub vago">${vazio}</p>`}${lista.length > max6 ? `<button class="bt" data-acao="vertudo">Ver os ${lista.length}</button>` : ''}</section></div><div>
    ${geral ? `<section class="bloco"><h2>Por mês<span class="chave-cor"><i class="r"></i>recebido <i class="p"></i>previsto</span></h2>
      <div class="graf" style="grid-template-columns:repeat(${meses.length},minmax(0,1fr))">${meses.map((m, i) => { const cheio = m.total && m.recebido === m.total, diz = `Recebido ${reais(m.recebido)} de ${reais(m.total)} previstos`; return `<button data-acao="vermes" data-am="${m.am}" aria-label="${m.nome} de ${m.am.slice(0, 4)}: ${diz}" title="${diz}"><span class="cols">${m.total ? `<span class="barra ${cheio ? 'toda' : ''}" style="height:${(m.total / max * 100).toFixed(2)}%"><em>${cheio ? '' : `<span>${reaisCurto(m.total)}</span>`}${m.recebido ? `<b>${reaisCurto(m.recebido)}</b>` : ''}</em><i style="height:${(m.recebido / m.total * 100).toFixed(2)}%"></i></span>` : ''}</span><span>${m.nome.slice(0, 3)}</span><small>${i === 0 || m.am.endsWith('-01') ? m.am.slice(0, 4) : ' '}</small></button>`; }).join('')}</div></section>` : ''}
    ${locs.length ? `<section class="bloco"><h2>Por local</h2>${locs.map((x) => `<div class="fatia" style="${cor(x.id)}"><p><b>${esc(x.nome)}</b><span>${x.total ? `${reais(x.total)} em ` : ''}${horasTxt(x.horas)}</span></p>${x.total ? `<i style="width:${x.total / geral * 100}%"></i>` : ''}</div>`).join('')}</section>` : ''}</div></div>`;
}

// ---------- Locais ----------
const botaoNovoLocal = `<button type="button" class="bt" data-acao="novolocal">${ic('mais')}Novo local</button>`;
const telaLocais = () => `<div class="estreita"><div class="buscar"><input type="search" id="buscaLocal" placeholder="Nome ou cidade" aria-label="Buscar local" value="${esc(ui.busca)}" autocomplete="off">${botaoNovoLocal}</div><p class="sub partida">Tempo de carro a partir do Gran Tower</p><div id="listaLocais"></div></div>`;
const itemLocal = (l, acao, cores) => `<button type="button" class="local" data-acao="${acao}" data-local="${esc(l.id)}"><i class="cor" style="${cores ? cor(l.id) : '--c:var(--linha)'}"></i><span><b>${esc(nomeLimpo(l))}</b><i>${esc([cidadeSeFalta(l), trajeto(l)].filter(Boolean).join(', ') || TIPOS_LOCAL[l.tipo])}</i></span>${ic('dir')}</button>`;
function acharLocais(q, acao, max) {
  const u = usos(), meu = (l) => u[l.id] || l.tipo === 'meu' || l.editado, todos = locais();
  const perto = (a, b) => (a.dist ?? 9999) - (b.dist ?? 9999), mais = (r) => (r.length > max ? '<button type="button" class="bt" data-acao="maislocais">Mostrar mais</button>' : '');
  const mostra = (r) => r.sort(perto).slice(0, max).map((l) => itemLocal(l, acao, u[l.id])).join('');
  if (q.trim()) { const r = buscarLocais(todos, q, { usos: u, exato: true }); return r.length ? mostra(r) + mais(r) : '<p class="sub vago">Nenhum local com esse nome.</p>'; }
  const meus = todos.filter(meu), outros = todos.filter((l) => !meu(l));
  return `${meus.length ? `<h2>Seus locais</h2>${mostra(meus)}<h2>Outros</h2>` : ''}${mostra(outros)}${mais(outros)}`;
}
const listarLocais = () => { $('#listaLocais').innerHTML = acharLocais(ui.busca, 'local', ui.quantos); };

// ---------- Diálogos ----------
function abrir(id, html) { const d = $(id); if (d.contains(aviso)) document.body.append(aviso); d.innerHTML = html; if (!d.open) d.showModal(); return d; }
const fechar = '<button type="button" class="icone" data-acao="fechar" aria-label="Fechar">' + ic('x') + '</button>';
const cab = (id, t, sub = '') => `<header class="cab"><div><h2 id="${id}">${t}</h2>${sub ? `<p>${sub}</p>` : ''}</div>${fechar}</header>`;
const botoesRota = (l) => { const r = rotas(l), a = (h, n) => `<a class="bt" href="${esc(h)}" target="_blank" rel="noopener">${ic('rota')}${n}</a>`; return `<div class="botoes">${a(r.google, 'Maps')}${a(r.waze, 'Waze')}</div>`; };

function abrirDia(s) {
  const ps = estado.plantoes().filter((p) => p.data === s);
  if (!ps.length) return formPlantao(null, s);
  if (ps.length === 1) return formPlantao(ps[0]);
  abrir('#dlgDia', `${cab('tituloDia', D.diaTitulo(s), esc(D.feriadoEm(s)?.nome ?? ''))}<div class="corpo opcoes">${ps.map((p) => `<button class="local" data-acao="abrirdodia" data-plantao="${esc(p.id)}"><i class="cor" style="${cor(p.localId)}"></i><span><b>${esc(nomeLocal(p))}</b><i>${D.faixa(p)}</i></span>${ic('dir')}</button>`).join('')}<button class="bt" data-acao="novo" data-dia="${s}">Adicionar outro</button></div>`);
}

let aoEscolher = null, quantosEscolher = 40;
function escolherLocal(f, q = '') {
  aoEscolher = f; quantosEscolher = 40;
  abrir('#dlgEscolher', `${cab('tituloEscolher', 'Onde?')}<div class="busca buscar"><input type="search" id="buscaEscolher" placeholder="Nome ou cidade" aria-label="Buscar local" autocomplete="off" value="${esc(q)}">${botaoNovoLocal}</div><div class="corpo opcoes" id="listaEscolher"></div>`);
  listarEscolher(); $('#buscaEscolher').focus();
}
const listarEscolher = () => { $('#listaEscolher').innerHTML = acharLocais($('#buscaEscolher').value, 'escolhido', quantosEscolher); };

let fLocal = null;
function formLocal(l) {
  fLocal = l ?? null;
  if (l) localizar();
  const meu = !l || l.tipo === 'meu', n = l ?? {}, campo = (nome, rotulo, mais = '') => `<label class="campo"><span>${rotulo}</span><input name="${nome}" value="${esc(n[nome])}" ${mais}></label>`;
  const campos = `${meu ? `${campo('nome', 'Nome', 'required maxlength="120"')}<div class="duas">${campo('cidade', 'Cidade', 'required maxlength="60"')}<label class="campo"><span>Estado</span><input name="uf" required maxlength="2" value="${esc(n.uf ?? 'PR')}"></label></div>${campo('end', 'Rua e número', 'maxlength="160"')}` : ''}
    ${l ? campo('apelido', 'Nome no calendário', `maxlength="40" placeholder="${esc(etiqueta({ ...n, apelido: '' }))}"`) : ''}${campo('destino', 'Destino da rota', 'maxlength="200" placeholder="Endereço ou coordenadas"')}
    <button class="bt forte">Salvar</button>`;
  abrir('#dlgLocal', `<form id="formLocal">${cab('tituloLocal', l ? esc(nomeLimpo(l)) : 'Novo local', l ? esc(l.cidade) : '')}<div class="corpo">${l ? `<div><p>${esc(l.destino || [l.end, l.bairro].filter(Boolean).join(', '))}</p><p class="sub">${esc(TIPOS_LOCAL[l.tipo] + (l.rede ? ` ${l.rede}` : ''))}</p></div>${linhaViagem(l)}${botoesRota(l)}${l.tel ? `<a class="bt" href="tel:${l.tel.replace(/\D/g, '')}">${esc(l.tel)}</a>` : ''}
    <details class="dobra"><summary><span>Corrigir nome ou endereço</span></summary><div class="dentro">${campos}${meu ? '<button type="button" class="bt perigo" data-acao="excluirlocal">Excluir local</button>' : ''}</div></details>` : campos}</div></form>`);
}

// ---------- Plantão: novo e edição usam as mesmas partes ----------
const DURACOES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 18, 24, 36, 48];
const passo = (nome, campo, meio) => `<div class="passo"><span>${nome}</span><div><button type="button" data-acao="passo" data-campo="${campo}" data-n="-1" aria-label="${nome}: diminuir">−</button><label>${meio}</label><button type="button" data-acao="passo" data-campo="${campo}" data-n="1" aria-label="${nome}: aumentar">+</button></div></div>`;
let f = null, mexeuHora = false, manda = 'valor';   // manda: qual dos dois foi digitado por último, o total ('valor') ou o por hora ('hora')
function formPlantao(p, data) {
  f = p ? { ...p } : { data: data ?? (ui.mes === mesAtual() ? D.hoje() : `${ui.mes}-01`), inicio: '07:00', horas: 12, localId: null, valor: null, recebidoEm: null, previsto: null, obs: '' };
  mexeuHora = !!p; manda = 'valor';
  const u = usos(), freq = Object.keys(u).sort((a, b) => u[b] - u[a]).map((id) => localDe({ localId: id })).filter(Boolean).slice(0, 5);
  const partes = {
    Data: `<input type="date" name="data" aria-label="Data" value="${f.data}" required>`,
    Horário: `<div class="passos">${passo('Começa', 'inicio', `<b id="vInicio"></b><input type="time" name="inicio" aria-label="Hora de início" value="${f.inicio}" required>`)}${passo('Duração', 'horas', `<input name="horas" inputmode="decimal" autocomplete="off" aria-label="Duração em horas" value="${horasTxt(f.horas)}">`)}</div><p class="termina" id="termina"></p>`,
    Local: `<div class="lugares">${freq.map((l) => `<button type="button" data-acao="lugar" data-local="${esc(l.id)}" style="${cor(l.id)}">${esc(etiqueta(l))}</button>`).join('')}<button type="button" class="outro" data-acao="escolherlocal">${ic('lupa')}${freq.length ? 'Outro' : 'Buscar hospital ou UPA'}</button></div>`,
  };
  const campo = (nome, rotulo, v) => `<label class="quanto"><i>${rotulo}</i><span>R$</span><input name="${nome}" inputmode="decimal" autocomplete="off" placeholder="0" value="${v}"></label>`;
  const valor = `<div class="valores">${campo('hora', 'Por hora', '')}${campo('valor', 'Total', paraCampo(f.valor))}</div>`;
  const l = localDe(f);
  abrir('#dlgForm', `<form id="formPlantao" novalidate><header class="cab cheia"><div><h2 id="tituloForm"></h2><p id="subForm"></p></div>${fechar}</header><div class="corpo">
    ${p ? `${valor}<button type="button" class="recebi" id="usar" data-acao="usarnoform" hidden></button><label class="chave"><input type="checkbox" name="recebido" ${f.recebidoEm ? 'checked' : ''}><span>Recebido</span></label>${l ? linhaViagem(l) + botoesRota(l) : ''}
      <div class="mudar" role="group" aria-label="Mudar">${['Horário', 'Data', 'Local'].map((n) => `<button type="button" data-acao="parte" data-parte="${n}" aria-expanded="false">${n}</button>`).join('')}</div>${['Horário', 'Data', 'Local'].map((n) => `<div class="parte" data-painel="${n}" hidden>${partes[n]}</div>`).join('')}`
    : Object.entries({ Local: partes.Local, Horário: partes.Horário, Valor: valor, Data: partes.Data }).map(([n, x]) => `<div class="parte"><h3>${n}</h3>${x}</div>`).join('')}
    <p class="nota" id="conflito" hidden></p></div>
    <footer class="pe"><p class="erro" id="erroForm" role="alert"></p>${p ? `<button type="button" class="bt perigo" data-acao="excluir" aria-label="Excluir plantão">${ic('lixo')}</button>` : '<button type="button" class="bt" data-acao="colar">Colar lista</button>'}<button class="bt forte">Salvar</button></footer></form>`);
  if (p) localizar();
  pintarForm();
  $('#dlgForm').focus();
}
/** Na edição só aparece a parte que você tocou. */
function abrirParte(n) {
  for (const b of $$('[data-parte]')) {
    const sim = b.dataset.parte === n && b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', sim); $(`[data-painel="${b.dataset.parte}"]`).hidden = !sim;
  }
}
const lerHoras = (t) => { const n = Number(String(t).replace(/[h\s]/gi, '').replace(',', '.')); return n > 0 && n <= 72 ? n : NaN; };
function casarValores(x) {
  if (!(f.horas > 0)) return;
  if (manda === 'hora') x.valor.value = paraCampo(totalDe(lerReais(x.hora.value), f.horas));
  else x.hora.value = paraCampo(porHora(lerReais(x.valor.value), f.horas));
}
function pintarForm() {
  casarValores($('#formPlantao'));
  const x = $('#formPlantao'), d = { data: x.data.value, inicio: x.inicio.value, horas: f.horas }, ok = d.data && d.inicio && d.horas > 0;
  $$('[data-acao=lugar]', x).forEach((b) => b.setAttribute('aria-pressed', b.dataset.local === f.localId));
  const l = localDe(f), nome = l ? nomeLimpo(l) : f.localNome, fer = d.data && D.feriadoEm(d.data);
  $('.cab', x).style = f.localId ? cor(f.localId) : '';
  $('.outro', x).classList.toggle('usado', !!f.localId && !$('[data-acao=lugar][aria-pressed=true]', x));
  $('#tituloForm').textContent = nome || 'Novo plantão';
  $('#subForm').textContent = d.data ? `${D.diaTitulo(d.data)}${fer ? ` (${fer.nome})` : ''}${ok && f.id ? `\n${horario(d)}` : ''}` : '';
  $('#vInicio').textContent = d.inicio ? D.horaBreve(d.inicio) : '--';
  const t = ok && D.fim(d), dt = t && D.iso(t);
  $('#termina').textContent = ok ? `Termina às ${D.horaBreve(D.horaDe(t))}${dt === d.data ? '' : dt === D.somaDias(d.data, 1) ? ' do dia seguinte' : ` de ${D.dataCurta(dt)}`}` : '';
  const vp = f.id && !x.valor.value ? valorPadrao(estado.plantoes(), f.localId, f.horas) : null, u = $('#usar');
  if (u) { u.hidden = vp == null; if (vp != null) { u.dataset.v = vp; u.textContent = `Usar ${reais(vp)}, o valor de costume`; } }
  const c = ok && estado.plantoes().find((p) => p.id !== f.id && D.conflita(p, d));
  $('#conflito').hidden = !c; if (c) $('#conflito').textContent = `Bate com ${nomeLocal(c)}, ${D.dataCurta(c.data)}, ${D.faixa(c)}.`;
}
/** Ao escolher um local conhecido, já traz o horário e o valor de costume de lá. */
function porLocalNoForm(l) {
  const x = $('#formPlantao'); f.localId = l.id; f.localNome = nomeLimpo(l); $('#erroForm').textContent = '';
  const h = !f.id && !mexeuHora && horarioPadrao(estado.plantoes(), l.id);
  if (h) { x.inicio.value = h.inicio; porDuracao(h.horas); }
  sugerirValor(); pintarForm();
}
function porDuracao(h) { f.horas = h; $('#formPlantao').horas.value = horasTxt(h); }
function sugerirValor() {
  const x = $('#formPlantao'); if (f.id || (x.valor.value && !x.valor.dataset.auto)) return;
  x.valor.value = paraCampo(valorSugerido(estado.plantoes(), f.localId, f.horas)); x.valor.dataset.auto = '1'; manda = 'valor';
}
function darPasso(b) {
  const x = $('#formPlantao'), n = Number(b.dataset.n); mexeuHora = true;
  if (b.dataset.campo === 'inicio') { const [h, m] = (x.inicio.value || '07:00').split(':'); x.inicio.value = `${String((Number(h) + n + 24) % 24).padStart(2, '0')}:${m}`; }
  else porDuracao((n > 0 ? DURACOES.find((h) => h > (f.horas || 11)) : DURACOES.findLast((h) => h < (f.horas || 13))) ?? f.horas);
  sugerirValor(); pintarForm();
}
function salvarPlantao(x) {
  const valor = lerReais(x.valor.value);
  const erro = !f.localId ? ['', 'Escolha o local.'] : !x.data.value ? ['data', 'Escolha a data.'] : !x.inicio.value ? ['inicio', 'Informe o início.'] : !(f.horas > 0) ? ['horas', 'A duração vai de 1 a 72 horas.'] : Number.isNaN(manda === 'hora' ? lerReais(x.hora.value) : valor) ? [manda, 'Escreva o valor como 1.200 ou 1.200,50.'] : null;
  $('#erroForm').textContent = erro?.[1] ?? '';
  if (erro) { const c = erro[0] ? x[erro[0]] : $('.lugares button', x); const n = c.closest('[data-painel]'); if (n?.hidden) abrirParte(n.dataset.painel); c.focus(); return; }
  const { id: era, ...resto } = f, id = era ?? novoId(), pago = x.recebido ? x.recebido.checked : false;
  const novo = { ...resto, data: x.data.value, inicio: x.inicio.value, valor, recebidoEm: pago ? f.recebidoEm ?? D.hoje() : null };
  delete novo.upd;
  $('#dlgForm').close();
  if (era && ['data', 'inicio', 'horas', 'localId', 'valor', 'recebidoEm'].every((k) => (novo[k] || null) === (estado.plantao(era)?.[k] || null))) return;
  if (ui.aba === 'agenda') ui.mes = novo.data.slice(0, 7);
  mudar([{ tipo: 'plantoes', id, novo }], era ? 'editar plantão' : 'novo plantão', 'Salvo');
}
function salvarValor(campo) {
  const p = estado.plantao(campo.closest('.plantao').dataset.id), v = lerReais(campo.value);
  if (!p) return;
  if (Number.isNaN(v)) { campo.value = paraCampo(p.valor); avisar('Escreva o valor como 1.200 ou 1.200,50.'); return; }
  campo.value = paraCampo(v);
  if (v !== (p.valor ?? null)) mudar([{ tipo: 'plantoes', id: p.id, novo: { ...p, valor: v } }], 'mudar valor', 'Valor salvo');
}

// ---------- Colar lista ----------
let colados = [];
function formColar(texto = '') {
  colados = [];
  $('#dlgForm').close();
  abrir('#dlgColar', `${cab('tituloColar', 'Colar lista')}<div class="corpo"><textarea id="textoColar" rows="5" aria-label="Lista de plantões, um por linha" placeholder="03/02 - 7-13h - UPA Zona Norte Maringá&#10;10/02 - 19-7h - Santa Casa Maringá - R$ 1.200">${esc(texto)}</textarea><div id="lidos"></div></div><footer class="pe"><button class="bt forte" data-acao="salvarcolados" disabled>Adicionar</button></footer>`);
  if (texto) lerColados(); else $('#textoColar').focus();
}
let ignoradas = [];
function lerColados() {
  const r = lerLista($('#textoColar').value, locais(), { usos: usos() }), ja = estado.plantoes();
  colados = r.itens.map((i) => { const repetido = ja.some((p) => p.data === i.data && p.inicio === i.inicio && p.localId === i.local?.id); return { ...i, repetido, usar: !repetido }; });
  ignoradas = r.ignoradas; mostrarColados();
}
function mostrarColados() {
  $('#lidos').innerHTML = `${colados.map((i, n) => `<div class="colado"><input type="checkbox" data-n="${n}" class="usar" ${i.usar ? 'checked' : ''} aria-label="Adicionar o plantão de ${D.dataCurta(i.data)}"><div>
      <b>${D.diaCurto(i.data)}</b>, ${horario(i)}${i.valor ? `, ${reais(i.valor)}` : ''}${i.repetido ? ' <i class="sub">já está na agenda</i>' : ''}
      <button type="button" class="elo ${i.usar && !i.local ? 'erro' : ''}" data-acao="localcolado" data-n="${n}">${i.local ? esc([nomeLimpo(i.local), cidadeSeFalta(i.local)].filter(Boolean).join(', ')) : `Escolher local${i.lugar ? ` para “${esc(i.lugar)}”` : ''}`}</button></div></div>`).join('')}
    ${ignoradas.length ? `<p class="nota">Sem data: ${ignoradas.map((l) => `“${esc(l)}”`).join(', ')}</p>` : ''}`;
  const u = colados.filter((i) => i.usar), b = $('[data-acao=salvarcolados]');
  b.disabled = !u.length || u.some((i) => !i.local); b.textContent = u.length ? `Adicionar ${plural(u.length, 'plantão', 'plantões')}` : 'Adicionar';
}
function salvarColados() {
  const u = colados.filter((i) => i.usar && i.local);
  ui.aba = 'agenda'; ui.mes = u[0].data.slice(0, 7); $('#dlgColar').close();
  mudar(u.map((i) => ({ tipo: 'plantoes', id: novoId(), novo: { data: i.data, inicio: i.inicio, horas: i.horas, localId: i.local.id, localNome: nomeLimpo(i.local), valor: i.valor, recebidoEm: null, previsto: null, obs: '' } })), 'adicionar lista', plural(u.length, 'plantão adicionado', 'plantões adicionados'));
}

// ---------- Ações ----------
function mostrarMes(am) {
  if (am === ui.mes) return;
  const lado = am > ui.mes ? 'vem-dir' : 'vem-esq';
  ui.mes = am; desenhar(); $('.cal')?.classList.add(lado);
}
const irMes = (n) => mostrarMes(n ? D.somaMes(ui.mes, n) : mesAtual());
const acoes = {
  aba: (b) => { ui.aba = b.dataset.aba; ui.quantos = 40; ui.tudo = false; desenhar(); scrollTo(0, 0); if (ui.aba === 'locais') localizar(); },
  desfazer: () => { const r = estado.desfazer(); if (r) avisar('Desfeito', 'refazer'); },
  refazer: () => { const r = estado.refazer(); if (r) avisar('Refeito', 'desfazer'); },
  mes: (b) => irMes(Number(b.dataset.n)),
  vermes: (b) => { ui.aba = 'agenda'; ui.mes = b.dataset.am; desenhar(); scrollTo(0, 0); },
  grupo: (b) => { ui.grupo = b.dataset.g; ui.tudo = false; desenhar(); $(`[data-g=${ui.grupo}]`).focus({ preventScroll: true }); },
  vertudo: () => { ui.tudo = true; desenhar(); },
  dia: (b) => {
    const s = b.dataset.dia, outro = !s.startsWith(ui.mes);
    if (outro) mostrarMes(s.slice(0, 7));                     // dia de outro mês: vai para lá
    if (!outro || estado.plantoes().some((p) => p.data === s)) abrirDia(s);
  },
  usarvalor: (b, p) => mudar([{ tipo: 'plantoes', id: p.id, novo: { ...p, valor: Number(b.dataset.v) } }], 'mudar valor', 'Valor salvo'),
  usarnoform: (b) => { manda = 'valor'; $('#formPlantao').valor.value = paraCampo(Number(b.dataset.v)); pintarForm(); },
  passo: (b) => darPasso(b),
  abrir: (b, p) => formPlantao(p),
  abrirdodia: (b) => { $('#dlgDia').close(); formPlantao(estado.plantao(b.dataset.plantao)); },
  novo: (b) => { $('#dlgDia').close(); formPlantao(null, b.dataset.dia); },
  excluir: () => { const { id } = f; $('#dlgForm').close(); mudar([{ tipo: 'plantoes', id, novo: null }], 'excluir plantão', 'Plantão excluído'); },
  receber: (b, p) => mudar([{ tipo: 'plantoes', id: p.id, novo: { ...p, recebidoEm: p.recebidoEm ? null : D.hoje() } }], 'marcar recebimento', p.recebidoEm ? 'Voltou para a receber' : 'Marcado como recebido'),
  parte: (b) => abrirParte(b.dataset.parte),
  fechar: (b) => b.closest('dialog').close(),
  lugar: (b) => porLocalNoForm(localDe({ localId: b.dataset.local })),
  escolherlocal: () => escolherLocal(porLocalNoForm),
  localcolado: (b) => { const i = colados[b.dataset.n]; escolherLocal((l) => { const antes = i.lugar; for (const x of colados) if (x === i || (antes && x.lugar === antes)) x.local = l; mostrarColados(); }, i.local ? '' : i.lugar); },
  escolhido: (b) => { const l = localDe({ localId: b.dataset.local }); $('#dlgEscolher').close(); aoEscolher?.(l); },
  local: (b) => formLocal(localDe({ localId: b.dataset.local })),
  novolocal: () => formLocal(),
  maislocais: () => { if ($('#dlgEscolher').open) { quantosEscolher += 80; listarEscolher(); return; } ui.quantos += 80; listarLocais(); },
  excluirlocal: () => { $('#dlgLocal').close(); mudar([{ tipo: 'locais', id: fLocal.id, novo: null }], 'excluir local', 'Local excluído'); },
  colar: () => formColar(),
  salvarcolados: salvarColados,
};
document.addEventListener('click', (e) => {
  if (engolir) { engolir = false; return; }
  const b = e.target.closest('[data-acao]');
  if (b) { const id = b.closest('.plantao')?.dataset.id; acoes[b.dataset.acao]?.(b, id && estado.plantao(id)); } else if (e.target.matches('#dlgDia, #dlgLocal')) e.target.close();
});
document.addEventListener('input', (e) => {
  const x = e.target;
  if (x.id === 'buscaLocal') { ui.busca = x.value; ui.quantos = 40; listarLocais(); } else if (x.id === 'buscaEscolher') listarEscolher();
  else if (x.id === 'textoColar') lerColados();
  else if (x.matches('.usar')) { colados[x.dataset.n].usar = x.checked; mostrarColados(); }
  else if (x.closest('#formPlantao')) {
    $('#erroForm').textContent = '';
    if (x.name === 'horas') { mexeuHora = true; f.horas = lerHoras(x.value); sugerirValor(); }
    if (x.name === 'inicio') mexeuHora = true;
    if (x.name === 'valor' || x.name === 'hora') { manda = x.name; delete x.form.valor.dataset.auto; }
    pintarForm();
  }
});
document.addEventListener('click', (e) => { if (e.target.matches('.passo [type=time]')) { try { e.target.showPicker(); } catch { /* o navegador abre sozinho */ } } });
document.addEventListener('focusin', (e) => { if (e.target.matches('[data-valor], [name=valor], [name=hora], [name=horas]')) e.target.select(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('[data-valor]')) e.target.blur(); });
document.addEventListener('change', (e) => { if (e.target.matches('[data-valor]')) salvarValor(e.target); });
document.addEventListener('submit', (e) => {
  e.preventDefault(); const x = e.target;
  if (x.id === 'formPlantao') salvarPlantao(x);
  if (x.id === 'formLocal') {
    const v = (n) => x[n]?.value.trim() ?? '', id = fLocal?.id ?? `meu-${novoId()}`, meu = !fLocal || fLocal.tipo === 'meu';
    const novo = meu ? { tipo: 'meu', nome: v('nome'), cidade: v('cidade'), uf: v('uf').toUpperCase(), end: v('end'), apelido: v('apelido'), destino: v('destino') } : (v('apelido') || v('destino') ? { apelido: v('apelido'), destino: v('destino') } : null);
    const criado = !fLocal; $('#dlgLocal').close();
    if (novo || fLocal?.editado) mudar([{ tipo: 'locais', id, novo }], criado ? 'novo local' : 'ajustar local', 'Local salvo');
    if (criado && $('#dlgEscolher').open) { $('#dlgEscolher').close(); aoEscolher?.(localDe({ localId: id })); }
  }
});
// Arrastar o calendário para o lado (dedo ou mouse) troca o mês; segurar o − ou o + repete.
let arrasto = null, repetir = 0;
addEventListener('pointerdown', (e) => {
  engolir = false;
  if (e.button) return;
  const cal = e.target.closest('#calendario') && $('.cal'), b = e.target.closest('[data-acao=passo]');
  if (cal) arrasto = { x: e.clientX, y: e.clientY, cal, vai: false };
  if (b) repetir = setTimeout(function vai() { engolir = true; darPasso(b); repetir = setTimeout(vai, 110); }, 450);
});
addEventListener('pointermove', (e) => {
  if (!arrasto) return;
  const x = e.clientX - arrasto.x, y = e.clientY - arrasto.y;
  if (!arrasto.vai) { if (Math.abs(y) > 12 && Math.abs(y) > Math.abs(x)) arrasto = null; if (!arrasto || Math.abs(x) < 10) return; arrasto.vai = true; }
  arrasto.cal.style.transform = `translateX(${x}px)`; arrasto.cal.style.opacity = Math.max(.35, 1 - Math.abs(x) / 400);
});
for (const tipo of ['pointerup', 'pointercancel']) addEventListener(tipo, (e) => {
  clearTimeout(repetir);
  const a = arrasto; arrasto = null;
  if (!a?.vai) return;
  const x = e.clientX - a.x; engolir = true;
  if (tipo === 'pointerup' && Math.abs(x) > 50) irMes(x < 0 ? 1 : -1); else a.cal.style.transform = a.cal.style.opacity = '';
});

estado.ouvir((origem) => { memoLocais = memoCores = null; redesenhar(); if (origem === 'local') sinc.agendar(); });
addEventListener('storage', (e) => { if (e.key === 'plantoes.v1' && e.newValue) { try { estado.receber(JSON.parse(e.newValue), 'remoto'); } catch { /* ignora */ } } });
document.addEventListener('visibilitychange', () => { if (document.hidden) sinc.apressar(); else { redesenhar(); sinc.sincronizar(); if (ui.pos) localizar(); } });
setInterval(() => { if (!document.hidden) sinc.sincronizar(); }, 60000);
addEventListener('online', () => sinc.sincronizar());
addEventListener('offline', mostrarRede);
addEventListener('resize', caber);

function abrirPorLink() {
  const m = /^#colar=(.+)/.exec(location.hash); if (!m) return;
  history.replaceState(null, '', location.pathname);
  try { formColar(decodeURIComponent(m[1])); } catch { /* link quebrado */ }
}
addEventListener('hashchange', abrirPorLink);

try { base = (await (await fetch('dados/locais.json')).json()).locais; } catch { avisar('A lista de locais não carregou. Recarregue com internet.'); }
desenhar();
abrirPorLink();
localizar();
sinc.sincronizar();
document.fonts?.ready.then(caber);
navigator.storage?.persist?.();
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  // Quando chega uma versão nova do app, recarrega sozinho (se não houver nada sendo preenchido).
  if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { if (!$('dialog[open]') && !digitando()) location.reload(); }, { once: true });
  navigator.serviceWorker.register('sw.js');
}
