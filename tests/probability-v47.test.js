// v56: توسعة الاحتمالات — هدف المستخدم، نجاح مشترك، استرداد رأس مال، تتابع نقد، أسوأ شهر
// كل فرضية آليًا بأرقام: بذرة، رتابة، حدود، شذوذ، تقارب، مئويات/ذيول، وحدات، اتساق حكم/احتياطي/خطة
const assert = require('assert');
const fs = require('fs');
const Sim = require('../public/sim-engine.js');
const I = require('../public/intelligence.js');

const proj = { capital: 100000, marketingBudget: 5000, sellPrice: 399, productCost: 180, packaging: 15, shipping: 40,
  adPerSale: 25, feePercent: 2.5, feeFixed: 5, returnRatePercent: 10, monthlyDemand: 300, currentStock: 300,
  capacity: 500, leadTimeDays: 7, orderCost: 200, fixedMonthly: 3000 };
const stressed = { ...proj, capital: 15000, fixedMonthly: 9000, marketingBudget: 6000 };
const plan = Sim.currentPlan(proj);
const allShocks = v => Object.fromEntries(Sim.SHOCK_CATALOG.map(s => [s.id, v]));
let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log(name + ': ناجح'); };
const finiteDeep = (o, path) => {
  if (o == null || typeof o === 'string' || typeof o === 'boolean') return;
  if (typeof o === 'number') { assert.ok(Number.isFinite(o), 'finite ' + path + '=' + o); return; }
  if (Array.isArray(o)) return o.forEach((x, i) => finiteDeep(x, path + '[' + i + ']'));
  if (typeof o === 'object') Object.entries(o).forEach(([k, v]) => { if (k !== 'model') finiteDeep(v, path + '.' + k); });
};

const base = Sim.runSimulation(proj, plan, { trials: 100000, seed: 42, goalMonthlyNet: 10000 });
const stress = Sim.runSimulation(stressed, Sim.currentPlan(stressed), { trials: 100000, seed: 42, goalMonthlyNet: 5000 });
console.log('base goal/joint/recovery6/streak2/worstP50:',
  base.goal.probabilityPercent, base.jointProfitCashSafePercent, base.capitalRecovery.byMonth6Percent,
  base.negativeCashStreak.probAtLeast2Percent, base.worstMonthNet.p50);
console.log('stress goal/jointGoal/joint/recovery6/streak2/streak3/worstP50:',
  stress.goal.probabilityPercent, stress.goal.jointWithCashSafePercent, stress.jointProfitCashSafePercent,
  stress.capitalRecovery.byMonth6Percent, stress.negativeCashStreak.probAtLeast2Percent,
  stress.negativeCashStreak.probAtLeast3Percent, stress.worstMonthNet.p50);

check('بذرة ثابتة تعيد كل أرقام v56 حرفيًا وبذرة أخرى قريبة', () => {
  const again = Sim.runSimulation(proj, plan, { trials: 100000, seed: 42, goalMonthlyNet: 10000 });
  assert.deepStrictEqual(
    [again.goal, again.jointProfitCashSafePercent, again.capitalRecovery, again.negativeCashStreak, again.worstMonthNet],
    [base.goal, base.jointProfitCashSafePercent, base.capitalRecovery, base.negativeCashStreak, base.worstMonthNet]);
  const other = Sim.runSimulation(proj, plan, { trials: 100000, seed: 7, goalMonthlyNet: 10000 });
  assert.ok(Math.abs(other.goal.probabilityPercent - base.goal.probabilityPercent) < 1,
    'seed7 goal ' + other.goal.probabilityPercent + ' vs ' + base.goal.probabilityPercent);
});

check('رتابة الهدف: كلما ارتفع الهدف انخفض الاحتمال، والحدود 100 و0', () => {
  const probs = [-1e9, 0, 5000, 10000, 15000, 20000, 1e9].map(g =>
    Sim.runSimulation(proj, plan, { trials: 40000, seed: 42, goalMonthlyNet: g }).goal.probabilityPercent);
  for (let i = 1; i < probs.length; i++) assert.ok(probs[i] <= probs[i - 1], 'monotone ' + probs.join(','));
  assert.strictEqual(probs[0], 100); assert.strictEqual(probs[probs.length - 1], 0);
  console.log('  goal probs:', probs.join(' >= '));
});

