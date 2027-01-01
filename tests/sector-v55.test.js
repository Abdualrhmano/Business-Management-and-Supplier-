// v55: القطاع الرابع قوالب قرار قطاعية + صغائر جهاز v54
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
const r2 = n => Math.round(n * 100) / 100;
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('ختم v77 وكسر كاش وعامل خدمة ولوحة قوالب', () => {
  const html = read('public/index.html'), sw = read('public/sw.js');
  assert.ok(html.includes('>v77<') && html.includes('إصدار v77') && html.includes('محسّن v77'));
  assert.ok(html.includes('جديد v77') && html.includes('intelTemplates') && html.includes('قوالب قرار قطاعية'));
  assert.ok(sw.includes('qarari-shell-v77'));
  for (const a of ['platform.css', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v77'), a);
});

check('إعادة طلب: نقطة وأمان وكمية وقيمة متسقة حسابيًا', () => {
  const r = E.sectorTemplates(proj, plan).reorder;
  assert.strictEqual(r.dailyDemand, 10);
  assert.strictEqual(r.safetyStock, 19); // ceil(z95 * 10 * 0.3 * sqrt(14))
  assert.strictEqual(r.reorderPoint, 140 + r.safetyStock);
  assert.strictEqual(r.targetStock, 300 + r.safetyStock);
  assert.strictEqual(r.suggestedQty, r.targetStock - 200);
  assert.strictEqual(r.orderValue, r2(r.suggestedQty * 190));
  assert.strictEqual(r.eoq, Math.ceil(Math.sqrt(2 * 3600 * 200 / 45)));
  assert.strictEqual(r.daysCover, 20);
  assert.strictEqual(r.orderNow, false);
  assert.strictEqual(r.daysUntilReorder, Math.floor((200 - r.reorderPoint) / 10));
  assert.strictEqual(r.cashAfterOrder, r2(60000 - r.orderValue));
  console.log('  نقطة ' + r.reorderPoint + ' كمية ' + r.suggestedQty + ' قيمة ' + r.orderValue + ' EOQ ' + r.eoq);
});

check('إعادة طلب: مخزون تحت النقطة يعني اطلب الآن، وفوق رأس المال تنبيه', () => {
  const low = { ...proj, currentStock: 100, capital: 1000 };
  const r = E.sectorTemplates(low, E.currentPlan(low)).reorder;
  assert.strictEqual(r.orderNow, true);
  assert.ok(r.action.includes('اطلب الآن'));
  assert.strictEqual(r.overCapital, true);
  const noOrderCost = { ...proj, orderCost: 0 };
  assert.strictEqual(E.sectorTemplates(noOrderCost, E.currentPlan(noOrderCost)).reorder.eoq, null);
});

check('تسعير موسمي: ذروة وركود وأفضل شبكة ومكسب متسق', () => {
  const se = E.sectorTemplates(proj, plan).seasonal;
  assert.strictEqual(se.flat, false);
  assert.strictEqual(se.months.length, 12);
  assert.strictEqual(se.peak.month, 7);
  assert.strictEqual(se.peak.factor, 1.3);
  assert.strictEqual(se.trough.factor, 0.9);
  assert.strictEqual(se.peak.demandUnits, 390);
  const basePeak = se.peakOptions.find(x => x.pricePct === 0);
  assert.strictEqual(se.bestPeak.net, Math.max(...se.peakOptions.map(x => x.net)));
  assert.strictEqual(se.peakGain, r2(se.bestPeak.net - basePeak.net));
  assert.ok(se.bestPeak.net >= basePeak.net);
  assert.strictEqual(se.bestPeak.price, r2(399 * (1 + se.bestPeak.pricePct / 100)));
  console.log('  ذروة شهر ' + se.peak.month + ' أفضل ' + se.bestPeak.pricePct + '% مكسب ' + se.peakGain);
});

check('تسعير موسمي ثابت: حالة صادقة بلا ذروة مختلقة', () => {
  const flatProj = { ...proj, seasonality: 'ثابتة' };
  const se = E.sectorTemplates(flatProj, E.currentPlan(flatProj)).seasonal;
  assert.strictEqual(se.flat, true);
  assert.ok(se.action.includes('موسميتك ثابتة'));
});

check('خصم كمية: تعويض وحد تعادل ودرجة آمنة متسقة', () => {
  const b = E.sectorTemplates(proj, plan).bundle;
  assert.strictEqual(b.tiers.length, 3);
  const t2 = b.tiers[0];
  assert.strictEqual(t2.pricePerUnit, r2(399 * 0.95));
  assert.strictEqual(t2.requiredUnits, Math.ceil(b.baseMonthlyProfit / t2.profitPerUnit));
  assert.strictEqual(t2.requiredUpliftPercent, r2((t2.requiredUnits / 300 - 1) * 100));
  assert.ok(t2.requiredUnits * t2.profitPerUnit >= b.baseMonthlyProfit);
  assert.ok((t2.requiredUnits - 1) * t2.profitPerUnit < b.baseMonthlyProfit);
  assert.strictEqual(b.maxDiscountPercent, r2((1 - b.breakEven / 399) * 100));
  assert.ok(b.bestTier && b.bestTier.requiredUpliftPercent <= 50);
  // خصم فوق حد التعادل يُرفض
  const deep = E.sectorTemplates(proj, plan, { tiers: [{ qty: 2, discountPercent: 40 }] }).bundle;
  assert.ok(deep.tiers[0].profitPerUnit <= 0);
  assert.ok(deep.tiers[0].verdict.includes('مرفوض'));
  assert.strictEqual(deep.bestTier, null);
  console.log('  أفضل درجة ' + b.bestTier.qty + ' بخصم ' + b.bestTier.discountPercent +
    '% تحتاج +' + b.bestTier.requiredUpliftPercent + '% طلب، حد تعادل ' + b.maxDiscountPercent + '%');
});

check('بلا مدخلات صالحة: لا قوالب ولا أرقام مختلقة', () => {
  for (const q of [{}, { sellPrice: 0, monthlyDemand: 300 }, { sellPrice: 399, monthlyDemand: 0 }]) {
    const t = E.sectorTemplates(q, E.currentPlan(q));
    assert.strictEqual(t.valid, false);
    assert.deepStrictEqual(t.templates, []);
  }
});

check('مدخلات شاذة: لا NaN/Infinity', () => {
  const walk = v => { if (typeof v === 'number') assert.ok(Number.isFinite(v));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  for (const q of [
    { sellPrice: 1e9, productCost: 1e8, monthlyDemand: 1e6, capital: -1000, currentStock: -50, leadTimeDays: 9999, elasticity: 5 },
    { ...proj, currentStock: 1e9, leadTimeDays: 0, capacity: 1, returnRatePercent: 95, feePercent: 90 },
    { ...proj, monthlyDemand: 0.001, currentStock: 0, seasonality: 'رمضانية/مواسم', hijriEnabled: true },
  ]) walk(E.sectorTemplates(q, E.currentPlan(q)));
});

check('صغائر جهاز: وحدة لا يتيمة وأرقام موحدة وزر لا يلتف', () => {
  const js = read('public/intelligence.js'), css = read('public/platform.css');
  assert.ok(js.includes('توقع ١٢ شهرًا') && !js.includes('توقع 12 شهرًا'));
  assert.ok(js.includes('class=\\"nowrap\\"') || js.includes('class="nowrap"'));
  assert.ok(css.includes('.nowrap{white-space:nowrap}'));
  assert.ok(css.includes('.intel-actions .btn{white-space:nowrap'));
  assert.ok(css.includes('.tpl-grid') && css.includes('.tpl-months'));
  const { fmt } = require('../public/intelligence.js');
  assert.strictEqual(fmt(0), '٠'); // صفر مشرقي موحد
});

check('واجهة ومذكرة تحملان القوالب وبحث يصلها', () => {
  const js = read('public/intelligence.js'), core = read('public/platform-core.js');
  assert.ok(js.includes('renderTemplates') && js.includes('templates: lastTemplates'));
  assert.ok(core.includes('قوالب قرار') && core.includes('إعادة طلب مخزون') && core.includes('خصم كمية'));
  const { decisionMemo } = require('../public/intelligence.js');
  const memo = decisionMemo({ business: 'مثال', templates: E.sectorTemplates(proj, plan), current: {} });
  assert.ok(memo.includes('قوالب قرار قطاعية'));
  assert.ok(memo.includes('نقطة إعادة الطلب 159 وحدة'));
  assert.ok(memo.includes('حد الخصم قبل التعادل 26.54%'));
  assert.ok(memo.includes('افتراضات «تسعير موسمي»'));
});

console.log('sector-v56: ' + passed + '/' + passed);
