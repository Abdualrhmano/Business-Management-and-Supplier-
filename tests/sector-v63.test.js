// v63: مقارنة قنوات بيع بعمولات زمنية باحتمالات + إصلاح عيوب جهاز v62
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

check('ختم v63 وكسر كاش وعامل خدمة ولوحة قنوات بعمولات زمنية', () => {
  const html = read('public/index.html'), sw = read('public/sw.js'), css = read('public/platform.css');
  assert.ok(html.includes('>v63<') && html.includes('إصدار v63') && html.includes('محسّن v63'));
  assert.ok(html.includes('جديد v63') && html.includes('intelTimedChannels') &&
    html.includes('مقارنة قنوات بيع بعمولات زمنية باحتمالات'));
  assert.ok(sw.includes('qarari-shell-v63'));
  for (const a of ['platform.css', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v63'), a);
  assert.ok(css.includes('.intel-channels-panel') && css.includes('.channel-table'));
});

check('بدائل معلنة والحالي يطابق الأساس على الأفق حرفيًا', () => {
  const c = E.timedChannelCompare(proj, plan, { trials: 1000 });
  assert.strictEqual(c.valid, true);
  assert.strictEqual(c.horizonDays, 90);
  assert.strictEqual(c.alternatives.length, 4);
  const cur = byId(c, 'current');
  assert.strictEqual(cur.channelMonthlyNet, c.baseNet);
  assert.strictEqual(cur.horizonNet, c.baseHorizonNet);
  assert.strictEqual(cur.deltaVsCurrent, 0);
  assert.strictEqual(cur.breakEvenChannelUnits, null);
  assert.ok(Math.abs(c.baseHorizonNet - c.baseNet * 3) < 0.02);
  for (const id of ['channel-promo', 'channel-direct', 'channel-marketplace'])
    assert.ok(byId(c, id).source.includes('ليست شروط قناة حقيقية'), id);
  assert.strictEqual(c.currentBase.feePercent, 3);
  console.log('  مثال: أساس ' + c.baseNet + ' ج.م/شهر، أفق ' + c.baseHorizonNet +
    ' ج.م، الأعلى درجة ' + c.bestByScore.id);
});

check('عمولة ترويجية ترتفع: شهرها يكسب وما بعدها ينهار والتعادل بحدّيه', () => {
  const c = E.timedChannelCompare(proj, plan, { trials: 1000 });
  const promo = byId(c, 'channel-promo');
  assert.strictEqual(promo.commissionPercent, 5);
  assert.strictEqual(promo.postCommissionPercent, 11);
  assert.strictEqual(promo.durationDays, 30);
  assert.strictEqual(promo.postDays, 60);
  assert.ok(promo.channelMonthlyNet > c.baseNet);
  assert.ok(promo.postMonthlyNet < c.baseNet);
  assert.ok(promo.deltaVsCurrent < 0);
  // أفق = أثناء + بعد − إعداد حرفيًا
  const recomputed = Math.round((promo.channelMonthlyNet * 30 / 30 +
    promo.postMonthlyNet * 60 / 30 - promo.setupCost) * 100) / 100;
  assert.strictEqual(promo.horizonNet, recomputed);
  // تعادل طلبات القناة يعيد صافي شهرها لصافيك الحالي (بحد التقريب والحيازة)
  const netAtBreakEven = promo.breakEvenChannelUnits * promo.channelProfitUnit -
    proj.marketingBudget - proj.fixedMonthly - promo.extraMonthlyCost;
  assert.ok(netAtBreakEven >= c.baseNet - 200, String(netAtBreakEven));
});

check('مباشرة أرخص وسوق أعلى عمولة: ربح وحدة وطلب باتجاهيهما', () => {
  const c = E.timedChannelCompare(proj, plan, { trials: 1000 });
  const direct = byId(c, 'channel-direct'), market = byId(c, 'channel-marketplace');
  assert.ok(direct.commissionPercent < 3 && direct.channelProfitUnit > c.currentBase.profitUnit);
  assert.ok(direct.channelDemandUnits < 300);
  assert.ok(market.commissionPercent > 3 && market.channelProfitUnit < c.currentBase.profitUnit);
  assert.ok(market.channelDemandUnits > 300);
  assert.ok(market.deltaVsCurrent < direct.deltaVsCurrent);
  assert.ok(market.breakEvenChannelUnits > market.channelDemandUnits);
});

check('ترتيب تنازلي بالدرجة ورتب متسلسلة وأأمن نقدًا', () => {
  const c = E.timedChannelCompare(proj, plan, { trials: 1000 });
  assert.deepStrictEqual(c.ranked.map(x => x.rank), [1, 2, 3, 4]);
  for (let i = 1; i < c.ranked.length; i++)
    assert.ok(c.ranked[i - 1].score >= c.ranked[i].score);
  assert.strictEqual(c.bestByScore, c.ranked[0]);
  for (const a of c.alternatives)
    assert.ok(c.safest.cashNegativeProbability <= a.cashNegativeProbability);
  assert.ok(c.criteria.includes('درجة معلنة') && c.limits.includes('لا توصية'));
});

check('نفس البذرة تعيد الاحتمالات حرفيًا', () => {
  const a = E.timedChannelCompare(proj, plan, { trials: 1000, seed: 7 });
  const b = E.timedChannelCompare(proj, plan, { trials: 1000, seed: 7 });
  assert.deepStrictEqual(a.alternatives.map(x => [x.lossProbability, x.cashNegativeProbability, x.medianNet]),
    b.alternatives.map(x => [x.lossProbability, x.cashNegativeProbability, x.medianNet]));
});

check('قناة المستخدم تحل محل الافتراضية مع بقاء الحالية', () => {
  const c = E.timedChannelCompare(proj, plan, { trials: 500, alternatives: [
    { name: 'قناتي', kind: 'سوق إلكتروني', commissionPercent: 10, postCommissionPercent: 12,
      durationDays: 45, feeFixedPerSale: 5, demandChangePercent: 30,
      postDemandChangePercent: 20, setupCost: 1000, extraMonthlyCost: 200 }] });
  assert.strictEqual(c.custom, true);
  assert.strictEqual(c.alternatives.length, 2);
  assert.strictEqual(c.alternatives[0].id, 'current');
  assert.strictEqual(c.alternatives[1].name, 'قناتي');
  assert.strictEqual(c.alternatives[1].postDays, 45);
  assert.ok(c.alternatives[1].source.includes('أدخلتها أنت'));
});

check('ربح وحدة قناة غير موجب: لا تعادل وحكم صريح', () => {
  const c = E.timedChannelCompare(proj, plan, { trials: 500, alternatives: [
    { name: 'عمولة قاتلة', commissionPercent: 90, durationDays: 30 }] });
  const a = c.alternatives[1];
  assert.ok(a.channelProfitUnit <= 0);
  assert.strictEqual(a.breakEvenChannelUnits, null);
  assert.ok(a.verdict.includes('غير موجب'));
});

check('تعادل فوق الطاقة يُعلَّم ولا يُخفى', () => {
  const tight = { ...proj, capacity: 300 };
  const c = E.timedChannelCompare(tight, E.currentPlan(tight), { trials: 500 });
  const market = byId(c, 'channel-marketplace');
  assert.ok(market.breakEvenChannelUnits > 300 && market.breakEvenOverCapacity === true);
});

check('بلا مدخلات صالحة: لا بدائل مختلقة', () => {
  for (const q of [{}, { sellPrice: 0, monthlyDemand: 300 }, { sellPrice: 399, monthlyDemand: 0 }]) {
    const c = E.timedChannelCompare(q, E.currentPlan(q), { trials: 100 });
    assert.strictEqual(c.valid, false);
    assert.deepStrictEqual(c.alternatives, []);
  }
});

check('مدخلات شاذة: لا NaN/Infinity', () => {
  const walk = v => { if (typeof v === 'number') assert.ok(Number.isFinite(v));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(E.timedChannelCompare(
    { sellPrice: 1e6, productCost: 1e5, monthlyDemand: 1e4, capacity: 1, capital: -1000,
      fixedMonthly: 1e12, feePercent: 99 },
    null, { trials: 100, horizonDays: 9999, alternatives: [
      { commissionPercent: 999, postCommissionPercent: -50, durationDays: 9999,
        feeFixedPerSale: 1e15, demandChangePercent: 1e6, postDemandChangePercent: -999,
        setupCost: 1e15, extraMonthlyCost: 1e15 }] }));
  walk(E.timedChannelCompare({ ...proj, returnRatePercent: 95, feePercent: 90 },
    plan, { trials: 100 }));
});

check('عيوب جهاز v62: نسب مشرقية وتسميات قصيرة وخلايا أوسع', () => {
  const js = read('public/intelligence.js'), css = read('public/platform.css'),
    html = read('public/index.html');
  // مقدمات اللوحات بأسماء مشرقية الأرقام لا esc خام
  assert.ok(!js.includes('esc(c.bestByScore.name)') && !js.includes('esc(c.safest.name)'));
  assert.ok(js.includes('nameHtml(c.bestByScore.name)'));
  // لوحات أقدم: شرح/هدف/تورنادو عبر bidiRichText لا esc خام
  assert.ok(js.includes('bidiRichText(exp.verdict)'));
  assert.ok(js.includes("exp.lines.map(x => '<li>' + bidiRichText(x)"));
  assert.ok(js.includes('bidiRichText(lastTornado.note)'));
  assert.ok(!html.includes('±10%') && html.includes('±١٠٪'));
  assert.ok(!html.includes('أسوأ 5%') && html.includes('أسوأ ٥٪'));
  // تسميات نموذج العرض قصيرة و% ملتصقة بتسميتها
  assert.ok(js.includes('<span class="cmp-label">تغير السعر %</span>'));
  assert.ok(js.includes('<span class="cmp-label">طلب ما بعد العرض %</span>'));
  assert.ok(!js.includes('تغير طلب ما بعد العرض %'));
  assert.ok(css.includes('.cmp-form .cmp-label{white-space:nowrap}'));
  // خلايا جدول العروض أوسع ووحدة/شهر لا تنكسر
  assert.ok(css.includes('.offer-table{min-width:860px}'));
  assert.ok(js.includes('<span class="nowrap">طلب عرض '));
});

check('واجهة ومذكرة وبحث ووثيقة يحملون قنوات العمولات الزمنية', () => {
  const js = read('public/intelligence.js'), core = read('public/platform-core.js');
  assert.ok(js.includes('renderTimedChannels') && js.includes('channels: lastChannels'));
  assert.ok(js.includes('intelTimedChannels') && js.includes('platform-timed-channels-v1'));
  assert.ok(core.includes('قنوات بيع') && core.includes('عمولات زمنية'));
  assert.ok(require('../public/platform-core.js').searchPlatform('قنوات بيع').length >= 1);
  const { decisionMemo } = require('../public/intelligence.js');
  const c = E.timedChannelCompare(proj, plan, { trials: 500 });
  const memo = decisionMemo({ business: 'مثال', channels: c, current: {} });
  assert.ok(memo.includes('مقارنة قنوات بيع بعمولات زمنية باحتمالات'));
  assert.ok(memo.includes('تعادل طلبات القناة') && memo.includes('تكلفة إعداد'));
  const docs = read('docs/sector-plan-v52-ar.md');
  assert.ok(docs.includes('v63 — مقارنة قنوات بيع بعمولات زمنية باحتمالات (منفذ)'));
});

console.log('sector-v63: ' + passed + '/' + passed);
