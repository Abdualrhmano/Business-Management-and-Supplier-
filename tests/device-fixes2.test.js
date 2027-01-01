// إعادة اختبار جهاز 2026-12-23 18:28: تنقل عميق، شريط لاصق، خريطة، ختم إصدار v74
const assert = require('assert');
const fs = require('fs');
const css = fs.readFileSync('public/platform.css', 'utf8');
const html = fs.readFileSync('public/index.html', 'utf8');
const js = fs.readFileSync('public/platform.js', 'utf8');
const sw = fs.readFileSync('public/sw.js', 'utf8');
const ops = require('../public/decision-ops.js');
let passed = 0;
const check = (n, fn) => { const d = fn(); passed++; console.log(n + ': ناجح' + (d ? ' (' + d + ')' : '')); };

check('1 تنقل جديد يبدأ أعلى جذريًا ورجوع فقط يستعيد', () => {
  for (const s of ["pendingNavKind = 'new'", "tawwarIdx", "idx < currentEntryIdx", "(Date.now() - popstateAt) < 600",
    'function jumpToY(targetY)', "classList.add('route-jump')", '[60, 180, 400, 800, 1200, 1550]',
    'jumpGraceUntil = now + 700', 'jumpGuardUntil = now + 1600', 'ResizeObserver',
    "['wheel', 'touchmove']", 'cancelJumpByUser', 'Math.abs(window.scrollY - jumpTargetY) > 2'])
    assert.ok(js.includes(s), s);
  assert.ok(css.includes('html.route-jump{scroll-behavior:auto!important;overflow-anchor:none}'));
  assert.ok(css.includes('html.route-jump body{overflow-anchor:none}'));
  return 'سماح زخم 700ms + حارس 1600ms + رجوع حقيقي بمؤشر إدخال فقط';
});
check('2 شريط لاصق ينكمش نزولًا ويظهر صعودًا', () => {
  for (const s of ['autoHideTabbar', "classList.add('tabbar-hidden')", 'y > 240 && downAccum > 24',
    'y < 160 || dy < -6', "wrap.addEventListener('focusin', show)"])
    assert.ok(js.includes(s), s);
  assert.ok(css.includes('.tabbar-wrap.tabbar-hidden{transform:translateY'));
  assert.ok(css.includes('pointer-events:none;visibility:hidden'));
  assert.ok(css.includes('@media(prefers-reduced-motion:reduce){.tabbar-wrap{transition:none}}'));
  return 'لا يغطي أزرارًا أثناء النزول';
});
check('3 خريطة: طاقة ونقد وتسويق بفواصل موحدة SVG وبطاقات', () => {
  const base = { sellPrice: 399, productCost: 180, monthlyDemand: 1200, capital: 50000,
    marketingBudget: '5000', fixedMonthly: 8000, currentStock: 100, leadTimeDays: 7, capacity: 0 };
  const pipe = { derived: { sellPrice: 399, expectedDemand: 1200, stockTarget: 1200, reorderPoint: 100,
      marketingBudget: '5000', margin: 30, violations: [] },
    monthly: [{ purchaseQty: 1100, cashEnd: '17307.5' }], converged: true, iterations: 3 };
  const chain = ops.decisionChain(base, pipe, {});
  const svg = ops.chainSvg(chain);
  assert.ok(svg.includes('غير مضبوطة'), 'طاقة بلا قيمة كاذبة');
  assert.ok(!svg.includes('— %') && !svg.includes('17307.5') && !/>5000</.test(svg), 'لا أرقام عارية');
  assert.ok(svg.includes('17,307.5') && svg.includes('5,000'), svg.match(/17[^<]*/));
  assert.strictEqual(ops.fmtNum('17307.5'), '17,307.5');
  assert.strictEqual(ops.fmtNum(5000), '5,000');
  const cap = ops.decisionChain({ ...base, capacity: 1000 }, pipe, {}).nodes.find(n => n.id === 'capacity');
  assert.strictEqual(cap.value, 120); assert.ok(cap.unit.includes('1,000'));
  return '17,307.5 و5,000 وغير مضبوطة';
});
check('4 ختم v20 ظاهر وكسر كاش قوي وعامل يحدّث نفسه', () => {
  assert.ok((html.match(/version-stamp/g) || []).length >= 2 && html.includes('>v74<') && html.includes('إصدار v74'));
  for (const a of ['platform.css?v=v74', 'platform.js?v=v74', 'decision-ops.js?v=v74', 'platform-core.js?v=v74', 'ai-config.js?v=v74'])
    assert.ok(html.includes(a), a);
  assert.ok(!html.includes('polish3'));
  assert.ok(sw.includes('qarari-shell-v74') && sw.includes("cache: 'no-cache'") && sw.includes('skipWaiting') && sw.includes('clients.claim'));
  for (const s of ["register('sw.js?v=v74',{updateViaCache:'none'})", 'reg.update()', 'controllerchange', "postMessage({type:'SKIP_WAITING'})"])
    assert.ok(js.includes(s), s);
  return 'v20 هيدر وتذييل + no-cache + تحديث ذاتي';
});
console.log('device-fixes2: ' + passed + '/' + passed + ' ناجح');
