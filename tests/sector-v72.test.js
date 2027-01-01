// v72: حساسية رأس المال والاحتياطي من الفعلي الأسبوعي + صفر مدمج بصريًا
const assert = require('assert');
const fs = require('fs');
const read = p => fs.readFileSync(p, 'utf8');
const E = require('../public/sim-engine.js');
const proj = { sellPrice: 399, productCost: 180, packaging: 10, shipping: 40, feeFixed: 5,
  adPerSale: 25, feePercent: 2.5, returnRatePercent: 10, monthlyDemand: 300, capacity: 600,
  marketingBudget: 5000, fixedMonthly: 8000, capital: 60000, currentStock: 120,
  leadTimeDays: 7, elasticity: -1.2, holdingRatePercent: 25, orderCost: 200,
  seasonality: 'ثابتة' };
const plan = E.currentPlan(proj);
const cap = [63000, 65000, 67000, 69000, 65000, 63000, 67000, 69000];
const res = [8000, 9000, 10000, 9000, 8000, 9000, 10000, 9000];
const weeks = cap.map((v, i) => ({ week: 'أسبوع ' + (i + 1), orders: 70,
  sales: 70 * 399, cash: v, reserveActual: res[i] }));
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('ختم v79 وكسر كاش وعامل خدمة ولوحة حساسية', () => {
  const html = read('public/index.html'), sw = read('public/sw.js'),
    css = read('public/platform.css');
  assert.ok(html.includes('>v79<') && html.includes('إصدار v79') && html.includes('محسّن v79'));
  assert.ok(html.includes('جديد v79') && html.includes('intelCapitalReserve') &&
    html.includes('حساسية رأس المال والاحتياطي من فعليّك الأسبوعي'));
  assert.ok(html.includes('name="capitalActual"') && html.includes('name="reserveActual"'));
  assert.ok(sw.includes('qarari-shell-v79'));
  for (const a of ['platform.css', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v79'), a);
  assert.ok(css.includes('.intel-capital-reserve-panel') && css.includes('.capital-reserve-table'));
});

check('بلا أسابيع: لا معايرة مختلقة وحساسية حول الحالي فقط', () => {
  const c = E.capitalReserveSensitivity(proj, plan, { weeklyEntries: [], trials: 500 });
  assert.strictEqual(c.valid, true);
  assert.strictEqual(c.status, 'insufficient');
  assert.strictEqual(c.proposal, null);
  assert.strictEqual(c.applied, false);
  assert.ok(c.note.includes('لا معايرة مختلقة'));
  assert.strictEqual(c.scenarios.length, 5);
  assert.ok(!c.scenarios.some(s => s.id === 'proposed'));
});

check('٣ أسابيع لا تكفي لأي بُعد', () => {
  const c = E.capitalReserveSensitivity(proj, plan,
    { weeklyEntries: weeks.slice(0, 3), trials: 500 });
  assert.strictEqual(c.status, 'insufficient');
  assert.strictEqual(c.capital.proposed, null);
  assert.strictEqual(c.reserve.proposed, null);
});

check('بُعد واحد جاهز: جزئي والمقترح يبقي الآخر على الحالي', () => {
  const capOnly = weeks.map(w => ({ week: w.week, cash: w.cash }));
  const c = E.capitalReserveSensitivity(proj, plan, { weeklyEntries: capOnly, trials: 500 });
  assert.strictEqual(c.status, 'partial');
  assert.strictEqual(c.capital.ready, true);
  assert.strictEqual(c.reserve.ready, false);
  const prop = c.scenarios.find(s => s.id === 'proposed');
  assert.strictEqual(prop.reserve, 0);
  assert.strictEqual(c.proposal.reserve, null);
});

check('٨ أسابيع: معايرة كاملة بأرقام المثال', () => {
  const c = E.capitalReserveSensitivity(proj, plan, { weeklyEntries: weeks, trials: 1000 });
  assert.strictEqual(c.status, 'full');
  assert.strictEqual(c.capital.observedMean, 66000);
  assert.strictEqual(c.capital.proposed, 64000);
  assert.strictEqual(c.capital.deltaPercent, 6.67);
  assert.strictEqual(c.reserve.observedMean, 9000);
  assert.strictEqual(c.reserve.proposed, 6000);
  assert.strictEqual(c.reserve.deltaPercent, null); // لا فرق نسبي عن صفر معلن
  const prop = c.scenarios.find(s => s.id === 'proposed');
  assert.strictEqual(prop.available, 70000);
  assert.strictEqual(prop.coverageMonths, 5.18);
});

check('انكماش المقترح بين الحالي والمشاهد', () => {
  const c = E.capitalReserveSensitivity(proj, plan, { weeklyEntries: weeks, trials: 500 });
  assert.ok(c.capital.proposed > 60000 && c.capital.proposed < c.capital.observedMean);
  assert.ok(c.reserve.proposed > 0 && c.reserve.proposed < c.reserve.observedMean);
});

check('الحالي يطابق expectedMonthlyNet والربح ثابت في كل السيناريوهات', () => {
  const c = E.capitalReserveSensitivity(proj, plan, { weeklyEntries: weeks, trials: 500 });
  assert.strictEqual(c.current.net, E.expectedMonthlyNet(proj, plan));
  assert.strictEqual(c.current.net, 13236.5);
  for (const s of c.scenarios) {
    assert.strictEqual(s.net, c.current.net);
    assert.strictEqual(s.deltaVsCurrent, 0);
    assert.strictEqual(s.lossProbability, c.current.lossProbability);
  }
});

check('حساسية سيولة باتجاهيها وعتبات متسقة', () => {
  // رأس مال صغير: السيولة تتحرك فعلًا مع رأس المال والاحتياطي
  const small = { ...proj, capital: 10000 };
  const c = E.capitalReserveSensitivity(small, plan, { weeklyEntries: [], trials: 4000 });
  const by = id => c.scenarios.find(s => s.id === id);
  assert.strictEqual(c.current.cashNegativeProbability, 100); // متاح ١٠٠٠٠ < خروج ١٣٥٠٢٫٥
  assert.strictEqual(by('capital-up').capital, 12500);
  assert.ok(by('reserve-up').available > c.flip.monthlyOutflow);
  assert.ok(by('reserve-up').cashNegativeProbability < 100);
  assert.ok(by('reserve-up').cashNegDeltaPoints < 0);
  assert.strictEqual(c.flip.monthlyOutflow, 13502.5);
  assert.strictEqual(c.flip.reserveToCoverOutflow, 3502.5);
  assert.strictEqual(c.flip.availableForCashNeg10, 13502.5);
  assert.strictEqual(c.flip.extraForCashNeg10, 3502.5);
  assert.strictEqual(c.flip.coverageMonthsCurrent, 0.74);
  assert.strictEqual(c.flip.breakEvenDemand, 151.49);
  // عند عتبة المتاح لاحتمال ١٠٪ يتحقق الهدف فعلًا
  const at = E.capitalReserveSensitivity(
    { ...proj, capital: c.flip.availableForCashNeg10 }, plan,
    { weeklyEntries: [], trials: 4000 });
  assert.ok(at.current.cashNegativeProbability <= 10,
    at.current.cashNegativeProbability);
});

check('صفر معلن: خطوة شهر التزامات معلنة بدل نسبة من صفر', () => {
  const c = E.capitalReserveSensitivity({ ...proj, capital: 0, fixedMonthly: 0 },
    plan, { weeklyEntries: [], trials: 1000 });
  const by = id => c.scenarios.find(s => s.id === id);
  assert.strictEqual(by('capital-up').name, 'رأس مال أعلى شهر التزامات');
  assert.strictEqual(by('capital-up').available, c.flip.monthlyOutflow);
  assert.strictEqual(by('capital-down').available, 0);
  assert.strictEqual(c.current.cashNegativeProbability, 100);
  assert.ok(by('capital-up').cashNegativeProbability <
    c.current.cashNegativeProbability);
});

check('مصادر مشاهدة تُقبل: صريح ونقد آخر الأسبوع، وصفر نقد لا يُحسب', () => {
  const explicit = weeks.map((w, i) => ({ week: w.week,
    capitalActual: cap[i], reserveActual: res[i] }));
  const c = E.capitalReserveSensitivity(proj, plan, { weeklyEntries: explicit, trials: 500 });
  assert.strictEqual(c.capital.observedMean, 66000);
  assert.strictEqual(c.rows[0].capitalSource, 'رأس مال/نقد متاح سجلته');
  const c2 = E.capitalReserveSensitivity(proj, plan, { weeklyEntries: weeks, trials: 500 });
  assert.strictEqual(c2.rows[0].capitalSource, 'نقد آخر الأسبوع سجلته');
  const zeroCash = weeks.map(w => ({ week: w.week, cash: 0 }));
  const c3 = E.capitalReserveSensitivity(proj, plan, { weeklyEntries: zeroCash, trials: 200 });
  assert.strictEqual(c3.capital.weeks, 0);
  assert.strictEqual(c3.status, 'insufficient');
});

check('نفس البذرة تعيد الاحتمالات حرفيًا', () => {
  const a = E.capitalReserveSensitivity({ ...proj, capital: 10000 }, plan,
    { weeklyEntries: weeks, trials: 1000 });
  const b = E.capitalReserveSensitivity({ ...proj, capital: 10000 }, plan,
    { weeklyEntries: weeks, trials: 1000 });
  assert.deepStrictEqual(a.scenarios.map(s => s.cashNegativeProbability),
    b.scenarios.map(s => s.cashNegativeProbability));
  assert.deepStrictEqual(a.scenarios.map(s => s.medianMinCash),
    b.scenarios.map(s => s.medianMinCash));
});

check('اقتراح بموافقة بلا تطبيق ومدخلاتك لا تتغير', () => {
  const before = JSON.stringify(proj);
  const c = E.capitalReserveSensitivity(proj, plan, { weeklyEntries: weeks, trials: 500 });
  assert.strictEqual(c.applied, false);
  assert.strictEqual(c.requiresApproval, true);
  assert.strictEqual(c.proposal.applied, false);
  assert.strictEqual(JSON.stringify(proj), before);
});

check('نقد ١٠٠٪ برأس مال واحتياطي صفر مع تفسير', () => {
  const c = E.capitalReserveSensitivity({ ...proj, capital: 0 }, plan,
    { weeklyEntries: weeks, trials: 500 });
  assert.strictEqual(c.current.cashNegativeProbability, 100);
  assert.ok(c.cashExplanation.includes('رأس مالك واحتياطيّك المعلنين صفر'));
});

check('شاذات بلا NaN/Infinity ومدخلات غير صالحة', () => {
  const bad = E.capitalReserveSensitivity({ sellPrice: 0, monthlyDemand: 0 }, null, {});
  assert.strictEqual(bad.valid, false);
  const junk = [{}, null, { cash: -5, reserveActual: -2 },
    { capitalActual: 1e12, reserveActual: 1e12 }, ...weeks];
  const c = E.capitalReserveSensitivity(proj, plan, { weeklyEntries: junk, trials: 500 });
  const flat = JSON.stringify(c);
  assert.ok(!flat.includes('NaN') && !flat.includes('Infinity'));
  assert.ok(c.rejectedCount >= 2);
});

check('ملحوظة جهاز v71: صفر مدمج بصريًا بلا فقد وضوح', () => {
  const css = read('public/platform.css'), intel = read('public/intelligence.js');
  assert.ok(css.includes('.zero-digit{font-size:1.05em;font-weight:600;font-family:inherit'));
  assert.ok(!css.includes('.zero-digit{font-size:1.25em'));
  assert.ok(intel.includes('class="zero-digit">0</span>'));
});

check('واجهة ومذكرة وبحث ووثيقة', () => {
  const intel = read('public/intelligence.js'), core = read('public/platform-core.js'),
    doc = read('docs/sector-plan-v52-ar.md'), js = read('public/platform.js');
  assert.ok(intel.includes('renderCapitalReserve') && intel.includes('capitalReserveSensitivity'));
  assert.ok(intel.includes('حساسية رأس المال والاحتياطي من فعليّك الأسبوعي'));
  assert.ok(intel.includes('capitalReserve: lastCapitalReserve'));
  assert.ok(core.includes('حساسية رأس مال احتياطي') && core.includes('مقترح احتياطي'));
  assert.ok(js.includes('capitalActual: o.capitalActual') && js.includes('reserveActual: o.reserveActual'));
  assert.ok(doc.includes('v72') && doc.includes('capitalReserveSensitivity'));
});

console.log('sector-v72: ' + passed + '/' + passed + ' ناجح');
