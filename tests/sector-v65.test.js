// v65: خطة تسويق موسمية باحتمالات + إصلاح بقايا جهاز v64
const assert = require('assert');
const fs = require('fs');
const read = p => fs.readFileSync(p, 'utf8');
const E = require('../public/sim-engine.js');
const proj = { sellPrice: 399, productCost: 180, packaging: 10, shipping: 40, feeFixed: 5,
  adPerSale: 25, feePercent: 2.5, returnRatePercent: 10, monthlyDemand: 300, capacity: 600,
  marketingBudget: 5000, fixedMonthly: 8000, capital: 60000, currentStock: 120,
  leadTimeDays: 7, elasticity: -1.2, holdingRatePercent: 25, orderCost: 200,
  seasonality: 'صيفية' };
const plan = E.currentPlan(proj);
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }
const byId = (c, id) => c.strategies.find(x => x.id === id);

check('ختم v68 وكسر كاش وعامل خدمة ولوحة خطة تسويق موسمية', () => {
  const html = read('public/index.html'), sw = read('public/sw.js'), css = read('public/platform.css');
  assert.ok(html.includes('>v68<') && html.includes('إصدار v68') && html.includes('محسّن v68'));
  assert.ok(html.includes('جديد v68') && html.includes('intelSeasonalMarketing') &&
    html.includes('خطة تسويق موسمية باحتمالات'));
  assert.ok(sw.includes('qarari-shell-v68'));
  for (const a of ['platform.css', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v68'), a);
  assert.ok(css.includes('.intel-seasonal-marketing-panel') && css.includes('.seasonal-marketing-table'));
});

check('توزيعات معلنة بإجمالي ثابت وذروة حقيقية من اختيارك', () => {
  const c = E.seasonalMarketingPlan(proj, plan, { startMonth: 4, trials: 1000 });
  assert.strictEqual(c.valid, true);
  assert.strictEqual(c.flat, false);
  assert.strictEqual(c.monthsCount, 6);
  assert.strictEqual(c.strategies.length, 3);
  assert.strictEqual(c.peak.month, 7);
  assert.strictEqual(c.peak.factor, 1.3);
  assert.strictEqual(c.currentBase.totalBudget, 30000);
  for (const id of ['even', 'peak', 'prepeak']) {
    assert.ok(Math.abs(byId(c, id).totalSpend - 30000) < 0.1, id + ' إجمالي ثابت');
    assert.ok(byId(c, id).source.includes('ليست خطة قناة'), id);
  }
  console.log('  مثال: ذروة شهر ' + c.peak.month + '، الأعلى درجة ' + c.bestByScore.id +
    ' بصافي متوقع ' + c.bestByScore.expectedNet + ' ج.م وفرق حتمي عن المتساوي ' +
    c.bestByScore.deltaVsEven + ' وطلب إضافي ' + c.bestByScore.extraUnitsVsEven + ' وحدة');
});

check('حساب شهري متسق: صرف وطلب وصافي يجمعون للأفق', () => {
  const c = E.seasonalMarketingPlan(proj, plan, { startMonth: 4, trials: 500 });
  for (const a of c.strategies) {
    assert.strictEqual(a.months.length, 6);
    let spend = 0, net = 0, sales = 0;
    for (const m of a.months) {
      assert.ok(m.salesUnits <= 600 + 0.01);
      assert.ok(Math.abs(m.net - (m.salesUnits * c.currentBase.profitUnit - m.spend - 8000)) < 1);
      spend += m.spend; net += m.net; sales += m.salesUnits;
    }
    assert.ok(Math.abs(a.totalSpend - spend) < 0.1);
    assert.ok(Math.abs(a.horizonNet - net) < 0.1);
    assert.ok(Math.abs(a.totalSalesUnits - sales) < 0.1);
  }
  // المتساوي: نفس الصرف كل شهر وفرقه عن نفسه صفر
  const even = byId(c, 'even');
  assert.ok(even.months.every(m => Math.abs(m.spend - 5000) < 0.01));
  assert.strictEqual(even.deltaVsEven, 0);
  assert.strictEqual(even.extraUnitsVsEven, 0);
});

check('تركيز الذروة يصرف أثقل في شهر الذروة وقبل الذروة يقدّمه', () => {
  const c = E.seasonalMarketingPlan(proj, plan, { startMonth: 4, trials: 500 });
  const peak = byId(c, 'peak'), pre = byId(c, 'prepeak');
  const peakIdx = c.monthRows.findIndex(m => m.month === 7);
  assert.ok(peak.months[peakIdx].spend > 5000);
  assert.ok(peak.months[0].spend < 5000);
  // قبل الذروة: صرف الشهر السابق للذروة أثقل من صرف الذروة نفسها عند التركيز
  assert.ok(pre.months[peakIdx - 1].spend > peak.months[peakIdx - 1].spend);
  assert.ok(peak.extraUnitsVsEven >= 0);
});

check('موسمية ثابتة مسطحة صادقة والتوزيعات متطابقة', () => {
  const flatProj = { ...proj, seasonality: 'ثابتة' };
  const c = E.seasonalMarketingPlan(flatProj, E.currentPlan(flatProj),
    { startMonth: 1, trials: 500 });
  assert.strictEqual(c.flat, true);
  assert.ok(c.monthRows.every(m => m.factor === 1));
  const nets = c.strategies.map(a => a.horizonNet);
  assert.ok(Math.max(...nets) - Math.min(...nets) < 0.01);
  assert.ok(c.note.includes('مسطحة'));
  assert.ok(c.assumptions.includes('لا ذروة مختلقة'));
  assert.ok(c.strategies.every(a => a.verdict.includes('مسطحة')));
});

check('تعادل طلبات التسويق بحدّيه وربح غير موجب بلا تعادل', () => {
  const c = E.seasonalMarketingPlan(proj, plan, { startMonth: 4, trials: 500 });
  const be = c.bestByScore.breakEvenExtraUnits;
  assert.ok(be * c.currentBase.profitUnit >= c.currentBase.totalBudget);
  assert.ok((be - 1) * c.currentBase.profitUnit < c.currentBase.totalBudget);
  const losing = { ...proj, productCost: 390 };
  const c2 = E.seasonalMarketingPlan(losing, E.currentPlan(losing),
    { startMonth: 4, trials: 200 });
  assert.ok(c2.currentBase.profitUnit <= 0);
  assert.ok(c2.strategies.every(a => a.breakEvenExtraUnits === null));
  assert.ok(c2.strategies.every(a => a.verdict.includes('غير موجب')));
});

check('احتمالات خسارة ونقد سالب داخل ٠-١٠٠ ونقد أخطر برأس مال صفر', () => {
  const c = E.seasonalMarketingPlan(proj, plan, { startMonth: 4, trials: 2000 });
  for (const a of c.strategies) {
    assert.ok(a.lossProbability >= 0 && a.lossProbability <= 100);
    assert.ok(a.cashNegativeProbability >= 0 && a.cashNegativeProbability <= 100);
    assert.ok(a.worst5Net <= a.medianNet);
  }
  const broke = { ...proj, capital: 0, fixedMonthly: 60000 };
  const c2 = E.seasonalMarketingPlan(broke, E.currentPlan(broke),
    { startMonth: 4, trials: 1000 });
  assert.ok(c2.strategies.every(a => a.cashNegativeProbability > 50));
  assert.ok(c2.strategies.every(a => a.lossProbability > 50));
});

check('ترتيب تنازلي بالدرجة ورتب متسلسلة وأأمن نقدًا', () => {
  const c = E.seasonalMarketingPlan(proj, plan, { startMonth: 4, trials: 1000 });
  assert.deepStrictEqual(c.ranked.map(x => x.rank), [1, 2, 3]);
  for (let i = 1; i < c.ranked.length; i++)
    assert.ok(c.ranked[i - 1].score >= c.ranked[i].score);
  assert.strictEqual(c.bestByScore, c.ranked[0]);
  for (const a of c.strategies)
    assert.ok(c.safest.cashNegativeProbability <= a.cashNegativeProbability);
  assert.ok(c.criteria.includes('درجة معلنة') && c.limits.includes('لا توصية إنفاق'));
});

check('نفس البذرة تعيد الاحتمالات حرفيًا', () => {
  const a = E.seasonalMarketingPlan(proj, plan, { startMonth: 4, trials: 1000, seed: 7 });
  const b = E.seasonalMarketingPlan(proj, plan, { startMonth: 4, trials: 1000, seed: 7 });
  assert.deepStrictEqual(
    a.strategies.map(x => [x.lossProbability, x.cashNegativeProbability, x.expectedNet]),
    b.strategies.map(x => [x.lossProbability, x.cashNegativeProbability, x.expectedNet]));
});

check('توزيع المستخدم يحل محل الافتراضية مع بقاء المتساوي', () => {
  const c = E.seasonalMarketingPlan(proj, plan, { startMonth: 4, trials: 500, strategies: [
    { name: 'تركيزي الخاص', peakTiltPercent: 80, prePeakPercent: 50 }] });
  assert.strictEqual(c.custom, true);
  assert.strictEqual(c.strategies.length, 2);
  assert.strictEqual(c.strategies[0].id, 'even');
  assert.strictEqual(c.strategies[1].name, 'تركيزي الخاص');
  assert.ok(Math.abs(c.strategies[1].totalSpend - 30000) < 0.1);
  assert.ok(c.strategies[1].source.includes('أدخلته أنت'));
});

check('بلا مدخلات صالحة: لا توزيعات مختلقة', () => {
  for (const q of [{}, { sellPrice: 0, monthlyDemand: 300 }, { sellPrice: 399, monthlyDemand: 0 }]) {
    const c = E.seasonalMarketingPlan(q, E.currentPlan(q), { trials: 100 });
    assert.strictEqual(c.valid, false);
    assert.deepStrictEqual(c.strategies, []);
  }
});

check('مدخلات شاذة: لا NaN/Infinity', () => {
  const walk = v => { if (typeof v === 'number') assert.ok(Number.isFinite(v));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(E.seasonalMarketingPlan(
    { sellPrice: 1e6, productCost: 1e5, monthlyDemand: 1e4, capacity: 1, capital: -1000,
      marketingBudget: 1e12, fixedMonthly: 1e12, seasonality: 'صيفية' },
    null, { trials: 100, months: 99, startMonth: 99, demandCv: 99, strategies: [
      { peakTiltPercent: 9999, prePeakPercent: -50 }] }));
  walk(E.seasonalMarketingPlan({ ...proj, marketingBudget: 0, capital: 0 },
    plan, { startMonth: 12, trials: 100 }));
});

check('بقايا جهاز v64: ٪ مرصود ونماذج وأرقام تماسك/ثقة وجدول أوسع', () => {
  const js = read('public/intelligence.js'), css = read('public/platform.css');
  // وحدة المرصود والعتبة بعلامة ٪ لا %
  assert.ok(js.includes("String(a.observed.unit).replace(/%/g, '٪')"));
  assert.ok(js.includes("String(a.threshold.unit).replace(/%/g, '٪')"));
  assert.ok(!js.includes('esc(a.observed.unit)'));
  // تسميات نماذج بعلامة ٪
  assert.ok(js.includes('<label>رسوم ٪<input'));
  assert.ok(js.includes('<label>تغير الطلب ٪<input'));
  assert.ok(js.includes('<label>أكل من الحالي ٪<input'));
  assert.ok(!js.includes('<label>رسوم %<input'));
  // تماسك وثقة بأرقام مشرقية ومنزلق يبدأ ٠٪
  assert.ok(js.includes('toArDigits(g.score)'));
  assert.ok(js.includes('toArDigits(exp.confidence.score)'));
  assert.ok(!js.includes("g.score + '/100'"));
  assert.ok(!js.includes("exp.confidence.score + '/100'"));
  assert.ok(js.includes('>٠٪</output>'));
  assert.ok(!js.includes('>0%</output>'));
  // جدول سياسات مخزون أوسع أقل ازدحامًا
  assert.ok(css.includes('.seasonal-stock-table{min-width:860px}'));
  assert.ok(css.includes('.seasonal-stock-table th:nth-child(1){width:30%}'));
});

check('واجهة ومذكرة وبحث ووثيقة يحملون خطة التسويق الموسمية', () => {
  const js = read('public/intelligence.js'), core = read('public/platform-core.js');
  assert.ok(js.includes('renderSeasonalMarketing') && js.includes('seasonalMarketing: lastSeasonalMarketing'));
  assert.ok(js.includes('intelSeasonalMarketing') && js.includes('platform-seasonal-marketing-v1'));
  assert.ok(core.includes('خطة تسويق') && core.includes('صرف قبل الذروة'));
  assert.ok(require('../public/platform-core.js').searchPlatform('خطة تسويق موسمية').length >= 1);
  const { decisionMemo } = require('../public/intelligence.js');
  const c = E.seasonalMarketingPlan(proj, plan, { startMonth: 4, trials: 500 });
  const memo = decisionMemo({ business: 'مثال', seasonalMarketing: c, current: {} });
  assert.ok(memo.includes('خطة تسويق موسمية باحتمالات'));
  assert.ok(memo.includes('طلب إضافي عن المتساوي') && memo.includes('تعادل طلبات إضافية'));
  assert.ok(memo.includes('خطة أشهر الأعلى درجة'));
  const docs = read('docs/sector-plan-v52-ar.md');
  assert.ok(docs.includes('v65 — خطة تسويق موسمية باحتمالات (منفذ)'));
});

console.log('sector-v65: ' + passed + '/' + passed);
