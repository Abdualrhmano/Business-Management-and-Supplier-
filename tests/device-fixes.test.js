// إصلاحات عيوب اختبار متصفح جهاز المستخدم 2026-12-23
const assert = require('assert');
const fs = require('fs');
const css = fs.readFileSync('public/platform.css', 'utf8');
const html = fs.readFileSync('public/index.html', 'utf8');
const js = fs.readFileSync('public/platform.js', 'utf8');
const ops = require('../public/decision-ops.js');
let passed = 0;
const check = (n, fn) => { const d = fn(); passed++; console.log(n + ': ناجح' + (d ? ' (' + d + ')' : '')); };

check('1 تنقل يبدأ من الأعلى ورجوع يستعيد', () => {
  for (const s of ["history.scrollRestoration = 'manual'", 'scrollPositions[lastHash] = window.scrollY',
    "addEventListener('popstate'", 'const targetY = restoringScroll', "window.scrollTo({ top: targetY"])
    assert.ok(js.includes(s), s);
  assert.ok(!js.includes("a.scrollIntoView({ inline: 'nearest'"), 'لا تمرير صفحة من التبويب');
  return 'manual + popstate restore';
});
check('2 شريط لاصق لا يغطي والنشط كامل', () => {
  for (const s of ['--sticky-offset', 'scroll-padding-top:var(--sticky-offset)',
    'scroll-margin-top:var(--sticky-offset)', 'scroll-margin-inline:56px'])
    assert.ok(css.includes(s), s);
  assert.ok(js.includes('syncStickyOffset') && js.includes('scrollTabFully') && js.includes('pad = 52'));
  return 'offset محسوب + pad 52';
});
check('3 سحب لا يفعّل ولا يبدو نشطًا', () => {
  assert.ok(js.includes('drag.tab.blur()') && js.includes('suppressClick = true'));
  assert.ok(css.includes('.tabbar.dragging a:not(.active)') && css.includes('.tabbar.dragging a:active'));
  return 'blur + suppress + مظهر';
});
function lum(hex) { const c = hex.replace('#', '');
  const rgb = [0, 2, 4].map(i => parseInt(c.substr(i, 2), 16) / 255)
    .map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]; }
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
check('4 تباين رمادي صغير فوق 4.5', () => {
  const dark = [['#c6d2ee', '#060c1e'], ['#aebadd', '#060c1e']];
  const light = [['#3a4c70', '#eef4ff'], ['#4c618c', '#eef4ff'], ['#3a4c70', '#ffffff'], ['#4c618c', '#ffffff']];
  for (const [f, b] of [...dark, ...light]) assert.ok(ratio(f, b) >= 4.5, f + '/' + b + ' ' + ratio(f, b).toFixed(2));
  assert.ok(css.includes('--muted:#c6d2ee') && css.includes('--faint:#4c618c'));
  return dark.concat(light).map(([f, b]) => ratio(f, b).toFixed(2)).join('/');
});
check('5 بطاقة 10 متوازنة ومربعات طبيعية وتركيز عنوان', () => {
  const nums = [...html.matchAll(/task-num">(\d+)/g)].map(m => m[1]);
  assert.deepStrictEqual(nums, nums.slice().sort(), 'ترتيب رقمي ' + nums.join(','));
  assert.ok(css.includes('.task-grid .task:last-child{grid-column:1/-1}'));
  assert.ok(css.includes('input[type="checkbox"],input[type="radio"]{width:20px;height:20px;min-height:0'));
  assert.ok(css.includes('h2[tabindex="-1"]:focus') && css.includes('outline:none;box-shadow:none'));
  return nums.join(',');
});
check('6 طاقة حقيقية أو غير مضبوطة وأرقام مفصولة', () => {
  const base = { sellPrice: 399, productCost: 180, monthlyDemand: 1200, capital: 50000,
    marketingBudget: 5000, fixedMonthly: 8000, currentStock: 100, leadTimeDays: 7 };
  const noCap = ops.decisionChain({ ...base, capacity: 0 }, null, {}).nodes.find(n => n.id === 'capacity');
  assert.strictEqual(noCap.value, 'غير مضبوطة'); assert.strictEqual(noCap.status, 'warn');
  assert.ok(/أدخل الطاقة/.test(noCap.unit + noCap.effect));
  const cap = ops.decisionChain({ ...base, capacity: 1000 }, null, {}).nodes.find(n => n.id === 'capacity');
  assert.strictEqual(cap.value, 120); assert.ok(cap.unit.includes('1,000'));
  assert.strictEqual(ops.fmtNum(16978.99), '16,978.99');
  assert.ok(ops.chainSvg(ops.decisionChain({ ...base, capacity: 0 }, null, {})).includes('غير مضبوطة'));
  return '120% من 1,000 / غير مضبوطة';
});
check('كاش polish3 وv15', () => {
  assert.ok(html.includes('platform.css?v=polish3') && html.includes('platform.js?v=polish3'));
  assert.ok(fs.readFileSync('public/sw.js', 'utf8').includes('tawwar-shell-v15'));
  return 'v15';
});
console.log('device-fixes: ' + passed + '/' + passed + ' ناجح');
