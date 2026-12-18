/* Service worker: a app funciona offline no ginásio. Aumentar VERSION a cada alteração. */
const VERSION = 'th-v12';
const CORE = ['./', 'index.html', 'css/app.css', 'js/config.js', 'js/exercises.js', 'js/plancodec.js', 'js/pdfimport.js', 'js/admin.js', 'js/app.js', 'data/plan.js',
  'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'img/kapanga-logo.jpg', 'img/blocos-pdf.jpg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  // rede primeiro (para receber atualizações do plano), cache como reserva offline
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(res => {
      const copy = res.clone();
      caches.open(VERSION).then(c => c.put(e.request, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html')))
  );
});
