// v56: قطاع خريطة القرار وسيناريوهات الضغط — فرضيات مختبرة آليًا
const assert = require('assert');
const fs = require('fs');
const read = p => fs.readFileSync(p, 'utf8');
const E = require('../public/sim-engine.js');
const proj = { sellPrice: 399, productCost: 180, packaging: 10, shipping: 40, feeFixed: 0,
  adPerSale: 25, feePercent: 3, returnRatePercent: 10, monthlyDemand: 300, capacity: 600,
  marketingBudget: 6000, fixedMonthly: 8000, capital: 60000, currentStock: 200,
  leadTimeDays: 14, elasticity: -1.2, holdingRatePercent: 25 };
const plan = E.currentPlan(proj);
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('ختم v59 وكسر كاش وعامل خدمة', () => {
  const html = read('public/index.html'), sw = read('public/sw.js');
  assert.ok(html.includes('>v59<') && html.includes('إصدار v59') && html.includes('محسّن v59'));
  assert.ok(html.includes('جديد v59') && html.includes('intelDecisionGrid'));
  assert.ok(sw.includes('qarari-shell-v59'));
  for (const a of ['platform.css', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v59'), a);
});

check('وثيقة بحث وقطاعات بمصادر', () => {
  const doc = read('docs/sector-plan-v52-ar.md');
  for (const u of ['makkook.ai/dios', 'liveplan.com', 'airelabs.com', 'solidecision.com'])
    assert.ok(doc.includes(u), u);
  assert.ok(doc.includes('خطة القطاعات') && doc.includes('شلال مساهمات'));
});

check('مركز الخريطة هو الأساس وكل خلية منتهية', () => {
  const g = E.decisionGrid(proj, plan);
  const center = g.rows.find(r => r.demandPct === 0).cells.find(c => c.pricePct === 0);
  assert.strictEqual(center.net, g.baseNet);
  assert.strictEqual(center.net, E.expectedMonthlyNet(proj, plan));
  assert.strictEqual(g.rows.length, 5);
  g.rows.forEach(r => { assert.strictEqual(r.cells.length, 5);
    r.cells.forEach(c => assert.ok(Number.isFinite(c.net) && c.profitable === (c.net >= 0))); });
});

check('رتابة: سعر أعلى أو طلب أعلى لا ينقص الصافي في المثال', () => {
  const g = E.decisionGrid(proj, plan);
  g.rows.forEach(r => { for (let i = 1; i < 5; i++) assert.ok(r.cells[i].net >= r.cells[i - 1].net, 'سعر'); });
  for (let col = 0; col < 5; col++)
    for (let row = 1; row < 5; row++)
      assert.ok(g.rows[row].cells[col].net >= g.rows[row - 1].cells[col].net, 'طلب');
});

check('أفضل/أسوأ/حصة رابحة/تفاعل متسقة', () => {
  const g = E.decisionGrid(proj, plan);
  const flat = g.rows.flatMap(r => r.cells);
  assert.strictEqual(g.best.net, Math.max(...flat.map(c => c.net)));
  assert.strictEqual(g.worst.net, Math.min(...flat.map(c => c.net)));
  assert.ok(g.profitableShare >= 0 && g.profitableShare <= 100);
  assert.strictEqual(g.profitableShare, Math.round(flat.filter(c => c.net >= 0).length / 25 * 10000) / 100);
  const at = (d, p) => g.rows.find(r => r.demandPct === d).cells.find(c => c.pricePct === p).net;
  assert.strictEqual(g.interaction, Math.round((at(10, 10) - at(0, 10) - at(10, 0) + g.baseNet) * 100) / 100);
  console.log('  أساس ' + g.baseNet + ' أفضل ' + g.best.net + ' أسوأ ' + g.worst.net +
    ' رابحة ' + g.profitableShare + '% تفاعل ' + g.interaction);
});

check('سيناريوهات ضغط: صعب < أساس < جيد وفروق صحيحة', () => {
  const s = E.stressScenarios(proj, plan);
  const [bear, base, bull] = s.scenarios;
  assert.ok(bear.net < base.net && base.net < bull.net, JSON.stringify(s.scenarios));
  assert.strictEqual(base.net, s.baseNet);
  s.scenarios.forEach(x => assert.strictEqual(x.delta, Math.round((x.net - s.baseNet) * 100) / 100));
  console.log('  صعب ' + bear.net + ' أساس ' + base.net + ' جيد ' + bull.net);
});

check('مدخلات شاذة بلا NaN/Infinity', () => {
  for (const q of [{}, { sellPrice: 0, monthlyDemand: -5 }, { sellPrice: 1e9, productCost: 1e9, monthlyDemand: 1e6, returnRatePercent: 150 }]) {
    const g = E.decisionGrid(q, E.currentPlan(q));
    g.rows.forEach(r => r.cells.forEach(c => assert.ok(Number.isFinite(c.net))));
    E.stressScenarios(q, E.currentPlan(q)).scenarios.forEach(x => assert.ok(Number.isFinite(x.net)));
  }
});

check('واجهة ومذكرة تحملان القطاع', () => {
  const js = read('public/intelligence.js'), css = read('public/platform.css');
  assert.ok(js.includes('renderDecisionGrid') && js.includes('intel-heatmap') && js.includes('سيناريوهات ضغط مركبة'));
  assert.ok(css.includes('.intel-heatmap') && css.includes('.intel-stress'));
  const { decisionMemo } = require('../public/intelligence.js');
  const memo = decisionMemo({ business: 'مثال', grid: E.decisionGrid(proj, plan),
    stress: E.stressScenarios(proj, plan), current: {} });
  assert.ok(memo.includes('خريطة قرار سعر × طلب') && memo.includes('سيناريوهات ضغط'));
});

console.log('sector-v56: ' + passed + '/' + passed);
