// v84: shipped example numbers must never silently become a tester's own
// saved project/report/simulation; example view is explicit and unsaved.
const assert = require('assert');
const fs = require('fs');
const read = p => fs.readFileSync(p, 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('v84 stamps and cache', () => {
  const html = read('public/index.html'), sw = read('public/sw.js');
  assert.ok(html.includes('>v84<'));
  assert.ok(sw.includes('qarari-shell-v84') && sw.includes('i18n-en.js?v=v84'));
  assert.ok(!html.includes('v79') && !sw.includes('qarari-shell-v79'));
});

check('untouched example detection is value-based and name/product break it', () => {
  const js = read('public/platform.js');
  assert.ok(js.includes('const EXAMPLE_DEFAULTS = { marketingBudget: 5000, sellPrice: 399, productCost: 180'));
  assert.ok(js.includes("String(data.business || '').trim() || String(data.product || '').trim()"));
  assert.ok(js.includes('window.TawwarUntouchedExample = untouchedExample'));
});

check('example defaults are never autosaved as the user project', () => {
  const js = read('public/platform.js');
  assert.ok(js.includes('(hadSavedProject || !(window.TawwarUntouchedExample && window.TawwarUntouchedExample(o)))) save(PROJECT, o)'));
});

check('report gate offers enter-my-numbers and unsaved example', () => {
  const js = read('public/platform.js');
  assert.ok(js.includes("showExampleGate($('#reportStatus'), () => renderReport({ example: true }), 'View example report (not saved)')"));
  assert.ok(js.includes("enter.textContent = 'Enter my numbers'"));
  assert.ok(js.includes('if (!example) save(VERSIONS, [current, ...versions].slice(0, 5))'));
  assert.ok(js.includes('Example report only — nothing was saved as your project or report version'));
});

check('simulation gate and example labelling, no growth save for example', () => {
  const js = read('public/platform.js');
  assert.ok(js.includes("'Run example simulation (not saved)'"));
  assert.ok(js.includes('Example simulation only — these are the shipped example numbers'));
  assert.ok(js.includes('if (!window.__exampleSim && window.TawwarGrowth)'));
});

check('generated report headings have English dictionary entries', () => {
  const i18n = read('public/i18n-en.js');
  for (const pair of ['"ملخص تنفيذي": "executive summary"', '"للتأكيد": "for confirmation"', '"وقمع عكسي": "and reverse funnel"', '"وإخلاء مسؤولية": "and disclaimer"', '"شغّل المحاكاة": "Run the simulation"'])
    assert.ok(i18n.includes(pair), pair);
});

console.log('sector-v84 checks:', passed);
