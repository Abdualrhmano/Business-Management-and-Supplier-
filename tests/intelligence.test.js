// v27 ذكاء القرار: شرح احتمالات وثقة، حساسية ماذا-لو، خطة عمل، سيناريوهات، تنبيهات، مذكرة + ربط الواجهة
const assert = require('assert');
const fs = require('fs');
const I = require('../public/intelligence.js');
const Sim = require('../public/sim-engine.js');

const proj = { capital: 100000, marketingBudget: 5000, sellPrice: 399, productCost: 180, packaging: 15, shipping: 40,
  adPerSale: 25, feePercent: 2.5, feeFixed: 5, returnRatePercent: 10, monthlyDemand: 300, currentStock: 300,
  capacity: 500, leadTimeDays: 7, orderCost: 200, fixedMonthly: 3000 };
const plan = Sim.currentPlan(proj);
const adv = Sim.advancedProbability(proj, plan, null, { trials: 50000, weeklyEntries: [] });

// شرح من محرك حقيقي + تطبيع احتمالات 0-100 و0-1
const exp = I.explainProbability(adv.summary, { trials: 50000, weeklyObservations: 0, knownFields: 10, totalFields: 12 });
assert.ok(exp.lines.length >= 4 && exp.verdict.includes('الحكم'), 'arabic explanation');
assert.ok(exp.lines.join(' ').includes('أسوأ 5%'), 'tail explained');
assert.ok(exp.confidence.score > 30 && exp.confidence.reasons.length >= 3, 'confidence with reasons');
const expPct = I.explainProbability({ netP5: -100, netP50: 500, netP95: 2000, netCvar5: -400, lossProbability: 45, cashNegativeProbability: 30 }, {});
assert.ok(expPct.verdict.includes('خطرة'), 'percent-form probabilities normalized');
assert.strictEqual(I.explainProbability(null), null, 'no summary no fake explanation');
const confHigh = I.confidenceGrade({}, { trials: 500000, weeklyObservations: 12, knownFields: 12, totalFields: 12 });
assert.ok(confHigh.score >= 75 && confHigh.grade === 'عالية', 'full data high confidence');
const confLow = I.confidenceGrade({}, { trials: 1000, weeklyObservations: 0, knownFields: 2, totalFields: 12 });
assert.ok(confLow.score < confHigh.score, 'sparse data lower confidence');

// حساسية تورنادو مرتبة وبمشاركة
const base = Sim.expectedMonthlyNet(proj, plan);
const tor = I.tornadoSensitivity(base, [
  { id: 'price', label: 'السعر', lowNet: Sim.expectedMonthlyNet(proj, { ...plan, priceFactor: 0.9 }), highNet: Sim.expectedMonthlyNet(proj, { ...plan, priceFactor: 1.1 }) },
  { id: 'marketing', label: 'صرف التسويق', lowNet: Sim.expectedMonthlyNet(proj, { ...plan, marketingMult: 0.9 }), highNet: Sim.expectedMonthlyNet(proj, { ...plan, marketingMult: 1.1 }) },
]);
assert.strictEqual(tor.rows[0].id, 'price', 'price is top driver for fixture');
assert.ok(Math.abs(tor.rows.reduce((a, r) => a + r.share, 0) - 1) < 0.02, 'shares sum to 1');
assert.ok(tor.note.includes('السعر'), 'tornado note names driver');

// خطة عمل مولّدة من المخاطرة
const risky = I.actionPlan({ current: { price: 399, marketing: 5000 },
  summary: { netCvar5: -3000, lossProbability: 0.4, cashNegativeProbability: 0.3 } });
assert.ok(risky.tasks.some(t => t.title.includes('احتياطي نقدي')), 'cash reserve task from risk');
assert.ok(risky.tasks.some(t => t.horizon === '٩٠ يومًا'), '90-day review task');
assert.ok(risky.tasks.every(t => t.why && t.metric), 'every task has why+metric');

// مقارنة سيناريوهات محفوظة
const cmp = I.compareScenarios([
  { name: 'آمن', summary: { netP50: 8000, netP5: 2000, netCvar5: 1000, lossProbability: 0.05, cashNegativeProbability: 0.01 } },
  { name: 'مخاطر', summary: { netP50: 9000, netP5: -6000, netCvar5: -9000, lossProbability: 0.4, cashNegativeProbability: 0.3 } },
]);
assert.strictEqual(cmp.winner.name, 'آمن', 'balanced winner beats raw median');
assert.ok(I.compareScenarios([]).note.includes('سيناريوهين'), 'empty comparison honest');

// تنبيهات مخاطرة من سجل فعلي
const alerts = I.riskAlerts([
  { sales: 10000, orders: 50, cash: 8000, spend: 2000, returns: 2 },
  { sales: 6000, orders: 30, cash: 4000, spend: 2000, returns: 8 },
], { maxCac: 50 });
assert.ok(alerts.alerts.length >= 3, 'multiple real alerts: ' + alerts.alerts.map(a => a.title));
assert.ok(I.riskAlerts([{ sales: 100, orders: 5 }]).note.includes('أسبوعين'), 'insufficient data honest');
const calm = I.riskAlerts([
  { sales: 10000, orders: 50, cash: 8000, spend: 1000, returns: 1 },
  { sales: 10500, orders: 52, cash: 8500, spend: 1000, returns: 1 },
], { maxCac: 50 });
assert.strictEqual(calm.alerts.length, 0, 'calm weeks no false alerts');

// مذكرة قرار قابلة للتصدير
const memo = I.decisionMemo({ business: 'مخبز الحي', summary: adv.summary,
  meta: { trials: 50000, weeklyObservations: 0, knownFields: 10, totalFields: 12 }, tornado: tor,
  current: { price: 399, marketing: 5000 }, alerts: alerts.alerts });
for (const m of ['# مذكرة قرار — مخبز الحي', '## القرار', '## ماذا تقول الاحتمالات؟', '## خطة العمل', '## حدود هذه المذكرة', 'لا وعد نتيجة'])
  assert.ok(memo.includes(m), 'memo section: ' + m);

// ربط الواجهة والإصدار
const html = fs.readFileSync('public/index.html', 'utf8');
for (const m of ['data-view="intelligence"', 'id="intelRunBtn"', 'id="intelSaveScenBtn"', 'id="intelMemoBtn"',
  'id="intelExplain"', 'id="intelTornado"', 'id="intelPlan"', 'id="intelAlerts"', 'id="intelScenarios"',
  'href="#/intelligence"', 'intelligence.js?v=v39', '>v39<', 'إصدار v39', 'platform.css?v=v39'])
  assert.ok(html.includes(m), 'html marker: ' + m);
assert.ok(fs.readFileSync('public/platform.js', 'utf8').includes("intelligence: 'ذكاء القرار'"), 'route title');
assert.ok(fs.readFileSync('public/sw.js', 'utf8').includes('tawwar-shell-v39'), 'sw v27');
assert.ok(fs.readFileSync('public/sw.js', 'utf8').includes('intelligence.js?v=v39'), 'sw shell intelligence');
const css = fs.readFileSync('public/platform.css', 'utf8');
for (const m of ['.empty-state', '.intel-loading', '.intel-error', '.tornado-row', '@media print', 'max-width:560px'])
  assert.ok(css.includes(m), 'css marker: ' + m);
console.log('intelligence v27 ok');
