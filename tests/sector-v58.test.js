// v58: مقارنة موردين/قنوات باحتمالات + عيوب bidi جهاز v57 في السلاسل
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

check('ختم v83 وكسر كاش وعامل خدمة ولوحة مقارنة', () => {
  const html = read('public/index.html'), sw = read('public/sw.js'), css = read('public/platform.css');
  assert.ok(html.includes('>v83<') && html.includes('إصدار v83') && html.includes('محسّن v83'));
  assert.ok(html.includes('جديد v83') && html.includes('intelCompare') && html.includes('مقارنة موردين/قنوات باحتمالات'));
  assert.ok(sw.includes('qarari-shell-v83'));
  for (const a of ['platform.css', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v83'), a);
  assert.ok(css.includes('.cmp-table') && css.includes('.bidi-iso'));
});

check('مقارنة: خمسة بدائل افتراضية معلنة والحالي يطابق الأساس حرفيًا', () => {
  const c = E.supplierChannelCompare(proj, plan, { trials: 2000 });
  assert.strictEqual(c.valid, true);
  assert.strictEqual(c.custom, false);
  assert.deepStrictEqual(c.alternatives.map(a => a.id),
    ['current', 'supplier-cheap-slow', 'supplier-fast', 'channel-low-fee', 'channel-high-fee']);
  const cur = c.alternatives[0];
  assert.strictEqual(cur.expectedNet, E.expectedMonthlyNet(proj, plan));
  assert.strictEqual(cur.deltaVsCurrent, 0);
  assert.strictEqual(c.baseNet, cur.expectedNet);
  c.alternatives.slice(1).forEach(a => assert.ok(a.source.includes('افتراضية'), a.id));
  console.log('  الأعلى درجة ' + c.bestByScore.name + ' صافي ' + c.bestByScore.expectedNet +
    ' نقد سالب ' + c.bestByScore.cashNegativeProbability + '%');
});

check('مقارنة: أرخص يرفع الصافي وأسرع أغلى يخفضه وقناة الرسوم تتحرك بالطلب', () => {
  const c = E.supplierChannelCompare(proj, plan, { trials: 2000 });
  const by = id => c.alternatives.find(a => a.id === id);
  assert.ok(by('supplier-cheap-slow').productCost < proj.productCost);
  assert.ok(by('supplier-cheap-slow').leadTimeDays > proj.leadTimeDays);
  assert.ok(by('supplier-cheap-slow').expectedNet > c.baseNet);
  assert.ok(by('supplier-fast').productCost > proj.productCost);
  assert.ok(by('supplier-fast').leadTimeDays < proj.leadTimeDays);
  assert.ok(by('supplier-fast').expectedNet < c.baseNet);
  assert.ok(by('channel-low-fee').feePercent < proj.feePercent);
  assert.ok(by('channel-low-fee').expectedDemand < by('current').expectedDemand);
  assert.ok(by('channel-high-fee').feePercent > proj.feePercent);
  assert.ok(by('channel-high-fee').expectedDemand > by('current').expectedDemand);
  c.alternatives.forEach(a => {
    assert.strictEqual(a.deltaVsCurrent, Math.round((a.expectedNet - c.baseNet) * 100) / 100);
    assert.ok(a.lossProbability >= 0 && a.lossProbability <= 100);
    assert.ok(a.cashNegativeProbability >= 0 && a.cashNegativeProbability <= 100);
  });
});

check('مقارنة: ترتيب بالدرجة المعلنة تنازليًا ورتب متسلسلة وأأمن نقدًا صحيح', () => {
  const c = E.supplierChannelCompare(proj, plan, { trials: 2000 });
  for (let i = 1; i < c.ranked.length; i++)
    assert.ok(c.ranked[i - 1].score >= c.ranked[i].score);
  assert.deepStrictEqual(c.ranked.map(a => a.rank), [1, 2, 3, 4, 5]);
  assert.strictEqual(c.bestByScore, c.ranked[0]);
  const minCash = Math.min(...c.alternatives.map(a => a.cashNegativeProbability));
  assert.strictEqual(c.safest.cashNegativeProbability, minCash);
  assert.strictEqual(c.bestExpected.expectedNet,
    Math.max(...c.alternatives.map(a => a.expectedNet)));
  assert.ok(c.criteria.includes('درجة معلنة') && c.limits.includes('لا توصية شراء'));
});

check('مقارنة: نفس البذرة تعيد نفس الاحتمالات حرفيًا', () => {
  const a = E.supplierChannelCompare(proj, plan, { trials: 1000, seed: 7 });
  const b = E.supplierChannelCompare(proj, plan, { trials: 1000, seed: 7 });
  assert.deepStrictEqual(a.alternatives.map(x => [x.medianNet, x.lossProbability, x.cashNegativeProbability]),
    b.alternatives.map(x => [x.medianNet, x.lossProbability, x.cashNegativeProbability]));
});

check('مقارنة: بديل المستخدم يحل محل الافتراضية مع بقاء الحالي', () => {
  const c = E.supplierChannelCompare(proj, plan, { trials: 1000, alternatives: [
    { name: 'موردي الحقيقي', kind: 'مورد', productCost: 150, leadTimeDays: 30 },
    { name: 'قناتي', kind: 'قناة', feePercent: 8, demandFactor: 1.25 }] });
  assert.strictEqual(c.custom, true);
  assert.strictEqual(c.alternatives.length, 3);
  assert.strictEqual(c.alternatives[1].name, 'موردي الحقيقي');
  assert.strictEqual(c.alternatives[1].productCost, 150);
  assert.ok(c.alternatives[1].expectedNet > c.baseNet);
  assert.strictEqual(c.alternatives[2].feePercent, 8);
  assert.ok(c.alternatives[1].source.includes('أدخلته أنت'));
});

check('بلا مدخلات صالحة: لا مقارنة ولا بدائل مختلقة', () => {
  for (const q of [{}, { sellPrice: 0, monthlyDemand: 300 }, { sellPrice: 399, monthlyDemand: 0 }]) {
    const c = E.supplierChannelCompare(q, E.currentPlan(q), { trials: 100 });
    assert.strictEqual(c.valid, false);
    assert.deepStrictEqual(c.alternatives, []);
  }
});

check('مدخلات شاذة: لا NaN/Infinity', () => {
  const walk = v => { if (typeof v === 'number') assert.ok(Number.isFinite(v));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(E.supplierChannelCompare(
    { sellPrice: 1e6, productCost: 1e5, monthlyDemand: 1e4, capital: -1000, currentStock: -50 },
    null, { trials: 100, alternatives: [{ name: 'شاذ', productCost: -5, feePercent: 500, demandFactor: 99 }] }));
  walk(E.supplierChannelCompare({ ...proj, returnRatePercent: 95, feePercent: 90 }, plan, { trials: 100 }));
});

check('عيوب bidi جهاز v57: عزل كل رقم ونسبة ومبلغ ومعادلة وقوس في السلاسل', () => {
  const js = read('public/intelligence.js'), css = read('public/platform.css');
  assert.ok(js.includes('const bidiRichText'));
  assert.ok(js.includes('class="bidi-iso"'));
  assert.ok(css.includes('.bidi-iso{unicode-bidi:isolate;white-space:nowrap}'));
  const chainSeg = js.slice(js.indexOf('function renderChain'), js.indexOf('function renderCompare'));
  assert.ok(!chainSeg.includes('arRichText('), 'السلاسل كلها بعزل bidi');
  assert.ok((chainSeg.match(/bidiRichText\(/g) || []).length >= 10);
  assert.ok(!chainSeg.includes("' + احتياطي"), 'لا علامة + منفصلة في مقدمة السلسلة');
  assert.ok(chainSeg.includes("x.unit === '%'") && chainSeg.includes("x.monitor.unit === '%'"),
    'نسبة العتبة ملتصقة برقمها');
  // الأنماط نفسها تغطي حالات الجهاز: ± و% يتيمة واشترِ وقوس و÷ ووحدة/أسبوع
  for (const frag of ['اشترِ', '±', '[÷×]', 'ج\\\\.م', 'وحدة'])
    assert.ok(js.includes(frag), frag);
});

check('واجهة ومذكرة وبحث يحملون المقارنة', () => {
  const js = read('public/intelligence.js'), core = read('public/platform-core.js');
  assert.ok(js.includes('renderCompare') && js.includes('compare: lastCompare'));
  assert.ok(js.includes('intelAltForm') && js.includes('platform-alternatives-v1'));
  assert.ok(core.includes('مقارنة موردين') && core.includes('بدائل'));
  const { decisionMemo } = require('../public/intelligence.js');
  const c = E.supplierChannelCompare(proj, plan, { trials: 1000 });
  const memo = decisionMemo({ business: 'مثال', compare: c, current: {} });
  assert.ok(memo.includes('مقارنة موردين/قنوات باحتمالات'));
  assert.ok(memo.includes('احتمال خسارة') && memo.includes('لا توصية شراء'));
  const docs = read('docs/sector-plan-v52-ar.md');
  assert.ok(docs.includes('v58 — مقارنة موردين/قنوات باحتمالات (منفذ)'));
});

console.log('sector-v58: ' + passed + '/' + passed);
