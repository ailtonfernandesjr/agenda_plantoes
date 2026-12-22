import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as D from '../js/datas.js';
import { lerReais, resumo, situacao, horarioPadrao, valorPadrao, valorSugerido, porHora, totalDe } from '../js/dinheiro.js';
import { buscarLocais, rotas, nomeLimpo, etiqueta, viagem, PARTIDA } from '../js/locais.js';
import { lerLista } from '../js/colar.js';
import { criarEstado, juntar, normalizar } from '../js/estado.js';
import { criarSincronia } from '../js/sincronia.js';

const { locais } = JSON.parse(fs.readFileSync(new URL('../dados/locais.json', import.meta.url)));
const armazem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const P = (x) => ({ data: '2026-12-24', inicio: '07:00', horas: 6, localId: 'a', localNome: 'A', valor: 100000, recebidoEm: null, ...x });

test('feriados nacionais e datas móveis', () => {
  assert.equal(D.pascoa(2026), '2026-04-05');
  assert.equal(D.pascoa(2027), '2027-03-28');
  assert.equal(D.feriadoEm('2027-03-26').nome, 'Sexta-feira Santa');
  assert.equal(D.feriadoEm('2027-02-09').nacional, false);
  assert.equal(D.feriadoEm('2027-05-27').nome, 'Corpus Christi');
  assert.equal(D.feriadoEm('2026-11-20').nome, 'Consciência Negra');
  assert.equal(D.feriadoEm('2023-11-20'), undefined);
  assert.equal(Object.values(D.feriados(2027)).filter((f) => f.nacional).length, 10);
});

test('grade do mês e horários que viram o dia', () => {
  const g = D.gradeDoMes('2026-12');
  assert.equal(g[0], '2026-11-29'); assert.equal(g.length, 35);
  assert.equal(D.dataLonga('2026-12-24'), 'quinta-feira, 24 de dezembro de 2026');
  const n = P({ inicio: '19:00', horas: 12 });
  assert.equal(D.faixa(n), '19h às 7h'); assert.equal(D.faixaMini(n), '19–7h'); assert.equal(D.faixaMini(P({ inicio: '07:30' })), '7h30–13h30'); assert.equal(D.iso(D.fim(n)), '2026-12-25');
  assert.ok(D.conflita(n, P({ data: '2026-12-25', inicio: '06:00' })));
  assert.ok(!D.conflita(n, P({ data: '2026-12-25' })));
});

test('valores em reais', () => {
  for (const [t, c] of [['1.200,50', 120050], ['1200', 120000], ['1.200', 120000], ['R$ 1200.5', 120050], ['', null]]) assert.equal(lerReais(t), c);
  assert.ok(Number.isNaN(lerReais('abc')));
});

test('lista no formato de mensagem', () => {
  const texto = `03/11- Manhã 7-13hrs - UPA SARANDI
04/11 - 19-7hrs - UPA SARANDI
05/02 - 19h- 7h - Califórnia
06/02 - diurno - HOSP CRISTO REI MANDAGUARI`;
  const { itens, ignoradas } = lerLista(texto, locais, { base: '2026-11-01' });
  assert.deepEqual(ignoradas, []);
  assert.deepEqual(itens.map((i) => [i.data, i.inicio, i.horas, `${i.local?.nome} | ${i.local?.cidade}`]), [
    ['2026-11-03', '07:00', 6, 'UPA Sarandi 24h (Gustavo Farias) | Sarandi'],
    ['2026-11-04', '19:00', 12, 'UPA Sarandi 24h (Gustavo Farias) | Sarandi'],
    ['2027-02-05', '19:00', 12, 'Centro de Saúde Municipal | Califórnia'],
    ['2027-02-06', '07:00', 12, 'Hospital Cristo Rei | Mandaguari'],
  ]);
});

