// MotoCare – Service Worker cho PWA 100% Offline
const CACHE_NAME = 'motocare-v1';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './data/fuel-prices.json',
  './js/app.js',
  './js/utils.js',
  './js/icons.js',
  './js/presets.js',
  './js/db.js',
  './js/ui.js',
  './js/fuel-prices.js',
  './js/maint-calc.js',
  './js/notify.js',
  './js/ocr.js',
  './js/views/onboarding.js',
  './js/views/dashboard.js',
  './js/views/fuel.js',
  './js/views/maintenance.js',
  './js/views/vault.js',
  './js/views/finance.js',
  './js/views/settings.js',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/favicon-64.png',
  './icons/favicon-32.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Network-first cho file giá xăng (để luôn nhận giá mới nhất khi có mạng, offline vẫn có bản cũ)
  if (url.pathname.endsWith('/data/fuel-prices.json')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put('./data/fuel-prices.json', clone));
          }
          return res;
        })
        .catch(() => caches.match('./data/fuel-prices.json')),
    );
    return;
  }

  // Navigation requests → phục vụ index.html offline-ready
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put('./index.html', clone));
          }
          return res;
        })
        .catch(() => caches.match('./index.html')),
    );
    return;
  }

  // Cache-first + lazy cache (bao gồm cả bộ Tesseract OCR khi người dùng bấm Quét ODO lần đầu)
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res.ok && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone));
        }
        return res;
      });
    }),
  );
});

// Nhấn vào thông báo nhắc bảo dưỡng → mở thẳng app
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = event.notification.data?.url || './#maintenance';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) return client.focus();
      }
      return self.clients.openWindow(target);
    }),
  );
});
