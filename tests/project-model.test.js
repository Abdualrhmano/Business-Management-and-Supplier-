// نموذج المشروع الكامل: قيود/أهداف/صدمات/خط مترابط/شرح/قيمة معلومات
const assert = require('assert');
const fs = require('fs');
const Sim = require('../public/sim-engine.js');
const proj = { capital:100000, marketingBudget:5000, sellPrice:399, productCost:180, packaging:15, shipping:40,
  adPerSale:25, feePercent:2.5, feeFixed:5, returnRatePercent:10, monthlyDemand:300, currentStock:300,
  capacity:500, leadTimeDays:7, orderCost:200, fixedMonthly:3000, channels:'واتساب ومتجر' };

// تطبيع نموذج: أوزان وقيود وصدمات ومصدر/ثقة
const m = Sim.normalizeProjectModel(proj, { objective:{profit:80,risk:10,growth:5,liquidity:5},
  constraints:{cashFloor:5000,minMarginPercent:15}, shocks:{fx:{enabled:false}},
  inputsMeta:{sellPrice:{source:'فاتورة فعلية',confidence:'عالية'}} });
assert.strictEqual(m.constraints.cashFloor, 5000);
assert.strictEqual(m.shocks.fx.enabled, false);
assert.ok(Math.abs(m.objective.normalized.profit - 0.8) < 0.001);
assert.strictEqual(m.inputsMeta.sellPrice.confidence, 'عالية');
assert.ok(Sim.SHOCK_CATALOG.length >= 12, 'shock catalog incl fx/season/competitor/outage/ship');
for (const id of ['fx','season','competitor','outage','shipDelay']) assert.ok(m.shocks[id], id);

// صدمات إضافية تعمل وتُطفأ: إطفاء الكل يقلل التذبذب
const allOff = { shocks:Object.fromEntries(Sim.SHOCK_CATALOG.map(s=>[s.id,{enabled:false}])) };
const on = Sim.runSimulation(proj, Sim.currentPlan(proj), { trials:20000, seed:42 });
const off = Sim.runSimulation(proj, Sim.currentPlan(proj), { trials:20000, seed:42, model:allOff });
assert.ok(on.netSd > off.netSd, 'extra shocks add variance ' + on.netSd + '>' + off.netSd);
assert.strictEqual(on.monthly.length, 12, 'monthly analysis');
assert.ok(on.monthly.every(x => x.avgNet != null && x.belowCashFloorRate != null), 'monthly fields');
// حد نقد صلب يرفع احتمال تحت الحد
const floor = Sim.runSimulation(proj, Sim.currentPlan(proj), { trials:20000, seed:42, model:{constraints:{cashFloor:200000}} });
assert.ok(floor.cashNegativeProbability > on.cashNegativeProbability, 'cash floor binds');

// خط مترابط: استقرار، تعارض معلن، حل بهامش
const pipe = Sim.pipeline(proj);
assert.strictEqual(pipe.converged, true); assert.strictEqual(pipe.monthly.length, 12);
const conflict = Sim.pipeline(proj, Sim.currentPlan(proj), { constraints:{cashFloor:999999} });
assert.strictEqual(conflict.converged, false); assert.ok(conflict.fundingGap > 0 && conflict.conflicts.length, 'funding gap declared');
const tightMargin = Sim.pipeline(proj, Sim.currentPlan(proj), { constraints:{minMarginPercent:30} });
assert.ok(tightMargin.derived.margin >= 29.9 || !tightMargin.converged, 'price raised for margin or conflict declared: ' + tightMargin.derived.margin);

// شرح قرار
const ex = Sim.explainDecision(proj, { plan:Sim.currentPlan(proj) }, m);
assert.ok(ex.why.includes('هامش') && ex.shadowPrices.length >= 2 && ex.flip.length >= 2 && ex.audit.length >= 4, 'explain complete');

// قيمة معلومات مرتبة
const voi = Sim.valueOfInformation(proj, null, null, { trials:4000, seed:42 });
assert.ok(voi.ranked.length >= 6 && voi.ranked[0].value >= voi.ranked[voi.ranked.length-1].value, 'voi ranked');

// بحث بأوزان/قيود النموذج + مقارنة وتنفيذ
const search = Sim.runSearch(proj, { screenPlans:60, screenTrials:200, evolvePlans:20, finalists:3, finalTrials:4000, seed:42, model:m });
assert.ok(search.best && search.current, 'search with model');
assert.ok(search.objective.includes('بأوزانك'), 'objective weights declared');
const cmp = Sim.comparePlansDetailed(search, m);
assert.ok(cmp.best && cmp.execution.length === 4 && cmp.execution[0].horizon === '7 أيام', 'compare + execution 7/30/60/90');

// واجهة
const html = fs.readFileSync('public/index.html','utf8'), js = fs.readFileSync('public/platform.js','utf8');
for (const marker of ['#/project-model','data-view="project-model"','projectModelForm','pmPipelineBtn','pmVoiBtn','platform.css?v=polish1'])
  assert.ok(html.includes(marker), 'html ' + marker);
for (const marker of ['TawwarProjectModel','platform-project-model','explainDecision','comparePlansDetailed','valueOfInformation'])
  assert.ok(js.includes(marker), 'js ' + marker);
assert.ok(fs.readFileSync('public/sw.js','utf8').includes('tawwar-shell-v13'), 'sw v9');
console.log('project-model: all passed');
