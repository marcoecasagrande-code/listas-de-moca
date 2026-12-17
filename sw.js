// Service worker: permite instalar o app e abrir sem internet (estante e livros salvos continuam acessíveis).
const CACHE = 'moema-v69';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'sync.js', 'drinks.js', 'extras.js', 'manifest.webmanifest', 'icon.svg', 'apple-touch-icon.png'];
const CDN = 'https://cdn.jsdelivr.net';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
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
        const copy = r.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return r;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('index.html')))
  );
});
