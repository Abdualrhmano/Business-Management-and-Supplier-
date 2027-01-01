// v86: fix v75 device notes (admin rows/blanks/numbers/load/SW cache, intel action row, status wording)
const assert = require('assert');
const fs = require('fs');
const read = p => fs.readFileSync(p, 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('v86 stamps and cache', () => {
  const html = read('public/index.html'), sw = read('public/sw.js');
  assert.ok(html.includes('>v86<') && html.includes('إصدار v86') && html.includes('محسّن v86'));
  assert.ok(sw.includes('qarari-shell-v86') && sw.includes('i18n-en.js?v=v86'));
  assert.ok(!html.includes('v75') && !sw.includes('v75'));
});

check('admin KPI row balanced, cards not equal-height blanks, model name not broken anywhere', () => {
  const css = read('public/platform.css');
  assert.ok(css.includes('.admin-kpis{grid-template-columns:repeat(6,minmax(0,1fr))}'));
  assert.ok(css.includes('@media(max-width:1099px){.admin-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}}'));
  assert.ok(css.includes('.admin-grid{display:block;columns:3 300px;column-gap:14px}'));
  assert.ok(css.includes('.admin-card ul{overflow-wrap:break-word;word-break:normal;hyphens:none}'));
});

check('admin numbers explained, load honest, cache consistent with version', () => {
  const js = read('public/platform.js');
  const admin = js.slice(js.indexOf('v86 admin/owner view'));
  assert.ok(admin.includes('notInBackup'), 'breakdown computed');
  assert.ok(admin.includes('so the two numbers differ by design'));
  assert.ok(admin.includes('<span>saved data keys</span>'));
  assert.ok(admin.includes('load timing not reported'));
  assert.ok(admin.includes("if(loadMs!=null&&loadMs<1)loadMs=null"), 'never 0 ms');
  assert.ok(admin.includes("CURRENT_CACHE='qarari-shell-v86'") && admin.includes("(current) "), 'current cache named with state');
  assert.ok(admin.includes('no older Qarari caches remain'));
  assert.ok(admin.includes("postMessage({type:'SKIP_WAITING'})"), 'waits for new SW activation');
  assert.ok(!admin.includes('localStorage.setItem') && !admin.includes('localStorage.removeItem'));
});

check('intel actions one balanced row, short labels, no oval buttons', () => {
  const css = read('public/platform.css'), i18n = read('public/i18n-en.js');
  assert.ok(css.includes('.intel-actions{grid-template-columns:1.4fr 1.2fr 1fr 1fr .85fr}'));
  assert.ok(css.includes('.intel-actions .btn{border-radius:14px;white-space:nowrap'));
  for (const t of ['"Save scenario"', '"Download memo"', '"Copy memo"']) assert.ok(i18n.includes(t), t);
  assert.ok(!i18n.includes('Save the scenario for comparison'));
});

check('analysis-complete wording complete in both languages', () => {
  const js = read('public/intelligence.js'), i18n = read('public/i18n-en.js');
  assert.ok(js.includes('سيناريو احتمالي حُسب على جهازك'));
  assert.ok(i18n.includes('probability scenarios calculated on your device'));
});

check('RTL arrows flip in English interface', () => {
  const i18n = read('public/i18n-en.js');
  assert.ok(i18n.includes("out.replace(/\\u2190/g, '\\u2192')"), 'arrow flip in translateText');
});

console.log('sector-v86 checks:', passed);
