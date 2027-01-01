// v56: أجزاء أضعف مقاسة — بحث يجد بقية الميزات، هيكل PWA كامل، لمس علامة 44، عنوان وجهة غير مقصوص، حقول صدمات مسماة
const assert = require('assert');
const fs = require('fs');
const C = require('../public/platform-core.js');
const read = p => fs.readFileSync(p, 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('  ✓ ' + name); }

check('ختم v79 وكسر كاش وعامل خدمة', () => {
  const html = read('public/index.html'), sw = read('public/sw.js');
  assert.ok(html.includes('>v79<') && html.includes('إصدار v79') && html.includes('محسّن v79'));
  for (const a of ['platform.css', 'platform.js', 'platform-core.js', 'decision-ops.js', 'accessibility.js', 'ai-config.js'])
    assert.ok(html.includes(a + '?v=v79'), a);
  assert.ok(sw.includes('qarari-shell-v79'));
});

check('بحث فوري: لا صفر لميزات موجودة (كانت 25 كلمة صفرًا)', () => {
  const first = q => (C.searchPlatform(q, {})[0] || {}).route;
  const expect = {
    'هدف': '#/intelligence', 'استرداد': '#/intelligence',
    'تشفير': '#/advanced', 'اشتراك': '#/advanced',
    'طباعة': '#/report', 'توزيع': '#/report', 'وكيل': '#/report', 'قناة': '#/report',
    'شحن': '#/pricing', 'مرتجعات': '#/pricing', 'خصم': '#/pricing', 'كوبون': '#/pricing',
    'اعلان': '#/week', 'موسم': '#/week', 'رمضان': '#/week',
    'فيسبوك': '#/tool/marketing', 'قالب': '#/tool/messages', 'ميزانية': '#/tool/plan',
    'كاش': 'shop.html', 'جملة': 'shop.html', 'قطاعي': 'shop.html', 'اونلاين': 'shop.html', 'متجر': 'shop.html',
    'مهمة': '#/decisions', 'تراجع': '#/decisions', 'مجاني': '#/trial',
    'مساعدة': 'guide.html', 'دليل': 'guide.html', 'خصوصية': 'privacy.html', 'شروط': 'terms.html'
  };
  for (const [q, route] of Object.entries(expect)) assert.strictEqual(first(q), route, q);
  // لا كسر للترتيب القائم
  assert.strictEqual(first('فاتورة'), '#/data');
  assert.strictEqual(first('سهولة'), '#a11y');
  assert.strictEqual(first('تسعير'), '#/pricing');
  assert.strictEqual(first('ذكاء القرار'), '#/intelligence');
  assert.deepStrictEqual(C.searchPlatform('ززززز', {}), []);
});

check('نتيجة صفحة ثابتة تفتح صفحتها فعلًا', () => {
  const js = read('public/platform.js');
  assert.ok(js.includes('/\\.html$/.test(r.route)') && js.includes('location.href = r.route'));
});

check('هيكل عامل الخدمة يشمل manifest والأيقونات (كان التعليق يبتلعها)', () => {
  const sw = read('public/sw.js');
  const shell = sw.match(/const SHELL = \[([\s\S]*?)\];/)[1];
  const uncommented = shell.split('\n').map(l => l.replace(/\/\/.*$/, '')).join('\n');
  for (const f of ['manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'])
    assert.ok(uncommented.includes("'" + f + "'"), f);
});

check('علامة 44 وعنوان وجهة يلتف عند الضيق', () => {
  const css = read('public/platform.css');
  assert.ok(css.includes('.brand{min-height:44px}'));
  assert.ok(css.includes('.view-bar strong{white-space:normal;overflow:visible'));  
});

check('حقول شدة/ارتباط الصدمات وحدا المتغيرات مسماة لقارئ الشاشة', () => {
  const js = read('public/platform.js');
  assert.ok(js.includes("'شدة صدمة ' + sh.label"));
  assert.ok(js.includes("'ارتباط صدمة ' + sh.label + ' بالسوق'"));
  assert.ok(js.includes("'الحد الأدنى — ' + label") && js.includes("'الحد الأعلى — ' + label"));
});

console.log('improve-v56: ' + passed + '/' + passed);
