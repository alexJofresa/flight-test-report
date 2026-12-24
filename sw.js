// Service worker: caches the app so it works offline.
// IMPORTANT: change CACHE_VERSION on every deployment so phones pick up the new version.
// Caches are shared by every app on the same origin (alexjofresa.github.io), e.g. the main app and
// the beta app: each app only ever deletes caches with its own prefix.
const CACHE_PREFIX = self.location.pathname.includes('-beta') ? 'ftr-beta-' : 'ftr-v';
const CACHE_VERSION = CACHE_PREFIX + '1.6.0-beta.4';

const ASSETS = [
  './',
  './index.html',
  './css/app.css',
  './js/app.js',
  './js/form-definition.js',
  './js/db.js',
  './js/pdf.js',
  './js/template-layout.js',
  './templates/91_10_PG_Intermediate_report_Pilot_rev17_U.pdf',
  './templates/91_11_PG_Intermediate_report_Tandem_rev17_U.pdf',
  './img/logo-stamp.png',
  './img/pulley-cross.png',
  './img/pulley-middle.png',
  './img/pulley-touch.png',
  './img/pulley-limiter.png',
  './js/signature.js',
  './js/reference.js',
  './vendor/pdf-lib.min.js',
  './js/preview.js',
  './vendor/pdfjs/pdf.min.js',
  './vendor/pdfjs/pdf.worker.min.js',
  './manifest.webmanifest',
  './manifest-beta.webmanifest',
  './js/env.js',
  './js/grading.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/beta-192.png',
  './icons/beta-512.png',
  './icons/beta-maskable-512.png',
  './icons/beta-apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_VERSION).then((c) => c.addAll(ASSETS)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_VERSION).map((k) => caches.delete(k))))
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
