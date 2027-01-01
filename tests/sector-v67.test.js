// v69: معايرة المرونة/الطلب من الفعلي الأسبوعي + إصلاح عيوب جهاز v66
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
const prices = [359, 379, 399, 419, 439, 379, 359, 419];
const weeks = prices.map((pr, i) => {
  const orders = Math.round(80 * Math.pow(pr / 399, -1.8));
  return { week: 'أسبوع ' + (i + 1), orders, sales: orders * pr, price: pr };
});
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('ختم v80 وكسر كاش وعامل خدمة ولوحة معايرة', () => {
  const html = read('public/index.html'), sw = read('public/sw.js'), css = read('public/platform.css');
  assert.ok(html.includes('>v80<') && html.includes('إصدار v80') && html.includes('محسّن v80'));
  assert.ok(html.includes('جديد v80') && html.includes('intelCalibration') &&
    html.includes('معايرة المرونة والطلب من فعليّك الأسبوعي'));
  assert.ok(sw.includes('qarari-shell-v80'));
  for (const a of ['platform.css', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v80'), a);
  assert.ok(css.includes('.intel-calibration-panel') && css.includes('.calibration-table'));
  assert.ok(html.includes('name="price"') && html.includes('لمعايرة المرونة'));
});

check('بلا أسابيع: لا معايرة مختلقة واقتراح null', () => {
  const c = E.elasticityCalibration(proj, plan, { weeklyEntries: [], trials: 500 });
  assert.strictEqual(c.valid, true);
  assert.strictEqual(c.status, 'insufficient');
  assert.strictEqual(c.weeks, 0);
  assert.strictEqual(c.proposal, null);
  assert.strictEqual(c.proposed, null);
  assert.strictEqual(c.applied, false);
  assert.ok(c.note.includes('لا معايرة مختلقة'));
});

check('ثلاثة أسابيع لا تكفي لاقتراح طلب', () => {
  const c = E.elasticityCalibration(proj, plan, { weeklyEntries: weeks.slice(0, 3), trials: 500 });
  assert.strictEqual(c.status, 'insufficient');
  assert.strictEqual(c.demand.ready, false);
  assert.strictEqual(c.demand.proposed, null);
});

check('خمسة أسابيع: طلب مقترح ومرونة مرفوضة بسبب صريح', () => {
  const c = E.elasticityCalibration(proj, plan, { weeklyEntries: weeks.slice(0, 5), trials: 500 });
  assert.strictEqual(c.status, 'demand-only');
  assert.ok(c.demand.proposed > 0);
  assert.strictEqual(c.elasticity.ready, false);
  assert.strictEqual(c.elasticity.proposed, null);
  assert.ok(c.elasticity.reasons.some(r => r.includes('٦') || r.includes('6')));
  assert.strictEqual(c.proposal.elasticity, null);
});

check('ثمانية أسابيع بسعر متغير: معايرة كاملة بأرقام مثال', () => {
  const c = E.elasticityCalibration(proj, plan, { weeklyEntries: weeks, trials: 1000 });
  assert.strictEqual(c.status, 'full');
  assert.strictEqual(c.weeks, 8);
  assert.strictEqual(c.demand.observedMonthlyMean, 358.85);
  assert.strictEqual(c.demand.proposed, 339.23);
  assert.strictEqual(c.elasticity.regression.slope, -1.84);
  assert.strictEqual(c.elasticity.proposed, -1.57);
  assert.ok(c.elasticity.regression.ciLow < c.elasticity.regression.slope);
  assert.ok(c.elasticity.regression.ciHigh > c.elasticity.regression.slope);
  console.log('  مثال: طلب مشاهد ' + c.demand.observedMonthlyMean +
    ' ومقترح ' + c.demand.proposed + '، ميل ' + c.elasticity.regression.slope +
    ' ومرونة مقترحة ' + c.elasticity.proposed + '، صافي حالي ' + c.current.net +
    ' ومقترح ' + c.proposed.net + ' وفرق ' + c.proposed.deltaVsCurrent);
});

check('المقترح منكمش بين الحالي والمشاهد لا قفزة كاملة', () => {
  const c = E.elasticityCalibration(proj, plan, { weeklyEntries: weeks, trials: 500 });
  assert.ok(c.demand.proposed > c.currentBase.expectedDemand);
  assert.ok(c.demand.proposed < c.demand.observedMonthlyMean);
  assert.ok(c.elasticity.proposed < c.currentBase.elasticity);
  assert.ok(c.elasticity.proposed > c.elasticity.regression.slope);
  assert.ok(c.demand.ci95.low < c.demand.observedMonthlyMean);
  assert.ok(c.demand.ci95.high > c.demand.observedMonthlyMean);
});

check('سعر ثابت عبر الأسابيع: لا مرونة رغم كثرة الأسابيع', () => {
  const flat = Array.from({ length: 8 }, (_, i) =>
    ({ week: 'أسبوع ' + (i + 1), orders: 70 + i, sales: (70 + i) * 399, price: 399 }));
  const c = E.elasticityCalibration(proj, plan, { weeklyEntries: flat, trials: 500 });
  assert.strictEqual(c.status, 'demand-only');
  assert.strictEqual(c.elasticity.priceSpreadPercent, 0);
  assert.ok(c.elasticity.reasons.length >= 2);
});

check('سعر مستنتج مبيعات÷طلبات يعمل بلا حقل سعر', () => {
  const noPrice = weeks.map(w => ({ week: w.week, orders: w.orders, sales: w.sales }));
  const c = E.elasticityCalibration(proj, plan, { weeklyEntries: noPrice, trials: 500 });
  assert.strictEqual(c.status, 'full');
  assert.ok(c.rows.every(r => r.priceSource.includes('مستنتج')));
});

check('ميل موجب شاذ يُرفض ولا يُقترح', () => {
  const weird = prices.map((pr, i) => ({ week: 'أسبوع ' + (i + 1),
    orders: Math.round(80 * Math.pow(pr / 399, 1.5)), sales: 0, price: pr }));
  const c = E.elasticityCalibration(proj, plan, { weeklyEntries: weird, trials: 500 });
  assert.strictEqual(c.elasticity.ready, false);
  assert.strictEqual(c.elasticity.proposed, null);
  assert.ok(c.elasticity.reasons.some(r => r.includes('خارج مدى')));
});

check('احتمالات الحالية والمقترحة ونفس البذرة تعيد نفسها', () => {
  const a = E.elasticityCalibration(proj, plan, { weeklyEntries: weeks, trials: 1000 });
  const b = E.elasticityCalibration(proj, plan, { weeklyEntries: weeks, trials: 1000 });
  assert.strictEqual(a.current.net, E.expectedMonthlyNet(proj, plan));
  assert.strictEqual(a.proposed.expectedNet, b.proposed.expectedNet);
  assert.strictEqual(a.current.lossProbability, b.current.lossProbability);
  assert.ok(a.proposed.net > a.current.net);
  assert.strictEqual(a.priceSensitivity.length, 2);
  assert.ok(a.priceSensitivity[0].demandProposedElasticity >
    a.priceSensitivity[0].demandPriorElasticity);
  assert.ok(a.priceSensitivity[1].demandProposedElasticity <
    a.priceSensitivity[1].demandPriorElasticity);
});

check('اقتراح بموافقة فقط ولا تطبيق تلقائي أبدًا', () => {
  const c = E.elasticityCalibration(proj, plan, { weeklyEntries: weeks, trials: 500 });
  assert.strictEqual(c.applied, false);
  assert.strictEqual(c.requiresApproval, true);
  assert.strictEqual(c.proposal.applied, false);
  assert.strictEqual(c.proposal.requiresApproval, true);
  assert.ok(c.proposal.instruction.includes('لم نطبّق'));
  assert.strictEqual(proj.monthlyDemand, 300);
  assert.strictEqual(proj.elasticity, -1.2);
});

check('رأس مال صفر: نقد سالب ١٠٠٪ مع تفسير', () => {
  const c = E.elasticityCalibration({ ...proj, capital: 0 }, plan,
    { weeklyEntries: weeks, trials: 500 });
  assert.strictEqual(c.current.cashNegativeProbability, 100);
  assert.ok(c.cashExplanation && c.cashExplanation.includes('ليس حكم خسارة'));
});

check('مدخلات غير صالحة وشاذات بلا NaN/Infinity', () => {
  const bad = E.elasticityCalibration({ sellPrice: 0, monthlyDemand: 0 }, null, {});
  assert.strictEqual(bad.valid, false);
  const junk = [null, {}, { orders: -5 }, { orders: 'x', sales: 'y' },
    ...weeks, { week: 'شاذ', orders: 1e12, sales: 1e12, price: 1e9 }];
  const c = E.elasticityCalibration(proj, plan, { weeklyEntries: junk, trials: 500 });
  assert.ok(c.rejectedCount >= 4);
  const s = JSON.stringify(c);
  assert.ok(!s.includes('NaN') && !s.includes('Infinity'));
});

check('عيوب جهاز v66: شريط لاصق أوسع ووسم توقيت بارز', () => {
  const css = read('public/platform.css'), intel = read('public/intelligence.js');
  assert.ok(css.includes('--sticky-offset:190px'));
  assert.ok(css.includes('.timing-tag'));
  assert.ok(intel.includes('class="timing-tag">توقيت لا يفرق'));
  assert.ok(!intel.includes('class="nowrap">توقيت لا يفرق'));
});

check('واجهة ومذكرة وبحث ووثيقة', () => {
  const intel = read('public/intelligence.js'), core = read('public/platform-core.js'),
    doc = read('docs/sector-plan-v52-ar.md'), plat = read('public/platform.js');
  assert.ok(intel.includes('renderCalibration') && intel.includes('elasticityCalibration'));
  assert.ok(intel.includes('## معايرة المرونة والطلب من فعليّك الأسبوعي'));
  assert.ok(intel.includes('calibration: lastCalibration'));
  assert.ok(core.includes('معايرة مرونة'));
  assert.ok(plat.includes('price: Number(o.price)'));
  assert.ok(doc.includes('v69') && doc.includes('elasticityCalibration'));
});

console.log('sector-v69: ' + passed + '/' + passed);
