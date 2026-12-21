// عامل خدمة «طوّر شغلك»: يخزن هيكل المنصة فقط — لا بيانات ولا مفاتيح ولا API
const CACHE = 'tawwar-shell-v2';
const SHELL = [
  'index.html', 'platform.css', 'platform-core.js', 'sim-engine.js', 'sim-worker.js',
  'platform.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png',
  'guide.html', 'privacy.html', 'terms.html', 'landing.html'
];
const SHELL_PATHS = new Set(SHELL.map(p => new URL(p, self.registration.scope).pathname));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => Promise.allSettled(SHELL.map(u => cache.add(u))))); // أيقونة لم تولد بعد لا تكسر التثبيت
});
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return; // لا تخزين لأي كتابة/API
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // خارجي: شبكة فقط
  if (!SHELL_PATHS.has(url.pathname)) return; // غير الهيكل (ai-config/API/بيانات): شبكة فقط دون تخزين
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(cached => {
      const network = fetch(req).then(resp => {
        if (resp && resp.ok) {
          const copy = resp.clone();
          caches.open(CACHE).then(cache => cache.put(req, copy));
        }
        return resp;
      }).catch(() => cached);
      return cached || network;
    })
  );
});
