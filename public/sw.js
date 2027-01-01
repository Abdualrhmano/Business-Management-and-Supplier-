// عامل خدمة «قراري»: هيكل فقط — شبكة أولًا حتى تظهر الدفعات الجديدة، وكاش بديل دون اتصال
const CACHE = 'qarari-shell-v74';
const SHELL = [
  'index.html', 'i18n-en.js?v=v74', 'platform.css?v=v74', 'platform-core.js?v=v74', 'ai-config.js?v=v74', // محرك المحاكاة كسول: لا يدخل هيكل الفتح الأول
  'platform.js?v=v74', 'decision-ops.js?v=v74', 'accessibility.js?v=v74', // ذكاء القرار كسول عند وجهته فقط
  'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png',
  'guide.html', 'privacy.html', 'terms.html', 'landing.html',
  'pricing-guide.html', 'project-report-guide.html', 'whatsapp-messages-guide.html'
];
const SHELL_PATHS = new Set(SHELL.map(p => new URL(p, self.registration.scope).pathname));
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => Promise.allSettled(SHELL.map(u => cache.add(u)))));
  self.skipWaiting();
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (!SHELL_PATHS.has(url.pathname)) return; // ai-config/API/بيانات: شبكة فقط دون تخزين
  event.respondWith((async () => {
    try {
      const resp = await fetch(req, { cache: 'no-cache' }); // شبكة أولًا متجاوزًا كاش HTTP: لا كود قديم أبدًا
      if (resp && resp.ok) {
        const copy = resp.clone();
        caches.open(CACHE).then(cache => cache.put(req, copy));
      }
      return resp;
    } catch (_) {
      const cached = await caches.match(req, { ignoreSearch: true });
      if (cached) return cached;
      throw _;
    }
  })());
});
