// Transforma uma lista escrita à mão (como as do WhatsApp) em plantões.
import { dataValida, iso, hoje, deIso } from './datas.js';
import { buscarLocais } from './locais.js';
import { lerReais } from './dinheiro.js';

const H = String.raw`(\d{1,2})(?:(?::|h)(\d{2}))?\s*(?:horas?|hrs?|hs?)?`;
const INTERVALO = new RegExp(String.raw`(?<![\d/])${H}\s*(?:-|–|—|às|as|até|ate|a)\s*${H}(?![\d/])`, 'i');
const TURNOS = [
  [/(?<!\p{L})(?:diurno|dia todo)(?!\p{L})/iu, '07:00', 12],
  [/(?<!\p{L})(?:noturno|noite)(?!\p{L})/iu, '19:00', 12],
  [/(?<!\p{L})cinderela(?!\p{L})/iu, '19:00', 6],
  [/(?<!\p{L})manh[ãa](?!\p{L})/iu, '07:00', 6],
  [/(?<!\p{L})tarde(?!\p{L})/iu, '13:00', 6],
  [/\b24\s*(?:horas?|hrs?|hs?)\b/i, '07:00', 24],
];
const PALAVRAS_TURNO = /(?<![\p{L}])(?:plant[ãa]o|diurno|noturno|manh[ãa]|tarde|noite|cinderela|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado|domingo|seg|ter|qua|qui|sex|s[áa]b|dom)(?:-feira)?(?![\p{L}])/giu;
const hm = (h, m) => `${String(h % 24).padStart(2, '0')}:${m || '00'}`;

/** Sem ano na lista: assume a data mais próxima, aceitando até 4 meses para trás. */
function completarAno(d, m, base) {
  const b = deIso(base), limite = new Date(b.getFullYear(), b.getMonth() - 4, b.getDate());
  for (const a of [b.getFullYear() - 1, b.getFullYear(), b.getFullYear() + 1]) {
    if (dataValida(a, m, d) && new Date(a, m - 1, d) >= limite) return a;
  }
  return null;
}

export function lerLista(texto, locais, { base = hoje(), usos = {} } = {}) {
  const itens = [], ignoradas = [];
  for (const linha of texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const md = /(\d{1,2})[/.](\d{1,2})(?:[/.](\d{4}|\d{2}))?/.exec(linha);
    const d = md && Number(md[1]), m = md && Number(md[2]);
    const a = md && (md[3] ? Number(md[3].length === 2 ? `20${md[3]}` : md[3]) : completarAno(d, m, base));
    if (!md || !a || !dataValida(a, m, d)) { ignoradas.push(linha); continue; }
    let resto = `${linha.slice(0, md.index)} ${linha.slice(md.index + md[0].length)}`;

    let valor = null;
    resto = resto.replace(/R\$\s*(\d[\d.]*(?:,\d{1,2})?)/i, (_, v) => { const c = lerReais(v); valor = Number.isNaN(c) ? null : c; return ' '; });

    let inicio, horas, supos = false;
    const mi = INTERVALO.exec(resto);
    if (mi && mi[1] <= 24 && mi[3] <= 24) {
      inicio = hm(Number(mi[1]), mi[2]);
      horas = ((Number(mi[3]) * 60 + Number(mi[4] || 0)) - (Number(mi[1]) * 60 + Number(mi[2] || 0)) + 2880) % 1440 / 60 || 24;
      resto = resto.replace(mi[0], ' ');
    } else {
      supos = true;
      const t = TURNOS.find(([re]) => re.test(resto));
      if (t) { [, inicio, horas] = t; resto = resto.replace(t[0], ' '); } else {
        const mh = /\b(\d{1,2})\s*(?:horas?|hrs?|hs?)\b/i.exec(resto);
        inicio = '07:00'; horas = mh && mh[1] > 0 && mh[1] <= 24 ? Number(mh[1]) : 12;
        if (mh) resto = resto.replace(mh[0], ' ');
      }
    }
    const lugar = resto.replace(PALAVRAS_TURNO, ' ').replace(/[()[\]*•]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–—,:;.]+|[\s\-–—,:;.]+$/g, '').replace(/(?:\s*[-–—]\s*){2,}/g, ' ');
    const local = lugar ? buscarLocais(locais, lugar, { usos })[0] : undefined;
    itens.push({ linha, data: iso(new Date(a, m - 1, d)), inicio, horas, supos, valor, lugar, local });
  }
  return { itens, ignoradas };
}
