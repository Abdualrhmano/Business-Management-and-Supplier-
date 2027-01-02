// v87: tester readiness — errors name the field/file and the next step.
// Pricing validation names each bad field, backup import never shows a
// raw JSON error, alternative forms explain a rejected number in-page
// instead of a silent native bubble, and the alternative name field is
// wide enough for its example placeholder.
const assert = require('assert');
const fs = require('fs');
const read = p => fs.readFileSync(p, 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('v87 stamps and cache', () => {
  const html = read('public/index.html'), sw = read('public/sw.js');
  assert.ok(html.includes('>v87<') && html.includes('إصدار v87'));
  assert.ok(sw.includes('qarari-shell-v87') && sw.includes('i18n-en.js?v=v87'));
  assert.ok(!html.includes('v85') && !sw.includes('qarari-shell-v85'));
});

check('pricing errors name the field and mark it', () => {
  const js = read('public/platform.js'), html = read('public/index.html');
  assert.ok(js.includes('function calcProblems(inputs)'));
  assert.ok(js.includes("sellPrice: 'سعر البيع'") && js.includes('لا يقبل قيمة سالبة'));
  assert.ok(js.includes('سعر البيع لازم يكون أكبر من صفر'));
  assert.ok(js.includes('مجموع رسوم نسبة + نسبة مرتجعات لازم يكون أقل من 100%'));
  assert.ok(js.includes("el.setAttribute('aria-invalid', 'true')"));
  assert.ok(js.includes("calcForm.querySelector('[aria-invalid=\"true\"]')"));
  assert.ok(html.includes('<form id="calcForm" class="panel form-panel" novalidate>'));
});

check('backup import errors are readable, never raw JSON', () => {
  const js = read('public/platform.js');
  assert.ok(js.includes('هذا الملف ليس نسخة احتياطية مقروءة من «قراري»'));
  assert.ok(js.includes('هذا الملف لا يحتوي بيانات «قراري»'));
  assert.ok(js.includes('تعذر قراءة هذا الملف — لم يتغير أي شيء'));
  assert.ok(!js.includes("throw new Error('ملف غير معروف"));
});

check('alternative forms explain rejected numbers in-page', () => {
  const js = read('public/intelligence.js');
  assert.strictEqual((js.match(/class="cmp-form" novalidate/g) || []).length, 8);
  assert.ok(js.includes('function cmpFormGuard(ev)'));
  assert.ok(js.includes("document.addEventListener('submit', cmpFormGuard, true)"));
  assert.ok(js.includes('لم يُحفظ شيء، عدّل الرقم ثم اضغط الزر مرة أخرى'));
  assert.ok(js.includes('لا يقبل أقل من') && js.includes('لا يقبل أكثر من'));
});

check('alternative name field spans two columns', () => {
  const js = read('public/intelligence.js'), css = read('public/platform.css');
  assert.strictEqual((js.match(/<label class="cmp-name">/g) || []).length, 8);
  assert.ok(css.includes('.cmp-form label.cmp-name{grid-column:span 2}'));
});

check('new messages translate to English', () => {
  const i18n = read('public/i18n-en.js');
  for (const s of ['"راجع الأرقام:": "Check the numbers:"',
    '"لا يقبل قيمة سالبة": "cannot be negative"',
    '"راجع الحقل:": "Check the field:"',
    '"لا يقبل أقل من": "cannot be below"'])
    assert.ok(i18n.includes(s), s);
  assert.ok(i18n.includes('This file is not a readable Qarari backup'));
  assert.ok(i18n.includes('nothing was saved; fix the number'));
});

console.log('sector-v87: ' + passed + ' checks passed');