test('outros jeitos de escrever', () => {
  const um = (t) => lerLista(t, locais, { base: '2026-12-22' }).itens[0];
  const x = um('sábado 02/01/27 das 07:00 às 19:00 Santa Casa Maringá R$ 1.450,00');
  assert.deepEqual([x.data, x.inicio, x.horas, x.valor, x.local.nome], ['2027-01-02', '07:00', 12, 145000, 'Santa Casa de Maringá']);
  assert.deepEqual([um('05/01 manhã UPA zona norte').horas, um('05/01 manhã UPA zona norte').local.nome], [6, 'UPA Zona Norte']);
  assert.equal(um('05/01 24h Metropolitano Sarandi').horas, 24);
  assert.equal(um('05/01 noturno UPA 24h Sarandi').inicio, '19:00');
  assert.equal(um('05/01 7h30-13h Lugar Inexistente Xyz').local, undefined);
  assert.equal(um('05/01 7h30-13h Lugar').horas, 5.5);
  assert.equal(lerLista('31/02 manhã UPA', locais).ignoradas.length, 1);
});

test('busca de locais', () => {
  const b = (q) => { const l = buscarLocais(locais, q)[0]; return l && `${l.nome} | ${l.cidade}`; };
  assert.equal(b('HU Maringá'), 'Hospital Universitário de Maringá (HUM) | Maringá');
  assert.equal(b('cristo rei astorga'), 'Hospital Regional Cristo Rei | Astorga');
  assert.equal(b('honpar'), 'HONPAR – Hospital Norte Paranaense | Arapongas');
  assert.equal(b('upa campo mourao'), 'UPA Campo Mourão | Campo Mourão');
  assert.equal(new Set(locais.map((l) => l.id)).size, locais.length);
});

test('nomes curtos para o calendário', () => {
  const e = (q) => { const l = buscarLocais(locais, q)[0]; return `${nomeLimpo(l)} | ${etiqueta(l)}`; };
  assert.equal(e('upa sarandi'), 'UPA Sarandi | Sarandi');
  assert.equal(e('california'), 'Centro de Saúde Municipal | Califórnia');
  assert.equal(e('cristo rei mandaguari'), 'Hospital Cristo Rei | Mandaguari');
  assert.equal(e('hu maringa'), 'Hospital Universitário de Maringá | HUM');
  assert.equal(e('santa casa maringa'), 'Santa Casa de Maringá | Santa Casa');
  assert.equal(e('upa zona norte maringa'), 'UPA Zona Norte | UPA Norte');
  assert.equal(e('santa rita maringa'), 'Hospital Santa Rita | Santa Rita');
  assert.equal(etiqueta({ nome: 'X', apelido: 'Meu', cidade: 'Y', tipo: 'pa' }), 'Meu');
  assert.ok(locais.every((l) => etiqueta(l) && nomeLimpo(l)));
});

test('rotas', () => {
  const upa = locais.find((l) => l.nome.startsWith('UPA Sarandi'));
  assert.match(decodeURIComponent(rotas(upa).google), /destination=UPA Sarandi 24h, Rua José Munhoz, 286, Sarandi - PR&/);
  assert.match(decodeURIComponent(rotas(upa).waze), /q=Rua José Munhoz, 286, Sarandi - PR&/);
  assert.match(decodeURIComponent(rotas({ ...upa, destino: '-23.44728, -51.87510' }).waze), /ll=-23.44728,-51.87510&/);
});

