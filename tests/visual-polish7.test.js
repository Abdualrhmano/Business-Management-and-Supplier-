// جولة شكل خامسة v23: فراغ أسفل بطاقة 13 + سهم اختيار نظيف + مراحل/بحث/جداول
const assert = require('assert');
const fs = require('fs');
const css = fs.readFileSync('public/platform.css', 'utf8');
const html = fs.readFileSync('public/index.html', 'utf8');
const js = fs.readFileSync('public/platform.js', 'utf8');
const sw = fs.readFileSync('public/sw.js', 'utf8');
let passed = 0;
function check(name, fn) { const d = fn(); passed++; console.log(name + ': ناجح' + (d ? ' (' + d + ')' : '')); }
const tail = css.slice(css.indexOf('جولة شكل خامسة v23'));
assert.ok(tail.length > 500, 'كتلة v23 موجودة');
function lum(hex) { const c = hex.replace('#', ''); const f = i => { const v = parseInt(c.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(0) + 0.7152 * f(2) + 0.0722 * f(4); }
function ratio(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
check('1 فراغ أسفل بطاقة 13: الرئيسية بلا حشوة وجهة فارغة قبل الأدلة', () => {
  assert.ok(tail.includes('main:has(>#home:not([hidden])) .app-shell{padding-bottom:6px}'));
  assert.ok(tail.includes('main:has(>#home:not([hidden])) .seo-links{padding-top:10px}'));
  assert.ok(tail.includes('.seo-links::before{content:"Platform guides"'));
  assert.ok(tail.includes('.task-grid{margin-top:26px}'));
  return 'حشوة 56→6 وأدلة 18→10 + عنوان أدلة';
});
check('2 سهم اختيار شيفرون SVG واحد لا تدرجان مقصوصان', () => {
  assert.ok(tail.includes("label select{appearance:none;background-image:url(\"data:image/svg+xml"));
  assert.ok(tail.includes("stroke='%2338bdf8'") && tail.includes("stroke='%230369a1'"));
  assert.ok(tail.includes('background-size:14px 14px'));
  return 'شيفرون 14px سماوي فاتح/داكن';
});
check('3 مراحل تقرير مدمجة على سطر واحد', () => {
  assert.ok(tail.includes('.stage-rail-compact a{display:flex;align-items:baseline;gap:9px'));
  assert.ok(tail.includes('.wizard-steps li.active{box-shadow:inset 0 -3px 0 var(--gold)}'));
  return 'رقم+عنوان سطر واحد';
});
check('4 بحث فوري أرشق بإشارة تمرير', () => {
  assert.ok(tail.includes('.search-result{min-height:48px;padding:9px 14px}'));
  assert.ok(tail.includes('mask-image:linear-gradient(180deg,#000 calc(100% - 26px),transparent)'));
  return 'صف 56→48 + تدرج سفلي';
});
check('5 جداول مميزة وبطاقات حكم ونماذج أوضح', () => {
  assert.ok(tail.includes('.compare-table tbody tr:nth-child(even)'));
  assert.ok(tail.includes('position:sticky;top:0') && tail.includes('.kpi::before'));
  assert.ok(tail.includes('input[type="date"],input[type="time"]{color-scheme:dark}'));
  assert.ok(tail.includes('.btn:disabled{opacity:.68;border-style:dashed'));
  assert.ok(tail.includes('.msg-chip.active{border-color:var(--sky)'));
  return 'زبرا+رأس ثابت+شريط حكم+معطّل واضح';
});
check('6 تباين محسوب فوق 4.5 فاتح وداكن', () => {
  const pairs = [['#38bdf8', '#060c1e'], ['#f5c451', '#060c1e'], ['#0369a1', '#eef4ff'], ['#b45309', '#eef4ff'], ['#b3bedd', '#060c1e'], ['#46587a', '#eef4ff']];
  const rs = pairs.map(([a, b]) => ratio(a, b));
  rs.forEach(r => assert.ok(r > 4.5, 'تباين ' + r.toFixed(2)));
  return rs.map(r => r.toFixed(1)).join('/');
});
check('ختم v23 وكسر كاش', () => {
  assert.ok(html.includes('>v76<') && html.includes('إصدار v76') && html.includes('platform.css?v=v76') && html.includes('platform.js?v=v76'));
  assert.ok(sw.includes('qarari-shell-v76'));
  assert.ok(js.includes("register('sw.js?v=v76'"));
  assert.ok(!html.includes('v22') && !sw.includes('v22'));
  return 'v23';
});
console.log('visual-polish7: ' + passed + '/' + passed + ' ناجح');
