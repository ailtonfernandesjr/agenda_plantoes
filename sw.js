// Permite abrir o app sem internet: busca a versão nova e, se demorar ou falhar, usa a guardada.
const CACHE = 'plantoes-v7';
const ARQUIVOS = ['./', 'css/estilo.css', 'js/app.js', 'js/datas.js', 'js/dinheiro.js', 'js/estado.js', 'js/locais.js', 'js/colar.js', 'js/sincronia.js', 'js/config.js', 'dados/locais.json', 'fontes/sofia.woff2', 'fontes/sofia-condensada.woff2', 'manifest.webmanifest', 'icones/icone.svg', 'icones/icone-180.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS.map((a) => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('plantoes-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const guardado = await cache.match(e.request, { ignoreSearch: true });
    // O GitHub Pages deixa o navegador reaproveitar arquivos por 10 min; aqui sempre confere se há versão nova.
    const rede = fetch(e.request, { cache: 'no-cache' }).then((r) => { if (r.ok) cache.put(e.request, r.clone()); return r; });
    if (!guardado) return rede;
    rede.catch(() => {});
    return Promise.race([rede.catch(() => guardado), new Promise((ok) => setTimeout(ok, 3000, guardado))]);
  })());
});
