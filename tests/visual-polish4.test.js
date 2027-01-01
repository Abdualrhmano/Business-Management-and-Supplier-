// جولة شكل رابعة v20: ملاحظات فحص جهاز v19 الثلاث
const assert = require('assert');
const fs = require('fs');
const css = fs.readFileSync('public/platform.css', 'utf8');
const html = fs.readFileSync('public/index.html', 'utf8');
const js = fs.readFileSync('public/platform.js', 'utf8');
const sw = fs.readFileSync('public/sw.js', 'utf8');
let passed = 0;
function check(name, fn) { const d = fn(); passed++; console.log(name + ': ناجح' + (d ? ' (' + d + ')' : '')); }
const tail = css.slice(css.indexOf('ملاحظات فحص الجهاز الثلاث'));
check('1 تبويب أقصى اليسار: تدرّج اتجاهي أضيق وحشوة أقل ومحاذاة حد', () => {
  assert.ok(tail.includes('.tabbar{padding-inline:10px;scroll-padding-inline:48px}'));
  assert.ok(tail.includes('.tabbar-wrap::before,.tabbar-wrap::after{width:40px;opacity:0'));
  assert.ok(tail.includes('.tabbar-wrap.can-scroll-start::before{opacity:1}'));
  assert.ok(tail.includes('.tabbar-wrap.can-scroll-end::after{opacity:1}'));
  assert.ok(js.includes('function alignTabbarEdge()') && js.includes('window.TawwarAlignTabbarEdge'));
  assert.ok(js.includes("wrap.classList.toggle('can-scroll-end', !next.hidden || s.end > 1)"), 'v46: fade also when edge tab crosses at max scroll');
  assert.ok(js.includes("bar.style.scrollBehavior = 'auto'"), 'كشف نموذج RTL بلا نعومة');
  return 'تدرّج 40px اتجاهي + align عند الاستقرار';
});
check('2 حبة مسار التنقل على قد المحتوى', () => {
  assert.ok(tail.includes('.view-bar{width:fit-content;max-width:100%}'));
  return 'fit-content';
});
check('3 فراغ يسار المزيج: آخر فردي يمتد بعرض الصف', () => {
  assert.ok(tail.includes('#projectModelForm .row>label:last-child:nth-child(odd){grid-column:1/-1}'));
  return 'mixFocus بعرض الصف';
});
check('ختم v20 وكسر كاش', () => {
  assert.ok(html.includes('>v71<') && html.includes('إصدار v71') && html.includes('platform.css?v=v71') && html.includes('platform.js?v=v71'));
  assert.ok(sw.includes('qarari-shell-v71'));
  assert.ok(js.includes("register('sw.js?v=v71'"));
  return 'v20';
});
console.log('visual-polish4: ' + passed + '/' + passed + ' ناجح');
