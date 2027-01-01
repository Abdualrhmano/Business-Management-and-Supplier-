// v73: حساسية المخزون الحالي ومهلة التوريد من الفعلي الأسبوعي + قص عمود أدنى نقد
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
const stock = [150, 160, 170, 180, 160, 150, 170, 180];
const lead = [9, 10, 11, 10, 9, 10, 11, 10];
const weeks = stock.map((v, i) => ({ week: 'أسبوع ' + (i + 1),
  stockActual: v, leadTimeActual: lead[i] }));
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('ختم v75 وكسر كاش وعامل خدمة ولوحة حساسية', () => {
  const html = read('public/index.html'), sw = read('public/sw.js'),
    css = read('public/platform.css');
  assert.ok(html.includes('>v75<') && html.includes('إصدار v75') && html.includes('محسّن v75'));
  assert.ok(html.includes('جديد v75') && html.includes('intelStockLead') &&
    html.includes('حساسية المخزون الحالي ومهلة التوريد من فعليّك الأسبوعي'));
  assert.ok(html.includes('name="stockActual"') && html.includes('name="leadTimeActual"'));
  assert.ok(sw.includes('qarari-shell-v75'));
  for (const a of ['platform.css', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v75'), a);
  assert.ok(css.includes('.intel-stock-lead-panel') && css.includes('.stock-lead-table'));
});

check('بلا أسابيع: لا معايرة مختلقة وحساسية حول الحالي فقط', () => {
  const c = E.stockLeadSensitivity(proj, plan, { weeklyEntries: [], trials: 500 });
  assert.strictEqual(c.valid, true);
  assert.strictEqual(c.status, 'insufficient');
  assert.strictEqual(c.proposal, null);
  assert.strictEqual(c.applied, false);
  assert.ok(c.note.includes('لا معايرة مختلقة'));
  assert.strictEqual(c.scenarios.length, 5);
  assert.ok(!c.scenarios.some(s => s.id === 'proposed'));
});

check('٣ أسابيع لا تكفي لأي بُعد', () => {
  const c = E.stockLeadSensitivity(proj, plan,
    { weeklyEntries: weeks.slice(0, 3), trials: 500 });
  assert.strictEqual(c.status, 'insufficient');
  assert.strictEqual(c.stock.proposed, null);
  assert.strictEqual(c.leadTimeDays.proposed, null);
});

check('بُعد واحد جاهز: جزئي والمقترح يبقي الآخر على الحالي', () => {
  const stockOnly = weeks.map(w => ({ week: w.week, stockActual: w.stockActual }));
  const c = E.stockLeadSensitivity(proj, plan, { weeklyEntries: stockOnly, trials: 500 });
  assert.strictEqual(c.status, 'partial');
  assert.strictEqual(c.stock.ready, true);
  assert.strictEqual(c.leadTimeDays.ready, false);
  const prop = c.scenarios.find(s => s.id === 'proposed');
  assert.strictEqual(prop.leadTimeDays, 7);
  assert.strictEqual(c.proposal.leadTimeDays, null);
});

check('٨ أسابيع: معايرة كاملة بأرقام المثال', () => {
  const c = E.stockLeadSensitivity(proj, plan, { weeklyEntries: weeks, trials: 1000 });
  assert.strictEqual(c.status, 'full');
  assert.strictEqual(c.stock.observedMean, 165);
  assert.strictEqual(c.stock.proposed, 150);
  assert.strictEqual(c.stock.deltaPercent, 25);
  assert.strictEqual(c.leadTimeDays.observedMean, 10);
  assert.strictEqual(c.leadTimeDays.proposed, 9);
  assert.strictEqual(c.leadTimeDays.deltaPercent, 28.57);
  const prop = c.scenarios.find(s => s.id === 'proposed');
  assert.strictEqual(prop.stock, 150);
  assert.strictEqual(prop.leadTimeDays, 9);
  assert.strictEqual(prop.daysCover, 15);
  assert.strictEqual(prop.reorderPoint, 105);
});

check('انكماش المقترح بين الحالي والمشاهد', () => {
  const c = E.stockLeadSensitivity(proj, plan, { weeklyEntries: weeks, trials: 500 });
  assert.ok(c.stock.proposed > 120 && c.stock.proposed < c.stock.observedMean);
  assert.ok(c.leadTimeDays.proposed > 7 && c.leadTimeDays.proposed < c.leadTimeDays.observedMean);
});

check('الحالي يطابق expectedMonthlyNet ونقطة إعادة الطلب', () => {
  const c = E.stockLeadSensitivity(proj, plan, { weeklyEntries: weeks, trials: 500 });
  assert.strictEqual(c.current.net, E.expectedMonthlyNet(proj, plan));
  assert.strictEqual(c.current.net, 13236.5);
  assert.strictEqual(c.current.daysCover, 12);
  assert.strictEqual(c.current.reorderPoint, 84);
  assert.strictEqual(c.current.daysUntilReorder, 3.6);
  assert.strictEqual(c.current.stockValue, 22800);
});

check('حساسية نفاد باتجاهيها وعتبات خدمة متسقة', () => {
  const c = E.stockLeadSensitivity(proj, plan, { weeklyEntries: [], trials: 4000 });
  const by = id => c.scenarios.find(s => s.id === id);
  assert.ok(by('stock-down').stockoutProbability > c.current.stockoutProbability);
  assert.ok(by('lead-up').stockoutProbability > c.current.stockoutProbability);
  assert.ok(by('stock-up').deltaVsCurrent < 0); // احتفاظ إضافي بلا مكسب مختلق
  assert.strictEqual(by('stock-up').deltaVsCurrent, -112.5);
  assert.strictEqual(c.flip.stockForService, 84);
  assert.strictEqual(c.flip.extraStockForService, 0);
  assert.strictEqual(c.flip.maxLeadForService, 10.41);
  // عند مخزون عتبة الخدمة يتحقق احتمال نفاد ≤٥٪ فعلًا
  const at = E.stockLeadSensitivity({ ...proj, currentStock: c.flip.stockForService },
    plan, { weeklyEntries: [], trials: 4000 });
  assert.ok(at.current.stockoutProbability <= 5, at.current.stockoutProbability);
  // مخزون منخفض: العجز يلتهم الصافي فعلًا
  const low = E.stockLeadSensitivity({ ...proj, currentStock: 40 },
    E.currentPlan({ ...proj, currentStock: 40 }), { weeklyEntries: [], trials: 1000 });
  assert.strictEqual(low.current.expectedShortage, 30);
  assert.ok(low.scenarios.find(s => s.id === 'lead-down').deltaVsCurrent > 1000);
  assert.strictEqual(low.flip.extraStockForService, 44);
});

check('مخزون صفر معلن: خطوة طلب أسبوع بدل نسبة من صفر', () => {
  const c = E.stockLeadSensitivity({ ...proj, currentStock: 0 },
    E.currentPlan({ ...proj, currentStock: 0 }), { weeklyEntries: [], trials: 1000 });
  const by = id => c.scenarios.find(s => s.id === id);
  assert.strictEqual(by('stock-up').name, 'مخزون أعلى طلب أسبوع');
  assert.strictEqual(by('stock-up').stock, 70);
  assert.strictEqual(c.current.stockoutProbability, 100);
  assert.strictEqual(c.current.expectedShortage, 70);
  assert.ok(by('stock-up').stockoutProbability < 100);
});

check('مصادر مشاهدة تُقبل: صريح وبدائل، وصفر مخزون صريح يُحسب', () => {
  const c = E.stockLeadSensitivity(proj, plan, { weeklyEntries: weeks, trials: 500 });
  assert.strictEqual(c.rows[0].stockSource, 'مخزون حالي سجلته');
  assert.strictEqual(c.rows[0].leadSource, 'مهلة توريد سجلتها');
  const alt = weeks.map((w, i) => ({ week: w.week, stock: stock[i], leadDays: lead[i] }));
  const c2 = E.stockLeadSensitivity(proj, plan, { weeklyEntries: alt, trials: 500 });
  assert.strictEqual(c2.stock.observedMean, 165);
  const zeros = weeks.map(w => ({ week: w.week, stockActual: 0 }));
  const c3 = E.stockLeadSensitivity(proj, plan, { weeklyEntries: zeros, trials: 200 });
  assert.strictEqual(c3.stock.weeks, 8);
  assert.strictEqual(c3.stock.observedMean, 0);
});

check('نفس البذرة تعيد الاحتمالات حرفيًا والتحليلي قريب من المحاكاة', () => {
  const a = E.stockLeadSensitivity(proj, plan, { weeklyEntries: weeks, trials: 4000 });
  const b = E.stockLeadSensitivity(proj, plan, { weeklyEntries: weeks, trials: 4000 });
  assert.deepStrictEqual(a.scenarios.map(s => s.stockoutSimProbability),
    b.scenarios.map(s => s.stockoutSimProbability));
  assert.deepStrictEqual(a.scenarios.map(s => s.medianNet),
    b.scenarios.map(s => s.medianNet));
  for (const s of a.scenarios)
    assert.ok(Math.abs(s.stockoutProbability - s.stockoutSimProbability) <= 1,
      s.id + ' ' + s.stockoutProbability + '/' + s.stockoutSimProbability);
});

check('اقتراح بموافقة بلا تطبيق ومدخلاتك لا تتغير', () => {
  const before = JSON.stringify(proj);
  const c = E.stockLeadSensitivity(proj, plan, { weeklyEntries: weeks, trials: 500 });
  assert.strictEqual(c.applied, false);
  assert.strictEqual(c.requiresApproval, true);
  assert.strictEqual(c.proposal.applied, false);
  assert.strictEqual(JSON.stringify(proj), before);
});

check('نقد ١٠٠٪ برأس مال صفر مع تفسير', () => {
  const c = E.stockLeadSensitivity({ ...proj, capital: 0 }, plan,
    { weeklyEntries: weeks, trials: 500 });
  assert.strictEqual(c.current.cashNegativeProbability, 100);
  assert.ok(c.cashExplanation.includes('رأس مالك المعلن صفر'));
});

check('شاذات بلا NaN/Infinity ومدخلات غير صالحة', () => {
  const bad = E.stockLeadSensitivity({ sellPrice: 0, monthlyDemand: 0 }, null, {});
  assert.strictEqual(bad.valid, false);
  const junk = [{}, null, { stockActual: -5, leadTimeActual: -2 },
    { stockActual: 1e12, leadTimeActual: 1e6 }, ...weeks];
  const c = E.stockLeadSensitivity(proj, plan, { weeklyEntries: junk, trials: 500 });
  const flat = JSON.stringify(c);
  assert.ok(!flat.includes('NaN') && !flat.includes('Infinity'));
  assert.ok(c.rejectedCount >= 2);
});

check('عيب جهاز v72: عمود أدنى نقد يلفّ داخل خليته لا يُقصّ', () => {
  const css = read('public/platform.css'), intel = read('public/intelligence.js');
  assert.ok(css.includes('.capital-reserve-table td:last-child'));
  assert.ok(css.includes('white-space:normal;overflow-wrap:anywhere'));
  assert.ok(!intel.includes('<span class="nowrap">أدنى نقد وسيط'));
  assert.ok(intel.includes("'<td>أدنى نقد وسيط ' + money(s.medianMinCash)"));
});

check('واجهة ومذكرة وبحث ووثيقة وجاهزية تالية موثقة', () => {
  const intel = read('public/intelligence.js'), core = read('public/platform-core.js'),
    doc = read('docs/sector-plan-v52-ar.md'), js = read('public/platform.js');
  assert.ok(intel.includes('renderStockLead') && intel.includes('stockLeadSensitivity'));
  assert.ok(intel.includes('حساسية المخزون الحالي ومهلة التوريد من فعليّك الأسبوعي'));
  assert.ok(intel.includes('stockLead: lastStockLead'));
  assert.ok(core.includes('حساسية مخزون مهلة توريد') && core.includes('مقترح مخزون'));
  assert.ok(js.includes('stockActual: o.stockActual') && js.includes('leadTimeActual: o.leadTimeActual'));
  assert.ok(doc.includes('v73') && doc.includes('stockLeadSensitivity'));
  assert.ok(doc.includes('واجهة إنجليزية كاملة وتسهيل مبتدئين'));
  assert.ok(doc.includes('v74 — جاهزية الاستخدام الفعلي'));
});

console.log('sector-v73: ' + passed + '/' + passed + ' ناجح');
