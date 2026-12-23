// v24: عيوب فحص جهاز v23 عند 988×567 — فراغ بطاقة 13، كسر رقم 04، رابط تذييل مشوّش
const assert = require('assert');
const fs = require('fs');
const css = fs.readFileSync('public/platform.css', 'utf8');
const html = fs.readFileSync('public/index.html', 'utf8');
const js = fs.readFileSync('public/platform.js', 'utf8');
const sw = fs.readFileSync('public/sw.js', 'utf8');
let passed = 0;
function check(name, fn) { const d = fn(); passed++; console.log(name + ': ناجح' + (d ? ' (' + d + ')' : '')); }
const tail = css.slice(css.indexOf('v24: عيوب فحص جهاز v23'));
assert.ok(tail.length > 500, 'كتلة v24 موجودة');
check('1 فراغ أسفل بطاقة 13 مقلّص مع بقاء التنقل', () => {
  assert.ok(tail.includes('main>#home:not([hidden]){padding-bottom:8px}'));
  assert.ok(tail.includes('main:has(>#home:not([hidden])) .tabbar{margin-bottom:0}'));
  assert.ok(tail.includes('main:has(>#home:not([hidden])) .app-shell{padding-bottom:0;min-height:0}'));
  assert.ok(tail.includes('.seo-links::before{flex-basis:auto'));
  assert.ok(html.includes('class="tabbar" id="tabbar"'), 'شريط التنقل باقٍ');
  assert.ok(tail.includes('.tabbar-wrap.tabbar-hidden{height:0'));
  return 'هيرو 20→8 + تبويبات بلا هامش + أدلة على سطر واحد';
});
check('2 بطاقة 13 أفقية مدمجة بلا فراغ سفلي', () => {
  assert.ok(tail.includes('grid-template-areas:"top title link" "top desc link"'));
  assert.ok(tail.includes('.task-grid .task:last-child p{flex:none}'));
  assert.ok(tail.includes('.task-grid .task:last-child .task-link{grid-area:link'));
  return '215px عمودية → أفقية مدمجة';
});
check('3 رقم المرحلة لا ينكسر أبدًا', () => {
  assert.ok(tail.includes('.stage-rail b{white-space:nowrap;direction:ltr;unicode-bidi:isolate}'));
  assert.ok(tail.includes('.stage-rail-compact b{flex:0 0 auto;min-width:2ch'));
  assert.ok(tail.includes('.stage-rail-compact span{min-width:0'));
  return '04 ثابت العرض سطر واحد';
});
check('4 رابط تذييل وأدلة نظيف بلا فواصل شاردة', () => {
  assert.ok(!html.includes('</a> · <a'), 'لا فواصل نصية بين حبوب الأدلة');
  assert.ok(tail.includes('.footer-nav a:hover{color:var(--sky);background:var(--sky-soft)}'));
  assert.ok(tail.includes('html[data-theme="light"] .footer-nav a:hover{color:#0369a1'));
  return 'hover سماوي بخلفية ناعمة فاتح/داكن';
});
check('ختم v24 وكسر كاش', () => {
  assert.ok(html.includes('>v24<') && html.includes('إصدار v24') && html.includes('platform.css?v=v24') && html.includes('platform.js?v=v24'));
  assert.ok(sw.includes('tawwar-shell-v24'));
  assert.ok(js.includes("register('sw.js?v=v24'"));
  assert.ok(!html.includes('?v=v23') && !sw.includes('v23'));
  return 'v24';
});
console.log('visual-polish8: ' + passed + '/' + passed + ' ناجح');
