// v46: عيبا فحص جهاز v45 — تبويب حافة مقصوص منتصف الكلمة عند الوصول
// (بياناتي 1024: «التسعير» شظية 37px تُقرأ «عير») وشريطا شرح لوحة سهولة
// الاستخدام صندوقين بعرض اللوحة ونص قصير عند الطرف فيبدوان فارغين.
const assert = require('assert');
const fs = require('fs');
const read = p => fs.readFileSync(p, 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('  ✓ ' + name); }

check('ختم v69 وكسر كاش وعامل خدمة', () => {
  const html = read('public/index.html'), sw = read('public/sw.js');
  assert.ok(html.includes('>v69<') && html.includes('إصدار v69') && html.includes('محسّن v69'));
  for (const a of ['platform.css', 'platform.js', 'platform-core.js', 'decision-ops.js', 'accessibility.js', 'ai-config.js'])
    assert.ok(html.includes(a + '?v=v69'), a);
  assert.ok(sw.includes('qarari-shell-v69'));
  assert.ok(!html.includes('?v=v45'));
});

check('تدرّج وصول بعرض الشظية يخفيها وينتهي عند المجاور الكامل', () => {
  const css = read('public/platform.css'), js = read('public/platform.js');
  assert.ok(css.includes('.tabbar-wrap.tabbar-arrival-fade::before{width:var(--tab-fade-start-w,28px)'), 'start fade width var');
  assert.ok(css.includes('.tabbar-wrap.tabbar-arrival-fade::after{width:var(--tab-fade-end-w,28px)'), 'end fade width var');
  assert.ok(css.includes('var(--tabbar-fade) 0 var(--tab-fade-start-stop,85%)'), 'opaque solid fade until stop');
  assert.ok(css.includes('.tabbar-wrap::before,.tabbar-wrap::after{z-index:31}'), 'fade above tabbar grid item z30');
  // العرض من القياس الفعلي: الشظية + فجوة، بسقف 72 للشظايا المقروءة
  assert.ok(js.includes('Math.min(sliver + 6, 72)'), 'fade width from measured sliver');
  assert.ok(js.includes("sliver > 64 ? '45%' : '85%'"), 'soft dissolve only for large readable slivers');
  assert.ok(js.includes('function edgeSlivers(rects, L, R, shift)'), 'sliver measurement');
  assert.ok(js.includes('function sliverCost(s)'), 'mid-word sliver costliest');
});

check('وصول يقلّل الشظايا داخل مدى v32 ولا يكسر اكتمال الطرفيين', () => {
  const js = read('public/platform.js');
  assert.ok(js.includes("['home', 'weekly'].forEach"), 'v32 required pair still bounds arrival');
  assert.ok(js.includes('if (vlo <= vhi) { lo = vlo; hi = vhi; v32 = true; }'), 'v32 interval wins when feasible');
  assert.ok(js.includes('sliverCost(s.start) + sliverCost(s.end)'), 'arrival scores both edge slivers');
  assert.ok(js.includes("wrap.classList.add('tabbar-arrival-fade')"), 'arrival fade applied');
  // لمس المستخدم ينهي حالة الوصول فلا يقاتل التدرّج سحبه/تمريره
  assert.ok(js.includes("['pointerdown', 'wheel', 'touchstart', 'focusin']"), 'user touch ends arrival fade');
  assert.ok(js.includes("wrap.classList.remove('tabbar-arrival-fade')"), 'arrival fade removable');
});

check('محاذاة الاستقرار بكلفة الشظايا ولا تنقض موضع الوصول', () => {
  const js = read('public/platform.js');
  assert.ok(js.includes('if (!best || best.score >= nowScore - 20) return;'), 'only clearly improving settle moves');
  assert.ok(js.includes('const crossesEdge ='), 'candidates from crossing tab only');
});

check('شريطا شرح لوحة سهولة الاستخدام بقدر نصهما لا بعرض اللوحة', () => {
  const css = read('public/platform.css'), html = read('public/index.html');
  assert.ok(css.includes('.a11y-dialog .note{width:fit-content;max-width:100%}'), 'note box fits text');
  assert.ok(html.includes('إعدادات تُحفظ على جهازك وتُطبق فورًا وتبقى بعد تحديث الصفحة.'));
  assert.ok(html.includes('كبّر الخط لو القراءة صعبة.'));
});

console.log('device-defects-v46: ' + passed + '/' + passed);
