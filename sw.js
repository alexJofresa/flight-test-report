// Service worker: caches the app so it works offline.
// IMPORTANT: change CACHE_VERSION on every deployment so phones pick up the new version.
const CACHE_VERSION = 'ftr-v1.3.1';

const ASSETS = [
  './',
  './index.html',
  './css/app.css',
  './js/app.js',
  './js/form-definition.js',
  './js/db.js',
  './js/pdf.js',
  './js/pdf-images.js',
  './img/logo-big.png',
  './img/logo-stamp.png',
  './img/pulley-cross.png',
  './img/pulley-middle.png',
  './img/pulley-touch.png',
  './img/pulley-limiter.png',
  './js/signature.js',
  './js/reference.js',
  './vendor/jspdf.umd.min.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_VERSION).then((c) => c.addAll(ASSETS)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

// Cache first (the app must open at the landing field without network), fall back to network.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).catch(() => (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()));
    })
  );
});
