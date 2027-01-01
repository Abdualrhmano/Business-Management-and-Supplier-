// v56: القطاع الثالث خطة مقابل فعلي ونقطة ضيق نقد + صغائر جهاز v53
const assert = require('assert');
const fs = require('fs');
const read = p => fs.readFileSync(p, 'utf8');
const E = require('../public/sim-engine.js');
const proj = { sellPrice: 399, productCost: 180, packaging: 10, shipping: 40, feeFixed: 0,
  adPerSale: 25, feePercent: 3, returnRatePercent: 10, monthlyDemand: 300, capacity: 600,
  marketingBudget: 6000, fixedMonthly: 8000, capital: 60000, currentStock: 200,
  leadTimeDays: 14, elasticity: -1.2, holdingRatePercent: 25 };
const plan = E.currentPlan(proj);
const weekly = [
  { week: 'أسبوع 1', sales: 24000, orders: 60, cash: 52000, spend: 1400 },
  { week: 'أسبوع 2', sales: 26500, orders: 66, cash: 54500, spend: 1500 },
  { week: 'أسبوع 3', sales: 25100, orders: 63, cash: 53100, spend: 1450 },
];
const r2 = n => Math.round(n * 100) / 100;
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('ختم v79 وكسر كاش وعامل خدمة ولوحة خطة/فعلي', () => {
  const html = read('public/index.html'), sw = read('public/sw.js');
  assert.ok(html.includes('>v79<') && html.includes('إصدار v79') && html.includes('محسّن v79'));
  assert.ok(html.includes('جديد v79') && html.includes('intelPlanActual') && html.includes('خطة مقابل فعلي ونقطة ضيق النقد'));
  assert.ok(sw.includes('qarari-shell-v79'));
  for (const a of ['platform.css', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v79'), a);
});

check('خطة أسبوعية ونسبة تحقق وانحراف متسقة حسابيًا', () => {
  const pa = E.planVsActual(proj, plan, weekly);
  assert.ok(pa.hasActual && pa.weeks === 3);
  assert.strictEqual(pa.plan.weeklyOrders, r2(300 / 4.33));
  assert.strictEqual(pa.plan.weeklySales, r2(pa.plan.weeklyOrders * 399));
  assert.strictEqual(pa.summary.totals.sales, 75600);
  assert.strictEqual(pa.summary.salesAttainmentPercent, r2(75600 / (pa.plan.weeklySales * 3) * 100));
  assert.strictEqual(pa.summary.ordersAttainmentPercent, r2(189 / (pa.plan.weeklyOrders * 3) * 100));
  assert.strictEqual(pa.summary.totalSalesDeviation, r2(75600 - pa.plan.weeklySales * 3));
  assert.strictEqual(pa.rows[2].cumulativeDeviation, pa.summary.totalSalesDeviation);
  assert.strictEqual(pa.summary.avgWeeklySales, 25200);
  console.log('  تحقق مبيعات ' + pa.summary.salesAttainmentPercent + '% انحراف ' + pa.summary.totalSalesDeviation);
});

check('بلا فعلي: حالة صادقة بلا أرقام مختلقة ونقطة ضيق من رأس المال', () => {
  const pa = E.planVsActual(proj, plan, []);
  assert.strictEqual(pa.hasActual, false);
  assert.strictEqual(pa.summary, null);
  assert.deepStrictEqual(pa.rows, []);
  assert.ok(pa.note.includes('لا أسابيع فعلية'));
  assert.strictEqual(pa.pinch.startCash, 60000);
  assert.ok(pa.pinch.startCashSource.includes('رأس المال'));
  assert.strictEqual(pa.pinch.months.length, 12);
});

check('نقطة ضيق: بداية من نقد آخر أسبوع وأضعف شهر واحتياطي متسق', () => {
  const pa = E.planVsActual(proj, plan, weekly);
  assert.strictEqual(pa.pinch.startCash, 53100);
  assert.ok(pa.pinch.startCashSource.includes('آخر أسبوع'));
  const minCash = Math.min(...pa.pinch.months.map(m => m.cash));
  assert.strictEqual(pa.pinch.weakestCashMonth.cash, minCash);
  assert.strictEqual(pa.pinch.reserveNeeded, r2(Math.max(0, -minCash)));
  // مشروع ضيق: رأس مال صغير وثابت كبير ينتج شهر ضيق واحتياطي موجب
  const tight = { ...proj, capital: 5000, currentStock: 0, fixedMonthly: 60000, monthlyDemand: 100 };
  const pt = E.planVsActual(tight, E.currentPlan(tight), []);
  assert.ok(pt.pinch.firstPinchMonth, 'شهر ضيق موجود');
  assert.ok(pt.pinch.reserveNeeded > 0);
  assert.strictEqual(pt.pinch.reserveRecommended, Math.ceil(pt.pinch.reserveNeeded / 100) * 100);
  assert.strictEqual(pt.pinch.firstPinchMonth.cash < 0, true);
  assert.ok(pt.alerts.some(a => a.includes('نقطة ضيق')));
  console.log('  ضيق: شهر ' + pt.pinch.firstPinchMonth.month + ' احتياطي ' + pt.pinch.reserveRecommended);
});

check('تنبيه انحراف تحت 70% وتراجع ثلاثي', () => {
  const low = [15000, 10000, 5000].map((sales, i) => ({ week: 'أ' + i, sales, orders: 40, cash: 10000, spend: 500 }));
  const pa = E.planVsActual(proj, plan, low);
  assert.ok(pa.summary.salesAttainmentPercent < 70);
  assert.ok(pa.alerts.some(a => a.includes('70%')));
  assert.ok(pa.alerts.some(a => a.includes('متراجعة')));
});

check('مدخلات شاذة: لا NaN/Infinity', () => {
  for (const [q, w] of [[{}, []], [{ sellPrice: 0, monthlyDemand: -5 }, [{ sales: 'x', orders: null }]],
    [{ sellPrice: 1e9, productCost: 1e9, monthlyDemand: 1e6, capital: -1000 }, [{ sales: 1e12, orders: 1e9, cash: -5e9, spend: -3 }]],
    [proj, [{ sales: -100, orders: -2 }, null, 'نص']]]) {
    const pa = E.planVsActual(q, E.currentPlan(q), w);
    pa.rows.forEach(r => Object.values(r).forEach(v => { if (typeof v === 'number') assert.ok(Number.isFinite(v)); }));
    pa.pinch.months.forEach(m => Object.values(m).forEach(v => assert.ok(Number.isFinite(v))));
    assert.ok(Number.isFinite(pa.pinch.reserveRecommended));
  }
});

check('صغائر جهاز: صفر واضح وشريط شلال مرئي ومنزلقات تملأ العرض', () => {
  const js = read('public/intelligence.js'), css = read('public/platform.css');
  const { fmt, fmtSigned } = require('../public/intelligence.js');
  assert.strictEqual(fmt(0), '٠');
  assert.strictEqual(fmtSigned(0), '٠');
  assert.ok(js.includes('Math.max(1.8,'));
  assert.ok(css.includes('.wf-bar{min-width:10px}'));
  assert.ok(css.includes('.intel-whatif{grid-template-columns:repeat(3,minmax(0,1fr))'));
  assert.ok(css.includes('.pa-chart') && css.includes('.pa-bar'));
});

check('واجهة ومذكرة تحملان القطاع وبحث يصله', () => {
  const js = read('public/intelligence.js'), core = read('public/platform-core.js');
  assert.ok(js.includes('renderPlanActual') && js.includes('planActual: lastPlanActual'));
  assert.ok(core.includes('نقطة ضيق نقد'));
  const { decisionMemo } = require('../public/intelligence.js');
  const memo = decisionMemo({ business: 'مثال', planActual: E.planVsActual(proj, plan, weekly), current: {} });
  assert.ok(memo.includes('خطة مقابل فعلي ونقطة ضيق النقد'));
  assert.ok(memo.includes('نسبة تحقق المبيعات: 91.16%'));
  assert.ok(memo.includes('الاحتياطي اللازم'));
  const memoEmpty = decisionMemo({ business: 'مثال', planActual: E.planVsActual(proj, plan, []), current: {} });
  assert.ok(memoEmpty.includes('لا أسابيع فعلية مسجلة بعد'));
});

console.log('sector-v56: ' + passed + '/' + passed);
