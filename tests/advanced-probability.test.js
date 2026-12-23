// احتمالات متقدمة: عيّنات QMC وتقارب وذيول ومعايرة بايزية وندم وباريتو وخيارات وأنماط وSobol
const assert = require('assert');
const fs = require('fs');
const Sim = require('../public/sim-engine.js');
const proj = { capital:100000, marketingBudget:5000, sellPrice:399, productCost:180, packaging:15, shipping:40,
  adPerSale:25, feePercent:2.5, feeFixed:5, returnRatePercent:10, monthlyDemand:300, currentStock:300,
  capacity:500, leadTimeDays:7, orderCost:200, fixedMonthly:3000, channels:'واتساب ومتجر' };
const plan = Sim.currentPlan(proj);

// 1+2) عيّنات شبه عشوائية: انتظام فعلي وتقارب معلن ونتائج قريبة إحصائيًا من العشوائي
for (const kind of ['halton', 'sobol']) {
  const sampler = Sim.createUniformSampler(kind, 42, 157);
  const u = new Float64Array(157), sums = new Float64Array(157), N = 16384;
  for (let i = 0; i < N; i++) { sampler.next(u); for (let j = 0; j < 157; j++) sums[j] += u[j]; }
  const maxDev = Math.max(...[...sums].map(x => Math.abs(x / N - 0.5)));
  assert.ok(maxDev < 0.01, kind + ' uniform means maxDev=' + maxDev);
}
const rnd = Sim.runSimulation(proj, plan, { trials: 200000, seed: 42, sampler: 'random' });
for (const kind of ['halton', 'sobol']) {
  const r = Sim.runSimulation(proj, plan, { trials: 200000, seed: 42, sampler: kind });
  assert.strictEqual(r.sampler, kind);
  assert.ok(Math.abs(r.netMean - rnd.netMean) < 250, kind + ' mean close to random: ' + r.netMean + ' vs ' + rnd.netMean);
  assert.ok(r.convergence && r.convergence.seMean > 0 && r.convergence.meanCi95.length === 2, kind + ' convergence diagnostics');
  assert.ok(r.convergence.medianHalfDiff != null && r.convergence.stabilityThreshold > 0, kind + ' half stability');
  assert.strictEqual(typeof r.convergence.converged, 'boolean');
}
assert.ok(rnd.convergence.converged, 'random 200k converged: ' + JSON.stringify(rnd.convergence));
const tiny = Sim.runSimulation(proj, plan, { trials: 200, seed: 42 });
assert.strictEqual(tiny.convergence.converged, false, 'tiny sample not claimed converged');

// نموذج متقدم قابل للضبط/الإيقاف
const m = Sim.normalizeProjectModel(proj, { advanced: { sampler: 'sobol',
  tail: { enabled: true, strength: 0.8, threshold: 1.2 },
  calibration: { enabled: true, priorStrengthWeeks: 2 },
  realOptions: { waitMonths: 2, expandThreshold: 8000, expandCost: 15000, expandGainPercent: 25, stopThreshold: -1000 } } });
assert.strictEqual(m.advanced.sampler, 'sobol');
assert.strictEqual(m.advanced.tail.strength, 0.8);
assert.strictEqual(m.advanced.realOptions.expandThreshold, 8000);

// 3) ذيول مترابطة تسوّئ الذيل مقابل العادي بنفس البذرة
const tail = Sim.tailCopulaComparison(proj, plan, null, { trials: 100000, seed: 42 });
assert.ok(tail.delta.netP5 < 0 && tail.delta.netCvar5 < 0, 'tail worsens P5/CVaR ' + JSON.stringify(tail.delta));
assert.ok(tail.method.includes('ليس t-copula كاملة'), 'tail honesty label');

// 4) معايرة بايزية من الفعلي فقط + بلا بيانات تبقى موسومة
const weekly = [
  { orders: 80, productCost: 190, returns: 8 }, { orders: 90, productCost: 200, returns: 9 },
  { orders: 70, productCost: 185, returns: 7 }, { orders: 85, productCost: 195, returns: 10 },
];
const cal = Sim.calibrateFromWeekly(proj, weekly, null);
assert.ok(cal.applied && cal.observations.demand === 4 && cal.observations.cost === 4 && cal.observations.returns === 4);
assert.ok(cal.demand.postMean > cal.demand.priorMean, 'demand posterior moves to actual');
assert.ok(cal.cost.postMean > cal.cost.priorMean && cal.cost.postMean < cal.cost.observedMean, 'cost shrunk toward prior');
const calSim = Sim.runSimulation(proj, plan, { trials: 20000, seed: 42, weeklyEntries: weekly });
assert.ok(calSim.calibration && calSim.calibration.applied, 'calibration inside simulation');
const noCal = Sim.calibrateFromWeekly(proj, [], null);
assert.strictEqual(noCal.applied, false);
assert.ok(noCal.note.includes('لا مشاهدات'), 'no-data labeled');
const calOff = Sim.runSimulation(proj, plan, { trials: 4000, seed: 42, weeklyEntries: weekly,
  model: { advanced: { calibration: { enabled: false } } } });
