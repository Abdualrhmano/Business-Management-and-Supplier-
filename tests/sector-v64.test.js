// v64: خطة مخزون موسمية باحتمالات + إصلاح عيوب جهاز v63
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
const byId = (c, id) => c.policies.find(x => x.id === id);

check('ختم v71 وكسر كاش وعامل خدمة ولوحة خطة مخزون موسمية', () => {
  const html = read('public/index.html'), sw = read('public/sw.js'), css = read('public/platform.css');
  assert.ok(html.includes('>v71<') && html.includes('إصدار v71') && html.includes('محسّن v71'));
  assert.ok(html.includes('جديد v71') && html.includes('intelSeasonalStock') &&
    html.includes('خطة مخزون موسمية باحتمالات'));
  assert.ok(sw.includes('qarari-shell-v71'));
  for (const a of ['platform.css', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v71'), a);
  assert.ok(css.includes('.intel-seasonal-stock-panel') && css.includes('.seasonal-stock-table'));
});

check('سياسات معلنة وأشهر موسمية بذروة حقيقية من اختيارك', () => {
  const c = E.seasonalInventoryPlan(proj, plan, { startMonth: 4, trials: 1000 });
  assert.strictEqual(c.valid, true);
  assert.strictEqual(c.flat, false);
  assert.strictEqual(c.monthsCount, 6);
  assert.strictEqual(c.policies.length, 3);
  assert.strictEqual(c.peak.month, 7);
  assert.strictEqual(c.peak.factor, 1.3);
  assert.ok(c.peak.expectedDemandUnits > c.trough.expectedDemandUnits);
  for (const id of ['lean', 'balanced', 'safe'])
    assert.ok(byId(c, id).source.includes('ليست توصية مورد'), id);
  assert.strictEqual(c.currentBase.currentStock, 120);
  console.log('  مثال: ذروة شهر ' + c.peak.month + ' طلب ' + c.peak.expectedDemandUnits +
    ' وحدة، الأعلى درجة ' + c.bestByScore.id + ' بمساهمة متوقعة ' +
    c.bestByScore.expectedContribution + ' ج.م ونفاد ' + c.bestByScore.stockoutProbability + '%');
});

check('حساب شهري متسق: مخزون ومبيعات وشراء واحتفاظ', () => {
  const c = E.seasonalInventoryPlan(proj, plan, { startMonth: 4, trials: 500 });
  for (const a of c.policies) {
    assert.strictEqual(a.months.length, 6);
    let qty = 0, buy = 0;
    a.months.forEach((m, i) => {
      if (i > 0) assert.strictEqual(m.openingStock, a.months[i - 1].closingStock);
      assert.ok(m.salesUnits <= m.openingStock + m.orderQty + 0.01);
      assert.ok(Math.abs(m.closingStock - (m.openingStock + m.orderQty - m.salesUnits)) <= 1);
      assert.ok(Math.abs(m.purchaseCash - m.orderQty * 190) < 0.01);
      qty += m.orderQty; buy += m.purchaseCash;
    });
    assert.strictEqual(a.totalOrderQty, qty);
    assert.ok(Math.abs(a.totalPurchaseCash - buy) < 0.02);
    assert.ok(a.totalHoldingCost > 0 && a.peakStockValue > 0);
  }
});

check('آمنة أقل نفادًا وأعلى احتفاظًا من رشيقة، ورشيقة أعلى نفادًا', () => {
  const c = E.seasonalInventoryPlan(proj, plan, { startMonth: 4, trials: 2000 });
  const lean = byId(c, 'lean'), safe = byId(c, 'safe');
  assert.ok(safe.stockoutProbability < lean.stockoutProbability);
  assert.ok(safe.expectedLostUnits < lean.expectedLostUnits);
  assert.ok(safe.expectedHoldingCost > lean.expectedHoldingCost);
  assert.ok(safe.totalPurchaseCash > lean.totalPurchaseCash);
  assert.strictEqual(c.safest.id, 'safe');
});

check('موسمية ثابتة مسطحة صادقة بلا ذروة مختلقة', () => {
  const flatProj = { ...proj, seasonality: 'ثابتة' };
  const c = E.seasonalInventoryPlan(flatProj, E.currentPlan(flatProj),
    { startMonth: 1, trials: 500 });
  assert.strictEqual(c.flat, true);
  assert.ok(c.monthRows.every(m => m.factor === 1));
  assert.ok(c.note.includes('مسطحة'));
  assert.ok(c.assumptions.includes('لا ذروة مختلقة'));
});

check('نقد لازم يلتقط شراء ما قبل البيع وفوق رأس المال يُعلَّم', () => {
  const broke = { ...proj, capital: 0 };
  const c = E.seasonalInventoryPlan(broke, E.currentPlan(broke),
    { startMonth: 4, trials: 1000 });
  for (const a of c.policies) assert.ok(a.cashNeededP90 > 0, a.id);
  assert.ok(byId(c, 'safe').cashNeededP90 > byId(c, 'lean').cashNeededP90);
  assert.ok(c.policies.every(a => a.overCapital === false)); // رأس مال صفر: لا تعليم كاذب
  const small = { ...proj, capital: 10000 };
  const c2 = E.seasonalInventoryPlan(small, E.currentPlan(small),
    { startMonth: 4, trials: 1000 });
  assert.ok(byId(c2, 'safe').overCapital === true);
});

check('ترتيب تنازلي بالدرجة ورتب متسلسلة وأأمن من النفاد', () => {
  const c = E.seasonalInventoryPlan(proj, plan, { startMonth: 4, trials: 1000 });
  assert.deepStrictEqual(c.ranked.map(x => x.rank), [1, 2, 3]);
  for (let i = 1; i < c.ranked.length; i++)
    assert.ok(c.ranked[i - 1].score >= c.ranked[i].score);
  assert.strictEqual(c.bestByScore, c.ranked[0]);
  for (const a of c.policies)
    assert.ok(c.safest.stockoutProbability <= a.stockoutProbability);
  assert.ok(c.criteria.includes('درجة معلنة') && c.limits.includes('لا توصية شراء'));
});

check('نفس البذرة تعيد الاحتمالات حرفيًا', () => {
  const a = E.seasonalInventoryPlan(proj, plan, { startMonth: 4, trials: 1000, seed: 7 });
  const b = E.seasonalInventoryPlan(proj, plan, { startMonth: 4, trials: 1000, seed: 7 });
  assert.deepStrictEqual(
    a.policies.map(x => [x.stockoutProbability, x.surplusProbability, x.cashNeededP90]),
    b.policies.map(x => [x.stockoutProbability, x.surplusProbability, x.cashNeededP90]));
});

check('سياسة المستخدم تحل محل الافتراضية مع بقاء المتوازنة', () => {
  const c = E.seasonalInventoryPlan(proj, plan, { startMonth: 4, trials: 500, policies: [
    { name: 'مكدسة قبل الموسم', coverDays: 90, serviceLevelPercent: 99.5 }] });
  assert.strictEqual(c.custom, true);
  assert.strictEqual(c.policies.length, 2);
  assert.strictEqual(c.policies[0].id, 'balanced');
  assert.strictEqual(c.policies[1].name, 'مكدسة قبل الموسم');
  assert.ok(c.policies[1].surplusProbability >= 50);
  assert.ok(c.policies[1].source.includes('أدخلتها أنت'));
});

check('بلا مدخلات صالحة: لا سياسات مختلقة', () => {
  for (const q of [{}, { sellPrice: 0, monthlyDemand: 300 }, { sellPrice: 399, monthlyDemand: 0 }]) {
    const c = E.seasonalInventoryPlan(q, E.currentPlan(q), { trials: 100 });
    assert.strictEqual(c.valid, false);
    assert.deepStrictEqual(c.policies, []);
  }
});

check('مدخلات شاذة: لا NaN/Infinity', () => {
  const walk = v => { if (typeof v === 'number') assert.ok(Number.isFinite(v));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(E.seasonalInventoryPlan(
    { sellPrice: 1e6, productCost: 1e5, monthlyDemand: 1e4, capacity: 1, capital: -1000,
      currentStock: 1e9, leadTimeDays: 9999, holdingRatePercent: 999, orderCost: 1e15,
      seasonality: 'صيفية' },
    null, { trials: 100, months: 99, startMonth: 99, demandCv: 99, policies: [
      { coverDays: 9999, serviceLevelPercent: 999 }] }));
  walk(E.seasonalInventoryPlan({ ...proj, returnRatePercent: 95, capacity: 10 },
    plan, { startMonth: 12, trials: 100 }));
});

check('عيوب جهاز v63: ٪ عربية وأرقام مشرقية وشريط لاصق وعنوان عمود', () => {
  const js = read('public/intelligence.js'), css = read('public/platform.css');
  // علامة ٪ العربية في مساعدات النسب وتوحيد النص
  assert.ok(js.includes("+ '٪</span>'"));
  assert.ok(js.includes("replace(/%/g, '٪')"));
  assert.ok(!js.includes("esc(String(n) === '0' ? '٠' : toArDigits(String(n))) + '%</span>'"));
  // صفر مشرقي موحد لا لاتيني في الخلايا
  assert.ok(js.includes("Math.round(Number(n)) === 0 ? '٠'"));
  assert.ok(!js.includes("run === '0' ? '0'"));
  // أفق caption بأرقام مشرقية لا خام لاتيني
  assert.ok(js.includes('toArDigits(c.horizonDays)'));
  assert.ok(!js.includes("c.horizonDays + ' يومًا: صافي أثناء"));
  // تسميات نماذج بعلامة ٪
  assert.ok(js.includes('<span class="cmp-label">تغير السعر ٪</span>'));
  assert.ok(js.includes('<span class="cmp-label">العمولة ٪</span>'));
  // شريط لاصق لا يقص مقدمة لوحة + عناوين أعمدة لا تنكسر
  assert.ok(css.includes('.result-panel{scroll-margin-top:176px}'));
  assert.ok(css.includes('html{scroll-padding-top:176px}'));
  assert.ok(css.includes('.cmp-table th{white-space:nowrap}'));
});

check('واجهة ومذكرة وبحث ووثيقة يحملون خطة المخزون الموسمية', () => {
  const js = read('public/intelligence.js'), core = read('public/platform-core.js');
  assert.ok(js.includes('renderSeasonalStock') && js.includes('seasonalStock: lastSeasonalStock'));
  assert.ok(js.includes('intelSeasonalStock') && js.includes('platform-seasonal-stock-v1'));
  assert.ok(core.includes('خطة مخزون') && core.includes('شراء قبل الذروة'));
  assert.ok(require('../public/platform-core.js').searchPlatform('خطة مخزون موسمية').length >= 1);
  const { decisionMemo } = require('../public/intelligence.js');
  const c = E.seasonalInventoryPlan(proj, plan, { startMonth: 4, trials: 500 });
  const memo = decisionMemo({ business: 'مثال', seasonalStock: c, current: {} });
  assert.ok(memo.includes('خطة مخزون موسمية باحتمالات'));
  assert.ok(memo.includes('احتمال نفاد') && memo.includes('نقد لازم عند 90%'));
  assert.ok(memo.includes('خطة أشهر الأعلى درجة'));
  const docs = read('docs/sector-plan-v52-ar.md');
  assert.ok(docs.includes('v64 — خطة مخزون موسمية باحتمالات (منفذ)'));
});

console.log('sector-v64: ' + passed + '/' + passed);
