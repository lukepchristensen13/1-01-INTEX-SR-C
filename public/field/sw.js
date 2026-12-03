// SRCA Field App service worker: keeps the app working with no signal.
// Bump VERSION whenever you change app files so phones get the update.
const VERSION = 'srca-field-v8';
const SHELL = [
    '/field/',
    '/field/index.html',
    '/field/app.css',
    '/field/app.js',
    '/field/manifest.webmanifest',
    '/field/icons/icon-192.png',
    '/field/icons/icon-512.png',
    '/field/logo.svg',
    '/field/logo-mark.svg',
    '/js/read-aloud.js', // Listen button (shared with the website)
];

self.addEventListener('install', (event) => {
    event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
        .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
        .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    const url = new URL(req.url);
    // Never cache API calls; the app handles offline itself (outbox in IndexedDB)
    if (req.method !== 'GET' || url.pathname.startsWith('/api/')) return;
    if (!url.pathname.startsWith('/field/') && url.pathname !== '/js/read-aloud.js') return;

    // App files: serve from cache first (fast, works offline), refresh in background
    event.respondWith(
        caches.match(req, { ignoreSearch: true }).then((cached) => {
            const network = fetch(req).then((res) => {
                if (res.ok) {
                    const copy = res.clone();
                    caches.open(VERSION).then((c) => c.put(req, copy));
                }
                return res;
            }).catch(() => cached);
            return cached || network;
        })
    );
});
