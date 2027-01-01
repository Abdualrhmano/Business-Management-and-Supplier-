// v77: fix v76 device notes (admin blank gaps + stale SW/cache, intel button/placeholder/status, home LTR alignment + case table)
const assert = require('assert');
const fs = require('fs');
const read = p => fs.readFileSync(p, 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('v77 stamps and cache', () => {
  const html = read('public/index.html'), sw = read('public/sw.js');
  assert.ok(html.includes('>v77<') && html.includes('إصدار v77') && html.includes('محسّن v77'));
  assert.ok(sw.includes('qarari-shell-v77') && sw.includes('i18n-en.js?v=v77'));
  assert.ok(!html.includes('v76') && !sw.includes('v76'));
});

check('admin masonry columns: no blank under short cards', () => {
  const css = read('public/platform.css');
  assert.ok(css.includes('.admin-grid{display:block;columns:3 300px;column-gap:14px}'));
  assert.ok(css.includes('.admin-grid .admin-card{break-inside:avoid;margin:0 0 14px}'));
  assert.ok(css.includes('@media(max-width:700px){.admin-grid{columns:1}}'));
});

check('service worker update handover is per-version and stale caches cleaned', () => {
  const js = read('public/platform.js');
  assert.ok(js.includes("sessionStorage.getItem('tawwar-sw-reloaded-v77')"), 'reload guard is per version, not once per session');
  assert.ok(js.includes("sw.postMessage({type:'SKIP_WAITING'})"), 'skip-waiting sent to installing worker itself');
  const admin = js.slice(js.indexOf('v77 admin/owner view'));
  assert.ok(admin.includes('await reg.update()'), 'admin forces an update check');
  assert.ok(admin.includes("pending.addEventListener('statechange'"), 'admin waits for activation');
  assert.ok(admin.includes("k.indexOf('qarari-shell-')===0&&k!=='qarari-shell-v77'"), 'stale shell caches identified');
  assert.ok(admin.includes('caches.delete(k)'), 'stale shell caches deleted once controlled');
  assert.ok(!admin.includes('localStorage.setItem') && !admin.includes('localStorage.removeItem'), 'admin never writes user data');
});

check('intel actions: Analyze wider with padding, placeholder column wider', () => {
  const css = read('public/platform.css');
  assert.ok(css.includes('.intel-actions{grid-template-columns:1.4fr 1.2fr 1fr 1fr .85fr}'));
  assert.ok(css.includes('.intel-actions #intelRunBtn{padding-inline:18px}'));
  assert.ok(css.includes('.intel-actions .intel-scen-label input{padding-inline:10px;font-size:.92rem}'));
  assert.ok(css.includes('.intel-actions .intel-scen-label{grid-column:1/-1}'), 'phone: scenario name full row');
});

check('no auto-run on intelligence entry; complete status after all panels', () => {
  const js = read('public/intelligence.js');
  assert.ok(!js.includes('maybeAutoRun'), 'auto-run removed');
  const completeAt = js.indexOf("status.textContent = 'اكتمل التحليل:");
  const lastPanelAt = js.indexOf('renderOnePager(E, p, plan);');
  assert.ok(completeAt > lastPanelAt && lastPanelAt > 0, 'complete message set only after panels render');
});

check('home destination cards left-aligned in LTR, CTA at start', () => {
  const css = read('public/platform.css');
  assert.ok(css.includes('html[dir="ltr"] .task-grid{text-align:left}'));
  assert.ok(css.includes('html[dir="ltr"] .task{align-items:flex-start;text-align:left}'));
  assert.ok(css.includes('html[dir="ltr"] .task-link{align-self:flex-start;text-align:left}'));
});

check('before/after case table: wide indicator column, no mid-word breaks', () => {
  const css = read('public/platform.css'), ops = read('public/decision-ops.js');
  assert.ok(ops.includes('class="sim-table case-table"'));
  assert.ok(css.includes('.case-table{table-layout:fixed;min-width:0;width:100%}'));
  assert.ok(css.includes('.case-table th:first-child,.case-table td:first-child{width:42%;white-space:normal;overflow-wrap:normal;word-break:normal;text-align:start}'));
});

check('dynamic Arabic leak segments from analyzed panels are in dictionary', () => {
  const src = read('public/i18n-en.js');
  const dict = JSON.parse(src.match(/var DICT = (\{.*\});\nvar keys/s)[1]);
  for (const k of ['قيمتها','بقيمة','مساعد جزئي','فرع/منتج موسّع','ونقطة إعادة طلب','بموافقتك، وقارنها بنقدك المتاح قبل الطلب'])
    assert.ok(dict[k] && !/[؀-ۿ]/.test(dict[k]), k);
});

console.log('sector-v77 checks:', passed);
