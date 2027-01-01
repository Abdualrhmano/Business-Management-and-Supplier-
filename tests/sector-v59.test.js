// v59: توظيف/طاقة باحتمالات + عيوب جهاز v58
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

check('ختم v63 وكسر كاش وعامل خدمة ولوحة توظيف/طاقة', () => {
  const html = read('public/index.html'), sw = read('public/sw.js'), css = read('public/platform.css');
  assert.ok(html.includes('>v63<') && html.includes('إصدار v63') && html.includes('محسّن v63'));
  assert.ok(html.includes('جديد v63') && html.includes('intelStaffing') && html.includes('توظيف/طاقة باحتمالات'));
  assert.ok(sw.includes('qarari-shell-v63'));
  for (const a of ['platform.css', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v63'), a);
  assert.ok(css.includes('.intel-staffing-panel') && css.includes('.bidi-wrap'));
});

check('طاقة حالية: وحدة/شهر وطلب/يوم واستخدام وغير مخدوم والحالي يطابق الأساس', () => {
  const c = E.staffingCapacity(proj, plan, { trials: 2000 });
  assert.strictEqual(c.valid, true);
  assert.strictEqual(c.custom, false);
  assert.deepStrictEqual(c.alternatives.map(a => a.id),
    ['current', 'hire-part', 'hire-full', 'hire-shift']);
  assert.strictEqual(c.currentCapacity.monthly, 600);
  assert.strictEqual(c.currentCapacity.daily, 20);
  assert.strictEqual(c.currentCapacity.expectedDemandDaily, 10);
  assert.strictEqual(c.currentCapacity.utilizationPercent, 50);
  assert.strictEqual(c.currentCapacity.unservedUnits, 0);
  const cur = c.alternatives[0];
  assert.strictEqual(cur.expectedNet, E.expectedMonthlyNet(proj, plan));
  assert.strictEqual(cur.deltaVsCurrent, 0);
  assert.strictEqual(c.baseNet, cur.expectedNet);
  c.alternatives.slice(1).forEach(a => {
    assert.ok(a.source.includes('افتراضية') && a.source.includes('ليس راتب سوق'), a.id);
    assert.ok(a.salaryMonthly > 0 && a.extraCapacityMonthly > 0 && a.trainingCost > 0, a.id);
  });
  console.log('  الأعلى درجة ' + c.bestByScore.name + ' صافي ' + c.bestByScore.expectedNet +
    ' نقد سالب ' + c.bestByScore.cashNegativeProbability + '%');
});

check('بلا طلب ضائع: التوظيف لا يغطي راتبه ونقطة تعادل ونمو لازم متسقة', () => {
  const c = E.staffingCapacity(proj, plan, { trials: 1000 });
  const pu = c.currentCapacity.profitUnit;
  c.alternatives.slice(1).forEach(a => {
    assert.strictEqual(a.deltaVsCurrent, -a.salaryMonthly, a.id);
    assert.strictEqual(a.breakEvenOrdersMonthly, Math.ceil(a.salaryMonthly / pu), a.id);
    assert.ok(a.breakEvenOrdersMonthly * pu >= a.salaryMonthly, a.id);
    assert.ok((a.breakEvenOrdersMonthly - 1) * pu < a.salaryMonthly, a.id);
    assert.strictEqual(a.requiredDemandGrowthPercent,
      Math.round(a.breakEvenOrdersMonthly / 300 * 10000) / 100, a.id);
    assert.strictEqual(a.paybackMonths, null, a.id);
    assert.ok(a.verdict.includes('لا يغطي راتبه'), a.id);
    assert.ok(a.lossProbability >= 0 && a.lossProbability <= 100);
    assert.ok(a.cashNegativeProbability >= 0 && a.cashNegativeProbability <= 100);
  });
  assert.strictEqual(c.bestByScore.id, 'current');
});

check('طاقة مخنوقة: التوظيف يخدم طلبًا ضائعًا ويسترد تدريبه', () => {
  const tight = { ...proj, capacity: 200 };
  const c = E.staffingCapacity(tight, E.currentPlan(tight), { trials: 1000 });
  assert.strictEqual(c.currentCapacity.unservedUnits, 100);
  assert.strictEqual(c.currentCapacity.utilizationPercent, 150);
  const full = c.alternatives.find(a => a.id === 'hire-full');
  assert.strictEqual(full.incrementalServedUnits, 100);
  assert.strictEqual(full.unservedAfter, 0);
  assert.ok(full.deltaVsCurrent > 0);
  assert.strictEqual(full.paybackMonths,
    Math.round(full.trainingCost / full.deltaVsCurrent * 100) / 100);
  assert.strictEqual(full.requiredDemandGrowthPercent, 0);
  assert.ok(full.verdict.includes('يغطي راتبه'));
  assert.strictEqual(c.bestByScore.id, 'hire-full');
  console.log('  مخنوق: موظف كامل صافي ' + full.expectedNet + ' فرق ' + full.deltaVsCurrent +
    ' استرداد ' + full.paybackMonths + ' شهر');
});

check('ترتيب بالدرجة المعلنة تنازليًا ورتب متسلسلة وأأمن نقدًا صحيح', () => {
  const c = E.staffingCapacity(proj, plan, { trials: 1000 });
  for (let i = 1; i < c.ranked.length; i++)
    assert.ok(c.ranked[i - 1].score >= c.ranked[i].score);
  assert.deepStrictEqual(c.ranked.map(a => a.rank), [1, 2, 3, 4]);
  assert.strictEqual(c.bestByScore, c.ranked[0]);
  const minCash = Math.min(...c.alternatives.map(a => a.cashNegativeProbability));
  assert.strictEqual(c.safest.cashNegativeProbability, minCash);
  assert.ok(c.criteria.includes('درجة معلنة') && c.limits.includes('لا توصية توظيف'));
});

check('نفس البذرة تعيد نفس الاحتمالات حرفيًا', () => {
  const a = E.staffingCapacity(proj, plan, { trials: 1000, seed: 7 });
  const b = E.staffingCapacity(proj, plan, { trials: 1000, seed: 7 });
  assert.deepStrictEqual(a.alternatives.map(x => [x.medianNet, x.lossProbability, x.cashNegativeProbability]),
    b.alternatives.map(x => [x.medianNet, x.lossProbability, x.cashNegativeProbability]));
});

check('بديل المستخدم يحل محل الافتراضية مع بقاء الحالي', () => {
  const tight = { ...proj, capacity: 200 };
  const c = E.staffingCapacity(tight, E.currentPlan(tight), { trials: 1000, alternatives: [
    { name: 'مساعدي الحقيقي', salaryMonthly: 3000, extraCapacityMonthly: 120, trainingCost: 1500 }] });
  assert.strictEqual(c.custom, true);
  assert.strictEqual(c.alternatives.length, 2);
  assert.strictEqual(c.alternatives[1].name, 'مساعدي الحقيقي');
  assert.strictEqual(c.alternatives[1].salaryMonthly, 3000);
  assert.strictEqual(c.alternatives[1].newCapacityMonthly, 320);
  assert.ok(c.alternatives[1].source.includes('أدخلته أنت'));
  assert.ok(c.alternatives[1].deltaVsCurrent > 0);
});

check('بلا طاقة معلنة: افتراض معلن لا رقم مختلق صامت', () => {
  const noCap = { ...proj, capacity: 0 };
  const c = E.staffingCapacity(noCap, E.currentPlan(noCap), { trials: 500 });
  assert.strictEqual(c.currentCapacity.declared, false);
  assert.strictEqual(c.currentCapacity.monthly, c.currentCapacity.expectedDemand);
  assert.ok(c.assumptions.includes('لم تعلن طاقة شهرية'));
});

check('بلا مدخلات صالحة: لا مقارنة ولا بدائل مختلقة', () => {
  for (const q of [{}, { sellPrice: 0, monthlyDemand: 300 }, { sellPrice: 399, monthlyDemand: 0 }]) {
    const c = E.staffingCapacity(q, E.currentPlan(q), { trials: 100 });
    assert.strictEqual(c.valid, false);
    assert.deepStrictEqual(c.alternatives, []);
  }
});

check('مدخلات شاذة: لا NaN/Infinity', () => {
  const walk = v => { if (typeof v === 'number') assert.ok(Number.isFinite(v));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(E.staffingCapacity(
    { sellPrice: 1e6, productCost: 1e5, monthlyDemand: 1e4, capacity: 1, capital: -1000 },
    null, { trials: 100, alternatives: [{ name: 'شاذ', salaryMonthly: -5, extraCapacityMonthly: 1e12, trainingCost: 1e12 }] }));
  walk(E.staffingCapacity({ ...proj, returnRatePercent: 95, feePercent: 90 }, plan, { trials: 100 }));
});

check('عيوب جهاز v58: قوس يلتف وعتبة لا يتيمة ووحدات لا تنفرد وأسوأ بمبلغ وإزاحة لاصقة', () => {
  const js = read('public/intelligence.js'), css = read('public/platform.css');
  assert.ok(js.includes("m.startsWith('(')") && js.includes('bidi-iso bidi-wrap'));
  assert.ok(css.includes('.bidi-wrap{white-space:normal'));
  assert.ok(css.includes('.chain-rows dd>b{display:inline;white-space:nowrap}'));
  assert.ok(!css.includes('.chain-rows dd>b{display:block'));
  assert.ok(js.includes('أسوأ ٥٪ بمبلغ') && !js.includes('أسوأ ٥%:'));
  assert.ok(js.includes('<span class="nowrap">فرق عن الحالي'));
  assert.ok(js.includes('<span class="nowrap">مهلة'));
  assert.ok(css.includes('--sticky-offset:214px'));
  assert.ok(read('public/platform.js').includes('wrap.offsetHeight : 0) + 52'));
  assert.ok(css.includes('.result-panel,.chain-step,.intel-table-wrap{scroll-margin-top:var(--sticky-offset)}'));
});

check('واجهة ومذكرة وبحث يحملون التوظيف/الطاقة', () => {
  const js = read('public/intelligence.js'), core = read('public/platform-core.js');
  assert.ok(js.includes('renderStaffing') && js.includes('staffing: lastStaffing'));
  assert.ok(js.includes('intelHireForm') && js.includes('platform-hiring-v1'));
  assert.ok(core.includes('توظيف') && core.includes('طاقة'));
  const { decisionMemo } = require('../public/intelligence.js');
  const c = E.staffingCapacity(proj, plan, { trials: 1000 });
  const memo = decisionMemo({ business: 'مثال', staffing: c, current: {} });
  assert.ok(memo.includes('توظيف/طاقة باحتمالات'));
  assert.ok(memo.includes('نقطة تعادل الراتب') && memo.includes('لا توصية توظيف'));
  const docs = read('docs/sector-plan-v52-ar.md');
  assert.ok(docs.includes('v59 — توظيف/طاقة باحتمالات (منفذ)'));
});

console.log('sector-v59: ' + passed + '/' + passed);
