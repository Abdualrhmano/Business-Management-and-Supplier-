// v84: tester readiness — Save/Download/Copy before any analysis explain
// themselves instead of silence or an empty memo; no project means the
// coherence score is honestly "not scored yet", never 100/100. Device
// notes: an uncontrolled tab reloads normally once by itself, table cells
// start capitalised, and Arabic guillemets become English quotes.
const assert = require('assert');
const fs = require('fs');
const read = p => fs.readFileSync(p, 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('v84 stamps and cache', () => {
  const html = read('public/index.html'), sw = read('public/sw.js');
  assert.ok(html.includes('>v84<') && html.includes('إصدار v84'));
  assert.ok(sw.includes('qarari-shell-v84') && sw.includes('i18n-en.js?v=v84'));
  assert.ok(!html.includes('v82') && !sw.includes('qarari-shell-v82'));
});

check('save/download/copy before analysis explain, save and download nothing', () => {
  const js = read('public/intelligence.js');
  assert.ok(js.includes('function needAnalysisFirst()'));
  assert.strictEqual((js.match(/if \(needAnalysisFirst\(\)\) return;/g) || []).length, 3);
  assert.ok(!js.includes('if (!lastSummary) return;'), 'silent save is gone');
  assert.ok(!read('public/index.html').includes('id="intelSaveScenBtn" type="button" disabled'), 'save button clickable so it can explain');
  assert.ok(js.includes('لم يُحفظ ولم يُنزّل شيء'));
  const i18n = read('public/i18n-en.js');
  assert.ok(i18n.includes('No analysis yet — press'));
  assert.ok(i18n.includes('Nothing was saved or downloaded.'));
});

check('no project means coherence not scored, never 100/100', () => {
  const js = read('public/intelligence.js');
  assert.ok(js.includes('const score=price>0?clamp(100-blockers*35-warnings*12,0,100):null;'));
  assert.ok(js.includes('درجة تماسك المدخلات: لم تُحسب بعد'));
  assert.ok(read('public/i18n-en.js').includes('Input coherence score: not scored yet'));
  const I = require('../public/intelligence.js');
  assert.strictEqual(I.inputGuard({}).score, null);
  assert.ok(I.inputGuard({ sellPrice: 399, productCost: 180, monthlyDemand: 300 }).score > 0);
});

check('uncontrolled tab reloads normally once by itself, guarded', () => {
  const js = read('public/platform.js');
  assert.ok(js.includes("sessionStorage.getItem('tawwar-sw-claim-reload-v84')"));
  assert.ok(js.includes("reg.active.postMessage({type:'ENSURE_SHELL'},[ch.port2])"));
  assert.ok(js.includes('reloads the page normally once by itself'));
});

check('table cells capitalised, guillemets become English quotes', () => {
  assert.ok(read('public/platform.css').includes('td::first-letter,th::first-letter,td small::first-letter{text-transform:uppercase}'));
  const i18n = read('public/i18n-en.js');
  assert.ok(i18n.includes("replace(/[\\u00AB\\u00BB]/g, '\"')"));
  assert.ok(i18n.includes('"قبل الذروة": "before the peak"'));
  assert.ok(!i18n.includes('"قبل الذروة": "Before the peak"'));
});

console.log('sector-v84: ' + passed + ' checks passed');
