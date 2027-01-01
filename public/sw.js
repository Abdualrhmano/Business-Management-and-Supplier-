// عامل خدمة «قراري»: هيكل فقط — شبكة أولًا حتى تظهر الدفعات الجديدة، وكاش بديل دون اتصال
const CACHE = 'qarari-shell-v85';
const SHELL = [
  'index.html', 'i18n-en.js?v=v85', 'platform.css?v=v85', 'platform-core.js?v=v85', 'ai-config.js?v=v85', // محرك المحاكاة كسول: لا يدخل هيكل الفتح الأول
  'platform.js?v=v85', 'decision-ops.js?v=v85', 'accessibility.js?v=v85', // ذكاء القرار كسول عند وجهته فقط
  'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png',
  'guide.html', 'privacy.html', 'terms.html', 'landing.html',
  'pricing-guide.html', 'project-report-guide.html', 'whatsapp-messages-guide.html'
];
const SHELL_PATHS = new Set(SHELL.map(p => new URL(p, self.registration.scope).pathname));
// v85: التفعيل أولًا والتخزين المسبق بعده (إصلاح v78)، وكاش النسخة الحالية
// يُنشأ قبل حذف القديم لا بعده. على جهاز المستخدم ظهر عامل نشط وتبويب غير
// متحكم به (hard refresh يتجاوز العامل لهذا التحميل وحده) وكاش حالي غير
// منشأ بعد لأن الأدمن حذف القديم قبل أن يكتمل تفعيل الجديد. الآن رسالة
// ENSURE_SHELL تجعل العامل النشط يطالب بالعملاء وينشئ كاش النسخة الحالية
// ويخزّن الهيكل ويحذف القديم، ويرد على الصفحة بالنتيجة، فلا تبقى حالة
// «لا كاش حالي ولا قديم» المتناقضة ظاهريًا.
async function ensureShell() {
  const cache = await caches.open(CACHE); // إنشاء كاش النسخة الحالية أولًا
  const keys = await caches.keys();
  await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
  await self.clients.claim();
  const results = await Promise.allSettled(SHELL.map(u => cache.add(u)));
  return { cache: CACHE, stored: results.filter(r => r.status === 'fulfilled').length, shell: SHELL.length };
}
self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate', event => {
  event.waitUntil(ensureShell());
});
self.addEventListener('message', event => {
  if (!event.data) return;
  if (event.data.type === 'SKIP_WAITING') self.skipWaiting();
  if (event.data.type === 'ENSURE_SHELL') {
    const port = event.ports && event.ports[0];
    event.waitUntil(ensureShell()
      .then(r => { if (port) port.postMessage({ ok: true, cache: r.cache, stored: r.stored, shell: r.shell }); })
      .catch(e => { if (port) port.postMessage({ ok: false, cache: CACHE, error: String(e && e.message || e) }); }));
  }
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
