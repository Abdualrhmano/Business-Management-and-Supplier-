// v69: أسعار منافسين تدخلها باحتمالات + إصلاح عيوب جهاز v65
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
const comps = [{ name: 'منافس أرخص', price: 349, note: 'رأيته بنفسي' },
  { name: 'منافس أغلى', price: 449 }];
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }
const byId = (c, id) => c.alternatives.find(x => x.id === id);

check('ختم v77 وكسر كاش وعامل خدمة ولوحة أسعار منافسين', () => {
  const html = read('public/index.html'), sw = read('public/sw.js'), css = read('public/platform.css');
  assert.ok(html.includes('>v77<') && html.includes('إصدار v77') && html.includes('محسّن v77'));
  assert.ok(html.includes('جديد v77') && html.includes('intelCompetitors') &&
    html.includes('أسعار منافسين تدخلها باحتمالات'));
  assert.ok(sw.includes('qarari-shell-v77'));
  for (const a of ['platform.css', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v77'), a);
  assert.ok(css.includes('.intel-competitors-panel') && css.includes('.competitor-table'));
});

check('حالة فارغة صادقة بلا إدخال: لا منافسين مختلقين', () => {
  const c = E.competitorPriceCompare(proj, plan, { competitors: [], trials: 500 });
  assert.strictEqual(c.valid, true);
  assert.strictEqual(c.hasCompetitors, false);
  assert.strictEqual(c.alternatives.length, 1);
  assert.strictEqual(c.alternatives[0].id, 'current');
  assert.strictEqual(c.medianCompetitorPrice, null);
  assert.ok(c.note.includes('لن نختلق'));
  assert.ok(c.assumptions.includes('لم نجلب سعرًا من السوق'));
});

check('الحالي يطابق expectedMonthlyNet حرفيًا وفجوات صحيحة', () => {
  const c = E.competitorPriceCompare(proj, plan, { competitors: comps, trials: 1000 });
  assert.strictEqual(c.current.net, E.expectedMonthlyNet(proj, plan));
  assert.strictEqual(c.current.deltaVsCurrent, 0);
  assert.strictEqual(byId(c, 'match-1').priceGap, -50);
  assert.strictEqual(byId(c, 'match-1').priceGapPercent, -12.53);
  assert.strictEqual(byId(c, 'match-2').priceGap, 50);
  assert.strictEqual(c.medianCompetitorPrice, 399);
  assert.strictEqual(c.medianGapPercent, 0);
  console.log('  مثال: الحالي صافي ' + c.current.net + '، مجاراة الأرخص طلب ' +
    byId(c, 'match-1').demandUnits + ' وصافي ' + byId(c, 'match-1').net +
    ' وفرق ' + byId(c, 'match-1').deltaVsCurrent + '، مجاراة الأغلى صافي ' +
    byId(c, 'match-2').net + ' وفرق ' + byId(c, 'match-2').deltaVsCurrent);
});

check('مجاراة أرخص ترفع الطلب بالمرونة وتخفض ربح الوحدة والصافي', () => {
  const c = E.competitorPriceCompare(proj, plan, { competitors: comps, trials: 1000 });
  const m = byId(c, 'match-1');
  assert.ok(m.demandUnits > c.current.demandUnits);
  assert.ok(m.demandChangePercent > 0);
  assert.ok(m.profitUnit < c.current.profitUnit);
  assert.ok(m.net < c.current.net);
  assert.ok(m.verdict.includes('لا تعوّض'));
  assert.ok(m.source.includes('أدخلته أنت') && m.source.includes('ليس سعر سوق جلبناه'));
});

check('مجاراة أغلى تخفض الطلب وترفع ربح الوحدة', () => {
  const c = E.competitorPriceCompare(proj, plan, { competitors: comps, trials: 1000 });
  const m = byId(c, 'match-2');
  assert.ok(m.demandUnits < c.current.demandUnits);
  assert.ok(m.profitUnit > c.current.profitUnit);
  assert.ok(m.net > c.current.net);
  assert.strictEqual(c.bestByScore.id, 'match-2');
});

check('تعادل وحدات بحدّيه وربح غير موجب بلا تعادل', () => {
  const c = E.competitorPriceCompare(proj, plan, { competitors: comps, trials: 500 });
  const outflow = c.currentBase.marketingMonthly + c.currentBase.fixedMonthly +
    c.currentBase.holdingMonthly;
  for (const a of c.alternatives) {
    assert.ok(a.breakEvenUnits * a.profitUnit >= outflow - 0.01, a.id);
    assert.ok((a.breakEvenUnits - 1) * a.profitUnit < outflow + 0.01, a.id);
  }
  const cheap = E.competitorPriceCompare(proj, plan,
    { competitors: [{ name: 'رخيص جدًا', price: 200 }], trials: 200 });
  const m = byId(cheap, 'match-1');
  assert.ok(m.profitUnit <= 0);
  assert.strictEqual(m.breakEvenUnits, null);
  assert.ok(m.verdict.includes('تخسر في كل وحدة'));
});

check('احتمالات داخل ٠-١٠٠ ونقد سالب ١٠٠٪ برأس مال صفر مع تفسير', () => {
  const c = E.competitorPriceCompare(proj, plan, { competitors: comps, trials: 2000 });
  for (const a of c.alternatives) {
    assert.ok(a.lossProbability >= 0 && a.lossProbability <= 100);
    assert.ok(a.cashNegativeProbability >= 0 && a.cashNegativeProbability <= 100);
    assert.ok(a.worst5Net <= a.medianNet);
  }
  assert.strictEqual(c.cashExplanation, null);
  const broke = E.competitorPriceCompare({ ...proj, capital: 0 }, plan,
    { competitors: comps, trials: 500 });
  assert.ok(broke.alternatives.every(a => a.cashNegativeProbability === 100));
  assert.ok(broke.current.net > 0);
  assert.ok(broke.cashExplanation.includes('رأس مالك المعلن صفر'));
  assert.ok(broke.cashExplanation.includes('ليس حكم خسارة'));
});

check('ترتيب تنازلي بالدرجة ورتب متسلسلة وأأمن نقدًا', () => {
  const c = E.competitorPriceCompare(proj, plan, { competitors: comps, trials: 1000 });
  assert.deepStrictEqual(c.ranked.map(x => x.rank), [1, 2, 3]);
  for (let i = 1; i < c.ranked.length; i++)
    assert.ok(c.ranked[i - 1].score >= c.ranked[i].score);
  assert.strictEqual(c.bestByScore, c.ranked[0]);
  for (const a of c.alternatives)
    assert.ok(c.safest.cashNegativeProbability <= a.cashNegativeProbability);
  assert.ok(c.criteria.includes('درجة معلنة') && c.limits.includes('لا توصية سعر'));
});

check('نفس البذرة تعيد الاحتمالات حرفيًا', () => {
  const a = E.competitorPriceCompare(proj, plan, { competitors: comps, trials: 1000, seed: 7 });
  const b = E.competitorPriceCompare(proj, plan, { competitors: comps, trials: 1000, seed: 7 });
  assert.deepStrictEqual(
    a.alternatives.map(x => [x.lossProbability, x.cashNegativeProbability, x.expectedNet]),
    b.alternatives.map(x => [x.lossProbability, x.cashNegativeProbability, x.expectedNet]));
});

check('مدخلات منافسين غير صالحة تُرفض وتُعدّ بلا اختلاق', () => {
  const c = E.competitorPriceCompare(proj, plan, { trials: 200, competitors: [
    { name: 'صفر', price: 0 }, { name: 'سالب', price: -5 }, { name: 'نص', price: 'abc' },
    null, { price: 380 }] });
  assert.strictEqual(c.competitors.length, 1);
  assert.strictEqual(c.competitors[0].name, 'منافس 1');
  assert.strictEqual(c.rejectedCount, 4);
  assert.strictEqual(c.alternatives.length, 2);
});

check('بلا مدخلات مشروع صالحة: لا مقارنة مختلقة', () => {
  for (const q of [{}, { sellPrice: 0, monthlyDemand: 300 }, { sellPrice: 399, monthlyDemand: 0 }]) {
    const c = E.competitorPriceCompare(q, E.currentPlan(q), { competitors: comps, trials: 100 });
    assert.strictEqual(c.valid, false);
    assert.deepStrictEqual(c.alternatives, []);
  }
});

check('مدخلات شاذة: لا NaN/Infinity', () => {
  const walk = v => { if (typeof v === 'number') assert.ok(Number.isFinite(v));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(E.competitorPriceCompare(
    { sellPrice: 1e6, productCost: 1e5, monthlyDemand: 1e4, capacity: 1, capital: -1000,
      marketingBudget: 1e12, fixedMonthly: 1e12, elasticity: -99 },
    null, { trials: 100, demandCv: 99, competitors: [
      { name: 'ضخم', price: 1e12 }, { name: 'ضئيل', price: 1e-9 }] }));
  walk(E.competitorPriceCompare({ ...proj, capital: 0, elasticity: 5 },
    plan, { competitors: comps, trials: 100 }));
});

check('عيوب جهاز v65: وسم مسطحة وتفسير نقد ونجمة وحقول مشرقية', () => {
  const js = read('public/intelligence.js');
  assert.ok(js.includes('توقيت لا يفرق'));
  assert.ok(js.includes('c.cashExplanation'));
  assert.ok(js.includes("★ ' : '') + numHtml(a.rank)"));
  assert.ok(!js.includes("(a.rank === 1 ? ' ★' : '')"));
  assert.ok(js.includes('placeholder="٥٠"') && js.includes('placeholder="٩٥"'));
  assert.ok(!js.includes('placeholder="50"') && !js.includes('placeholder="95"'));
  const flat = E.seasonalMarketingPlan(proj, plan, { trials: 200 });
  assert.strictEqual(flat.flat, true);
  const broke = E.seasonalMarketingPlan({ ...proj, capital: 0 }, plan, { trials: 200 });
  assert.ok(broke.cashExplanation.includes('رأس مالك المعلن صفر'));
  assert.ok(broke.strategies.every(a => a.cashNegativeProbability === 100));
});

check('واجهة ومذكرة وبحث ووثيقة يحملون أسعار المنافسين', () => {
  const js = read('public/intelligence.js'), core = read('public/platform-core.js');
  assert.ok(js.includes('renderCompetitors') && js.includes('competitors: lastCompetitors'));
  assert.ok(js.includes('intelCompetitors') && js.includes('platform-competitor-prices-v1'));
  assert.ok(core.includes('أسعار منافسين') && core.includes('مجاراة'));
  const hits = require('../public/platform-core.js').searchPlatform('أسعار منافسين');
  assert.ok(hits.length >= 1 && hits[0].route === '#/intelligence');
  const { decisionMemo } = require('../public/intelligence.js');
  const c = E.competitorPriceCompare(proj, plan, { competitors: comps, trials: 500 });
  const memo = decisionMemo({ business: 'مثال', competitors: c, current: {} });
  assert.ok(memo.includes('أسعار منافسين تدخلها باحتمالات'));
  assert.ok(memo.includes('فجوة') && memo.includes('طلب متوقع'));
  const emptyMemo = decisionMemo({ business: 'مثال', current: {},
    competitors: E.competitorPriceCompare(proj, plan, { competitors: [], trials: 200 }) });
  assert.ok(emptyMemo.includes('لا أسعار منافسين مدخلة بعد'));
  const docs = read('docs/sector-plan-v52-ar.md');
  assert.ok(docs.includes('v66 — أسعار منافسين تدخلها باحتمالات (منفذ)'));
});

console.log('sector-v66: ' + passed + '/' + passed);
