// v56: القطاع الخامس عرض ممول صفحة واحدة + صغائر جهاز v55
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

check('ختم v82 وكسر كاش وعامل خدمة ولوحة عرض ممول وطباعة', () => {
  const html = read('public/index.html'), sw = read('public/sw.js'), css = read('public/platform.css');
  assert.ok(html.includes('>v82<') && html.includes('إصدار v82') && html.includes('محسّن v82'));
  assert.ok(html.includes('جديد v82') && html.includes('intelOnePager') && html.includes('عرض ممول — صفحة واحدة'));
  assert.ok(sw.includes('qarari-shell-v82'));
  for (const a of ['platform.css', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v82'), a);
  assert.ok(css.includes('@media print') && css.includes('body.print-onepager #onePagerSheet'));
  assert.ok(css.includes('.onepager-kpis') && css.includes('.tpl-month-value'));
});

check('عرض: أرقامه من المحركات القائمة حرفيًا بلا رقم جديد', () => {
  const op = E.funderOnePager(proj, plan, { goalMonthlyNet: 10000 });
  assert.strictEqual(op.valid, true);
  assert.strictEqual(op.expectedNet, E.expectedMonthlyNet(proj, plan));
  assert.strictEqual(op.revenue, E.contributionWaterfall(proj, plan).revenue);
  const pa = E.planVsActual(proj, plan, []);
  const cash = op.sections.find(s => s.id === 'cash');
  assert.strictEqual(cash.rows[0].value, Math.round(pa.pinch.weakestCashMonth.cash * 100) / 100);
  assert.strictEqual(cash.rows[2].value, pa.pinch.reserveRecommended);
  const tpl = E.sectorTemplates(proj, plan);
  assert.strictEqual(cash.rows[3].value, tpl.reorder.orderValue);
  const drivers = op.sections.find(s => s.id === 'drivers');
  assert.ok(drivers.rows[0].label.includes(E.contributionWaterfall(proj, plan).biggestDrain.label));
  assert.strictEqual(op.sections.length, 5);
  console.log('  صافي ' + op.expectedNet + ' إيراد ' + op.revenue + ' وسيط ' + op.summary.netP50 +
    ' احتياطي ' + pa.pinch.reserveRecommended);
});

check('عرض: ملخص مُمرَّر يُستخدم كما هو وهدف واسترداد يدخلان', () => {
  const summary = { netP5: 1000, netP50: 9000, netP95: 20000, lossProbability: 5,
    cashNegativeProbability: 3, goal: { targetMonthlyNet: 10000, probabilityPercent: 40 },
    capitalRecovery: { byMonth6Percent: 80 } };
  const op = E.funderOnePager(proj, plan, { summary });
  assert.strictEqual(op.summary, summary);
  const prob = op.sections.find(s => s.id === 'probability');
  assert.ok(prob.rows.some(r => r.label.includes('الهدف') && r.value === 40));
  assert.ok(prob.rows.some(r => r.label.includes('استرداد') && r.value === 80));
  assert.ok(op.summarySource.includes('الحالي'));
});

check('عرض: مخاطر معلنة بعتبات ولا وعد عائد', () => {
  const bad = { ...proj, fixedMonthly: 90000, capital: 1000 };
  const op = E.funderOnePager(bad, E.currentPlan(bad), { trials: 2000 });
  assert.ok(op.expectedNet < 0);
  assert.ok(op.risks.some(r => r.includes('سالب')));
  assert.ok(op.limits.includes('لا وعد عائد') && op.limits.includes('لا عرض تمويل'));
  const noActual = E.funderOnePager(proj, plan, { trials: 2000 });
  assert.ok(noActual.risks.some(r => r.includes('لا فعلي أسبوعي')));
  const actual = E.funderOnePager(proj, plan, { trials: 2000,
    weeklyEntries: [{ week: 'أسبوع 1', orders: 70, sales: 27000, cash: 50000, spend: 1000 }] });
  assert.ok(!actual.risks.some(r => r.includes('لا فعلي أسبوعي')));
  assert.strictEqual(actual.sections.find(s => s.id === 'actual').rows[0].value, 1);
});

check('بلا مدخلات صالحة: لا عرض ولا أرقام مختلقة', () => {
  for (const q of [{}, { sellPrice: 0, monthlyDemand: 300 }, { sellPrice: 399, monthlyDemand: 0 }]) {
    const op = E.funderOnePager(q, E.currentPlan(q));
    assert.strictEqual(op.valid, false);
    assert.deepStrictEqual(op.sections, []);
  }
});

check('مدخلات شاذة: لا NaN/Infinity', () => {
  const walk = v => { if (typeof v === 'number') assert.ok(Number.isFinite(v));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  for (const q of [
    { sellPrice: 1e9, productCost: 1e8, monthlyDemand: 1e6, capital: -1000, currentStock: -50 },
    { ...proj, monthlyDemand: 0.001, capital: 0, returnRatePercent: 95, feePercent: 90 },
  ]) walk(E.funderOnePager(q, E.currentPlan(q), { trials: 1000 }));
});

check('صغائر جهاز: أرقام قوالب موحدة وقيم على أعمدة الموسمية', () => {
  const js = read('public/intelligence.js');
  assert.ok(js.includes('toArDigits') && js.includes('arRichText(action)'));
  assert.ok(js.includes('arPctHtml(x.discountPercent)'));
  assert.ok(js.includes('tpl-month-value') && js.includes('numHtml(m.demandUnits)'));
  assert.ok(js.includes('tpl-month-factor'));
});

check('واجهة ومذكرة ونص نسخ وبحث يحملون العرض', () => {
  const js = read('public/intelligence.js'), core = read('public/platform-core.js');
  assert.ok(js.includes('renderOnePager') && js.includes('onePager: lastOnePager'));
  assert.ok(js.includes('onePagerPrintBtn') && js.includes('onePagerCopyBtn'));
  assert.ok(core.includes('عرض ممول') && core.includes('صفحة واحدة'));
  const { decisionMemo, onePagerText } = require('../public/intelligence.js');
  const op = E.funderOnePager(proj, plan, { goalMonthlyNet: 10000 });
  const memo = decisionMemo({ business: 'مثال', onePager: op, current: {} });
  assert.ok(memo.includes('عرض ممول — صفحة واحدة'));
  assert.ok(memo.includes('لا وعد عائد'));
  const text = onePagerText(op, '2027-01-01');
  assert.ok(text.startsWith('# عرض ممول — صفحة واحدة'));
  assert.ok(text.includes('الصافي الشهري المتوقع'));
  assert.ok(text.includes('مخاطر معلنة'));
  const docs = read('docs/sector-plan-v52-ar.md');
  assert.ok(docs.includes('اكتملت القطاعات الخمسة') && docs.includes('قطاعات تالية مقترحة'));
});

console.log('sector-v56: ' + passed + '/' + passed);
