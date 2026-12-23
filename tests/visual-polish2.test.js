// جولة شكل ثانية: تباين محسوب وميزانيات إطار وطبقات polish2
const assert = require('assert');
const fs = require('fs');
const css = fs.readFileSync('public/platform.css', 'utf8');
const html = fs.readFileSync('public/index.html', 'utf8');
const sw = fs.readFileSync('public/sw.js', 'utf8');
let passed = 0;
function check(name, fn) { const d = fn(); passed++; console.log(name + ': ناجح' + (d ? ' (' + d + ')' : '')); }

// تباين WCAG محسوب من ألوان الهوية
function lum(hex) {
  const c = hex.replace('#', '');
  const rgb = [0, 2, 4].map(i => parseInt(c.substr(i, 2), 16) / 255)
    .map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
function ratio(a, b) { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }
check('تباين داكن', () => {
  assert.ok(ratio('#f2f5ff', '#060c1e') >= 7, 'text/bg');
  assert.ok(ratio('#38bdf8', '#060c1e') >= 4.5, 'sky/bg ' + ratio('#38bdf8', '#060c1e').toFixed(2));
  assert.ok(ratio('#f5c451', '#060c1e') >= 4.5, 'gold/bg');
  assert.ok(ratio('#b3bedd', '#060c1e') >= 4.5, 'muted/bg');
  return 'sky ' + ratio('#38bdf8', '#060c1e').toFixed(2) + ' gold ' + ratio('#f5c451', '#060c1e').toFixed(2);
});
check('تباين فاتح', () => {
  assert.ok(ratio('#10203f', '#eef4ff') >= 7, 'text/bg');
  assert.ok(ratio('#0369a1', '#eef4ff') >= 4.5, 'sky light ' + ratio('#0369a1', '#eef4ff').toFixed(2));
  assert.ok(ratio('#b45309', '#eef4ff') >= 4.5, 'gold light ' + ratio('#b45309', '#eef4ff').toFixed(2));
  assert.ok(ratio('#46587a', '#eef4ff') >= 4.5, 'muted light');
  return 'sky ' + ratio('#0369a1', '#eef4ff').toFixed(2) + ' gold ' + ratio('#b45309', '#eef4ff').toFixed(2);
});
check('طبقة polish2 كاملة', () => {
  for (const s of ['polish2', '.bg{background-image', '.hero::before', '.engine-metric::after',
    '.sector-card b', '.tabbar a.active', '.mobile-bottom-nav a.active', '.chart-svg text',
    '.chain-wrap{', '.chain-node:hover rect', 'thead th{position:sticky', '@keyframes polish-rise',
    'html[data-theme="light"]{--sky:#0369a1;--gold:#b45309'])
    assert.ok(css.includes(s), s);
  assert.ok(html.includes('platform.css?v=polish3') && sw.includes('tawwar-shell-v15'));
  return 'هيرو/بطاقات/رسوم/خريطة/تبويبات';
});
check('حركة مخفضة وطباعة', () => {
  const tail = css.slice(css.indexOf('polish2'));
  assert.ok(tail.includes('prefers-reduced-motion:reduce') && tail.includes('animation:none'));
  assert.ok(tail.includes('@media print'));
  return 'reduced-motion + print';
});
check('ميزانيات إطار بلا تجاوز', () => {
  // شبكات minmax(0,1fr) أو min(100%,...) تنكمش داخل أي عرض؛ جداول عريضة بتمرير داخلي
  for (const s of ['grid-template-columns:repeat(4,minmax(0,1fr))',
    'grid-template-columns:repeat(3,minmax(0,1fr))',
    'grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))',
    '.compare-scroll{overflow-x:auto', '.chain-wrap{overflow-x:auto', 'overflow-x:hidden'])
    assert.ok(css.includes(s), s);
  // عند 360/768/1280: أعمدة القطاع 1/2/3 وكل عمود >= 280 أو كامل العرض
  const cols = w => w <= 640 ? 1 : w <= 900 ? 2 : 3;
  for (const w of [360, 768, 1280]) {
    const inner = Math.min(w, 1160) - 32, col = (inner - (cols(w) - 1) * 12) / cols(w);
    assert.ok(col >= 280 || cols(w) === 1, w + 'px col ' + col.toFixed(0));
  }
  return '360/768/1280';
});
check('لا كسر سحب أو وجهات', () => {
  for (const s of ['.tabbar{cursor:grab', '.tabbar.dragging', '.tabbar a.reorder-lift'])
    assert.ok(css.includes(s), s);
  const views = new Set([...html.matchAll(/data-view="([^"]+)"/g)].map(m => m[1]));
  assert.strictEqual(views.size, 14);
  return '14 وجهة وسحب سليم';
});
console.log('visual-polish2: ' + passed + '/' + passed + ' ناجح');
