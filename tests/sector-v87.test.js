// v87: weekly-log integrity — a negative number explains itself in-page
// instead of a silent native bubble, and logging the same week twice
// updates it instead of doubling it in averages, plan-vs-actual and
// calibration. Already-duplicated logs count each week once.
const assert = require('assert');
const fs = require('fs');
const Core = require('../public/platform-core.js');
const Sim = require('../public/sim-engine.js');
const read = p => fs.readFileSync(p, 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('v87 stamps and cache', () => {
  const html = read('public/index.html'), sw = read('public/sw.js');
  assert.ok(html.includes('>v87<') && html.includes('إصدار v87'));
  assert.ok(sw.includes('qarari-shell-v87') && sw.includes('i18n-en.js?v=v87'));
  assert.ok(!html.includes('v86') && !sw.includes('qarari-shell-v86'));
});

check('weekly form validates in-page, naming the field', () => {
  const html = read('public/index.html'), js = read('public/platform.js');
  assert.ok(html.includes('<form id="weeklyForm" class="panel form-panel" novalidate>'));
  assert.ok(js.includes('const WEEK_LABELS'));
  assert.ok(js.includes("sales: 'مبيعات الأسبوع'") && js.includes('لا يقبل قيمة سالبة'));
  assert.ok(js.includes("bad.forEach(b => { const el = form.elements[b.field]; if (el) el.setAttribute('aria-invalid', 'true'); })"));
  assert.ok(js.includes('لم يُحفظ شيء، عدّل الرقم ثم اضغط الزر مرة أخرى'));
});

check('same week updates instead of duplicating', () => {
  const js = read('public/platform.js');
  assert.ok(js.includes('const dupAt = list.findIndex'));
  assert.ok(js.includes('if (dupAt >= 0) list[dupAt] = entry; else list.push(entry);'));
  assert.ok(js.includes('الأسبوع ده كان مسجلًا من قبل — حدّثته بالأرقام الجديدة بدل تكراره'));
  assert.ok(js.includes("while (list.some(x => String(x.week || '').trim() === 'أسبوع ' + n)) n++;"));
});

check('duplicated log counts once in weekly analysis', () => {
  const dup = [
    { week: '2027-W01', orders: 10, sales: 3990, spend: 500 },
    { week: '2027-W01', orders: 20, sales: 8000, spend: 600 },
    { week: '2027-W02', orders: 30, sales: 12000, spend: 700 }];
  const a = Core.analyzeWeeklyLog(dup, {});
  assert.strictEqual(a.weeks, 2);
  assert.strictEqual(a.avgOrders, 25);
  assert.strictEqual(a.totals.sales, 20000);
});

check('duplicated log counts once in plan vs actual', () => {
  const proj = { sellPrice: 399, productCost: 180, monthlyDemand: 300, marketingBudget: 5000 };
  const dup = [
    { week: '2027-W01', orders: 10, sales: 3990 },
    { week: '2027-W01', orders: 20, sales: 8000 }];
  const pa = Sim.planVsActual(proj, null, dup);
  assert.strictEqual(pa.weeks, 1);
  assert.strictEqual(pa.rows[0].orders, 20);
  assert.strictEqual(pa.rows[0].sales, 8000);
});

check('intelligence and calibration dedupe by week', () => {
  const intel = read('public/intelligence.js'), sim = read('public/sim-engine.js');
  assert.ok(intel.includes('أسبوع مسجل مرتين يصل كل تحليل مرة واحدة'));
  assert.ok(sim.includes('المعايرة لا ترى الأسبوع المكرر مرتين'));
});

check('new messages translate to English', () => {
  const i18n = read('public/i18n-en.js');
  for (const s of ["\"مبيعات الأسبوع\": \"Week's sales\"",
    '"طلبات الأسبوع": "Week orders"',
    'That week was already logged — I updated it with the new numbers'])
    assert.ok(i18n.includes(s), s);
});

console.log('sector-v87: ' + passed + ' checks passed');
