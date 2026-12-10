// STOKLY — funzionamento offline.
//
// Tutti i file dell'app vengono salvati nella cache al primo accesso, così STOKLY
// si apre anche senza rete. I tuoi dati NON stanno qui: stanno in IndexedDB, che
// questo file non tocca mai, nemmeno durante un aggiornamento.
//
// Per pubblicare una nuova versione: cambia VERSION qui sotto e APP_VERSION in
// core.js con lo stesso numero. Il browser si accorge della differenza e propone
// «Aggiorna» all'utente.

const VERSION = '1.0.0';
const PREFIX = 'stokly-';
const CACHE = `${PREFIX}static-${VERSION}`;

// Se aggiungi un file all'app, aggiungilo anche qui.
const FILES = [
  './',
  'index.html',
  'offline.html',
  'boot.js',
  'styles.css',
  'app.js',
  'core.js',
  'database.js',
  'listing.js',
  'demo.js',
  'ui.js',
  'views-main.js',
  'views-tools.js',
  'views-data.js',
  'manifest.webmanifest',
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'apple-touch-icon.png',
];

const SHELL = 'index.html';
const OFFLINE_PAGE = 'offline.html';
const FALLBACK_HTML = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
  + '<title>STOKLY</title><body style="font:16px system-ui;padding:32px;text-align:center">'
  + '<h1>Sei offline</h1><p>Riapri STOKLY quando hai la connessione.</p>';

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(FILES.map(async (file) => {
      // "reload" salta la cache HTTP: si salvano sempre i file appena pubblicati.
      const response = await fetch(new Request(file, { cache: 'reload' }));
      if (!response.ok) throw new Error(`${file}: risposta ${response.status}`);
      await cache.put(file, response);
    }));
    // Nessun skipWaiting automatico: l'utente decide quando passare alla nuova versione.
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Si eliminano solo le vecchie cache dell'app, mai altro.
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith(PREFIX) && name !== CACHE)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting' || event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(answer(request, url));
});

async function answer(request, url) {
  const cache = await caches.open(CACHE);

  if (request.mode === 'navigate') {
    const scope = new URL(self.registration.scope).pathname;
    const isShell = url.pathname === scope || url.pathname.endsWith(`/${SHELL}`);
    // L'app è una sola pagina: ogni indirizzo interno apre la stessa pagina.
    const cached = await cache.match(isShell ? SHELL : request, { ignoreSearch: true });
    if (cached) return cached;
    try {
      return await fetch(request);
    } catch {
      return (await cache.match(OFFLINE_PAGE))
        ?? new Response(FALLBACK_HTML, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }
  }

  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  return fetch(request);
}