check('مشترك لا يتجاوز أي طرف وحده (هدف/ربح/سيولة)', () => {
  for (const r of [base, stress]) {
    assert.ok(r.goal.jointWithCashSafePercent <= r.goal.probabilityPercent + 0.01);
    assert.ok(r.goal.jointWithCashSafePercent <= 100 - r.cashNegativeProbability + 0.05,
      r.goal.jointWithCashSafePercent + ' <= ' + (100 - r.cashNegativeProbability));
    assert.ok(r.jointProfitCashSafePercent <= 100 - r.lossProbability + 0.05);
    assert.ok(r.jointProfitCashSafePercent <= 100 - r.cashNegativeProbability + 0.05);
    // هدف صفر = ربح غير سالب، فاحتماله 100-خسارة تقريبًا
  }
  const g0 = Sim.runSimulation(proj, plan, { trials: 40000, seed: 42, goalMonthlyNet: 0 });
  assert.ok(Math.abs(g0.goal.probabilityPercent - (100 - g0.lossProbability)) < 0.1,
    'goal0 ' + g0.goal.probabilityPercent + ' vs ' + (100 - g0.lossProbability));
});

check('استرداد: تراكمي رتيب وتوزيع يجمع 100 ووسيط متسق', () => {
  for (const r of [base, stress]) {
    const c = r.capitalRecovery;
    assert.ok(c.byMonth3Percent <= c.byMonth6Percent && c.byMonth6Percent <= c.byMonth12Percent);
    assert.ok(Math.abs(c.byMonth12Percent + c.notRecoveredPercent - 100) < 0.1);
    const sum = c.distributionPercent.reduce((a, x) => a + x, 0);
    assert.ok(Math.abs(sum - 100) < 0.2, 'distribution sum ' + sum);
    if (c.medianMonth) {
      const cumTo = m => c.distributionPercent.slice(0, m).reduce((a, x) => a + x, 0);
      assert.ok(cumTo(c.medianMonth) >= 49.5 && (c.medianMonth === 1 || cumTo(c.medianMonth - 1) < 50.5),
        'median month ' + c.medianMonth);
    }
  }
  assert.strictEqual(Sim.runSimulation({ ...proj, capital: 0 }, plan, { trials: 4000, seed: 1 }).capitalRecovery, null,
    'no capital no fake recovery');
});

check('تتابع: ≥3 لا يتجاوز ≥2، ولا يتجاوز احتمال النقد السالب، ومتوسط وp90 داخل 0-12', () => {
  for (const r of [base, stress]) {
    const st = r.negativeCashStreak;
    assert.ok(st.probAtLeast3Percent <= st.probAtLeast2Percent + 0.01);
    assert.ok(st.probAtLeast2Percent <= r.cashNegativeProbability + 0.05,
      st.probAtLeast2Percent + ' <= ' + r.cashNegativeProbability);
    assert.ok(st.meanMaxStreakMonths >= 0 && st.meanMaxStreakMonths <= 12);
    assert.ok(st.p90MaxStreakMonths >= 0 && st.p90MaxStreakMonths <= 12);
  }
  assert.ok(stress.negativeCashStreak.probAtLeast2Percent > base.negativeCashStreak.probAtLeast2Percent,
    'stressed streak worse');
});

check('أسوأ شهر أشد من متوسط السنة ومئوياته مرتبة', () => {
  for (const r of [base, stress]) {
    assert.ok(r.worstMonthNet.p5 <= r.worstMonthNet.p50);
    assert.ok(r.worstMonthNet.p50 < r.netP50, 'worst month median below annual median');
  }
});