assert.strictEqual(calOff.calibration, null, 'calibration can be switched off');

// 5) ندم أعظمي + باريتو ثلاثي (سيولة)
const search = Sim.runSearch(proj, { screenPlans: 80, screenTrials: 200, evolvePlans: 20, finalists: 4, finalTrials: 6000, seed: 42 });
assert.ok(search.robust && search.robust.chosen && search.robust.chosen.maxRegret >= 0, 'minimax regret chosen');
assert.ok(search.robust.ranked[0].maxRegret <= search.robust.ranked[search.robust.ranked.length - 1].maxRegret, 'regret ranked');
assert.strictEqual(search.robust.scenarios.length, 9);
assert.ok(search.pareto.length >= 1 && search.paretoIndices.length === search.pareto.length, 'pareto indices for UI choice');
const fake = [
  { plan: { label: 'a' }, summary: { netP50: 100, cashNegativeProbability: 10, monthlyCashNegativeRate: 5, cashP10: 5000 } },
  { plan: { label: 'b' }, summary: { netP50: 90, cashNegativeProbability: 20, monthlyCashNegativeRate: 8, cashP10: 1000 } },
  { plan: { label: 'c' }, summary: { netP50: 90, cashNegativeProbability: 20, monthlyCashNegativeRate: 8, cashP10: 9000 } },
];
assert.deepStrictEqual(Sim.paretoFront(fake).map(e => e.plan.label).sort(), ['a', 'c'], 'liquidity dimension keeps c, drops dominated b');

// 6) خيارات حقيقية بعتبات المستخدم
const ro = Sim.realOptions(proj, plan, m, { trials: 20000, seed: 42 });
assert.strictEqual(ro.inputs.expandThreshold, 8000);
assert.ok(ro.expand.probabilityAboveThreshold > 50 && ro.expand.optionValue >= 0, 'expand option valued');
assert.ok(ro.stop.optionValue >= 0 && ro.wait.verdict.length > 10, 'stop/wait valued');
assert.ok(ro.method.includes('طبيعيًا'), 'real options approximation declared');

// 7) أنماط خسارة + مؤشرات Sobol
const stressed = { ...proj, capital: 15000, fixedMonthly: 9000, marketingBudget: 6000 };
const stressSim = Sim.runSimulation(stressed, Sim.currentPlan(stressed), { trials: 40000, seed: 42 });
assert.ok(stressSim.losingPatterns.losingCount > 0 && stressSim.losingPatterns.patterns.length >= 3, 'losing patterns clustered');
const shareSum = stressSim.losingPatterns.patterns.reduce((a, x) => a + x.shareOfLosingPercent, 0);
assert.ok(Math.abs(shareSum - 100) < 0.5, 'pattern shares sum 100: ' + shareSum);
const sob = Sim.sobolIndices(proj, plan, { samples: 256, seed: 42 });
assert.strictEqual(sob.ranked.length, 8);
assert.ok(sob.ranked[0].firstOrder >= sob.ranked[7].firstOrder && sob.ranked[0].sharePercent > 10, 'sobol ranked with real share');
assert.ok(sob.method.includes('Sobol') && sob.evaluations === 256 * 10, 'sobol method/evals declared');
assert.ok(search.sensitivitySobol && search.sensitivitySobol.ranked.length === 8, 'search carries sobol');

// حزمة متقدمة كاملة
const adv = Sim.advancedProbability(proj, plan, null, { trials: 20000, seed: 42, weeklyEntries: weekly, sobolSamples: 128 });
assert.ok(adv.convergence && adv.tail.delta && adv.realOptions.expand && adv.sobol.ranked.length === 8 && adv.calibration.applied, 'advanced bundle complete');

// واجهة
const html = fs.readFileSync('public/index.html', 'utf8'), js = fs.readFileSync('public/platform.js', 'utf8');
for (const marker of ['pmAdvancedBtn', 'simSampler', 'platform.css?v=decision1', 'name="productCost"', 'name="returns"'])
  assert.ok(html.includes(marker), 'html ' + marker);
for (const marker of ['advancedProbability', 'data-apply-pareto', 'adv.sampler', 'weeklyEntries', 'losingPatterns', 'sensitivitySobol', 'robust'])
  assert.ok(js.includes(marker), 'js ' + marker);
assert.ok(fs.readFileSync('public/sw.js', 'utf8').includes('tawwar-shell-v11'), 'sw v10');
console.log('advanced-probability: all passed');
