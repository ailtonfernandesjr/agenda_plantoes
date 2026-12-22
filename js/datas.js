// Datas em texto "AAAA-MM-DD", sempre no horário local (sem conversão de fuso).
export const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
export const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const dd = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${dd(d.getMonth() + 1)}-${dd(d.getDate())}`;
export const deIso = (s) => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };
export const somaDias = (s, n) => { const d = deIso(s); d.setDate(d.getDate() + n); return iso(d); };
export const hoje = () => iso(new Date());
export const dataCurta = (s) => { const d = deIso(s); return `${dd(d.getDate())}/${dd(d.getMonth() + 1)}`; };
export const diaCurto = (s) => { const d = deIso(s); return `${DIAS_CURTOS[d.getDay()]}, ${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`; };
export const diaTitulo = (s) => { const d = deIso(s); return `${DIAS[d.getDay()].replace('-feira', '')}, ${d.getDate()} de ${MESES[d.getMonth()]}`; };
/** "hoje", "amanhã", "em 3 dias" */
export const falta = (s) => { const n = Math.round((deIso(s) - deIso(hoje())) / 864e5); return n <= 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`; };
export const dataLonga = (s) => { const d = deIso(s); return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`; };
export const nomeMes = (am) => { const [a, m] = am.split('-').map(Number); return `${MESES[m - 1]} de ${a}`; };
export const somaMes = (am, n) => { const [a, m] = am.split('-').map(Number); return iso(new Date(a, m - 1 + n, 1)).slice(0, 7); };

export function dataValida(a, m, d) {
  const x = new Date(a, m - 1, d);
  return x.getFullYear() === a && x.getMonth() === m - 1 && x.getDate() === d;
}

/** As semanas (domingo a sábado) que cobrem o mês "AAAA-MM". */
export function gradeDoMes(am) {
  const [a, m] = am.split('-').map(Number);
  const primeiro = new Date(a, m - 1, 1);
  const total = Math.ceil((primeiro.getDay() + new Date(a, m, 0).getDate()) / 7) * 7;
  const inicio = somaDias(iso(primeiro), -primeiro.getDay());
  return Array.from({ length: total }, (_, i) => somaDias(inicio, i));
}

/** Domingo de Páscoa (algoritmo de Meeus/Butcher). */
export function pascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return iso(new Date(ano, Math.floor(n / 31) - 1, (n % 31) + 1));
}

const cache = new Map();
/** Feriados nacionais e pontos facultativos do ano: { data: { nome, nacional } }. */
export function feriados(ano) {
  if (cache.has(ano)) return cache.get(ano);
  const p = pascoa(ano), f = {};
  const por = (data, nome, nacional = true, curto = nome) => { f[data] = f[data] ? { nome: `${f[data].nome} / ${nome}`, nacional: f[data].nacional || nacional, curto: f[data].curto } : { nome, nacional, curto }; };
  por(`${ano}-01-01`, 'Ano Novo');
  por(somaDias(p, -48), 'Carnaval', false);
  por(somaDias(p, -47), 'Carnaval', false);
  por(somaDias(p, -46), 'Quarta-feira de Cinzas', false, 'Cinzas');
  por(somaDias(p, -2), 'Sexta-feira Santa', true, 'Sexta Santa');
  por(`${ano}-04-21`, 'Tiradentes');
  por(`${ano}-05-01`, 'Dia do Trabalho', true, 'Trabalho');
  por(somaDias(p, 60), 'Corpus Christi', false, 'Corpus');
  por(`${ano}-09-07`, 'Independência do Brasil', true, 'Independência');
  por(`${ano}-10-12`, 'Nossa Senhora Aparecida', true, 'Aparecida');
  por(`${ano}-11-02`, 'Finados');
  por(`${ano}-11-15`, 'Proclamação da República', true, 'República');
  if (ano >= 2024) por(`${ano}-11-20`, 'Consciência Negra', true, 'Consciência'); // Lei 14.759/2023
  por(`${ano}-12-25`, 'Natal');
  cache.set(ano, f);
  return f;
}
export const feriadoEm = (s) => feriados(Number(s.slice(0, 4)))[s];

// ---- Horários de um plantão { data, inicio: "HH:MM", horas } ----
export const comeco = (p) => { const d = deIso(p.data), [h, m] = p.inicio.split(':').map(Number); d.setHours(h, m); return d; };
export const fim = (p) => { const d = comeco(p); d.setMinutes(d.getMinutes() + Math.round(p.horas * 60)); return d; };
export const horaDe = (d) => `${dd(d.getHours())}:${dd(d.getMinutes())}`;
export const horaBreve = (h) => h.endsWith(':00') ? `${Number(h.slice(0, 2))}h` : `${Number(h.slice(0, 2))}h${h.slice(3)}`;
/** "7h às 13h" */
export const faixa = (p) => `${horaBreve(p.inicio)} às ${horaBreve(horaDe(fim(p)))}`;
/** "7–13h", para o calendário */
export const faixaMini = (p) => { const a = horaBreve(p.inicio), b = horaBreve(horaDe(fim(p))); return `${a.replace(/h$/, '')}–${b}`; };
export const conflita = (a, b) => comeco(a) < fim(b) && comeco(b) < fim(a);
