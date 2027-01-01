// v76: device-defect fixes (dynamic Arabic leaks, intel actions clip, LTR tabbar, brand duplicate) + admin view
const assert = require('assert');
const fs = require('fs');
const read = p => fs.readFileSync(p, 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('v76 stamps and cache', () => {
  const html = read('public/index.html'), sw = read('public/sw.js');
  assert.ok(html.includes('>v76<') && html.includes('إصدار v76') && html.includes('محسّن v76'));
  assert.ok(sw.includes('qarari-shell-v76') && sw.includes('i18n-en.js?v=v76'));
});

check('dynamic leak phrases in dictionary; letter-only boundaries; multi-pass', () => {
  const src = read('public/i18n-en.js');
  const dict = JSON.parse(src.match(/var DICT = (\{.*\});\nvar keys/s)[1]);
  for (const k of ['عدد احتمالات كافٍ لقراءة مستقرة','بلا معايرة فعلية بعد — سجّل أسابيعك لرفع الثقة','لم تدخل مرونة سالبة','لاقتراح','أسابيعك','لكل بُعد','صافي التدفق النقدي','مستحق العملاء الكلي','مستحق الموردين الكلي','والموردين'])
    assert.ok(dict[k] && !/[؀-ۿ]/.test(dict[k]), k);
  // phrase followed by Arabic punctuation must still match: boundaries are letters, not the whole block
  assert.ok(src.includes('u0621-\\\\u064A'), 'letter-only boundary');
  assert.ok(!src.includes('(?<![\\\\u0600-\\\\u06FF])'), 'old block boundary gone');
  assert.ok(src.includes('pass < 3'), 'multi-pass dynamic guard');
});

check('CSS pseudo content is English', () => {
  const css = read('public/platform.css');
  for (const line of css.split('\n')) if (line.includes('content:')) assert.ok(!/[؀-ۿ]/.test(line), line.trim());
  assert.ok(css.includes('content:"Platform guides"'));
});

check('brand not duplicated', () => {
  for (const f of ['index.html','guide.html','landing.html','privacy.html','terms.html','shop.html']) {
    const s = read('public/' + f);
    assert.ok(!s.includes('قراري Qarari') && !s.includes('قراري <span'), f);
  }
});

check('intel actions grid cannot clip or overlap', () => {
  const css = read('public/platform.css');
  assert.ok(css.includes('.intel-actions{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(215px,100%),1fr))'));
  assert.ok(css.includes('.intel-actions .btn{width:100%;min-width:0;white-space:normal'));
  assert.ok(css.includes('.intel-actions .intel-scen-label{display:flex;flex-direction:column'));
});

check('tabbar scroll logic is LTR-aware', () => {
  const js = read('public/platform.js');
  assert.ok(js.includes("const isLtr = () => !!(document.documentElement && document.documentElement.dir === 'ltr')"));
  assert.ok(js.includes('const posOf = max => isLtr() ? bar.scrollLeft'));
  assert.ok(js.includes('if (!isLtr() && bar.scrollWidth > bar.clientWidth)'));
  assert.ok(js.includes('bar.scrollLeft = isLtr() ? nextPos'));
});

check('admin view: route, tab, real local details, no secrets, no writes, honest limits', () => {
  const html = read('public/index.html'), js = read('public/platform.js');
  assert.ok(html.includes('data-view="admin"') && html.includes('data-tab="admin"') && html.includes('id="adminBody"'));
  assert.ok(js.includes("admin: 'لوحة الأدمن'"));
  const admin = js.slice(js.indexOf('v76 admin/owner view'));
  assert.ok(admin.includes('secret — value never shown'));
  assert.ok(admin.includes('not measured — there is no server or analytics'));
  assert.ok(admin.includes('Last export time: not recorded'));
  assert.ok(!admin.includes('localStorage.setItem') && !admin.includes('localStorage.removeItem'), 'admin never writes');
  assert.ok(!/visitor|revenue/i.test(admin.replace('No invented visitors, views or revenue.','').replace('Other visitors, page views, sign-ups and payments: not measured','')), 'no invented metrics');
  const core = require('../public/platform-core.js');
  const found = core.searchPlatform('admin', {});
  assert.ok(found.some(r => r.route === '#/admin'), JSON.stringify(found.slice(0,3)));
});

console.log('sector-v76 checks:', passed);