check('رتابة اقتصادية: سعر/طلب أعلى يرفعان الهدف، تكلفة أعلى تخفضه', () => {
  const g = p => Sim.runSimulation(p, Sim.currentPlan(p), { trials: 50000, seed: 42, goalMonthlyNet: 10000 }).goal.probabilityPercent;
  const gBase = g(proj), gPrice = g({ ...proj, sellPrice: 449 }), gCost = g({ ...proj, productCost: 220 }),
    gDemand = g({ ...proj, monthlyDemand: 380 });
  console.log('  goal base/price449/cost220/demand380:', gBase, gPrice, gCost, gDemand);
  assert.ok(gPrice > gBase && gDemand > gBase && gCost < gBase);
});

check('صدمات: صفر أهدأ من مضاعفة في الهدف والتتابع وأسوأ شهر', () => {
  const calm = Sim.runSimulation(stressed, Sim.currentPlan(stressed), { trials: 50000, seed: 42, goalMonthlyNet: 5000, shockScale: allShocks(0) });
  const storm = Sim.runSimulation(stressed, Sim.currentPlan(stressed), { trials: 50000, seed: 42, goalMonthlyNet: 5000, shockScale: allShocks(2) });
  console.log('  calm/storm goal, streak2, worstP5:', calm.goal.probabilityPercent, storm.goal.probabilityPercent,
    calm.negativeCashStreak.probAtLeast2Percent, storm.negativeCashStreak.probAtLeast2Percent,
    calm.worstMonthNet.p5, storm.worstMonthNet.p5);
  assert.ok(calm.worstMonthNet.p5 > storm.worstMonthNet.p5);
  assert.ok(calm.negativeCashStreak.probAtLeast2Percent <= storm.negativeCashStreak.probAtLeast2Percent);
});

check('مدخلات شاذة وهدف شاذ: لا NaN/Infinity ولا احتمالات خارج 0-100', () => {
  const bads = [{ ...proj, monthlyDemand: -50 }, { ...proj, sellPrice: 0 }, { ...proj, returnRatePercent: 150 },
    { ...proj, capital: -9999 }, { ...proj, monthlyDemand: 0 }, { ...proj, capital: 0, fixedMonthly: 1e9 }];
  for (const bad of bads) {
    const r = Sim.runSimulation(bad, Sim.currentPlan(bad), { trials: 6000, seed: 1, goalMonthlyNet: 5000 });
    finiteDeep({ goal: r.goal, joint: r.jointProfitCashSafePercent, recovery: r.capitalRecovery,
      streak: r.negativeCashStreak, worst: r.worstMonthNet }, 'bad');
    for (const p of [r.goal.probabilityPercent, r.goal.jointWithCashSafePercent, r.jointProfitCashSafePercent,
      r.negativeCashStreak.probAtLeast2Percent, r.negativeCashStreak.probAtLeast3Percent])
      assert.ok(p >= 0 && p <= 100, 'prob range ' + p);
    assert.ok(r.goal.ci95[0] <= r.goal.probabilityPercent && r.goal.probabilityPercent <= r.goal.ci95[1], 'CI contains goal');
  }
  for (const g of [NaN, Infinity, 'abc', null, undefined, '']) {
    const r = Sim.runSimulation(proj, plan, { trials: 2000, seed: 1, goalMonthlyNet: g });
    assert.strictEqual(r.goal, null, 'invalid goal ' + g + ' -> null, no invented target');
  }
});

check('تقارب أحجام: هدف 20k/100k/500k داخل فاصل الثقة المعلن تقريبًا', () => {
  const a = Sim.runSimulation(proj, plan, { trials: 20000, seed: 42, goalMonthlyNet: 10000 });
  const c = Sim.runSimulation(proj, plan, { trials: 500000, seed: 42, goalMonthlyNet: 10000 });
  console.log('  goal 20k/100k/500k:', a.goal.probabilityPercent, base.goal.probabilityPercent, c.goal.probabilityPercent,
    'CI100k', base.goal.ci95.join('-'));
  assert.ok(Math.abs(a.goal.probabilityPercent - c.goal.probabilityPercent) < 1.5);
  assert.ok(Math.abs(base.goal.probabilityPercent - c.goal.probabilityPercent) < 0.6);
  assert.ok(Math.abs(c.capitalRecovery.byMonth6Percent - base.capitalRecovery.byMonth6Percent) < 0.5);
});

