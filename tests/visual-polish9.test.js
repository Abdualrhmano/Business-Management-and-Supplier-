// v26: إصلاح فحص جهاز v25 — ترويسة بلا تراكب، بانر داخل التدفق، مفاتيح تبديل، خط 90–150 ظاهر
const assert = require('assert');
const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');
const css = fs.readFileSync('public/platform.css', 'utf8');
const a11y = fs.readFileSync('public/accessibility.js', 'utf8');
const sw = fs.readFileSync('public/sw.js', 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log(name + ': ناجح'); }

check('ختم v26 وكسر كاش', () => {
  assert.ok(html.includes('>v26<') && html.includes('platform.css?v=v26') && html.includes('accessibility.js?v=v26'));
  assert.ok(sw.includes('tawwar-shell-v26'));
});
check('أحجام خط 90/100/112/125/150 كلها خيارات ظاهرة ومقبولة', () => {
  for (const v of ['90', '100', '112', '125', '150'])
    assert.ok(html.includes('name="a11yFont" value="' + v + '"'), 'font ' + v);
  assert.ok(a11y.includes('[90, 100, 112, 125, 150]'), 'js validation');
  assert.ok(html.includes('[90,100,112,125,150]'), 'inline apply');
  assert.ok(css.includes('html[data-a11y-font="90"]{font-size:14.4px}'), 'css 90');
  assert.ok(css.includes('html[data-a11y-font="150"]{font-size:24px}'), 'css 150');
  assert.ok(css.includes('.a11y-font-row{display:grid;grid-template-columns:repeat(5,1fr)'), 'grid all visible');
});
check('ترويسة بلا تراكب عند الضيق وسهولة الاستخدام ظاهرة', () => {
  assert.ok(css.includes('.main-nav{flex:1 1 auto;min-width:0;overflow:hidden'), 'nav shrinks');
  assert.ok(css.includes('@media (max-width:1180px)') && css.includes('.main-nav .nav-tier-2{display:none}'), 'tier2 hidden');
  assert.ok(css.includes('@media (max-width:820px)') && css.includes('.main-nav{display:none}'), 'nav hidden narrow');
  assert.ok(html.includes('aria-label="سهولة الاستخدام"'), 'a11y labelled when icon-only');
});
check('دعوة الجولة داخل التدفق لا تغطي محتوى', () => {
  assert.ok(html.indexOf('id="tourBanner"') > html.indexOf('</header>'), 'banner after header in flow');
  assert.ok(html.indexOf('id="tourBanner"') < html.indexOf('<main'), 'banner before main');
  assert.ok(css.includes('.tour-banner{position:static'), 'static banner');
});
check('مفاتيح تبديل كبيرة واضحة الحالة', () => {
  assert.ok(css.includes('.a11y-toggle input[type="checkbox"]{appearance:none'), 'switch');
  assert.ok(css.includes('width:58px;height:34px'), 'switch size');
  assert.ok(css.includes('content:"مفعّل"') && css.includes('content:"مطفأ"'), 'state text');
});
check('لوحة بعمودين بلا تمرير داخلي عند ارتفاع الجهاز', () => {
  assert.ok(css.includes('.a11y-dialog[open]{display:grid;grid-template-columns:1fr 1fr'), 'two columns');
  assert.ok(css.includes('scrollbar-width:thin'), 'clear scroll when needed');
});
console.log('visual-polish9: ' + passed + '/' + passed);
