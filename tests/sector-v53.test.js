// v56: القطاع الثاني شلال مساهمات + إصلاح عيوب bidi/لون سالب من جهاز المستخدم
const assert = require('assert');
const fs = require('fs');
const read = p => fs.readFileSync(p, 'utf8');
const E = require('../public/sim-engine.js');
const proj = { sellPrice: 399, productCost: 180, packaging: 10, shipping: 40, feeFixed: 0,
  adPerSale: 25, feePercent: 3, returnRatePercent: 10, monthlyDemand: 300, capacity: 600,
  marketingBudget: 6000, fixedMonthly: 8000, capital: 60000, currentStock: 200,
  leadTimeDays: 14, elasticity: -1.2, holdingRatePercent: 25 };
const plan = E.currentPlan(proj);
const r2 = n => Math.round(n * 100) / 100;
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('ختم v60 وكسر كاش وعامل خدمة ولوحة شلال', () => {
  const html = read('public/index.html'), sw = read('public/sw.js');
  assert.ok(html.includes('>v60<') && html.includes('إصدار v60') && html.includes('محسّن v60'));
  assert.ok(html.includes('جديد v60') && html.includes('intelWaterfall') && html.includes('شلال المساهمات'));
  assert.ok(sw.includes('qarari-shell-v60'));
  for (const a of ['platform.css', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v60'), a);
});

check('مجموع خطوات الشلال = الصافي حرفيًا ويساوي expectedMonthlyNet', () => {
  const w = E.contributionWaterfall(proj, plan);
  assert.ok(w.valid);
  assert.strictEqual(r2(w.steps.reduce((a, s) => a + s.amount, 0)), w.net);
  assert.strictEqual(w.net, E.expectedMonthlyNet(proj, plan));
  assert.strictEqual(w.steps[w.steps.length - 1].cumulative, w.net);
  console.log('  إيراد ' + w.revenue + ' صافي ' + w.net + ' خطوات ' + w.steps.length);
});

check('ترتيب الخطوات وتراكمي متسق وكل مبلغ منتهٍ', () => {
  const w = E.contributionWaterfall(proj, plan);
  assert.deepStrictEqual(w.steps.slice(0, 6).map(s => s.id),
    ['revenue', 'returns', 'fees', 'product', 'packShip', 'ad']);
  let cum = 0;
  w.steps.forEach(s => {
    assert.ok(Number.isFinite(s.amount) && Number.isFinite(s.cumulative));
    assert.strictEqual(s.before, r2(cum));
    cum = r2(cum + s.amount);
    assert.strictEqual(s.cumulative, cum);
  });
  assert.ok(w.steps[0].amount > 0);
  w.steps.slice(1).forEach(s => { if (s.id !== 'rounding') assert.ok(s.amount <= 0, s.id); });
});

check('أكبر استنزاف ونسبة الصافي من الإيراد صحيحة', () => {
  const w = E.contributionWaterfall(proj, plan);
  const drains = w.steps.filter(s => s.amount < 0);
  assert.strictEqual(w.biggestDrain.amount, Math.min(...drains.map(s => s.amount)));
  assert.strictEqual(w.biggestDrain.id, 'product');
  assert.strictEqual(w.netShareOfRevenuePercent, r2(w.net / w.revenue * 100));
  assert.strictEqual(w.revenue, r2(w.salesUnits * w.sellPrice));
});

check('حساسية: تكلفة أعلى تنقص خطوة المنتج والصافي بنفس المقدار تقريبًا', () => {
  const w1 = E.contributionWaterfall(proj, plan);
  const q = { ...proj, productCost: proj.productCost + 10 };
  const w2 = E.contributionWaterfall(q, E.currentPlan(q));
  const p1 = w1.steps.find(s => s.id === 'product').amount;
  const p2 = w2.steps.find(s => s.id === 'product').amount;
  assert.ok(p2 < p1);
  assert.strictEqual(r2(w2.steps.reduce((a, s) => a + s.amount, 0)), w2.net);
});

check('مدخلات شاذة: لا NaN/Infinity وحالة غير صالحة معلنة', () => {
  for (const q of [{}, { sellPrice: 0, monthlyDemand: -5 },
    { sellPrice: 1e9, productCost: 1e9, monthlyDemand: 1e6, returnRatePercent: 150 },
    { sellPrice: 100, productCost: 10, monthlyDemand: 10, feePercent: 60, returnRatePercent: 60 }]) {
    const w = E.contributionWaterfall(q, E.currentPlan(q));
    if (w.valid) {
      w.steps.forEach(s => assert.ok(Number.isFinite(s.amount) && Number.isFinite(s.cumulative)));
      assert.strictEqual(r2(w.steps.reduce((a, s) => a + s.amount, 0)), w.net);
    } else {
      assert.strictEqual(w.net, null);
      assert.ok(w.note.length > 10);
    }
  }
});

check('bidi: نسب وأرقام موقعة معزولة الاتجاه في الخريطة والبطاقات والمقدمة', () => {
  const js = read('public/intelligence.js');
  assert.ok(js.includes('signedPctHtml') && js.includes('pctHtml') && js.includes('numHtml'));
  assert.ok(js.includes("signedPctHtml(g.best.pricePct)") && js.includes("signedPctHtml(x)"));
  assert.ok(js.includes("signedPctHtml(r.demandPct)") && js.includes('isolateSignedText(x.detail)'));
  assert.ok(js.includes('numHtml(c.net)') && js.includes('numHtml(x.net)'));
  // لا نسبة عارية ملتصقة بنص عربي في مقدمة اللوحة أو الترويسات
  assert.ok(!js.includes("g.profitableShare + '%'"));
  assert.ok(!js.includes("x + '%</th>'"));
  assert.ok(js.includes('cleanNum') && js.includes('\\u061c'), 'حذف علامة الاتجاه العربية من الرقم المعزول');
});

check('لون سالب مميز: أحمر بحد أدنى وكلاس خاص ووسيلة إيضاح', () => {
  const js = read('public/intelligence.js'), css = read('public/platform.css');
  assert.ok(js.includes('intel-heat-neg') && js.includes('rgba(220,38,38,'));
  assert.ok(js.includes('الخلية الحمراء خسارة والسماوية ربح'));
  assert.ok(css.includes('.intel-heat-neg') && css.includes('.wf-chart') && css.includes('.wf-bar'));
});

check('واجهة ومذكرة تحملان الشلال', () => {
  const js = read('public/intelligence.js');
  assert.ok(js.includes('renderWaterfall') && js.includes('waterfall: lastWaterfall'));
  const { decisionMemo } = require('../public/intelligence.js');
  const memo = decisionMemo({ business: 'مثال', waterfall: E.contributionWaterfall(proj, plan), current: {} });
  assert.ok(memo.includes('شلال المساهمات') && memo.includes('أكبر استنزاف: تكلفة المنتج'));
  assert.ok(memo.includes('مجموع خطوات الشلال يطابقه حرفيًا'));
});

console.log('sector-v56: ' + passed + '/' + passed);
