// Service worker do Evolua.
// Arquivos do app: rede primeiro (atualizações chegam na hora); a cópia guardada só vale sem internet.
// Dados do usuário (Supabase) nunca passam por aqui nem são guardados.
const CACHE = 'evolve-v9';
const SHELL = ['./', 'index.html', 'estilo.css', 'app.js', 'telas.js', 'dados.js', 'estado.js', 'logica.js', 'icones.js', 'janela.js', 'pwa.js', 'lembretes.js', 'estatisticas.js', 'progresso.js', 'menu.js', 'ajustes.js', 'boasvindas.js', 'social.js', 'chat.js', 'config.js',
  'manifest.webmanifest', 'icone-192.png', 'icone-512.png'];
// Bibliotecas e fontes públicas, com endereço de versão fixa.
const LIBS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(SHELL.map(url => new Request(url, { cache: 'reload' })));
  self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith('evolve-') && key !== CACHE) await caches.delete(key);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (url.origin === location.origin && url.pathname.startsWith(new URL(registration.scope).pathname)) e.respondWith(networkFirst(req));
  else if (LIBS.includes(url.hostname)) e.respondWith(cacheFirst(req));
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  const page = req.mode === 'navigate';
  try {
    // "no-cache": confirma com o GitHub se o arquivo mudou, sem confiar no cache de 10 minutos.
    const res = await fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' });
    if (res.ok) await cache.put(page ? './' : req, res.clone());
    return res;
  } catch (error) {
    const saved = await cache.match(page ? './' : req, { ignoreSearch: true });
    if (saved) return saved;
    throw error;
  }
}
async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(req);
  if (saved) return saved;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') await cache.put(req, res.clone());
  return res;
}

// Lembretes: mostra a notificação e abre o app ao tocar nela.
self.addEventListener('push', e => {
  const { body = '' } = e.data?.json() || {};
  e.waitUntil(registration.showNotification('Evolua', { body, icon: 'icone-192.png', badge: 'icone-badge.png', tag: 'evolve-lembrete' }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const open = (await clients.matchAll({ type: 'window' })).find(c => c.url.startsWith(registration.scope));
    await (open ? open.focus() : clients.openWindow(registration.scope));
  })());
});
