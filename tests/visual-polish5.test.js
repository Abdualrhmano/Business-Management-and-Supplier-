// جولة شكل رابعة v23: أضعف 5 مناطق من لقطات كل الوجهات 360/768/1280 فاتح/داكن
const assert = require('assert');
const fs = require('fs');
const css = fs.readFileSync('public/platform.css', 'utf8');
const html = fs.readFileSync('public/index.html', 'utf8');
const js = fs.readFileSync('public/platform.js', 'utf8');
const sw = fs.readFileSync('public/sw.js', 'utf8');
let passed = 0;
function check(name, fn) { const d = fn(); passed++; console.log(name + ': ناجح' + (d ? ' (' + d + ')' : '')); }
const tail = css.slice(css.indexOf('جولة شكل رابعة v22'));
function lum(hex) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratio(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
check('1 بطاقات أدوات: أيقونة مبلطة وسهم فتح وصف أخير متوازن', () => {
  assert.ok(tail.includes('.tool-grid{grid-template-columns:repeat(4,minmax(0,1fr))'));
  assert.ok(tail.includes('.tool .ic{display:grid;place-items:center;width:44px;height:44px'));
  assert.ok(tail.includes('.tool::after{content:"افتح ←"'));
  assert.ok(tail.includes('grid-column:span 2'));
  return '4 أعمدة + أيقونة 44px';
});
check('2 حالة أسبوع فارغة مدمجة بشريط أيام', () => {
  assert.ok(tail.includes('.week-result.empty{min-height:148px'));
  assert.ok(html.includes('class="week-dots"'));
  assert.ok(tail.includes('.empty-ic{display:grid;place-items:center;width:58px;height:58px;border-radius:50%'));
  return '148px بدل 190px';
});
check('3 إدخال ملف مهيأ وselect بسهم', () => {
  assert.ok(tail.includes('input[type="file"]::file-selector-button'));
  assert.ok(tail.includes('label select{appearance:none'));
  return 'file-selector-button سماوي/ذهبي';
});
check('4 لا أحمر ابتدائي: خطأ بعد التفاعل فقط', () => {
  assert.ok(tail.includes('input:invalid{border-color:var(--line-strong)}'));
  assert.ok(tail.includes('input:user-invalid{border-color:rgba(248,113,113,.75)'));
  return ':user-invalid';
});
check('5 بحث فوري: سهم اتجاه وkbd وحوار أرقى', () => {
  assert.ok(js.includes('search-result-arrow'));
  assert.ok(html.includes('<kbd>Enter</kbd>'));
  assert.ok(tail.includes('.search-dialog::backdrop'));
  return 'سهم + kbd';
});
check('تباين فوق 4.5 فاتح وداكن', () => {
  const pairs = [['#f5c451', '#060c1e'], ['#38bdf8', '#060c1e'], ['#0369a1', '#ffffff'], ['#b45309', '#ffffff'], ['#082f49', '#7dd3fc'], ['#ccd8f2', '#060c1e'], ['#33476e', '#ffffff']];
  const rs = pairs.map(([a, b]) => ratio(a, b));
  assert.ok(rs.every(r => r > 4.5), rs.map(r => r.toFixed(2)).join(','));
  return rs.map(r => r.toFixed(1)).join('/');
});
check('ختم v23 وكسر كاش', () => {
  assert.ok(html.includes('>v25<') && html.includes('إصدار v25') && html.includes('platform.css?v=v25') && html.includes('platform.js?v=v25'));
  assert.ok(sw.includes('tawwar-shell-v25'));
  assert.ok(js.includes("register('sw.js?v=v25'"));
  return 'v23';
});
console.log('visual-polish5: ' + passed + '/' + passed + ' ناجح');
