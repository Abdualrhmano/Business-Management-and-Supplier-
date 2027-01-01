// v28: قصّ التبويب الطرفي — أسهم في ممرات خارج الشريط، محاذاة طرفين، فراغات ذكاء القرار، «مفعلة»
const assert = require('assert');
const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');
const css = fs.readFileSync('public/platform.css', 'utf8');
const js = fs.readFileSync('public/platform.js', 'utf8');
const sw = fs.readFileSync('public/sw.js', 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log(name + ': ناجح'); }

check('السهمان في ممرّين جانبيين خارج الشريط فلا يغطيان تبويبًا', () => {
  assert.ok(css.includes('.tabbar-wrap{display:grid;grid-template-columns:44px minmax(0,1fr) 44px'), 'gutter grid');
  assert.ok(css.includes('.tabbar{grid-column:2;grid-row:1'), 'bar middle column');
  assert.ok(css.includes('.tabbar-scroll-btn{position:static;transform:none'), 'buttons not absolute overlay');
  assert.ok(css.includes('.tabbar-scroll-prev{grid-column:1;grid-row:1}'), 'prev gutter');
  assert.ok(css.includes('.tabbar-scroll-next{grid-column:3;grid-row:1}'), 'next gutter');
});
check('حشوة تبويب أضيق حتى تتسع الرئيسية والتسجيل كاملتين عند 988', () => {
  assert.ok(css.includes('.tabbar a{padding-inline:8px}'), 'tab padding');
  assert.ok(css.includes('padding-inline:16px}'), 'wrap padding');
});
check('محاذاة الاستقرار تعالج الطرفين وبلا استثناء موضع البداية', () => {
  assert.ok(!js.includes('if (max <= 4 || pos <= 4) return;'), 'no start exemption');
  assert.ok(js.includes('const br = bar.getBoundingClientRect(), L = br.left + 2, R = br.right - 2;'), 'both edges');
  assert.ok(js.includes('if (!best || best.score >= nowScore - 20) return;'), 'only clearly improving moves (v46 sliver cost)');
  assert.ok(js.includes('window.TawwarScheduleTabbarAlign = scheduleAlign;'), 'schedule exposed');
  assert.ok(js.includes('TawwarScheduleTabbarAlign'), 'route arrival aligns');
});
check('مرشحو المحاذاة من التبويب العابر فقط فلا قفز بعيد', () => {
  assert.ok(js.includes('const crossesEdge ='), 'crossing-only candidates');
});
check('«مفعلة» لا تلفّ وفراغات ذكاء القرار مملوءة', () => {
  assert.ok(css.includes('.sim-table th:first-child{white-space:nowrap;width:1%}'), 'shocks header');
  assert.ok(css.includes('.intel-actions .btn{flex:1 1 180px;white-space:nowrap}'), 'intel actions fill');
  assert.ok(css.includes('.intel-grid>article:last-child{grid-column:1/-1}'), 'alerts span');
});
check('النسخة v28 والأصول المرقّمة وعامل الخدمة', () => {
  assert.ok(html.includes('>v67<') && html.includes('platform.css?v=v67') && html.includes('platform.js?v=v67'));
  assert.ok(sw.includes('qarari-shell-v67'));
});
console.log('tabbar-edge v28: ' + passed + '/' + passed + ' ناجح');
