// v70: حساسية التغليف والإعلان لكل بيعة من الفعلي الأسبوعي + موضع ٪ في أسماء الصفوف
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
const pack = [12, 13, 14, 15, 13, 12, 14, 15];
const ad = [28, 30, 32, 34, 31, 29, 32, 36];
const weeks = pack.map((v, i) => ({ week: 'أسبوع ' + (i + 1), orders: 70,
  sales: 70 * 399, packagingPerUnit: v, adPerSale: ad[i] }));
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('ختم v71 وكسر كاش وعامل خدمة ولوحة حساسية', () => {
  const html = read('public/index.html'), sw = read('public/sw.js'),
    css = read('public/platform.css');
  assert.ok(html.includes('>v71<') && html.includes('إصدار v71') && html.includes('محسّن v71'));
  assert.ok(html.includes('جديد v71') && html.includes('intelPackagingAd') &&
    html.includes('حساسية التغليف والإعلان لكل بيعة من فعليّك الأسبوعي'));
  assert.ok(html.includes('name="packagingPerUnit"') && html.includes('name="adPerSale"'));
  assert.ok(sw.includes('qarari-shell-v71'));
  for (const a of ['platform.css', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v71'), a);
  assert.ok(css.includes('.intel-packaging-ad-panel') && css.includes('.packaging-ad-table'));
});

check('بلا أسابيع: لا معايرة مختلقة وحساسية حول الحالي فقط', () => {
  const c = E.packagingAdSensitivity(proj, plan, { weeklyEntries: [], trials: 500 });
  assert.strictEqual(c.valid, true);
  assert.strictEqual(c.status, 'insufficient');
  assert.strictEqual(c.proposal, null);
  assert.strictEqual(c.applied, false);
  assert.ok(c.note.includes('لا معايرة مختلقة'));
  assert.strictEqual(c.scenarios.length, 5);
  assert.ok(!c.scenarios.some(s => s.id === 'proposed'));
});

check('٣ أسابيع لا تكفي لأي بُعد', () => {
  const c = E.packagingAdSensitivity(proj, plan,
    { weeklyEntries: weeks.slice(0, 3), trials: 500 });
  assert.strictEqual(c.status, 'insufficient');
  assert.strictEqual(c.packaging.proposed, null);
  assert.strictEqual(c.adPerSale.proposed, null);
});

check('بُعد واحد جاهز: جزئي والمقترح يبقي الآخر على الحالي', () => {
  const packOnly = weeks.map(w => ({ week: w.week, orders: w.orders,
    packagingPerUnit: w.packagingPerUnit }));
  const c = E.packagingAdSensitivity(proj, plan, { weeklyEntries: packOnly, trials: 500 });
  assert.strictEqual(c.status, 'partial');
  assert.strictEqual(c.packaging.ready, true);
  assert.strictEqual(c.adPerSale.ready, false);
  const prop = c.scenarios.find(s => s.id === 'proposed');
  assert.strictEqual(prop.adPerSale, 25);
  assert.strictEqual(c.proposal.adPerSale, null);
});

check('٨ أسابيع: معايرة كاملة بأرقام المثال', () => {
  const c = E.packagingAdSensitivity(proj, plan, { weeklyEntries: weeks, trials: 1000 });
  assert.strictEqual(c.status, 'full');
  assert.strictEqual(c.packaging.observedMean, 13.5);
  assert.strictEqual(c.packaging.proposed, 12.33);
  assert.strictEqual(c.packaging.deltaPercent, 23.3);
  assert.strictEqual(c.adPerSale.observedMean, 31.5);
  assert.strictEqual(c.adPerSale.proposed, 29.33);
  assert.strictEqual(c.adPerSale.deltaPercent, 17.32);
  const prop = c.scenarios.find(s => s.id === 'proposed');
  assert.strictEqual(prop.net, 11235.5);
  assert.strictEqual(prop.deltaVsCurrent, -2001);
});

check('انكماش المقترح بين الحالي والمشاهد', () => {
  const c = E.packagingAdSensitivity(proj, plan, { weeklyEntries: weeks, trials: 500 });
  assert.ok(c.packaging.proposed > 10 && c.packaging.proposed < c.packaging.observedMean);
  assert.ok(c.adPerSale.proposed > 25 && c.adPerSale.proposed < c.adPerSale.observedMean);
});

check('الحالي يطابق expectedMonthlyNet حرفيًا', () => {
  const c = E.packagingAdSensitivity(proj, plan, { weeklyEntries: weeks, trials: 500 });
  assert.strictEqual(c.current.net, E.expectedMonthlyNet(proj, plan));
  assert.strictEqual(c.current.net, 13236.5);
  assert.strictEqual(c.current.profitUnit, 89.13);
});

check('حساسية باتجاهيها وحدّا انقلاب متسقان', () => {
  const c = E.packagingAdSensitivity(proj, plan, { weeklyEntries: weeks, trials: 500 });
  const by = id => c.scenarios.find(s => s.id === id);
  assert.ok(by('packaging-down').net > c.current.net && by('packaging-up').net < c.current.net);
  assert.ok(by('ad-down').net > c.current.net && by('ad-up').net < c.current.net);
  assert.strictEqual(by('packaging-down').deltaVsCurrent, 750);
  assert.strictEqual(by('ad-down').deltaVsCurrent, 1875);
  assert.strictEqual(by('ad-up').deltaVsCurrent, -1875);
  assert.strictEqual(c.flip.packagingIncreasePercentToZeroProfit, 891.3);
  assert.strictEqual(c.flip.adIncreasePercentToZeroProfit, 356.52);
  assert.strictEqual(c.flip.netPerPackagingPound, -300);
  assert.strictEqual(c.flip.netPerAdPound, -300);
  const atFlip = E.packagingAdSensitivity(
    { ...proj, adPerSale: 25 * (1 + c.flip.adIncreasePercentToZeroProfit / 100) },
    plan, { weeklyEntries: [], trials: 200 });
  assert.ok(Math.abs(atFlip.current.profitUnit) < 0.1, atFlip.current.profitUnit);
});

check('إجماليات مستنتجة تُقبل: تغليف÷طلبات وإعلان÷طلبات وإنفاق÷طلبات', () => {
  const totals = weeks.map((w, i) => ({ week: w.week, orders: 70, sales: 70 * 399,
    packagingTotal: 70 * pack[i], adTotal: 70 * ad[i] }));
  const c = E.packagingAdSensitivity(proj, plan, { weeklyEntries: totals, trials: 500 });
  assert.strictEqual(c.packaging.observedMean, 13.5);
  assert.strictEqual(c.adPerSale.observedMean, 31.5);
  assert.strictEqual(c.rows[0].packagingSource, 'مستنتج إجمالي تغليف÷طلبات');
  assert.strictEqual(c.rows[0].adSource, 'مستنتج إجمالي إعلان÷طلبات');
  const spend = weeks.map((w, i) => ({ week: w.week, orders: 70, spend: 70 * ad[i] }));
  const c2 = E.packagingAdSensitivity(proj, plan, { weeklyEntries: spend, trials: 500 });
  assert.strictEqual(c2.adPerSale.observedMean, 31.5);
  assert.strictEqual(c2.rows[0].adSource, 'مستنتج إنفاق تسويقي÷طلبات');
  assert.strictEqual(c2.status, 'partial');
});

check('نفس البذرة تعيد الاحتمالات حرفيًا', () => {
  const a = E.packagingAdSensitivity(proj, plan, { weeklyEntries: weeks, trials: 1000 });
  const b = E.packagingAdSensitivity(proj, plan, { weeklyEntries: weeks, trials: 1000 });
  assert.deepStrictEqual(a.scenarios.map(s => s.expectedNet),
    b.scenarios.map(s => s.expectedNet));
  assert.deepStrictEqual(a.scenarios.map(s => s.cashNegativeProbability),
    b.scenarios.map(s => s.cashNegativeProbability));
});

check('اقتراح بموافقة بلا تطبيق ومدخلاتك لا تتغير', () => {
  const before = JSON.stringify(proj);
  const c = E.packagingAdSensitivity(proj, plan, { weeklyEntries: weeks, trials: 500 });
  assert.strictEqual(c.applied, false);
  assert.strictEqual(c.requiresApproval, true);
  assert.strictEqual(c.proposal.applied, false);
  assert.strictEqual(JSON.stringify(proj), before);
});

check('نقد ١٠٠٪ برأس مال صفر مع تفسير', () => {
  const c = E.packagingAdSensitivity({ ...proj, capital: 0 }, plan,
    { weeklyEntries: weeks, trials: 500 });
  assert.strictEqual(c.current.cashNegativeProbability, 100);
  assert.ok(c.cashExplanation.includes('رأس مالك المعلن صفر'));
});

check('شاذات بلا NaN/Infinity ومدخلات غير صالحة', () => {
  const bad = E.packagingAdSensitivity({ sellPrice: 0, monthlyDemand: 0 }, null, {});
  assert.strictEqual(bad.valid, false);
  const junk = [{}, null, { orders: 'x', packagingPerUnit: -5, adPerSale: -2 },
    { orders: 10, packagingPerUnit: 1e9, adPerSale: 1e9 },
    ...weeks];
  const c = E.packagingAdSensitivity(proj, plan, { weeklyEntries: junk, trials: 500 });
  const flat = JSON.stringify(c);
  assert.ok(!flat.includes('NaN') && !flat.includes('Infinity'));
  assert.ok(c.rejectedCount >= 2);
});

check('عيب جهاز v69: نسبة اسم الصف معزولة فتقع ٪ يمين الرقم', () => {
  const intel = read('public/intelligence.js');
  assert.ok(intel.includes("const nameHtml = n => esc(toArDigits(n).replace(/%/g, '٪'))"));
  assert.ok(intel.includes("'<span class=\"signed-num\" dir=\"ltr\">$1</span>'"));
  // أسماء سيناريوهات القطاع تحمل النسبة التي كانت تنعكس بلا عزل
  const c = E.packagingAdSensitivity(proj, plan, { weeklyEntries: [], trials: 200 });
  assert.ok(c.scenarios.some(s => s.name === 'تغليف أعلى ٢٥٪'));
  assert.ok(c.scenarios.some(s => s.name === 'إعلان أقل ٢٥٪'));
});

check('واجهة ومذكرة وبحث ووثيقة', () => {
  const intel = read('public/intelligence.js'), core = read('public/platform-core.js'),
    doc = read('docs/sector-plan-v52-ar.md'), js = read('public/platform.js');
  assert.ok(intel.includes('renderPackagingAd') && intel.includes('packagingAdSensitivity'));
  assert.ok(intel.includes('حساسية التغليف والإعلان لكل بيعة من فعليّك الأسبوعي'));
  assert.ok(intel.includes('packagingAd: lastPackagingAd'));
  assert.ok(core.includes('حساسية تغليف') && core.includes('مقترح تغليف'));
  assert.ok(js.includes('packagingPerUnit: o.packagingPerUnit'));
  assert.ok(doc.includes('v70') && doc.includes('packagingAdSensitivity'));
});

console.log('sector-v70: ' + passed + '/' + passed + ' ناجح');
