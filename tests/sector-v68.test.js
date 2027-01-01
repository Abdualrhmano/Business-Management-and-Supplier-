// v68: حساسية التكلفة والمرتجعات من الفعلي الأسبوعي + ضغط الشريط اللاصق
const assert = require('assert');
const fs = require('fs');
const read = p => fs.readFileSync(p, 'utf8');
const E = require('../public/sim-engine.js');
const proj = { sellPrice: 399, productCost: 180, packaging: 10, shipping: 40, feeFixed: 5,
  adPerSale: 25, feePercent: 2.5, returnRatePercent: 10, monthlyDemand: 300, capacity: 600,
  marketingBudget: 5000, fixedMonthly: 8000, capital: 60000, currentStock: 120,
  leadTimeDays: 7, elasticity: -1.2, holdingRatePercent: 25, orderCost: 200,
  seasonality: 'ثابتة' };
const plan = E.currentPlan(proj);
const costs = [190, 195, 198, 202, 200, 196, 199, 204];
const rets = [9, 11, 12, 13, 12, 11, 12, 14];
const weeks = costs.map((c, i) => ({ week: 'أسبوع ' + (i + 1), orders: 70,
  sales: 70 * 399, productCost: c, returns: Math.round(70 * rets[i] / 100) }));
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('ختم v68 وكسر كاش وعامل خدمة ولوحة حساسية', () => {
  const html = read('public/index.html'), sw = read('public/sw.js'),
    css = read('public/platform.css');
  assert.ok(html.includes('>v68<') && html.includes('إصدار v68') && html.includes('محسّن v68'));
  assert.ok(html.includes('جديد v68') && html.includes('intelCostReturns') &&
    html.includes('حساسية التكلفة والمرتجعات من فعليّك الأسبوعي'));
  assert.ok(sw.includes('qarari-shell-v68'));
  for (const a of ['platform.css', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v68'), a);
  assert.ok(css.includes('.intel-cost-returns-panel') && css.includes('.cost-returns-table'));
});

check('بلا أسابيع: لا معايرة مختلقة وحساسية حول الحالي فقط', () => {
  const c = E.costReturnsSensitivity(proj, plan, { weeklyEntries: [], trials: 500 });
  assert.strictEqual(c.valid, true);
  assert.strictEqual(c.status, 'insufficient');
  assert.strictEqual(c.proposal, null);
  assert.strictEqual(c.applied, false);
  assert.ok(c.note.includes('لا معايرة مختلقة'));
  assert.strictEqual(c.scenarios.length, 5);
  assert.ok(!c.scenarios.some(s => s.id === 'proposed'));
});

check('٣ أسابيع لا تكفي لأي بُعد', () => {
  const c = E.costReturnsSensitivity(proj, plan,
    { weeklyEntries: weeks.slice(0, 3), trials: 500 });
  assert.strictEqual(c.status, 'insufficient');
  assert.strictEqual(c.cost.proposed, null);
  assert.strictEqual(c.returns.proposed, null);
});

check('بُعد واحد جاهز: جزئي والمقترح يبقي الآخر على الحالي', () => {
  const costOnly = weeks.map(w => ({ week: w.week, orders: w.orders, productCost: w.productCost }));
  const c = E.costReturnsSensitivity(proj, plan, { weeklyEntries: costOnly, trials: 500 });
  assert.strictEqual(c.status, 'partial');
  assert.strictEqual(c.cost.ready, true);
  assert.strictEqual(c.returns.ready, false);
  const prop = c.scenarios.find(s => s.id === 'proposed');
  assert.strictEqual(prop.returnRatePercent, 10);
  assert.strictEqual(c.proposal.returnRatePercent, null);
});

check('٨ أسابيع: معايرة كاملة بأرقام المثال', () => {
  const c = E.costReturnsSensitivity(proj, plan, { weeklyEntries: weeks, trials: 1000 });
  assert.strictEqual(c.status, 'full');
  assert.strictEqual(c.cost.observedMean, 198);
  assert.strictEqual(c.cost.proposed, 192);
  assert.strictEqual(c.cost.deltaPercent, 6.67);
  assert.strictEqual(c.returns.observedMean, 11.61);
  assert.strictEqual(c.returns.proposed, 11.07);
  assert.strictEqual(c.returns.deltaPoints, 1.07);
  const prop = c.scenarios.find(s => s.id === 'proposed');
  assert.strictEqual(prop.net, 8322);
  assert.strictEqual(prop.deltaVsCurrent, -4914.5);
});

check('انكماش المقترح بين الحالي والمشاهد', () => {
  const c = E.costReturnsSensitivity(proj, plan, { weeklyEntries: weeks, trials: 500 });
  assert.ok(c.cost.proposed > 180 && c.cost.proposed < c.cost.observedMean);
  assert.ok(c.returns.proposed > 10 && c.returns.proposed < c.returns.observedMean);
});

check('الحالي يطابق expectedMonthlyNet حرفيًا', () => {
  const c = E.costReturnsSensitivity(proj, plan, { weeklyEntries: weeks, trials: 500 });
  assert.strictEqual(c.current.net, E.expectedMonthlyNet(proj, plan));
  assert.strictEqual(c.current.net, 13236.5);
  assert.strictEqual(c.current.profitUnit, 89.13);
});

check('حساسية باتجاهيها وحدّا انقلاب متسقان', () => {
  const c = E.costReturnsSensitivity(proj, plan, { weeklyEntries: weeks, trials: 500 });
  const by = id => c.scenarios.find(s => s.id === id);
  assert.ok(by('cost-down').net > c.current.net && by('cost-up').net < c.current.net);
  assert.ok(by('returns-down').net > c.current.net && by('returns-up').net < c.current.net);
  assert.strictEqual(by('cost-down').deltaVsCurrent, 5450.25);
  assert.strictEqual(by('returns-up').deltaVsCurrent, -5988);
  assert.strictEqual(c.flip.costIncreasePercentToZeroProfit, 49.52);
  assert.strictEqual(c.flip.returnsIncreasePointsToZeroProfit, 22.34);
  assert.strictEqual(c.flip.netPerCostPound, -300);
  assert.strictEqual(c.flip.netPerReturnsPoint, -1197);
  // عند حد الانقلاب ربح الوحدة صفر تقريبًا
  const atFlip = E.costReturnsSensitivity(
    { ...proj, productCost: 180 * (1 + c.flip.costIncreasePercentToZeroProfit / 100) },
    plan, { weeklyEntries: [], trials: 200 });
  assert.ok(Math.abs(atFlip.current.profitUnit) < 0.1, atFlip.current.profitUnit);
});

check('نسبة مرتجعات مسجلة مباشرة تُقبل', () => {
  const direct = weeks.map((w, i) => ({ week: w.week, orders: 70,
    productCost: w.productCost, returnRatePercent: rets[i] }));
  const c = E.costReturnsSensitivity(proj, plan, { weeklyEntries: direct, trials: 500 });
  assert.strictEqual(c.returns.observedMean, 11.75);
  assert.strictEqual(c.rows[0].returnSource, 'نسبة سجلتها');
});

check('نفس البذرة تعيد الاحتمالات حرفيًا', () => {
  const a = E.costReturnsSensitivity(proj, plan, { weeklyEntries: weeks, trials: 1000 });
  const b = E.costReturnsSensitivity(proj, plan, { weeklyEntries: weeks, trials: 1000 });
  assert.deepStrictEqual(a.scenarios.map(s => s.expectedNet),
    b.scenarios.map(s => s.expectedNet));
  assert.deepStrictEqual(a.scenarios.map(s => s.cashNegativeProbability),
    b.scenarios.map(s => s.cashNegativeProbability));
});

check('اقتراح بموافقة بلا تطبيق ومدخلاتك لا تتغير', () => {
  const before = JSON.stringify(proj);
  const c = E.costReturnsSensitivity(proj, plan, { weeklyEntries: weeks, trials: 500 });
  assert.strictEqual(c.applied, false);
  assert.strictEqual(c.requiresApproval, true);
  assert.strictEqual(c.proposal.applied, false);
  assert.strictEqual(JSON.stringify(proj), before);
});

check('نقد ١٠٠٪ برأس مال صفر مع تفسير', () => {
  const c = E.costReturnsSensitivity({ ...proj, capital: 0 }, plan,
    { weeklyEntries: weeks, trials: 500 });
  assert.strictEqual(c.current.cashNegativeProbability, 100);
  assert.ok(c.cashExplanation.includes('رأس مالك المعلن صفر'));
});

check('شاذات بلا NaN/Infinity ومدخلات غير صالحة', () => {
  const bad = E.costReturnsSensitivity({ sellPrice: 0, monthlyDemand: 0 }, null, {});
  assert.strictEqual(bad.valid, false);
  const junk = [{}, null, { orders: 'x', productCost: -5, returns: -2 },
    { orders: 10, productCost: 1e9, returns: 9999 },
    ...weeks];
  const c = E.costReturnsSensitivity(proj, plan, { weeklyEntries: junk, trials: 500 });
  const flat = JSON.stringify(c);
  assert.ok(!flat.includes('NaN') && !flat.includes('Infinity'));
  assert.ok(c.rejectedCount >= 2);
});

check('ملحوظة جهاز v67: شريط لاصق مضغوط وإخفاء بنزول متراكم', () => {
  const css = read('public/platform.css'), js = read('public/platform.js');
  assert.ok(css.includes('.topbar-inner{padding-block:8px}'));
  assert.ok(css.includes('.logo{width:40px;height:40px'));
  assert.ok(css.includes('.tabbar a{min-height:44px;padding-block:8px}'));
  assert.ok(css.includes('--sticky-offset:190px'));
  assert.ok(js.includes('downAccum > 24'));
});

check('واجهة ومذكرة وبحث ووثيقة', () => {
  const intel = read('public/intelligence.js'), core = read('public/platform-core.js'),
    doc = read('docs/sector-plan-v52-ar.md');
  assert.ok(intel.includes('renderCostReturns') && intel.includes('costReturnsSensitivity'));
  assert.ok(intel.includes('حساسية التكلفة والمرتجعات من فعليّك الأسبوعي'));
  assert.ok(core.includes('حساسية تكلفة') && core.includes('حد انقلاب الربح'));
  assert.ok(doc.includes('v68') && doc.includes('costReturnsSensitivity'));
});

console.log('sector-v68: ' + passed + '/' + passed + ' ناجح');
