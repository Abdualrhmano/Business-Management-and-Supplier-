// v57: سلاسل قرار مركبة + عيوب جهاز v56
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

check('ختم v79 وكسر كاش وعامل خدمة ولوحة سلسلة', () => {
  const html = read('public/index.html'), sw = read('public/sw.js'), css = read('public/platform.css');
  assert.ok(html.includes('>v79<') && html.includes('إصدار v79') && html.includes('محسّن v79'));
  assert.ok(html.includes('جديد v79') && html.includes('intelChain') && html.includes('سلاسل قرار مركبة'));
  assert.ok(sw.includes('qarari-shell-v79'));
  for (const a of ['platform.css', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v79'), a);
  assert.ok(css.includes('.chain-list') && css.includes('.chain-step') && css.includes('.onepager-sections'));
});

check('سلسلة: ست خطوات مرتبة واعتمادها على خطوات سابقة فقط وبموافقة', () => {
  const c = E.decisionChain(proj, plan, { summary: { cashNegativeProbability: 46.06 } });
  assert.strictEqual(c.valid, true);
  assert.deepStrictEqual(c.steps.map(x => x.id),
    ['reorder', 'cash', 'seasonal', 'bundle', 'stress', 'review']);
  c.steps.forEach((x, i) => {
    assert.strictEqual(x.order, i + 1);
    assert.strictEqual(x.requiresApproval, true);
    x.dependsOn.forEach(dep =>
      assert.ok(c.steps.slice(0, i).some(y => y.id === dep), dep + ' قبل ' + x.id));
    assert.ok(x.trigger.label && x.action && x.expectedEffect.label);
    assert.ok(x.monitor.indicator && x.monitor.cadence && x.deviationAction);
    assert.ok(Number.isFinite(x.monitor.thresholdValue));
  });
  assert.ok(c.limits.includes('لا تنفيذ تلقائي'));
  console.log('  أساس ' + c.baseNet + ' صعب ' + c.bearNet + ' نقد لازم ' + c.totalCashNeeded);
});

check('سلسلة: أرقامها من المحركات القائمة حرفيًا', () => {
  const c = E.decisionChain(proj, plan, { summary: { cashNegativeProbability: 46.06 } });
  const tpl = E.sectorTemplates(proj, plan);
  const stress = E.stressScenarios(proj, plan);
  const pa = E.planVsActual(proj, plan, []);
  assert.strictEqual(c.baseNet, E.expectedMonthlyNet(proj, plan));
  assert.strictEqual(c.bearNet, stress.scenarios.find(x => x.id === 'bear').net);
  assert.strictEqual(c.orderValue, tpl.reorder.orderValue);
  assert.strictEqual(c.reserveRecommended, pa.pinch.reserveRecommended);
  assert.strictEqual(c.totalCashNeeded,
    Math.round((tpl.reorder.orderValue + pa.pinch.reserveRecommended) * 100) / 100);
  assert.strictEqual(c.steps[0].trigger.value, tpl.reorder.reorderPoint);
  assert.strictEqual(c.steps[3].expectedEffect.value, tpl.bundle.bestTier.requiredUnits);
  assert.strictEqual(c.steps[3].monitor.thresholdValue,
    Math.round(tpl.bundle.bestTier.requiredUnits / 4.33 * 100) / 100);
  assert.strictEqual(c.profitableShare, E.decisionGrid(proj, plan).profitableShare);
  assert.ok(c.steps[1].action.includes('46.06%'));
});

check('سلسلة: اطلب الآن تحت النقطة واحتياطي عند الضيق', () => {
  const low = { ...proj, currentStock: 10 };
  const c1 = E.decisionChain(low, E.currentPlan(low));
  assert.ok(c1.steps[0].trigger.label.includes('الآن'));
  const tight = { ...proj, capital: 1000, fixedMonthly: 60000 };
  const c2 = E.decisionChain(tight, E.currentPlan(tight));
  assert.ok(c2.reserveRecommended > 0);
  assert.ok(c2.steps[1].action.includes('احتياطيًا'));
  assert.strictEqual(c2.totalCashNeeded,
    Math.round((c2.orderValue + c2.reserveRecommended) * 100) / 100);
});

check('سلسلة: موسمية ثابتة وخصم غير آمن حالتان صادقتان', () => {
  const flat = { ...proj, seasonality: 'ثابتة' };
  const c = E.decisionChain(flat, E.currentPlan(flat));
  assert.strictEqual(c.steps[2].expectedEffect.value, null);
  assert.ok(c.steps[2].action.includes('ثابتة'));
  const thin = { ...proj, productCost: 330, packaging: 10, shipping: 40, adPerSale: 25 };
  const c2 = E.decisionChain(thin, E.currentPlan(thin));
  if (!E.sectorTemplates(thin, E.currentPlan(thin)).bundle.bestTier) {
    assert.strictEqual(c2.steps[3].expectedEffect.value, null);
    assert.ok(c2.steps[3].title.includes('لا خصم'));
  }
});

check('سلسلة: فعلي مسجل يدخل خطوة المراجعة وبلا فعلي صادق', () => {
  const none = E.decisionChain(proj, plan);
  assert.strictEqual(none.hasActual, false);
  assert.ok(none.steps[5].action.includes('لا أسابيع فعلية'));
  const some = E.decisionChain(proj, plan, { weeklyEntries: [
    { week: 'أسبوع 1', orders: 70, sales: 27000, cash: 50000, spend: 1000 },
    { week: 'أسبوع 2', orders: 65, sales: 25000, cash: 51000, spend: 1000 }] });
  assert.strictEqual(some.hasActual, true);
  assert.ok(some.steps[5].action.includes('2 أسابيع'));
  assert.strictEqual(some.attainmentPercent,
    E.planVsActual(proj, plan, [
      { week: 'أسبوع 1', orders: 70, sales: 27000, cash: 50000, spend: 1000 },
      { week: 'أسبوع 2', orders: 65, sales: 25000, cash: 51000, spend: 1000 }])
      .summary.salesAttainmentPercent);
});

check('بلا مدخلات صالحة: لا سلسلة ولا خطوات مختلقة', () => {
  for (const q of [{}, { sellPrice: 0, monthlyDemand: 300 }, { sellPrice: 399, monthlyDemand: 0 }]) {
    const c = E.decisionChain(q, E.currentPlan(q));
    assert.strictEqual(c.valid, false);
    assert.deepStrictEqual(c.steps, []);
  }
});

check('مدخلات شاذة: لا NaN/Infinity', () => {
  const walk = v => { if (typeof v === 'number') assert.ok(Number.isFinite(v));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  for (const q of [
    { sellPrice: 1e9, productCost: 1e8, monthlyDemand: 1e6, capital: -1000, currentStock: -50 },
    { ...proj, monthlyDemand: 0.001, capital: 0, returnRatePercent: 95, feePercent: 90 },
  ]) walk(E.decisionChain(q, E.currentPlan(q)));
});

check('عيوب جهاز v56: جداول عمودين وقيمة عند الحافة ودقة نسب ولا تكرار عنوان واسم موضّح', () => {
  const js = read('public/intelligence.js'), css = read('public/platform.css');
  assert.ok(css.includes('.onepager-sections{display:grid;grid-template-columns:repeat(2'));
  assert.ok(css.includes('.onepager-table td{text-align:left}'));
  assert.ok(js.includes('onepager-sections') && js.includes('pct2(r.value)'));
  assert.ok(js.includes("r.unit === '%'"));
  assert.ok(js.includes('onepager-print-title') && css.includes('.onepager-print-title{display:none}'));
  assert.ok(!js.includes('<h4>عرض ممول — صفحة واحدة</h4>'));
  assert.ok(js.includes('اسم المشروع كما أدخلته'));
  assert.ok(js.includes('arRichText(r.label)'));
  const op = E.funderOnePager(proj, plan, { trials: 1000 });
  const labels = op.sections.flatMap(s => s.rows.map(r => r.label)).join(' ');
  assert.ok(labels.includes('٥%') && !labels.includes('5%') && !labels.includes('P5'));
});

check('واجهة ومذكرة وبحث يحملون السلسلة', () => {
  const js = read('public/intelligence.js'), core = read('public/platform-core.js');
  assert.ok(js.includes('renderChain') && js.includes('chain: lastChain'));
  assert.ok(core.includes('سلاسل قرار') && core.includes('مراقبة انحراف'));
  const { decisionMemo } = require('../public/intelligence.js');
  const c = E.decisionChain(proj, plan, { summary: { cashNegativeProbability: 46.06 } });
  const memo = decisionMemo({ business: 'مثال', chain: c, current: {} });
  assert.ok(memo.includes('سلاسل قرار مركبة'));
  assert.ok(memo.includes('شرط البدء') && memo.includes('عند تجاوز العتبة'));
  assert.ok(memo.includes('لا تنفيذ تلقائي'));
  const docs = read('docs/sector-plan-v52-ar.md');
  assert.ok(docs.includes('v57 — سلاسل قرار مركبة (منفذ)'));
});

console.log('sector-v57: ' + passed + '/' + passed);
