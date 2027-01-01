// v45: مسح شامل مقاس — بحث يجد الميزات، كسر كاش كل تحميل ديناميكي، أهداف لمس وشيفرون بلا انضغاط
const assert = require('assert');
const fs = require('fs');
const C = require('../public/platform-core.js');
const read = p => fs.readFileSync(p, 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('  ✓ ' + name); }

check('ختم v55 وكسر كاش وعامل خدمة', () => {
  const html = read('public/index.html'), sw = read('public/sw.js');
  assert.ok(html.includes('>v55<') && html.includes('إصدار v55') && html.includes('محسّن v55'));
  for (const a of ['platform.css', 'platform.js', 'platform-core.js', 'decision-ops.js', 'accessibility.js', 'ai-config.js'])
    assert.ok(html.includes(a + '?v=v55'), a);
  assert.ok(sw.includes('qarari-shell-v55'));
});

check('بحث فوري يجد ميزات v38 وما بعدها أول نتيجة', () => {
  const first = q => (C.searchPlatform(q, {})[0] || {}).route;
  for (const q of ['فاتورة', 'حسابات', 'ملفات', 'pdf', 'صورة', 'اكسل', 'جدول', 'لصق'])
    assert.strictEqual(first(q), '#/data', q);
  assert.strictEqual(first('سيولة'), '#/intelligence');
  assert.strictEqual(first('ملفي'), '#/profile');
  assert.strictEqual(first('هاتف'), '#/profile');
  for (const q of ['مزود', 'gemini', 'groq', 'ربط نموذج'])
    assert.strictEqual(first(q), '#/model', q);
  assert.strictEqual(first('سهولة'), '#a11y');
  assert.strictEqual(first('تباين'), '#a11y');
  // لا كسر للترتيب القائم
  assert.strictEqual(first('تسعير'), '#/pricing');
  assert.strictEqual(first('ذكاء القرار'), '#/intelligence');
  assert.deepStrictEqual(C.searchPlatform('ززززز', {}), []);
});

check('نتيجة سهولة الاستخدام تفتح لوحتها فعلًا', () => {
  const js = read('public/platform.js');
  assert.ok(js.includes("r.route === '#a11y'") && js.includes("$('#a11yBtn')"));
});

check('كل تحميل ديناميكي مكسور الكاش بإصدار v55', () => {
  const js = read('public/platform.js'), ops = read('public/decision-ops.js'),
    intel = read('public/intelligence.js'), worker = read('public/sim-worker.js'), shop = read('public/shop.html');
  assert.ok(!js.includes("'sim-engine.js'") && (js.match(/sim-engine\.js\?v=v55/g) || []).length >= 2, 'platform sim loads');
  assert.ok(js.includes("new Worker('sim-worker.js?v=v55')"), 'worker versioned');
  assert.ok(ops.includes("sc.src = 'sim-engine.js?v=v55'"), 'ops sim load');
  assert.ok(intel.includes('sim-engine.js?v=v55'), 'intel sim load');
  assert.ok(worker.includes("importScripts('platform-core.js?v=v55', 'sim-engine.js?v=v55')"), 'worker imports');
  for (const a of ['shop.css', 'ai-config.js', 'platform-core.js', 'shop-core.js', 'shop.js'])
    assert.ok(shop.includes(a + '?v=v55'), 'shop ' + a);
});

check('شيفرون وسهم بحث بلا انضغاط وأزرار ترويسة 44 عند 360', () => {
  const css = read('public/platform.css');
  assert.ok(css.includes('.details-chevron,.search-result-arrow{flex:none}'));
  assert.ok(css.includes('@media(min-width:360px) and (max-width:640px)'));
  assert.ok(/header-actions \.icon-btn,\.header-actions \.a11y-header-btn\{width:44px;height:44px/.test(css));
});

console.log('improve-v45: ' + passed + '/' + passed);
