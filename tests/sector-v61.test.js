// v61: تنبيهات استباقية باحتمالات + إصلاح التفاف جهاز v60
const assert = require('assert');
const fs = require('fs');
const read = p => fs.readFileSync(p, 'utf8');
const E = require('../public/sim-engine.js');
const proj = { sellPrice: 399, productCost: 180, packaging: 10, shipping: 40, feeFixed: 0,
  adPerSale: 25, feePercent: 3, returnRatePercent: 10, monthlyDemand: 300, capacity: 600,
  marketingBudget: 6000, fixedMonthly: 8000, capital: 60000, currentStock: 200,
  leadTimeDays: 14, elasticity: -1.2, holdingRatePercent: 25, orderCost: 200,
  seasonality: 'صيفية' };
const plan = E.currentPlan(proj);
const goodWeekly = [
  { week: 'أ1', orders: 69, sales: 27531, cash: 60000, spend: 1400 },
  { week: 'أ2', orders: 70, sales: 27930, cash: 61000, spend: 1400 },
  { week: 'أ3', orders: 69, sales: 27531, cash: 62000, spend: 1400 }];
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }
const byId = (a, id) => a.alerts.find(x => x.id === id);

check('ختم v84 وكسر كاش وعامل خدمة ولوحة تنبيهات استباقية', () => {
  const html = read('public/index.html'), sw = read('public/sw.js'), css = read('public/platform.css');
  assert.ok(html.includes('>v84<') && html.includes('إصدار v84') && html.includes('محسّن v84'));
  assert.ok(html.includes('جديد v84') && html.includes('intelProactiveAlerts') &&
    html.includes('تنبيهات استباقية باحتمالات'));
  assert.ok(sw.includes('qarari-shell-v84'));
  for (const a of ['platform.css', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v84'), a);
  assert.ok(css.includes('.intel-proactive-panel') && css.includes('.pro-alert'));
});

check('عتبات معلنة وترتيب خطورة ورتب وعدّادات متسقة وبلا إرسال خارجي', () => {
  const a = E.proactiveAlerts({ ...proj, fixedMonthly: 40000 },
    E.currentPlan({ ...proj, fixedMonthly: 40000 }),
    { summary: { lossProbability: 50, cashNegativeProbability: 60 },
      weeklyEntries: [{ orders: 30, sales: 10000, cash: 1000 },
        { orders: 25, sales: 9000, cash: 500 }, { orders: 20, sales: 8000, cash: 0 }],
      today: '2027-01-01', expansionTrials: 500 });
  assert.strictEqual(a.valid, true);
  assert.strictEqual(a.externalSend, false);
  assert.strictEqual(a.thresholds.cashNegativeHighPercent, 20);
  assert.strictEqual(a.thresholds.lossHighPercent, 35);
  assert.strictEqual(a.counts.total, a.alerts.length);
  assert.strictEqual(a.counts.high + a.counts.medium + a.counts.low, a.counts.total);
  assert.deepStrictEqual(a.alerts.map(x => x.rank), a.alerts.map((_, i) => i + 1));
  for (let i = 1; i < a.alerts.length; i++)
    assert.ok(a.alerts[i - 1].severityRank >= a.alerts[i].severityRank);
  a.alerts.forEach(x => {
    assert.strictEqual(x.requiresApproval, true, x.id);
    assert.strictEqual(x.externalSend, false, x.id);
    assert.ok(x.reason && x.action && x.source && x.reviewInDays > 0, x.id);
    assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(x.reviewDate), x.id);
    assert.ok(Number.isFinite(x.observed.value) && Number.isFinite(x.threshold.value), x.id);
  });
  assert.ok(a.limits.includes('لا إرسال خارجي'));
  console.log('  مثال مضغوط: ' + a.counts.total + ' تنبيهًا (' + a.counts.high +
    ' عالٍ) أولها ' + a.alerts[0].id);
});

check('نقد سالب وخسارة فوق العتبة: خطورة وسبب رقمي صحيحان', () => {
  const a = E.proactiveAlerts(proj, plan,
    { summary: { lossProbability: 40, cashNegativeProbability: 45.95 },
      weeklyEntries: goodWeekly, today: '2027-01-01', expansionTrials: 500 });
  const cash = byId(a, 'cash-negative'), loss = byId(a, 'loss-probability');
  assert.ok(cash && cash.severity === 'عالٍ' && cash.observed.value === 45.95);
  assert.ok(cash.reason.includes('45.95%') && cash.threshold.value === 20);
  assert.ok(loss && loss.severity === 'عالٍ' && loss.observed.value === 40);
  const calm = E.proactiveAlerts(proj, plan,
    { summary: { lossProbability: 5, cashNegativeProbability: 5 },
      weeklyEntries: goodWeekly, expansionTrials: 500 });
  assert.ok(!byId(calm, 'cash-negative') && !byId(calm, 'loss-probability'));
  // عتبة مضبوطة ترفع حد الخطر فتنزل الخطورة لمتوسط لا تختفي
  const tuned = E.proactiveAlerts(proj, plan,
    { summary: { lossProbability: 0, cashNegativeProbability: 45.95 },
      thresholds: { cashNegativeHighPercent: 50 },
      weeklyEntries: goodWeekly, expansionTrials: 500 });
  assert.strictEqual(byId(tuned, 'cash-negative').severity, 'متوسط');
});

check('مخزون: إعادة طلب قريبة بموعد مراجعة، وعند النقطة تنبيه عالٍ', () => {
  const a = E.proactiveAlerts(proj, plan,
    { summary: { lossProbability: 0, cashNegativeProbability: 0 },
      today: '2027-01-01', expansionTrials: 500 });
  const soon = byId(a, 'reorder-soon');
  assert.ok(soon && soon.observed.value === 4 && soon.threshold.value === 7);
  assert.strictEqual(soon.reviewDate, '2027-01-05');
  assert.ok(byId(a, 'no-actuals'), 'بلا فعلي تنبيه منخفض صادق');
  const low = { ...proj, currentStock: 100 };
  const b = E.proactiveAlerts(low, E.currentPlan(low),
    { summary: { lossProbability: 0, cashNegativeProbability: 0 },
      weeklyEntries: goodWeekly, expansionTrials: 500 });
  const now = byId(b, 'reorder-now');
  assert.ok(now && now.severity === 'عالٍ' && now.observed.value === 100);
  assert.ok(now.threshold.value > 100);
});

check('فعلي: تحقق منخفض وتراجع ثلاثي، وفعلي سليم بلا تنبيه فعلي', () => {
  const a = E.proactiveAlerts(proj, plan,
    { summary: { lossProbability: 0, cashNegativeProbability: 0 },
      weeklyEntries: [{ orders: 30, sales: 10000, cash: 60000 },
        { orders: 25, sales: 9000, cash: 60000 }, { orders: 20, sales: 8000, cash: 60000 }],
      expansionTrials: 500 });
  const att = byId(a, 'attainment-low');
  assert.ok(att && att.severity === 'عالٍ' && att.observed.value < 70);
  assert.ok(byId(a, 'sales-declining'));
  const good = E.proactiveAlerts({ ...proj, currentStock: 500 },
    E.currentPlan({ ...proj, currentStock: 500 }),
    { summary: { lossProbability: 1, cashNegativeProbability: 2 },
      weeklyEntries: goodWeekly, expansionTrials: 500 });
  assert.ok(!byId(good, 'attainment-low') && !byId(good, 'no-actuals'));
});

check('طاقة: غير مخدوم عالٍ، وممتلئة بلا ضائع متوسط', () => {
  const choke = { ...proj, capacity: 200, currentStock: 500 };
  const a = E.proactiveAlerts(choke, E.currentPlan(choke),
    { summary: { lossProbability: 0, cashNegativeProbability: 0 },
      weeklyEntries: goodWeekly, expansionTrials: 500 });
  const un = byId(a, 'capacity-unserved');
  assert.ok(un && un.severity === 'عالٍ' && un.observed.value === 100);
  const full = { ...proj, capacity: 300, currentStock: 500 };
  const b = E.proactiveAlerts(full, E.currentPlan(full),
    { summary: { lossProbability: 0, cashNegativeProbability: 0 },
      weeklyEntries: goodWeekly, expansionTrials: 500 });
  assert.ok(byId(b, 'capacity-tight') && !byId(b, 'capacity-unserved'));
  assert.strictEqual(byId(b, 'capacity-tight').observed.value, 100);
});

check('توسع فوق رأس المال وتعادل غير مغطى يظهران بسبب رقمي', () => {
  const poor = { ...proj, capital: 0, capacity: 300, currentStock: 500 };
  const a = E.proactiveAlerts(poor, E.currentPlan(poor),
    { summary: { lossProbability: 0, cashNegativeProbability: 45.95 },
      weeklyEntries: goodWeekly, expansionTrials: 1000 });
  const over = byId(a, 'expansion-over-capital');
  assert.ok(over && over.observed.value > 0 && over.threshold.value === 0);
  assert.ok(over.action.includes('السيولة أولًا'));
  const heavy = { ...proj, fixedMonthly: 40000, currentStock: 500 };
  const b = E.proactiveAlerts(heavy, E.currentPlan(heavy),
    { summary: { lossProbability: 0, cashNegativeProbability: 0 },
      weeklyEntries: goodWeekly, expansionTrials: 500 });
  const be = byId(b, 'break-even-uncovered');
  assert.ok(be && be.observed.value < 100 && be.threshold.value === 100);
  assert.ok(byId(b, 'expected-net-negative'));
  assert.ok(b.breakEvenUnits > 300);
});

check('حالة صحية كاملة: صفر تنبيهات بلا اختلاق', () => {
  const healthy = { ...proj, currentStock: 500 };
  const a = E.proactiveAlerts(healthy, E.currentPlan(healthy),
    { summary: { lossProbability: 1, cashNegativeProbability: 2 },
      weeklyEntries: goodWeekly, today: '2027-01-01', expansionTrials: 1000 });
  assert.strictEqual(a.counts.total, 0);
  assert.deepStrictEqual(a.alerts, []);
  assert.strictEqual(a.highestSeverity, null);
  assert.ok(a.note.includes('لا تنبيهات فوق العتبات'));
});

check('نفس البذرة بلا ملخص مُمرَّر تعيد نفس التنبيهات حرفيًا', () => {
  const a = E.proactiveAlerts(proj, plan, { trials: 1000, seed: 7, expansionTrials: 500 });
  const b = E.proactiveAlerts(proj, plan, { trials: 1000, seed: 7, expansionTrials: 500 });
  assert.deepStrictEqual(a.alerts.map(x => [x.id, x.reason]),
    b.alerts.map(x => [x.id, x.reason]));
  assert.ok(a.summarySource.includes('بذرة ثابتة'));
});

check('بلا مدخلات صالحة: لا رصد ولا تنبيهات مختلقة', () => {
  for (const q of [{}, { sellPrice: 0, monthlyDemand: 300 }, { sellPrice: 399, monthlyDemand: 0 }]) {
    const a = E.proactiveAlerts(q, E.currentPlan(q), { trials: 100 });
    assert.strictEqual(a.valid, false);
    assert.deepStrictEqual(a.alerts, []);
    assert.strictEqual(a.externalSend, false);
  }
});

check('مدخلات شاذة وملخص شاذ: لا NaN/Infinity', () => {
  const walk = v => { if (typeof v === 'number') assert.ok(Number.isFinite(v));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(E.proactiveAlerts(
    { sellPrice: 1e6, productCost: 1e5, monthlyDemand: 1e4, capacity: 1, capital: -1000,
      currentStock: -50, fixedMonthly: 1e12 },
    null, { summary: { lossProbability: 1e9, cashNegativeProbability: NaN,
      goal: { probabilityPercent: Infinity, targetMonthlyNet: 1e12 },
      capitalRecovery: { byMonth6Percent: -50 },
      negativeCashStreak: { probAtLeast2Percent: 500 } },
      weeklyEntries: [{ orders: 1e9, sales: 1e12, cash: -1e12 }],
      thresholds: { cashNegativeHighPercent: -5 }, expansionTrials: 100 }));
  walk(E.proactiveAlerts({ ...proj, returnRatePercent: 95, feePercent: 90 },
    plan, { trials: 100, expansionTrials: 100 }));
});

check('التفاف جهاز v60: شهر والحالي وافتراضي معلن لا تنفرد', () => {
  const js = read('public/intelligence.js');
  assert.ok(js.includes("'<span class=\"nowrap\">' + numHtml(a.paybackMonths) + ' شهر</span>'"));
  assert.ok(js.includes('<span class="nowrap">بالطلب الحالي</span>'));
  assert.ok(js.includes('<span class="nowrap">بالطلب المتوقع</span>'));
  assert.ok(js.includes("const nameHtml = n => esc(toArDigits(n).replace(/%/g, '٪'))"));
  assert.ok(js.includes(".replace('(افتراضي معلن)', '<span class=\"nowrap\">(افتراضي معلن)</span>')"));
  assert.ok(js.includes("nameHtml(a.name)"));
});

check('واجهة ومذكرة وبحث ووثيقة يحملون التنبيهات الاستباقية', () => {
  const js = read('public/intelligence.js'), core = read('public/platform-core.js');
  assert.ok(js.includes('renderProactiveAlerts') && js.includes('proactive: lastProactive'));
  assert.ok(js.includes('intelProactiveAlerts'));
  assert.ok(core.includes('تنبيهات استباقية') && core.includes('موعد مراجعة'));
  assert.ok(require('../public/platform-core.js').searchPlatform('تنبيهات استباقية').length >= 1);
  const { decisionMemo } = require('../public/intelligence.js');
  const a = E.proactiveAlerts(proj, plan,
    { summary: { lossProbability: 0, cashNegativeProbability: 45.95 },
      today: '2027-01-01', expansionTrials: 500 });
  const memo = decisionMemo({ business: 'مثال', proactive: a, current: {} });
  assert.ok(memo.includes('تنبيهات استباقية باحتمالات'));
  assert.ok(memo.includes('الإجراء المقترح بموافقتك') && memo.includes('لا إرسال خارجي'));
  const docs = read('docs/sector-plan-v52-ar.md');
  assert.ok(docs.includes('v61 — تنبيهات استباقية باحتمالات (منفذ)'));
  assert.ok(docs.includes('مقارنة أسعار/عروض زمنية'));
});

console.log('sector-v61: ' + passed + '/' + passed);
