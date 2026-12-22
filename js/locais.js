export const TIPOS_LOCAL = { hospital: 'Hospital', pa: 'UPA / Pronto atendimento', ubs: 'UBS / Centro de saúde', dia: 'Hospital-dia / Clínica', samu: 'SAMU', meu: 'Cadastrado por mim' };

export const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const SINONIMOS = { hosp: 'hospital', hosps: 'hospital', sta: 'santa', sto: 'santo', mat: 'maternidade', mun: 'municipal', univ: 'universitario', ps: 'pronto', hu: 'universitario', postinho: 'posto', mga: 'maringa', cm: 'campo mourao' };
const VAZIAS = new Set('de da do das dos e em a o no na h 24h pr sp ms'.split(' '));
export const palavras = (s) => semAcento(s).replace(/[^a-z0-9]+/g, ' ').split(' ').map((w) => SINONIMOS[w] ?? w).join(' ').split(' ').filter((w) => w && !VAZIAS.has(w));

const ORDEM_TIPO = { meu: 0, hospital: 1, pa: 1, ubs: 2, dia: 3, samu: 3 };
const APELIDO_TIPO = { pa: 'pa upa pronto atendimento socorro', samu: 'samu', ubs: 'ubs posto', hospital: 'hospital' };

/** Índice de busca. usos: { localId: quantas vezes já foi usado }. */
export function buscarLocais(locais, texto, { usos = {}, exato = false } = {}) {
  const q = palavras(texto);
  if (!q.length) return [];
  const r = [];
  for (const l of locais) {
    const fortes = l._f ??= palavras(`${l.nome} ${l.apelido ?? ''} ${l.oficial ?? ''}`);
    const cidade = l._c ??= palavras(l.cidade);
    const tipo = l._t ??= palavras(APELIDO_TIPO[l.tipo] ?? '');
    let pontos = 0, faltou = 0;
    for (const w of q) {
      if (fortes.includes(w)) pontos += 3;
      else if (cidade.includes(w)) pontos += 3;
      else if (tipo.includes(w)) pontos += 1.5;
      else if (w.length > 2 && [...fortes, ...cidade].some((x) => x.startsWith(w))) pontos += 2;
      else faltou++;
    }
    if (faltou > (exato ? 0 : q.length > 2 ? 1 : 0)) continue;
    if (cidade.length && cidade.every((w) => q.includes(w))) pontos += 2;   // cidade escrita por inteiro
    r.push([pontos - faltou * 3 + Math.min(usos[l.id] ?? 0, 5) * 0.4 - ORDEM_TIPO[l.tipo] * 0.6 + (l.h24 ? 0.3 : 0) + (/centro|municipal/i.test(l.nome) ? 0.1 : 0) - fortes.length * 0.02 - (l.min ?? 0) / 1000, l]);
  }
  return r.sort((a, b) => b[0] - a[0]).map((x) => x[1]);
}

const COORD = /^\s*(-?\d{1,2}\.\d+)\s*[,; ]\s*(-?\d{1,3}\.\d+)\s*$/;
/** Links de rota. O destino corrigido pelo usuário (endereço ou "lat, long") tem prioridade. */
export function rotas(l) {
  const cidade = [l.cidade, l.uf].filter(Boolean).join(' - ');
  const nome = l.nome.replace(/\s*\(.*?\)/g, '').replace(/ – base .*/, '');
  const temNumero = /\d/.test((l.end ?? '').split(',').pop());
  const completo = l.destino || [nome, l.end?.replace(/, s\/n$/, ''), cidade].filter(Boolean).join(', ');
  const paraWaze = l.destino || (temNumero ? `${l.end}, ${cidade}` : [nome, cidade].filter(Boolean).join(', '));
  const c = COORD.exec(l.destino ?? '');
  const e = encodeURIComponent, alvo = c ? `${c[1]},${c[2]}` : completo;
  return {
    google: `https://www.google.com/maps/dir/?api=1&destination=${e(alvo)}&travelmode=driving`,
    waze: c ? `https://waze.com/ul?ll=${e(alvo)}&navigate=yes` : `https://waze.com/ul?q=${e(paraWaze)}&navigate=yes`,
    apple: `https://maps.apple.com/?daddr=${e(alvo)}&dirflg=d`,
  };
}
// ---- Distância e tempo de carro ----
/** Ponto de partida quando o aparelho não informa onde está. */
export const PARTIDA = { lat: -23.418, lon: -51.936 };
/** Estimativa a partir da linha reta: 25 km/h nos primeiros 6 km (cidade) e 75 km/h no resto. */
export function viagem(de, l) {
  const c = COORD.exec(l.destino ?? ''), lat = c ? Number(c[1]) : l.lat, lon = c ? Number(c[2]) : l.lon;
  if (lat == null || lon == null) return {};
  const r = (g) => g * Math.PI / 180, h = Math.sin(r(lat - de.lat) / 2) ** 2 + Math.cos(r(lat)) * Math.cos(r(de.lat)) * Math.sin(r(lon - de.lon) / 2) ** 2;
  const reta = 12742 * Math.asin(Math.sqrt(h)), km = reta * (1.18 + 0.25 * Math.exp(-reta / 10));
  const m = 3 + Math.min(km, 6) / 25 * 60 + Math.max(km - 6, 0) / 75 * 60;
  return { dist: km, km: Math.max(1, Math.round(km)), min: m < 20 ? Math.round(m) : Math.round(m / 5) * 5 };
}
export const tempo = (min) => min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, '0') : ''}`;

// ---- Nomes para mostrar ----
/** Nome sem complementos: "UPA Sarandi 24h (Gustavo Farias)" -> "UPA Sarandi". */
export const nomeLimpo = (l) => l.apelido || l.nome.replace(/\s*\(.*?\)/g, '').replace(/\s+24\s*(h|horas)\b/gi, '').trim();

// Onde a cidade sozinha não diz qual é o hospital.
const VARIOS = new Set(['Maringá', 'Londrina', 'Presidente Prudente', 'Arapongas', 'Apucarana', 'Umuarama', 'Assis', 'Campo Mourão', 'Paranavaí', 'Cianorte', 'Cambé', 'Rolândia']);
const SIGLA = /^(HONPAR|NOROSPAR|UOPECCAN|HCL|IDF|CEGEN|FUNDHOSPAR|CIASU|HNSG)\b/;
/** Etiqueta do calendário: apelido, sigla, nome resumido ou a cidade. */
export function etiqueta(l) {
  if (l.apelido) return l.apelido;
  if (l.tipo === 'meu') return l.nome.length <= 14 || !l.cidade ? l.nome : l.cidade;
  if (l.tipo === 'samu') return 'SAMU';
  const s = /\((HUM?)\b/.exec(l.nome) ?? SIGLA.exec(l.nome);
  if (s) return s[1];
  if (!VARIOS.has(l.cidade)) return l.cidade;
  const semCidade = nomeLimpo(l).replace(new RegExp(`\\s+(d[aeo]\\s+)?${l.cidade}$`), '');
  if (/^Hospital Municipal/.test(semCidade)) return 'Municipal';
  return semCidade.replace(/^Hospital( e Maternidade| Geral| Regional)?( d[aeo]s?)?\s+/, '').replace(/^(Hospital )?e /, '').replace(/^Unidade de Pronto Atendimento|^Pronto Atendimento/, 'PA').replace(/^UPA Zona/, 'UPA').replace(/^PA 18 Horas/, 'PA') || l.cidade;
}
