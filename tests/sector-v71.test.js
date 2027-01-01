// v71: حساسية الثابت الشهري والتسويق من الفعلي الأسبوعي + شريط لاصق معتم وقيم دقيقة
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
const fx = [2100, 2200, 2300, 2400, 2200, 2100, 2300, 2400];
const mk = [1400, 1500, 1600, 1700, 1500, 1400, 1600, 1700];
const weeks = fx.map((v, i) => ({ week: 'أسبوع ' + (i + 1), orders: 70,
  sales: 70 * 399, fixedWeekly: v, spend: mk[i] }));
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('ختم v77 وكسر كاش وعامل خدمة ولوحة حساسية', () => {
  const html = read('public/index.html'), sw = read('public/sw.js'),
    css = read('public/platform.css');
  assert.ok(html.includes('>v77<') && html.includes('إصدار v77') && html.includes('محسّن v77'));
  assert.ok(html.includes('جديد v77') && html.includes('intelFixedMarketing') &&
    html.includes('حساسية الثابت الشهري والتسويق من فعليّك الأسبوعي'));
  assert.ok(html.includes('name="fixedWeekly"') && html.includes('name="marketingWeekly"'));
  assert.ok(sw.includes('qarari-shell-v77'));
  for (const a of ['platform.css', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v77'), a);
  assert.ok(css.includes('.intel-fixed-marketing-panel') && css.includes('.fixed-marketing-table'));
});

check('بلا أسابيع: لا معايرة مختلقة وحساسية حول الحالي فقط', () => {
  const c = E.fixedMarketingSensitivity(proj, plan, { weeklyEntries: [], trials: 500 });
  assert.strictEqual(c.valid, true);
  assert.strictEqual(c.status, 'insufficient');
  assert.strictEqual(c.proposal, null);
  assert.strictEqual(c.applied, false);
  assert.ok(c.note.includes('لا معايرة مختلقة'));
  assert.strictEqual(c.scenarios.length, 5);
  assert.ok(!c.scenarios.some(s => s.id === 'proposed'));
});

check('٣ أسابيع لا تكفي لأي بُعد', () => {
  const c = E.fixedMarketingSensitivity(proj, plan,
    { weeklyEntries: weeks.slice(0, 3), trials: 500 });
  assert.strictEqual(c.status, 'insufficient');
  assert.strictEqual(c.fixedMonthly.proposed, null);
  assert.strictEqual(c.marketingBudget.proposed, null);
});

check('بُعد واحد جاهز: جزئي والمقترح يبقي الآخر على الحالي', () => {
  const fixedOnly = weeks.map(w => ({ week: w.week, fixedWeekly: w.fixedWeekly }));
  const c = E.fixedMarketingSensitivity(proj, plan, { weeklyEntries: fixedOnly, trials: 500 });
  assert.strictEqual(c.status, 'partial');
  assert.strictEqual(c.fixedMonthly.ready, true);
  assert.strictEqual(c.marketingBudget.ready, false);
  const prop = c.scenarios.find(s => s.id === 'proposed');
  assert.strictEqual(prop.marketingBudget, 5000);
  assert.strictEqual(c.proposal.marketingBudget, null);
});

check('٨ أسابيع: معايرة كاملة بأرقام المثال', () => {
  const c = E.fixedMarketingSensitivity(proj, plan, { weeklyEntries: weeks, trials: 1000 });
  assert.strictEqual(c.status, 'full');
  assert.strictEqual(c.fixedMonthly.observedMean, 9750);
  assert.strictEqual(c.fixedMonthly.proposed, 9166.67);
  assert.strictEqual(c.fixedMonthly.deltaPercent, 14.58);
  assert.strictEqual(c.marketingBudget.observedMean, 6716.67);
  assert.strictEqual(c.marketingBudget.proposed, 6144.45);
  assert.strictEqual(c.marketingBudget.deltaPercent, 22.89);
  const prop = c.scenarios.find(s => s.id === 'proposed');
  assert.strictEqual(prop.net, 11825.47);
  assert.strictEqual(prop.deltaVsCurrent, -1411.03);
});

check('انكماش المقترح بين الحالي والمشاهد', () => {
  const c = E.fixedMarketingSensitivity(proj, plan, { weeklyEntries: weeks, trials: 500 });
  assert.ok(c.fixedMonthly.proposed > 8000 && c.fixedMonthly.proposed < c.fixedMonthly.observedMean);
  assert.ok(c.marketingBudget.proposed > 5000 && c.marketingBudget.proposed < c.marketingBudget.observedMean);
});

check('الحالي يطابق expectedMonthlyNet حرفيًا', () => {
  const c = E.fixedMarketingSensitivity(proj, plan, { weeklyEntries: weeks, trials: 500 });
  assert.strictEqual(c.current.net, E.expectedMonthlyNet(proj, plan));
  assert.strictEqual(c.current.net, 13236.5);
  assert.strictEqual(c.current.expectedDemand, 300);
});

check('حساسية باتجاهيها واستجابة طلب التسويق وحدّا انقلاب', () => {
  const c = E.fixedMarketingSensitivity(proj, plan, { weeklyEntries: weeks, trials: 500 });
  const by = id => c.scenarios.find(s => s.id === id);
  assert.strictEqual(by('fixed-down').deltaVsCurrent, 2000);
  assert.strictEqual(by('fixed-up').deltaVsCurrent, -2000);
  // خفض التسويق يخفض الطلب بمنحنى الاستجابة فلا وفورات كاملة ١٢٥٠
  assert.ok(by('marketing-down').expectedDemand < 300);
  assert.ok(by('marketing-down').deltaVsCurrent > 0 && by('marketing-down').deltaVsCurrent < 1250);
  assert.ok(by('marketing-up').expectedDemand > 300);
  assert.ok(by('marketing-up').deltaVsCurrent < 0);
  assert.strictEqual(c.flip.fixedIncreasePercentToZeroNet, 165.46);
  assert.strictEqual(c.flip.marketingIncreasePercentToZeroNet, null); // لا ينقلب داخل حد الخطة
  assert.strictEqual(c.flip.breakEvenDemand, 151.49);
  assert.strictEqual(c.flip.netPerFixedPound, -1);
  assert.ok(c.flip.netPerMarketingPound > -1 && c.flip.netPerMarketingPound < 0);
  const atFixedFlip = E.fixedMarketingSensitivity(
    { ...proj, fixedMonthly: 8000 * (1 + c.flip.fixedIncreasePercentToZeroNet / 100) },
    plan, { weeklyEntries: [], trials: 200 });
  assert.ok(Math.abs(atFixedFlip.current.net) < 1, atFixedFlip.current.net);
  // صافي صغير: حد انقلاب تسويق داخل حد الخطة ويصفّر الصافي فعلًا
  const small = E.fixedMarketingSensitivity({ ...proj, fixedMonthly: 20000 },
    plan, { weeklyEntries: [], trials: 200 });
  assert.strictEqual(small.flip.marketingIncreasePercentToZeroNet, 79.29);
  const atMktFlip = E.expectedMonthlyNet({ ...proj, fixedMonthly: 20000 },
    { ...plan, marketingMult: 1 + small.flip.marketingIncreasePercentToZeroNet / 100 });
  assert.ok(Math.abs(atMktFlip) < 100, atMktFlip);
});

check('مصادر مشاهدة تُقبل: شهري صريح وتسويق أسبوعي وإنفاق', () => {
  const monthly = weeks.map((w, i) => ({ week: w.week,
    fixedMonthlyActual: fx[i] * 52 / 12, marketingWeekly: mk[i] }));
  const c = E.fixedMarketingSensitivity(proj, plan, { weeklyEntries: monthly, trials: 500 });
  assert.strictEqual(c.fixedMonthly.observedMean, 9750);
  assert.strictEqual(c.marketingBudget.observedMean, 6716.67);
  assert.strictEqual(c.rows[0].fixedSource, 'ثابت شهري سجلته');
  assert.strictEqual(c.rows[0].marketingSource, 'تسويق أسبوعي سجلته ×٥٢÷١٢');
  const spendOnly = weeks.map(w => ({ week: w.week, spend: w.spend }));
  const c2 = E.fixedMarketingSensitivity(proj, plan, { weeklyEntries: spendOnly, trials: 500 });
  assert.strictEqual(c2.rows[0].marketingSource, 'إنفاق تسويقي الأسبوع ×٥٢÷١٢');
  assert.strictEqual(c2.status, 'partial');
  // إنفاق صفري محفوظ تلقائيًا لا يُحسب مشاهدة تسويق
  const zeroSpend = weeks.map(w => ({ week: w.week, spend: 0 }));
  const c3 = E.fixedMarketingSensitivity(proj, plan, { weeklyEntries: zeroSpend, trials: 200 });
  assert.strictEqual(c3.marketingBudget.weeks, 0);
  assert.strictEqual(c3.status, 'insufficient');
});

check('نفس البذرة تعيد الاحتمالات حرفيًا', () => {
  const a = E.fixedMarketingSensitivity(proj, plan, { weeklyEntries: weeks, trials: 1000 });
  const b = E.fixedMarketingSensitivity(proj, plan, { weeklyEntries: weeks, trials: 1000 });
  assert.deepStrictEqual(a.scenarios.map(s => s.expectedNet),
    b.scenarios.map(s => s.expectedNet));
  assert.deepStrictEqual(a.scenarios.map(s => s.cashNegativeProbability),
    b.scenarios.map(s => s.cashNegativeProbability));
});

check('اقتراح بموافقة بلا تطبيق ومدخلاتك لا تتغير', () => {
  const before = JSON.stringify(proj);
  const c = E.fixedMarketingSensitivity(proj, plan, { weeklyEntries: weeks, trials: 500 });
  assert.strictEqual(c.applied, false);
  assert.strictEqual(c.requiresApproval, true);
  assert.strictEqual(c.proposal.applied, false);
  assert.strictEqual(JSON.stringify(proj), before);
});

check('نقد ١٠٠٪ برأس مال صفر مع تفسير', () => {
  const c = E.fixedMarketingSensitivity({ ...proj, capital: 0 }, plan,
    { weeklyEntries: weeks, trials: 500 });
  assert.strictEqual(c.current.cashNegativeProbability, 100);
  assert.ok(c.cashExplanation.includes('رأس مالك المعلن صفر'));
});

check('شاذات بلا NaN/Infinity ومدخلات غير صالحة', () => {
  const bad = E.fixedMarketingSensitivity({ sellPrice: 0, monthlyDemand: 0 }, null, {});
  assert.strictEqual(bad.valid, false);
  const junk = [{}, null, { fixedWeekly: -5, spend: -2 },
    { fixedWeekly: 1e9, marketingWeekly: 1e9 }, ...weeks];
  const c = E.fixedMarketingSensitivity(proj, plan, { weeklyEntries: junk, trials: 500 });
  const flat = JSON.stringify(c);
  assert.ok(!flat.includes('NaN') && !flat.includes('Infinity'));
  assert.ok(c.rejectedCount >= 2);
});

check('عيوب جهاز v70: شريط لاصق معتم وقيم بيعة دقيقة', () => {
  const css = read('public/platform.css'), intel = read('public/intelligence.js');
  assert.ok(css.includes('.tabbar-wrap{background:color-mix(in srgb,var(--bg) 88%,transparent);backdrop-filter:blur(16px)'));
  assert.ok(intel.includes('const fmtExact ='));
  assert.ok(intel.includes('moneyExact(s.packaging)') && intel.includes('moneyExact(s.adPerSale)'));
  assert.ok(intel.includes('fmtExact(s2.packaging)') && intel.includes('fmtExact(s2.adPerSale)'));
});

check('واجهة ومذكرة وبحث ووثيقة', () => {
  const intel = read('public/intelligence.js'), core = read('public/platform-core.js'),
    doc = read('docs/sector-plan-v52-ar.md'), js = read('public/platform.js');
  assert.ok(intel.includes('renderFixedMarketing') && intel.includes('fixedMarketingSensitivity'));
  assert.ok(intel.includes('حساسية الثابت الشهري والتسويق من فعليّك الأسبوعي'));
  assert.ok(intel.includes('fixedMarketing: lastFixedMarketing'));
  assert.ok(core.includes('حساسية ثابت شهري') && core.includes('مقترح ثابت'));
  assert.ok(js.includes('fixedWeekly: o.fixedWeekly') && js.includes('marketingWeekly: o.marketingWeekly'));
  assert.ok(doc.includes('v71') && doc.includes('fixedMarketingSensitivity'));
});

console.log('sector-v71: ' + passed + '/' + passed + ' ناجح');