test('desfazer, refazer e excluir', () => {
  const s = armazem(), e = criarEstado(s);
  e.aplicar([{ tipo: 'plantoes', id: 'x', novo: P() }], 'criar');
  e.aplicar([{ tipo: 'plantoes', id: 'x', novo: P({ recebidoEm: '2026-12-30' }) }], 'receber');
  e.aplicar([{ tipo: 'plantoes', id: 'x', novo: null }], 'excluir');
  assert.equal(e.plantoes().length, 0);
  assert.equal(e.desfazer(), 'excluir'); assert.equal(e.plantao('x').recebidoEm, '2026-12-30');
  e.desfazer(); assert.equal(e.plantao('x').recebidoEm, null);
  e.desfazer(); assert.equal(e.plantoes().length, 0); assert.equal(e.desfazer(), null);
  e.refazer(); e.refazer(); assert.equal(e.plantao('x').recebidoEm, '2026-12-30');
  assert.equal(criarEstado(s).plantao('x').recebidoEm, '2026-12-30');
});

test('resumo financeiro e situação', () => {
  const agora = new Date(2026, 11, 26, 12);
  const l = [P({ recebidoEm: '2026-12-25' }), P({ valor: 50000 }), P({ data: '2026-12-28', valor: null })];
  assert.deepEqual(resumo(l, agora), { total: 150000, recebido: 100000, pendente: 50000, futuro: 0, horas: 18, qtd: 3, semValor: 1 });
  assert.deepEqual([...l, P({ previsto: '2026-12-25' })].map((p) => situacao(p, '2026-12-26', agora)), ['recebido', 'pendente', 'futuro', 'atrasado']);
});

test('juntar versões: vale a mais recente, exclusão inclusive', () => {
  const a = normalizar({ plantoes: { x: { ...P(), upd: 1 }, y: { ...P(), upd: 5 } } });
  const b = normalizar({ plantoes: { x: { ...P(), upd: 2, del: true }, z: { ...P(), upd: 1 } } });
  const j = juntar(a, b);
  assert.deepEqual(j, juntar(b, a)); assert.ok(j.plantoes.x.del); assert.deepEqual(Object.keys(j.plantoes).sort(), ['x', 'y', 'z']);
});

function nuvemFalsa() {
  const n = { doc: null, versao: 0, conflitos: 0, gravacoes: 0, fora: false };
  n.fetch = async (url, op = {}) => {
    if (n.fora) throw new TypeError('Failed to fetch');
    const resp = (status, corpo) => ({ ok: status < 300, status, json: async () => corpo }), erro = (s, message, status) => resp(s, { error: { message, status } });
    if (!url.endsWith(':commit')) return n.doc ? resp(200, { fields: n.doc, updateTime: `v${n.versao}` }) : erro(404, 'Document not found.', 'NOT_FOUND');
    const [w] = JSON.parse(op.body).writes, certo = n.doc ? w.currentDocument.updateTime === `v${n.versao}` : w.currentDocument.exists === false;
    if (n.conflitos-- > 0 || !certo) return erro(400, 'precondition', 'FAILED_PRECONDITION');
    n.doc = w.update.fields; n.versao++; n.gravacoes++; return resp(200, {});
  };
  return n;
}
const aparelho = (n) => { const e = criarEstado(armazem()); return { e, s: criarSincronia(e, () => {}, 'p', n.fetch) }; };

