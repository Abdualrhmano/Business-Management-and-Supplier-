// v62: مقارنة أسعار/عروض زمنية باحتمالات + إصلاح عيوب جهاز v61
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
const byId = (c, id) => c.alternatives.find(x => x.id === id);

check('ختم v63 وكسر كاش وعامل خدمة ولوحة عروض زمنية', () => {
  const html = read('public/index.html'), sw = read('public/sw.js'), css = read('public/platform.css');
  assert.ok(html.includes('>v63<') && html.includes('إصدار v63') && html.includes('محسّن v63'));
  assert.ok(html.includes('جديد v63') && html.includes('intelTimedOffers') &&
    html.includes('مقارنة أسعار/عروض زمنية باحتمالات'));
  assert.ok(sw.includes('qarari-shell-v63'));
  for (const a of ['platform.css', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v63'), a);
  assert.ok(css.includes('.intel-offers-panel') && css.includes('.offer-table'));
});

check('بدائل معلنة والحالي يطابق الأساس على الأفق حرفيًا', () => {
  const c = E.timedOfferCompare(proj, plan, { trials: 1000 });
  assert.strictEqual(c.valid, true);
  assert.strictEqual(c.horizonDays, 90);
  assert.strictEqual(c.alternatives.length, 4);
  const cur = byId(c, 'current');
  assert.strictEqual(cur.offerMonthlyNet, c.baseNet);
  assert.strictEqual(cur.horizonNet, c.baseHorizonNet);
  assert.strictEqual(cur.deltaVsCurrent, 0);
  assert.strictEqual(cur.breakEvenOfferUnits, null);
  assert.ok(Math.abs(c.baseHorizonNet - c.baseNet * 3) < 0.02);
  for (const id of ['discount-10-14', 'discount-20-7', 'price-up-5-30'])
    assert.ok(byId(c, id).source.includes('ليست دراسة سوق'), id);
  assert.strictEqual(c.currentBase.elasticity, -1.2);
  console.log('  مثال: أساس ' + c.baseNet + ' ج.م/شهر، أفق ' + c.baseHorizonNet +
    ' ج.م، الأعلى درجة ' + c.bestByScore.id);
});

check('خصم: طلب يرتفع بالمرونة وصافي العرض ينخفض والتعادل بحدّيه', () => {
  const c = E.timedOfferCompare(proj, plan, { trials: 1000 });
  const d10 = byId(c, 'discount-10-14'), d20 = byId(c, 'discount-20-7');
  assert.ok(d10.offerPrice < 399 && d10.offerDemandUnits > 300);
  assert.ok(d20.offerDemandUnits > d10.offerDemandUnits);
  assert.ok(d10.offerMonthlyNet < c.baseNet && d20.offerMonthlyNet < d10.offerMonthlyNet);
  assert.ok(d10.deltaVsCurrent < 0 && d20.deltaVsCurrent < d10.deltaVsCurrent);
  // تعادل طلبات العرض يعيد صافي شهر العرض لصافيك الحالي (بحد التقريب لأعلى)
  for (const a of [d10, d20]) {
    assert.ok(a.breakEvenOfferUnits > a.offerDemandUnits, a.id);
    const netAtBreakEven = a.breakEvenOfferUnits * a.offerProfitUnit -
      (proj.marketingBudget + a.extraMarketingCost * 30 / a.durationDays) -
      proj.fixedMonthly;
    assert.ok(netAtBreakEven >= c.baseNet - 200, a.id + ' ' + netAtBreakEven);
  }
  assert.ok(d20.breakEvenGrowthPercent > d10.breakEvenGrowthPercent);
});

check('أثر ما بعد العرض: سحب طلب يخفض صافي ما بعده عن الأساس', () => {
  const c = E.timedOfferCompare(proj, plan, { trials: 1000 });
  const d10 = byId(c, 'discount-10-14');
  assert.strictEqual(d10.postDemandChangePercent, -5);
  assert.ok(d10.postMonthlyNet < c.baseNet);
  assert.strictEqual(d10.postDays, 76);
  // أفق = عرض + ما بعده حرفيًا
  const recomputed = Math.round((d10.offerMonthlyNet * 14 / 30 +
    d10.postMonthlyNet * 76 / 30) * 100) / 100;
  assert.strictEqual(d10.horizonNet, recomputed);
  const loyal = E.timedOfferCompare(proj, plan, { trials: 500, alternatives: [
    { name: 'خصم يبني عملاء', priceChangePercent: -10, durationDays: 14,
      postDemandChangePercent: 10 }] });
  assert.ok(loyal.alternatives[1].postMonthlyNet > loyal.baseNet);
  assert.ok(loyal.alternatives[1].horizonNet > d10.horizonNet);
});

check('رفع سعر تجربة: طلب ينخفض وربح وحدة يرتفع وحكم صادق', () => {
  const c = E.timedOfferCompare(proj, plan, { trials: 1000 });
  const up = byId(c, 'price-up-5-30');
  assert.ok(up.offerPrice > 399 && up.offerDemandUnits < 300);
  assert.ok(up.offerProfitUnit > c.currentBase.profitUnit);
  assert.strictEqual(up.postMonthlyNet, c.baseNet);
  assert.ok(up.verdict.includes('أفق 90'));
});

check('ترتيب تنازلي بالدرجة ورتب متسلسلة وأأمن نقدًا', () => {
  const c = E.timedOfferCompare(proj, plan, { trials: 1000 });
  assert.deepStrictEqual(c.ranked.map(x => x.rank), [1, 2, 3, 4]);
  for (let i = 1; i < c.ranked.length; i++)
    assert.ok(c.ranked[i - 1].score >= c.ranked[i].score);
  assert.strictEqual(c.bestByScore, c.ranked[0]);
  for (const a of c.alternatives)
    assert.ok(c.safest.cashNegativeProbability <= a.cashNegativeProbability);
  assert.ok(c.criteria.includes('درجة معلنة') && c.limits.includes('لا توصية'));
});

check('نفس البذرة تعيد الاحتمالات حرفيًا', () => {
  const a = E.timedOfferCompare(proj, plan, { trials: 1000, seed: 7 });
  const b = E.timedOfferCompare(proj, plan, { trials: 1000, seed: 7 });
  assert.deepStrictEqual(a.alternatives.map(x => [x.lossProbability, x.cashNegativeProbability, x.medianNet]),
    b.alternatives.map(x => [x.lossProbability, x.cashNegativeProbability, x.medianNet]));
});

check('بديل المستخدم يحل محل الافتراضية مع بقاء الحالي', () => {
  const c = E.timedOfferCompare(proj, plan, { trials: 500, alternatives: [
    { name: 'عرضي', kind: 'خصم مؤقت', priceChangePercent: -15, durationDays: 10,
      extraMarketingCost: 1000, demandBoostPercent: 20, postDemandChangePercent: 0 }] });
  assert.strictEqual(c.custom, true);
  assert.strictEqual(c.alternatives.length, 2);
  assert.strictEqual(c.alternatives[0].id, 'current');
  assert.strictEqual(c.alternatives[1].name, 'عرضي');
  assert.ok(c.alternatives[1].source.includes('أدخلته أنت'));
});

check('ربح وحدة عرض غير موجب: لا تعادل وحكم صريح', () => {
  const c = E.timedOfferCompare(proj, plan, { trials: 500, alternatives: [
    { name: 'خصم قاتل', priceChangePercent: -80, durationDays: 7 }] });
  const a = c.alternatives[1];
  assert.ok(a.offerProfitUnit <= 0);
  assert.strictEqual(a.breakEvenOfferUnits, null);
  assert.ok(a.verdict.includes('غير موجب'));
});

check('تعادل فوق الطاقة يُعلَّم ولا يُخفى', () => {
  const tight = { ...proj, capacity: 300 };
  const c = E.timedOfferCompare(tight, E.currentPlan(tight), { trials: 500 });
  const d10 = byId(c, 'discount-10-14');
  assert.ok(d10.breakEvenOfferUnits > 300 && d10.breakEvenOverCapacity === true);
});

check('بلا مدخلات صالحة: لا بدائل مختلقة', () => {
  for (const q of [{}, { sellPrice: 0, monthlyDemand: 300 }, { sellPrice: 399, monthlyDemand: 0 }]) {
    const c = E.timedOfferCompare(q, E.currentPlan(q), { trials: 100 });
    assert.strictEqual(c.valid, false);
    assert.deepStrictEqual(c.alternatives, []);
  }
});

check('مدخلات شاذة: لا NaN/Infinity', () => {
  const walk = v => { if (typeof v === 'number') assert.ok(Number.isFinite(v));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(E.timedOfferCompare(
    { sellPrice: 1e6, productCost: 1e5, monthlyDemand: 1e4, capacity: 1, capital: -1000,
      fixedMonthly: 1e12, elasticity: -50 },
    null, { trials: 100, horizonDays: 9999, alternatives: [
      { priceChangePercent: -999, durationDays: 9999, extraMarketingCost: 1e15,
        demandBoostPercent: 1e6, postDemandChangePercent: -999 }] }));
  walk(E.timedOfferCompare({ ...proj, returnRatePercent: 95, feePercent: 90 },
    plan, { trials: 100 }));
});

check('عيوب جهاز v61: سوق لا يتيمة وأرقام نسب موحدة وعدد خطورة بجوار تسميته', () => {
  const js = read('public/intelligence.js'), css = read('public/platform.css');
  assert.ok(js.includes("replace(/(راتب سوق|دراسة سوق)/g, '<span class=\"nowrap\">$1</span>')"));
  assert.ok(js.includes("String(n) === '0' ? '٠' : toArDigits(String(n))"));
  assert.ok(js.includes("replace(/0%/g, '٠%')"));
  assert.ok(js.includes('pro-count-label nowrap'));
  assert.ok(css.includes('.pro-count{grid-template-columns:auto 1fr}'));
  assert.ok(css.includes('.pro-count-label{white-space:nowrap}'));
});

check('واجهة ومذكرة وبحث ووثيقة يحملون العروض الزمنية', () => {
  const js = read('public/intelligence.js'), core = read('public/platform-core.js');
  assert.ok(js.includes('renderTimedOffers') && js.includes('offers: lastOffers'));
  assert.ok(js.includes('intelTimedOffers') && js.includes('platform-timed-offers-v1'));
  assert.ok(core.includes('عروض زمنية') && core.includes('خصم مؤقت'));
  assert.ok(require('../public/platform-core.js').searchPlatform('عروض زمنية').length >= 1);
  const { decisionMemo } = require('../public/intelligence.js');
  const c = E.timedOfferCompare(proj, plan, { trials: 500 });
  const memo = decisionMemo({ business: 'مثال', offers: c, current: {} });
  assert.ok(memo.includes('مقارنة أسعار/عروض زمنية باحتمالات'));
  assert.ok(memo.includes('صافي ما بعد العرض') && memo.includes('تعادل طلبات العرض'));
  const docs = read('docs/sector-plan-v52-ar.md');
  assert.ok(docs.includes('v62 — مقارنة أسعار/عروض زمنية باحتمالات (منفذ)'));
});

console.log('sector-v62: ' + passed + '/' + passed);
