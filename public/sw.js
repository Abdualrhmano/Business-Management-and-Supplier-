// عامل خدمة «قراري»: هيكل فقط — شبكة أولًا حتى تظهر الدفعات الجديدة، وكاش بديل دون اتصال
const CACHE = 'qarari-shell-v78';
const SHELL = [
  'index.html', 'i18n-en.js?v=v78', 'platform.css?v=v78', 'platform-core.js?v=v78', 'ai-config.js?v=v78', // محرك المحاكاة كسول: لا يدخل هيكل الفتح الأول
  'platform.js?v=v78', 'decision-ops.js?v=v78', 'accessibility.js?v=v78', // ذكاء القرار كسول عند وجهته فقط
  'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png',
  'guide.html', 'privacy.html', 'terms.html', 'landing.html',
  'pricing-guide.html', 'project-report-guide.html', 'whatsapp-messages-guide.html'
];
const SHELL_PATHS = new Set(SHELL.map(p => new URL(p, self.registration.scope).pathname));
// v78: التفعيل أولًا والتخزين المسبق بعده. كان التثبيت ينتظر تخزين 17 ملفًا
// من الشبكة قبل أن يصبح العامل الجديد فعّالًا، فعلى جهاز حقيقي بطيء بقي
// العامل الجديد «منتظرًا» وبقي كاش النسخة السابقة بجانب كاش الحالية رغم
// التحديثات المتكررة (كل تحديث يعيد فتح الصفحة قبل اكتمال التثبيت).
// الآن: skipWaiting فورًا، وحذف الكاش القديم والمطالبة بالعملاء أول ما
// يفعّل، ثم التخزين المسبق في الخلفية (والتخزين عند الاستخدام في fetch).
self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
    const cache = await caches.open(CACHE);
    await Promise.allSettled(SHELL.map(u => cache.add(u)));
  })());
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
