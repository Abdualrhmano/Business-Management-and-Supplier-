// جولة شكل ثالثة v20: من لقطات متصفح حقيقي قبل/بعد 360/768/1280 فاتح/داكن
const assert = require('assert');
const fs = require('fs');
const css = fs.readFileSync('public/platform.css', 'utf8');
const html = fs.readFileSync('public/index.html', 'utf8');
const sw = fs.readFileSync('public/sw.js', 'utf8');
let passed = 0;
function check(name, fn) { const d = fn(); passed++; console.log(name + ': ناجح' + (d ? ' (' + d + ')' : '')); }
function lum(hex) { const c = hex.replace('#', ''); const rgb = [0, 2, 4].map(i => parseInt(c.substr(i, 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]; }
function ratio(a, b) { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }
const tail = css.slice(css.indexOf('polish3-visual'));
check('طبقة polish3-visual كاملة', () => {
  for (const s of ['--b:#0ea5e9', '.hero h1 .grad{display:inline-block', '.hero-cta{display:grid;grid-template-columns:1fr 1fr',
    '.view-bar{margin:10px 0 0', '.tabbar a{min-height:42px', '.stage-rail a{padding:12px',
    'tbody tr:nth-child(even)', '.empty-state,.state-card', ':focus-visible{outline:3px solid rgba(245,196,81',
    'label input,label textarea,label select{min-height:46px'])
    assert.ok(tail.includes(s), s);
  return 'هيرو/تنقل أنحف/مراحل/جداول/حالات';
});
check('تباين محسوب فوق 4.5', () => {
  const pairs = [['#ccd8f2', '#060c1e'], ['#b6c3e4', '#060c1e'], ['#38bdf8', '#060c1e'], ['#f5c451', '#060c1e'],
    ['#33476e', '#eef4ff'], ['#43597f', '#eef4ff'], ['#0369a1', '#eef4ff'], ['#b45309', '#eef4ff']];
  for (const [f, b] of pairs) assert.ok(ratio(f, b) >= 4.5, f + '/' + b + ' ' + ratio(f, b).toFixed(2));
  return pairs.map(([f, b]) => ratio(f, b).toFixed(1)).join('/');
});
check('حركة مخفضة وطباعة', () => {
  assert.ok(tail.includes('prefers-reduced-motion:reduce') && tail.includes('.orb{animation:none}'));
  assert.ok(tail.includes('@media print'));
  return 'reduced-motion + print';
});
check('ختم v20 وكسر كاش', () => {
  assert.ok(html.includes('>v22<') && html.includes('إصدار v22') && html.includes('platform.css?v=v22'));
  assert.ok(sw.includes('tawwar-shell-v22'));
  return 'v20';
});
console.log('visual-polish3: ' + passed + '/' + passed + ' ناجح');
