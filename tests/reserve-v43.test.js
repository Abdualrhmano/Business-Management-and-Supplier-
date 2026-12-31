// v45: مقياس احتياطي حقيقي في خطة ٧ أيام + حكم لا يخفف خطر السيولة
const assert = require('assert');
const fs = require('fs');
const I = require('../public/intelligence.js');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log(name + ': ناجح'); }

// حالة جهاز المستخدم 2026-12-31 حرفيًا: ربحية آمنة وسيولة خطرة
const device = { netP5: 10492, netP50: 16974, netP95: 26000, netCvar5: 9086,
  lossProbability: 0, cashNegativeProbability: 46.06 };

check('سيولة خطرة: الحكم يسميها ولا يقول متماسكة وحدها', () => {
  const e = I.explainProbability(device, {});
  assert.ok(e.verdict.includes('السيولة خطرة'), e.verdict);
  assert.ok(e.verdict.includes('46.06%') && e.verdict.includes('احتمال خسارة 0%'), e.verdict);
  assert.ok(!e.verdict.startsWith('الحكم: الخطة متماسكة'), e.verdict);
  assert.ok(e.lines.join(' ').includes('خطر سيولة حقيقي'));
});

check('سيولة خطرة: مقياس الاحتياطي رقم حقيقي لا صفر', () => {
  const plan = I.actionPlan({ current: { price: 399, marketing: 5000, fixedMonthly: 3000 }, summary: device });
  const t = plan.tasks.find(x => x.horizon === '٧ أيام');
  assert.ok(t.title.includes('احتياطي نقدي'), t.title);
  // فجوة الوسيط عن أسوأ 5%: 16974-9086=7888 تُقرَّب لأعلى 100
  assert.strictEqual(I.reserveTarget(device, { marketing: 5000, fixedMonthly: 3000 }).amount, 7900);
  assert.ok(!t.metric.includes('≥ ٠') && !t.metric.includes('≥ 0'), t.metric);
  assert.ok(t.why.includes('46.06%') && t.why.includes('فجوة صافي أسوأ 5%'), t.why);
});

check('عجز نقد متوقع أكبر يرفع الاحتياطي ويتغير بتغير المدخلات', () => {
  const dip = I.reserveTarget({ ...device, minCashP10: -21500 }, {});
  assert.strictEqual(dip.amount, 21500);
  assert.ok(dip.basis.includes('عجز أسوأ نقد'));
  const bigger = I.reserveTarget({ ...device, netP50: 26974 }, {});
  assert.ok(bigger.amount > 7900, 'reserve grows with downside gap: ' + bigger.amount);
  const floor = I.reserveTarget({ netP50: 5000, netCvar5: 4900, lossProbability: 0, cashNegativeProbability: 0 },
    { marketing: 8000, fixedMonthly: 8000 });
  assert.strictEqual(floor.amount, 4000, 'week of commitments floor');
});

check('سيولة آمنة: حكم متماسك برقميه واحتياطي محافظ غير صفري', () => {
  const safe = { netP5: 7122, netP50: 13602, netP95: 20876, netCvar5: 5706,
    lossProbability: 0.01, cashNegativeProbability: 0, minCashP10: 74678 };
  const e = I.explainProbability(safe, {});
  assert.ok(e.verdict.includes('متماسكة') && e.verdict.includes('نقد سالب 0%'), e.verdict);
  const plan = I.actionPlan({ current: { price: 399, marketing: 5000, fixedMonthly: 3000 }, summary: safe });
  const t = plan.tasks.find(x => x.horizon === '٧ أيام');
  assert.ok(t.title.includes('احتياطي نقدي محافظ'), t.title);
  assert.ok(I.reserveTarget(safe, { marketing: 5000, fixedMonthly: 3000 }).amount > 0);
  assert.ok(!t.metric.includes('≥ ٠'), t.metric);
  for (const h of ['٧ أيام', '٣٠ يومًا', '٩٠ يومًا'])
    assert.ok(plan.tasks.some(x => x.horizon === h), h);
});

check('عتبة معلنة: 20% سيولة لا تُخفى و10% حذر لا خطر', () => {
  const at = p => I.explainProbability({ ...device, cashNegativeProbability: p }, {}).verdict;
  assert.ok(at(21).includes('السيولة خطرة'), at(21));
  assert.ok(at(15).includes('بحذر'), at(15));
  assert.ok(at(5).includes('متماسكة'), at(5));
});

check('بلا تحليل: لا احتياطي مختلق وخطة الأساس باقية', () => {
  const plan = I.actionPlan({ current: {}, summary: {} });
  assert.ok(plan.tasks.some(t => t.horizon === '٧ أيام' && t.metric.includes('تسجيل أسبوعي')));
  assert.strictEqual(I.reserveTarget({}, {}).amount, 0);
});

check('ختم v46 وكسر كاش وعامل خدمة', () => {
  const html = fs.readFileSync('public/index.html', 'utf8');
  const js = fs.readFileSync('public/platform.js', 'utf8');
  const sw = fs.readFileSync('public/sw.js', 'utf8');
  const intel = fs.readFileSync('public/intelligence.js', 'utf8');
  assert.ok(html.includes('>v46<') && html.includes('إصدار v46') && html.includes('محسّن v46'));
  for (const a of ['platform.css', 'platform.js', 'platform-core.js', 'accessibility.js', 'ai-config.js', 'decision-ops.js'])
    assert.ok(html.includes(a + '?v=v46'), a);
  assert.ok(js.includes("sc.src = 'intelligence.js?v=v46'"));
  assert.ok(intel.includes("sc.src = 'sim-engine.js?v=v46'"));
  assert.ok(sw.includes('tawwar-shell-v46'));
  assert.ok(intel.includes('reserveTarget') && intel.includes('السيولة خطرة'));
});

console.log('reserve-v45: ' + passed + '/' + passed);
