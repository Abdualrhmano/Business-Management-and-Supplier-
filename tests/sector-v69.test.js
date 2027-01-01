// v69: حساسية الرسوم والشحن من الفعلي الأسبوعي + إبراز الصفر المشرقي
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
const fees = [3, 3.2, 3.4, 3.6, 3.5, 3.3, 3.4, 3.6];
const fixed = [6, 6, 7, 7, 6, 7, 6, 7];
const ship = [44, 46, 48, 50, 47, 45, 48, 52];
const weeks = fees.map((f, i) => ({ week: 'أسبوع ' + (i + 1), orders: 70,
  sales: 70 * 399, feePercent: f, feeFixed: fixed[i], shippingPerUnit: ship[i] }));
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('ختم v76 وكسر كاش وعامل خدمة ولوحة حساسية', () => {
  const html = read('public/index.html'), sw = read('public/sw.js'),
    css = read('public/platform.css');
  assert.ok(html.includes('>v76<') && html.includes('إصدار v76') && html.includes('محسّن v76'));
  assert.ok(html.includes('جديد v76') && html.includes('intelFeesShipping') &&
    html.includes('حساسية الرسوم والشحن من فعليّك الأسبوعي'));
  assert.ok(html.includes('name="feePercent"') && html.includes('name="feeFixed"') &&
    html.includes('name="shippingPerUnit"'));
  assert.ok(sw.includes('qarari-shell-v76'));
  for (const a of ['platform.css', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v76'), a);
  assert.ok(css.includes('.intel-fees-shipping-panel') && css.includes('.fees-shipping-table'));
});

check('بلا أسابيع: لا معايرة مختلقة وحساسية حول الحالي فقط', () => {
  const c = E.feesShippingSensitivity(proj, plan, { weeklyEntries: [], trials: 500 });
  assert.strictEqual(c.valid, true);
  assert.strictEqual(c.status, 'insufficient');
  assert.strictEqual(c.proposal, null);
  assert.strictEqual(c.applied, false);
  assert.ok(c.note.includes('لا معايرة مختلقة'));
  assert.strictEqual(c.scenarios.length, 5);
  assert.ok(!c.scenarios.some(s => s.id === 'proposed'));
});

check('٣ أسابيع لا تكفي لأي بُعد', () => {
  const c = E.feesShippingSensitivity(proj, plan,
    { weeklyEntries: weeks.slice(0, 3), trials: 500 });
  assert.strictEqual(c.status, 'insufficient');
  assert.strictEqual(c.feePercent.proposed, null);
  assert.strictEqual(c.feeFixed.proposed, null);
  assert.strictEqual(c.shipping.proposed, null);
});

check('بُعد واحد جاهز: جزئي والمقترح يبقي الباقي على الحالي', () => {
  const shipOnly = weeks.map(w => ({ week: w.week, orders: w.orders,
    shippingPerUnit: w.shippingPerUnit }));
  const c = E.feesShippingSensitivity(proj, plan, { weeklyEntries: shipOnly, trials: 500 });
  assert.strictEqual(c.status, 'partial');
  assert.strictEqual(c.shipping.ready, true);
  assert.strictEqual(c.feePercent.ready, false);
  const prop = c.scenarios.find(s => s.id === 'proposed');
  assert.strictEqual(prop.feePercent, 2.5);
  assert.strictEqual(prop.feeFixed, 5);
  assert.strictEqual(c.proposal.feePercent, null);
});

check('٨ أسابيع: معايرة كاملة بأرقام المثال', () => {
  const c = E.feesShippingSensitivity(proj, plan, { weeklyEntries: weeks, trials: 1000 });
  assert.strictEqual(c.status, 'full');
  assert.strictEqual(c.feePercent.observedMean, 3.38);
  assert.strictEqual(c.feePercent.proposed, 3.08);
  assert.strictEqual(c.feePercent.deltaPoints, 0.58);
  assert.strictEqual(c.feeFixed.observedMean, 6.5);
  assert.strictEqual(c.feeFixed.proposed, 6);
  assert.strictEqual(c.shipping.observedMean, 47.5);
  assert.strictEqual(c.shipping.proposed, 45);
  assert.strictEqual(c.shipping.deltaPercent, 12.5);
  const prop = c.scenarios.find(s => s.id === 'proposed');
  assert.strictEqual(prop.net, 10740.5);
  assert.strictEqual(prop.deltaVsCurrent, -2496);
});

check('انكماش المقترح بين الحالي والمشاهد', () => {
  const c = E.feesShippingSensitivity(proj, plan, { weeklyEntries: weeks, trials: 500 });
  assert.ok(c.feePercent.proposed > 2.5 && c.feePercent.proposed < c.feePercent.observedMean);
  assert.ok(c.feeFixed.proposed > 5 && c.feeFixed.proposed < c.feeFixed.observedMean);
  assert.ok(c.shipping.proposed > 40 && c.shipping.proposed < c.shipping.observedMean);
});

check('الحالي يطابق expectedMonthlyNet حرفيًا', () => {
  const c = E.feesShippingSensitivity(proj, plan, { weeklyEntries: weeks, trials: 500 });
  assert.strictEqual(c.current.net, E.expectedMonthlyNet(proj, plan));
  assert.strictEqual(c.current.net, 13236.5);
  assert.strictEqual(c.current.profitUnit, 89.13);
});

check('حساسية باتجاهيها وحدّا انقلاب متسقان', () => {
  const c = E.feesShippingSensitivity(proj, plan, { weeklyEntries: weeks, trials: 500 });
  const by = id => c.scenarios.find(s => s.id === id);
  assert.ok(by('fees-down').net > c.current.net && by('fees-up').net < c.current.net);
  assert.ok(by('shipping-down').net > c.current.net && by('shipping-up').net < c.current.net);
  assert.strictEqual(by('shipping-down').deltaVsCurrent, 3000);
  assert.strictEqual(by('shipping-up').deltaVsCurrent, -3000);
  assert.strictEqual(c.flip.feeIncreasePointsToZeroProfit, 22.34);
  assert.strictEqual(c.flip.shippingIncreasePercentToZeroProfit, 222.83);
  assert.strictEqual(c.flip.netPerFeePoint, -1197);
  assert.strictEqual(c.flip.netPerShippingPound, -300);
  const atFlip = E.feesShippingSensitivity(
    { ...proj, shipping: 40 * (1 + c.flip.shippingIncreasePercentToZeroProfit / 100) },
    plan, { weeklyEntries: [], trials: 200 });
  assert.ok(Math.abs(atFlip.current.profitUnit) < 0.1, atFlip.current.profitUnit);
});

check('إجماليات مستنتجة تُقبل: رسوم÷مبيعات وشحن÷طلبات', () => {
  const totals = weeks.map((w, i) => ({ week: w.week, orders: 70, sales: 70 * 399,
    feesTotal: 70 * 399 * fees[i] / 100, shippingTotal: 70 * ship[i] }));
  const c = E.feesShippingSensitivity(proj, plan, { weeklyEntries: totals, trials: 500 });
  assert.strictEqual(c.feePercent.observedMean, 3.38);
  assert.strictEqual(c.shipping.observedMean, 47.5);
  assert.strictEqual(c.rows[0].feeSource, 'مستنتجة إجمالي رسوم÷مبيعات');
  assert.strictEqual(c.rows[0].shippingSource, 'مستنتج إجمالي شحن÷طلبات');
});

check('نفس البذرة تعيد الاحتمالات حرفيًا', () => {
  const a = E.feesShippingSensitivity(proj, plan, { weeklyEntries: weeks, trials: 1000 });
  const b = E.feesShippingSensitivity(proj, plan, { weeklyEntries: weeks, trials: 1000 });
  assert.deepStrictEqual(a.scenarios.map(s => s.expectedNet),
    b.scenarios.map(s => s.expectedNet));
  assert.deepStrictEqual(a.scenarios.map(s => s.cashNegativeProbability),
    b.scenarios.map(s => s.cashNegativeProbability));
});

check('اقتراح بموافقة بلا تطبيق ومدخلاتك لا تتغير', () => {
  const before = JSON.stringify(proj);
  const c = E.feesShippingSensitivity(proj, plan, { weeklyEntries: weeks, trials: 500 });
  assert.strictEqual(c.applied, false);
  assert.strictEqual(c.requiresApproval, true);
  assert.strictEqual(c.proposal.applied, false);
  assert.strictEqual(JSON.stringify(proj), before);
});

check('نقد ١٠٠٪ برأس مال صفر مع تفسير', () => {
  const c = E.feesShippingSensitivity({ ...proj, capital: 0 }, plan,
    { weeklyEntries: weeks, trials: 500 });
  assert.strictEqual(c.current.cashNegativeProbability, 100);
  assert.ok(c.cashExplanation.includes('رأس مالك المعلن صفر'));
});

check('شاذات بلا NaN/Infinity ومدخلات غير صالحة', () => {
  const bad = E.feesShippingSensitivity({ sellPrice: 0, monthlyDemand: 0 }, null, {});
  assert.strictEqual(bad.valid, false);
  const junk = [{}, null, { orders: 'x', feePercent: -5, shippingPerUnit: -2 },
    { orders: 10, feePercent: 1e9, shippingPerUnit: 1e9 },
    ...weeks];
  const c = E.feesShippingSensitivity(proj, plan, { weeklyEntries: junk, trials: 500 });
  const flat = JSON.stringify(c);
  assert.ok(!flat.includes('NaN') && !flat.includes('Infinity'));
  assert.ok(c.rejectedCount >= 2);
});

check('عيب جهاز v68: صفر مشرقي بارز لا نقطة تعداد', () => {
  const css = read('public/platform.css'), intel = read('public/intelligence.js');
  assert.ok(css.includes('.zero-digit{font-size:1.05em;font-weight:600;font-family:inherit')); // v72: مدمج بصريًا بلا فقد وضوح
  assert.ok(intel.includes('zeroWrap') && intel.includes('class="zero-digit"'));
  // الصفر وحده يُلفّ، والأرقام الأكبر لا تُمس
  assert.ok(intel.includes("t === '٠' ? '<span class=\"zero-digit\">0</span>' : t"));
});

check('واجهة ومذكرة وبحث ووثيقة', () => {
  const intel = read('public/intelligence.js'), core = read('public/platform-core.js'),
    doc = read('docs/sector-plan-v52-ar.md'), js = read('public/platform.js');
  assert.ok(intel.includes('renderFeesShipping') && intel.includes('feesShippingSensitivity'));
  assert.ok(intel.includes('حساسية الرسوم والشحن من فعليّك الأسبوعي'));
  assert.ok(intel.includes('feesShipping: lastFeesShipping'));
  assert.ok(core.includes('حساسية رسوم شحن') && core.includes('مقترح شحن'));
  assert.ok(js.includes('shippingPerUnit: o.shippingPerUnit'));
  assert.ok(doc.includes('v69') && doc.includes('feesShippingSensitivity'));
});

console.log('sector-v69: ' + passed + '/' + passed + ' ناجح');
