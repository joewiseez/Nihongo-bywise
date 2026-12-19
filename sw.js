// Service worker Nihongo-bywise — bikin aplikasi bisa dibuka offline.
//
// Strategi:
// - Halaman (navigasi): network-first, fallback ke index.html dari cache.
// - File aplikasi, font Google, dan SDK Firebase: stale-while-revalidate
//   (tampil dari cache dulu biar cepat/offline, lalu cache diperbarui diam-diam).
// - API Firebase (login, Firestore) dan request non-GET: TIDAK di-cache,
//   selalu lewat jaringan seperti biasa.
//
// Kalau nanti ada perubahan besar dan ingin memaksa cache lama dibuang,
// naikkan nomor versi di bawah (v1 -> v2, dst).
const CACHE_NAME = 'nihongo-bywise-v14';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/app.js',
  './js/chapters.js',
  './js/data.js',
  './js/firebase-config.js',
  './js/furigana.js',
  './assets/favicon-32.png',
  './assets/apple-touch-icon-180.png',
  './assets/logo-96.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
];

// Host eksternal yang boleh di-cache: font + SDK Firebase.
// (API-nya — identitytoolkit/firestore.googleapis.com — sengaja tidak masuk.)
const CACHEABLE_HOSTS = new Set([
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'www.gstatic.com',
  'cdn.jsdelivr.net',
  'raw.githubusercontent.com',
]);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(
        names.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name))
      ))
      .then(() => self.clients.claim())
  );
});

// Halaman mengirim pesan ini saat user mengetuk notifikasi "versi baru".
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

function isCacheable(response) {
  return response && (response.status === 200 || response.type === 'opaque');
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Navigasi halaman: coba jaringan dulu, kalau offline pakai cache.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          return response;
        })
        .catch(() => caches.match('./index.html', { ignoreSearch: true }))
    );
    return;
  }

  const sameOrigin = url.origin === self.location.origin;
  if (!sameOrigin && !CACHEABLE_HOSTS.has(url.hostname)) return; // biar lewat jaringan

  // Stale-while-revalidate.
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (isCacheable(response)) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
