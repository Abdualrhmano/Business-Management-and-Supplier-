// v56: حالات حدّية — مسودات الحقول تبقى بعد التحديث، لا قيمة سالبة صامتة، حالة صادقة
const assert = require('assert');
const fs = require('fs');
const read = p => fs.readFileSync(p, 'utf8');
const html = read('public/index.html'), js = read('public/platform.js'), core = read('public/platform-core.js'), sw = read('public/sw.js');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('ختم v87 وكسر كاش وعامل خدمة', () => {
  assert.ok(html.includes('>v87<') && html.includes('إصدار v87') && html.includes('محسّن v87'));
  for (const a of ['platform.css', 'ai-config.js', 'platform-core.js', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v87'), a);
  assert.ok(sw.includes('qarari-shell-v87'));
});

check('مسودات الحقول محفوظة ومستعادة، بلا مفاتيح أو أسرار', () => {
  assert.ok(js.includes("const DRAFT_KEY = 'platform-drafts-v1'"), 'مفتاح المسودات');
  assert.ok(js.includes('/key|password|token|secret/i.test(ident)'), 'استبعاد الأسرار');
  assert.ok(js.includes("['password', 'file', 'hidden', 'checkbox', 'radio', 'range', 'submit', 'button']"), 'استبعاد الأنواع');
  assert.ok(js.includes('el.dataset.pm || el.dataset.pfield'), 'استبعاد حقول لها حفظها الخاص');
  assert.ok(js.includes("document.addEventListener('input', e => saveDraft(e.target), true)"), 'حفظ عند الإدخال');
  assert.ok(js.includes('Object.prototype.hasOwnProperty.call(d, k)'), 'استعادة عند الفتح');
  assert.ok(js.includes("['taskForm', 'weeklyForm', 'feedbackForm']"), 'تفريغ مسودة الإضافة بعد الإرسال');
  const m = js.match(/const BACKUP_KEYS = \[([^\]]+)\]/);
  assert.ok(m && m[1].includes("'platform-drafts-v1'"), 'المسودات في النسخة الاحتياطية');
  assert.ok(m && !m[1].includes('platform-ai-profile-keys'), 'مفاتيح النماذج خارج النسخة');
});

check('قيمة سالبة في التسعير مرفوضة لا صفر صامت', () => {
  const { pricingCalc } = require('../public/platform-core.js');
  const base = { productCost: 180, packaging: 15, shipping: 40, adPerSale: 25, sellPrice: 399, returnRatePercent: 10, feePercent: 2.5, feeFixed: 5, costChangePercent: 10 };
  assert.ok(pricingCalc(base), 'الأساس يعمل');
  for (const k of ['productCost', 'packaging', 'shipping', 'feeFixed', 'adPerSale', 'sellPrice', 'feePercent', 'returnRatePercent'])
    assert.strictEqual(pricingCalc({ ...base, [k]: -5 }), null, k + ' سالب مرفوض');
  assert.ok(pricingCalc({ ...base, costChangePercent: -20 }), 'انخفاض التكلفة مشروع');
  assert.strictEqual(pricingCalc({ ...base, sellPrice: 0 }), null, 'سعر صفر مرفوض');
  assert.strictEqual(pricingCalc({ ...base, returnRatePercent: 150 }), null, 'مرتجعات فوق 100 مرفوضة');
  const huge = pricingCalc({ ...base, productCost: 999999999, sellPrice: 999999999 });
  assert.ok(huge && Number.isFinite(huge.breakEven) && Number.isFinite(huge.profit), 'أرقام ضخمة منتهية');
});

check('حالة التسعير صادقة عند إدخال غير صالح', () => {
  assert.ok(js.includes("const ok = !!lastCalc"), 'الحالة من نتيجة الحساب');
  assert.ok(js.includes('راجع الأرقام: ') && js.includes('لا يقبل قيمة سالبة'), 'رسالة خطأ تسمي الحقل');
});

console.log('improve-v56: ' + passed + '/' + passed);