check('مئويات وذيول ووحدات: ترتيب وCVaR واحتمالات 0-100 وفترات تحتويها', () => {
  for (const r of [base, stress]) {
    const ps = [r.netP5, r.netP10, r.netP25, r.netP50, r.netP75, r.netP90, r.netP95];
    for (let i = 1; i < ps.length; i++) assert.ok(ps[i] >= ps[i - 1], 'percentile order');
    assert.ok(r.netCvar5 <= r.netP5 + 1, 'CVaR below P5');
    for (const p of [r.lossProbability, r.cashNegativeProbability, r.goal.probabilityPercent, r.jointProfitCashSafePercent])
      assert.ok(p >= 0 && p <= 100);
    assert.ok(r.lossCi95[0] <= r.lossProbability && r.lossProbability <= r.lossCi95[1]);
    assert.ok(r.cashNegCi95[0] <= r.cashNegativeProbability && r.cashNegativeProbability <= r.cashNegCi95[1]);
  }
});

check('اتساق شرح/حكم/احتياطي/خطة مع أرقام v56', () => {
  const adv = Sim.advancedProbability(stressed, Sim.currentPlan(stressed), null,
    { trials: 50000, seed: 42, weeklyEntries: [], goalMonthlyNet: 20000 });
  assert.ok(adv.summary.goal && adv.summary.capitalRecovery && adv.summary.negativeCashStreak && adv.summary.worstMonthNet,
    'advanced bundle carries v56');
  const out = I.goalOutlook(adv.summary);
  assert.strictEqual(out.rows.length, 5);
  assert.ok(out.rows[0].value === adv.summary.goal.probabilityPercent + '%', 'outlook goal = engine goal');
  const exp = I.explainProbability(adv.summary, { trials: 50000 });
  assert.ok(exp.lines.some(l => l.includes('هدفك الشهري')), 'explain names goal');
  assert.ok(exp.verdict.includes('السيولة خطرة') || exp.verdict.includes('خطرة'),
    'verdict still names liquidity risk: ' + exp.verdict);
  const reserve = I.reserveTarget(adv.summary, { fixedMonthly: 9000, marketing: 6000 });
  assert.ok(reserve.amount > 0, 'reserve still derived');
  const planTasks = I.actionPlan({ current: { price: 399, marketing: 6000, fixedMonthly: 9000 }, summary: adv.summary }).tasks;
  assert.ok(planTasks.some(t => t.title.includes('احتياطي')), 'reserve task kept');
  if (adv.summary.goal.probabilityPercent < 50)
    assert.ok(planTasks.some(t => t.title.includes('هدفك الشهري')), 'low-goal task from goal probability');
  const memo = I.decisionMemo({ business: 'مثال', summary: adv.summary, meta: { trials: 50000 },
    current: { price: 399, marketing: 6000, fixedMonthly: 9000 } });
  assert.ok(memo.includes('هدفك الشهري'), 'memo carries goal');
  assert.deepStrictEqual(I.goalOutlook({}).rows, [], 'no summary no invented rows');
  assert.deepStrictEqual(I.goalOutlook(null).rows, []);
});

check('واجهة v58: لوحة هدف وختم وكسر كاش وعامل خدمة', () => {
  const html = fs.readFileSync('public/index.html', 'utf8');
  const js = fs.readFileSync('public/intelligence.js', 'utf8');
  const css = fs.readFileSync('public/platform.css', 'utf8');
  const sw = fs.readFileSync('public/sw.js', 'utf8');
  for (const m of ['id="intelGoalInput"', 'id="intelGoal"', 'هدفك واسترداد رأس المال', 'جديد v65', '>v65<', 'إصدار v65', 'platform.css?v=v65'])
    assert.ok(html.includes(m), 'html ' + m);
  for (const m of ['goalOutlook', 'goalMonthlyNet: goalValue()', 'platform-goal-net-v1', "sim-engine.js?v=v65"])
    assert.ok(js.includes(m), 'js ' + m);
  assert.ok(css.includes('.intel-goal-stats') && css.includes('.intel-goal-panel'));
  assert.ok(sw.includes('qarari-shell-v65'));
});

console.log('probability-v56: ' + passed + '/' + passed);