test('dois aparelhos ficam iguais', async () => {
  const n = nuvemFalsa(), pc = aparelho(n), fone = aparelho(n);
  pc.e.aplicar([{ tipo: 'plantoes', id: 'x', novo: P({ obs: 'Plantão à noite' }) }], '');
  fone.e.aplicar([{ tipo: 'plantoes', id: 'y', novo: P() }], '');
  await pc.s.sincronizar(); n.conflitos = 1; await fone.s.sincronizar();
  assert.equal(fone.e.plantoes().length, 2); assert.equal(fone.e.plantao('x').obs, 'Plantão à noite');
  await pc.s.sincronizar(); assert.equal(pc.e.plantoes().length, 2);
  pc.e.aplicar([{ tipo: 'plantoes', id: 'y', novo: null }], ''); await pc.s.sincronizar(); await fone.s.sincronizar();
  assert.equal(fone.e.plantoes().length, 1);
  const g = n.gravacoes; await fone.s.sincronizar(); assert.equal(n.gravacoes, g);
  n.doc = null; await fone.s.sincronizar(); assert.match(n.doc.dados.stringValue, /"x"/);   // a nuvem sumiu: o aparelho refaz
});
test('sem internet guarda no aparelho e envia depois', async () => {
  const n = nuvemFalsa(), a = aparelho(n);
  n.fora = true; a.e.aplicar([{ tipo: 'plantoes', id: 'x', novo: P() }], ''); await a.s.sincronizar();
  assert.equal(a.s.st.fase, 'erro'); assert.equal(a.e.plantoes().length, 1);
  n.fora = false; await a.s.sincronizar(); assert.equal(a.s.st.fase, 'ok'); assert.match(n.doc.dados.stringValue, /"x"/);
});
test('sem projeto configurado, funciona só no aparelho', async () => {
  const c = criarSincronia(criarEstado(armazem()), () => {}, '', () => { throw new Error('não deveria chamar'); });
  await c.sincronizar(); c.agendar(); c.apressar(); assert.equal(c.st.fase, 'desligado');
});

test('estimativa de viagem', () => {
  const de = (q, p = PARTIDA) => viagem(p, buscarLocais(locais, q)[0]);
  const perto = (v, min, km) => assert.ok(Math.abs(v.min - min) <= 10 && Math.abs(v.km - km) <= 10, JSON.stringify(v));
  perto(de('santa casa londrina'), 89, 98); perto(de('upa paranavai'), 74, 76); perto(de('upa campo mourao'), 91, 95); perto(de('norospar umuarama'), 148, 169);
  assert.ok(de('upa sarandi').min < 25 && de('santa rita maringa').min < 12);
  assert.ok(de('santa casa londrina', { lat: -23.31, lon: -51.16 }).min < 5);
  assert.ok(viagem(PARTIDA, { destino: '-23.31, -51.16' }).km > 90); assert.deepEqual(viagem(PARTIDA, {}), {});
  assert.ok(locais.every((l) => l.lat && l.lon && viagem(PARTIDA, l).min <= 240));
});

test('horário e valor de costume do local', () => {
  const p = (inicio, horas, valor, localId = 'a') => ({ inicio, horas, valor, localId });
  const l = [p('07:00', 12, 140000), p('07:00', 12, 140000), p('19:00', 12, 160000), p('07:00', 6, null), p('13:00', 6, 70000, 'b')];
  assert.deepEqual(horarioPadrao(l, 'a'), { inicio: '07:00', horas: 12 }); assert.equal(horarioPadrao(l, 'x'), null);
  assert.equal(valorPadrao(l, 'a', 12), 140000); assert.equal(valorPadrao(l, 'a', 6), null); assert.equal(valorPadrao(l, 'b', 6), 70000);
  assert.equal(valorPadrao([p('07:00', 12, 1), p('07:00', 12, 2)], 'a', 12), 2, 'no empate vale o mais recente');
});

test('valor por hora e total se calculam um pelo outro', () => {
  assert.equal(totalDe(12000, 12), 144000); assert.equal(porHora(140000, 12), 11667); assert.equal(totalDe(11667, 12), 140004); assert.equal(totalDe(10050, 7.5), 75375);
  assert.equal(totalDe(null, 12), null); assert.equal(totalDe(NaN, 12), null); assert.equal(porHora(null, 12), null); assert.equal(porHora(NaN, 12), null);
  assert.equal(lerReais('116,'), 11600);
  const l = [{ inicio: '07:00', horas: 12, valor: 140000, localId: 'a' }, { inicio: '07:00', horas: 6, valor: null, localId: 'b' }];
  assert.equal(valorSugerido(l, 'a', 12), 140000); assert.equal(valorSugerido(l, 'a', 6), 70000); assert.equal(valorSugerido(l, 'b', 12), null); assert.equal(valorSugerido(l, 'x', 12), null);
});
