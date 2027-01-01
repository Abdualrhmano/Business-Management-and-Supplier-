// v60: فرع ثانٍ/منتج جديد باحتمالات + عيوب جهاز v59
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
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('ختم v62 وكسر كاش وعامل خدمة ولوحة فرع/منتج', () => {
  const html = read('public/index.html'), sw = read('public/sw.js'), css = read('public/platform.css');
  assert.ok(html.includes('>v62<') && html.includes('إصدار v62') && html.includes('محسّن v62'));
  assert.ok(html.includes('جديد v62') && html.includes('intelExpansion') && html.includes('فرع ثانٍ/منتج جديد باحتمالات'));
  assert.ok(sw.includes('qarari-shell-v62'));
  for (const a of ['platform.css', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v62'), a);
  assert.ok(css.includes('.intel-expansion-panel'));
});

check('بدائل معلنة والحالي يطابق الأساس حرفيًا', () => {
  const c = E.expansionCompare(proj, plan, { trials: 2000 });
  assert.strictEqual(c.valid, true);
  assert.strictEqual(c.custom, false);
  assert.deepStrictEqual(c.alternatives.map(a => a.id),
    ['current', 'product-light', 'branch-small', 'branch-big']);
  const cur = c.alternatives[0];
  assert.strictEqual(cur.expectedNet, E.expectedMonthlyNet(proj, plan));
  assert.strictEqual(cur.deltaVsCurrent, 0);
  assert.strictEqual(cur.incrementalNet, 0);
  assert.strictEqual(c.baseNet, cur.expectedNet);
  assert.strictEqual(c.currentBase.expectedDemand, 300);
  c.alternatives.slice(1).forEach(a => {
    assert.ok(a.source.includes('افتراضية') && a.source.includes('ليست دراسة سوق'), a.id);
    assert.ok(a.openingCost > 0 && a.extraFixedMonthly > 0 && a.newDemandUnits > 0, a.id);
  });
  console.log('  الأعلى درجة ' + c.bestByScore.name + ' صافي ' + c.bestByScore.expectedNet +
    ' إضافي ' + c.bestByScore.incrementalNet + ' نقد سالب ' + c.bestByScore.cashNegativeProbability + '%');
});

check('أكل من الحالي وصافي جديد وطلب كلي متسقة', () => {
  const c = E.expansionCompare(proj, plan, { trials: 1000 });
  c.alternatives.forEach(a => {
    assert.strictEqual(a.cannibalizedUnits,
      Math.round(a.newDemandUnits * a.cannibalizationPercent) / 100, a.id);
    assert.strictEqual(a.netNewUnits, Math.round((a.newDemandUnits - a.cannibalizedUnits) * 100) / 100, a.id);
    assert.strictEqual(a.totalDemandAfter, Math.round((300 + a.netNewUnits) * 100) / 100, a.id);
  });
  const light = c.alternatives[1];
  assert.strictEqual(light.newDemandUnits, 60);
  assert.strictEqual(light.cannibalizedUnits, 6);
  assert.strictEqual(light.netNewUnits, 54);
});

check('تعادل طلبات بحدّيه واسترداد فتح متسق', () => {
  const c = E.expansionCompare(proj, plan, { trials: 1000 });
  const pu = c.currentBase.profitUnit;
  c.alternatives.slice(1).forEach(a => {
    assert.ok(a.breakEvenNetUnits * pu >= a.extraMonthlyCosts, a.id);
    assert.ok((a.breakEvenNetUnits - 1) * pu < a.extraMonthlyCosts, a.id);
    assert.ok(a.breakEvenNewDemandUnits * (1 - a.cannibalizationPercent / 100) >= a.breakEvenNetUnits, a.id);
    assert.ok((a.breakEvenNewDemandUnits - 1) * (1 - a.cannibalizationPercent / 100) < a.breakEvenNetUnits, a.id);
    if (a.deltaVsCurrent > 0)
      assert.strictEqual(a.paybackMonths, Math.round(a.openingCost / a.deltaVsCurrent * 100) / 100, a.id);
    else assert.strictEqual(a.paybackMonths, null, a.id);
    assert.ok(a.lossProbability >= 0 && a.lossProbability <= 100);
    assert.ok(a.cashNegativeProbability >= 0 && a.cashNegativeProbability <= 100);
  });
});

check('فتح فوق رأس المال: تنبيه صريح لا إخفاء', () => {
  const c = E.expansionCompare(proj, plan, { trials: 1000 });
  const big = c.alternatives.find(a => a.id === 'branch-big');
  assert.ok(big.openingCost > proj.capital);
  assert.strictEqual(big.overCapital, true);
  assert.ok(big.capitalAfterOpening < 0);
  assert.ok(big.verdict.includes('فوق رأس مالك المعلن'));
  const poor = { ...proj, capital: 0 };
  const c2 = E.expansionCompare(poor, E.currentPlan(poor), { trials: 500 });
  c2.alternatives.slice(1).forEach(a => assert.strictEqual(a.overCapital, true, a.id));
});

check('توسع لا يغطي ثابتاته: حكم صادق واسترداد null', () => {
  const c = E.expansionCompare(proj, plan, { trials: 1000, alternatives: [
    { name: 'فرع غالٍ', kind: 'فرع ثانٍ', openingCost: 50000, extraFixedMonthly: 20000,
      extraMarketingMonthly: 5000, newDemandUnits: 30, cannibalizationPercent: 50 }] });
  const a = c.alternatives[1];
  assert.ok(a.deltaVsCurrent < 0);
  assert.strictEqual(a.paybackMonths, null);
  assert.ok(a.verdict.includes('لا يغطي ثابتاته'));
  assert.strictEqual(c.bestByScore.id, 'current');
});

check('ترتيب بالدرجة المعلنة تنازليًا ورتب متسلسلة وأأمن نقدًا صحيح', () => {
  const c = E.expansionCompare(proj, plan, { trials: 1000 });
  for (let i = 1; i < c.ranked.length; i++)
    assert.ok(c.ranked[i - 1].score >= c.ranked[i].score);
  assert.deepStrictEqual(c.ranked.map(a => a.rank), [1, 2, 3, 4]);
  assert.strictEqual(c.bestByScore, c.ranked[0]);
  const minCash = Math.min(...c.alternatives.map(a => a.cashNegativeProbability));
  assert.strictEqual(c.safest.cashNegativeProbability, minCash);
  assert.ok(c.criteria.includes('درجة معلنة') && c.limits.includes('لا توصية فتح'));
});

check('نفس البذرة تعيد نفس الاحتمالات حرفيًا', () => {
  const a = E.expansionCompare(proj, plan, { trials: 1000, seed: 7 });
  const b = E.expansionCompare(proj, plan, { trials: 1000, seed: 7 });
  assert.deepStrictEqual(a.alternatives.map(x => [x.medianNet, x.lossProbability, x.cashNegativeProbability]),
    b.alternatives.map(x => [x.medianNet, x.lossProbability, x.cashNegativeProbability]));
});

check('بديل المستخدم يحل محل الافتراضية مع بقاء الحالي', () => {
  const c = E.expansionCompare(proj, plan, { trials: 1000, alternatives: [
    { name: 'فرعي الحقيقي', kind: 'فرع ثانٍ', openingCost: 40000, extraFixedMonthly: 5000,
      extraMarketingMonthly: 2000, newDemandUnits: 150, cannibalizationPercent: 20 }] });
  assert.strictEqual(c.custom, true);
  assert.strictEqual(c.alternatives.length, 2);
  const a = c.alternatives[1];
  assert.strictEqual(a.name, 'فرعي الحقيقي');
  assert.strictEqual(a.openingCost, 40000);
  assert.strictEqual(a.cannibalizedUnits, 30);
  assert.strictEqual(a.netNewUnits, 120);
  assert.strictEqual(a.capitalAfterOpening, 20000);
  assert.ok(a.source.includes('أدخلته أنت'));
});

check('بلا مدخلات صالحة: لا مقارنة ولا بدائل مختلقة', () => {
  for (const q of [{}, { sellPrice: 0, monthlyDemand: 300 }, { sellPrice: 399, monthlyDemand: 0 }]) {
    const c = E.expansionCompare(q, E.currentPlan(q), { trials: 100 });
    assert.strictEqual(c.valid, false);
    assert.deepStrictEqual(c.alternatives, []);
  }
});

check('مدخلات شاذة: لا NaN/Infinity', () => {
  const walk = v => { if (typeof v === 'number') assert.ok(Number.isFinite(v));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(E.expansionCompare(
    { sellPrice: 1e6, productCost: 1e5, monthlyDemand: 1e4, capacity: 1, capital: -1000 },
    null, { trials: 100, alternatives: [{ name: 'شاذ', openingCost: 1e12, extraFixedMonthly: -5,
      extraMarketingMonthly: 1e12, newDemandUnits: 1e12, cannibalizationPercent: 500 }] }));
  walk(E.expansionCompare({ ...proj, returnRatePercent: 95, feePercent: 90 }, plan, { trials: 100 }));
  const full = E.expansionCompare(proj, plan, { trials: 100, alternatives: [
    { name: 'أكل كامل', openingCost: 1000, extraFixedMonthly: 1000, newDemandUnits: 100, cannibalizationPercent: 100 }] });
  assert.strictEqual(full.alternatives[1].netNewUnits, 0);
  assert.strictEqual(full.alternatives[1].breakEvenNewDemandUnits, null);
});

check('عيوب جهاز v59: % لا يتيمة وسطر استرداد لا يُقص وإزاحة لاصقة أوسع', () => {
  const js = read('public/intelligence.js'), css = read('public/platform.css');
  assert.ok(css.includes('.signed-num{white-space:nowrap'));
  assert.ok(js.includes('<span class="nowrap">نقد سالب '));
  assert.ok(css.includes('.cmp-table td .wrap-ok{white-space:normal'));
  assert.ok(js.includes('<span class="wrap-ok">استرداد '));
  assert.ok(css.includes('--sticky-offset:214px'));
  assert.ok(css.includes('html{scroll-padding-top:var(--sticky-offset)}'));
  assert.ok(read('public/platform.js').includes('wrap.offsetHeight : 0) + 52'));
});

check('واجهة ومذكرة وبحث يحملون الفرع/المنتج', () => {
  const js = read('public/intelligence.js'), core = read('public/platform-core.js');
  assert.ok(js.includes('renderExpansion') && js.includes('expansion: lastExpansion'));
  assert.ok(js.includes('intelExpansionForm') && js.includes('platform-expansion-v1'));
  assert.ok(core.includes('فرع') && core.includes('منتج جديد'));
  const { decisionMemo } = require('../public/intelligence.js');
  const c = E.expansionCompare(proj, plan, { trials: 1000 });
  const memo = decisionMemo({ business: 'مثال', expansion: c, current: {} });
  assert.ok(memo.includes('فرع ثانٍ/منتج جديد باحتمالات'));
  assert.ok(memo.includes('صافي إضافي') && memo.includes('لا توصية فتح'));
  const docs = read('docs/sector-plan-v52-ar.md');
  assert.ok(docs.includes('v60 — فرع ثانٍ/منتج جديد باحتمالات (منفذ)'));
});

console.log('sector-v60: ' + passed + '/' + passed);
