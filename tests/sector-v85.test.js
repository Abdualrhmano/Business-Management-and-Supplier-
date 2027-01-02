// v87: device notes from v84 — comparison-table headers wrap inside
// their column, literal translations read correctly (offer demand,
// cannibalization, net new demand, payback not paid back, lower/higher
// by one month of commitments, bringing forward next month's budget),
// units pluralise after numbers, and chain/alert figures carry
// thousand separators.
const assert = require('assert');
const fs = require('fs');
const read = p => fs.readFileSync(p, 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('v87 stamps and cache', () => {
  const html = read('public/index.html'), sw = read('public/sw.js');
  assert.ok(html.includes('>v87<') && html.includes('إصدار v87'));
  assert.ok(sw.includes('qarari-shell-v87') && sw.includes('i18n-en.js?v=v87'));
  assert.ok(!html.includes('v84') && !sw.includes('qarari-shell-v84'));
});

check('comparison headers wrap, timing tag wraps', () => {
  const css = read('public/platform.css');
  assert.ok(css.includes('.cmp-table th{white-space:normal;overflow-wrap:break-word}'));
  assert.ok(css.includes('.intel-table .timing-tag{white-space:normal'));
  assert.ok(css.includes('.intel-table caption{max-width:100%'));
});

check('literal translations fixed in dictionary', () => {
  const i18n = read('public/i18n-en.js');
  for (const s of ['"طلب عرض": "offer demand"', '"أكل": "cannibalization"',
    '"صافي جديد": "net new demand"', '"استرداد": "payback"',
    '"لا يسترد": "not paid back"',
    '"رأس مال أعلى شهر التزامات": "capital higher by one month of commitments"',
    '"تقديم ميزانية الشهر التالي": "bringing forward next month\'s budget"'])
    assert.ok(i18n.includes(s), s);
  for (const s of ['"أكل": "Food"', '"لا يسترد": "Non-refundable"',
    '"استرداد": "Refund"', '"أقل": "Less"', '"أعلى": "Highest"',
    '"يوم": "Day"', '"وحدة": "Unit"', '"شهر": "Month"', '"نقطة": "Point"'])
    assert.ok(!i18n.includes(s), 'gone: ' + s);
});

check('units pluralise and figures group, years and CSV bare', () => {
  global.window = global;
  global.document = { documentElement: {}, title: '', querySelectorAll: () => [], body: null, readyState: 'complete' };
  global.navigator = {};
  delete require.cache[require.resolve('../public/i18n-en.js')];
  require('../public/i18n-en.js');
  const t = window.QarariI18n.translateText;
  assert.strictEqual(t('مهلة ١٤ يوم'), 'Lead time 14 days');
  assert.strictEqual(t('300 وحدة'), '300 units');
  assert.strictEqual(t('9 شهر'), '9 months');
  assert.strictEqual(t('رسوم −2 نقطة'), 'Fees −2 points');
  assert.strictEqual(t('1 يوم'), '1 day');
  assert.strictEqual(t('قيمة الطلب 37830 ج.م'), 'Order value 37,830 EGP');
  assert.ok(t('صافي 1900.33').includes('1,900.33'));
  assert.ok(t('في 2027').includes('2027') && !t('في 2027').includes('2,027'));
  assert.ok(t('37830', true).includes('37830'), 'CSV plain keeps bare number');
  assert.strictEqual(t('طلب عرض 282 وحدة/شهر'), 'offer demand 282 units/month');
  assert.strictEqual(t('أكل 10%'), 'cannibalization 10%');
});

console.log(passed + ' checks passed');
