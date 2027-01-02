// Service worker: permite instalar o app e abrir sem internet (estante e livros salvos continuam acessíveis).
const CACHE = 'moema-v105';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'sync.js', 'drinks.js', 'extras.js', 'manifest.webmanifest', 'icon.svg', 'apple-touch-icon.png'];
const CAPAS = ['capa-livros.png', 'capa-series.png', 'capa-doramas2.png', 'capa-filmes2.png', 'capa-receitas.jpg', 'capa-drinks.webp', 'capa-metas.jpg'];
const CDN = 'https://cdn.jsdelivr.net';

self.addEventListener('install', (e) => {
  // As capas da abertura são guardadas à parte: se uma falhar, a instalação segue
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL).then(() => Promise.all(CAPAS.map((u) => c.add(u).catch(() => {}))))));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;

  // Bibliotecas do leitor (versão fixa): guarda na primeira vez e depois usa o que está guardado.
  if (url.origin === CDN) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => {
      const copy = r.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
      return r;
    })));
    return;
  }

  // Arquivos do próprio app: tenta a rede primeiro (para pegar atualizaÃ§Ãµes) e usa o cache se estiver offline.
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }) // sempre confere no servidor se há versão nova
      .then((r) => {
        // Resposta com erro (por exemplo, no meio de uma publicação): usa a cópia guardada, se houver, e não guarda o erro
        if (!r.ok) return caches.match(e.request).then((hit) => hit || r);
        const copy = r.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return r;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('index.html')))
  );
});
