// v82: full English interface + beginner start + use-readiness
const assert = require('assert');
const fs = require('fs');
const read = p => fs.readFileSync(p, 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('v82 stamps, cache, service worker, i18n loaded everywhere', () => {
  const html = read('public/index.html'), sw = read('public/sw.js');
  assert.ok(html.includes('>v82<') && html.includes('إصدار v82') && html.includes('محسّن v82'));
  assert.ok(sw.includes('qarari-shell-v82') && sw.includes('i18n-en.js?v=v82'));
  for (const f of ['index.html','shop.html','guide.html','landing.html','privacy.html','terms.html','pricing-guide.html','project-report-guide.html','whatsapp-messages-guide.html'])
    assert.ok(read('public/' + f).includes('i18n-en.js?v=v82'), f);
});

check('English dictionary covers extracted segments, no Arabic values', () => {
  const src = read('public/i18n-en.js');
  const m = src.match(/var DICT = (\{.*\});\nvar keys/s);
  assert.ok(m, 'dict embedded');
  const dict = JSON.parse(m[1]);
  const keys = Object.keys(dict);
  assert.ok(keys.length >= 5147, 'dict size ' + keys.length);
  for (const k of keys) assert.ok(!/[\u0600-\u06FF]/.test(dict[k]), 'arabic value for ' + k);
  assert.strictEqual(dict['قراري'], 'Qarari');
  assert.strictEqual(dict['ج.م'], 'EGP');
});

check('runtime translates DOM, downloads except JSON backup, copy, dialogs; data keys untouched', () => {
  const src = read('public/i18n-en.js');
  assert.ok(src.includes("document.documentElement.lang = 'en'"));
  assert.ok(src.includes("document.documentElement.dir = 'ltr'"));
  assert.ok(src.includes('MutationObserver'));
  assert.ok(src.includes('/text|markdown|csv/'));
  assert.ok(!src.includes('localStorage.setItem') && !src.includes('localStorage.removeItem'));
  assert.ok(src.includes('navigator.clipboard.writeText'));
  assert.ok(src.includes('window.confirm'));
});

check('beginner start: 3 steps, example saves nothing, glossary', () => {
  const html = read('public/index.html'), js = read('public/platform.js'), css = read('public/platform.css');
  assert.ok(html.includes('id="beginnerStart"') && html.includes('New here? Start in 3 steps'));
  assert.ok(html.includes('Show example numbers (nothing is saved)'));
  assert.ok(html.includes('Words we use, in plain English'));
  assert.ok(html.includes('Break-even price') && html.includes('Negative-cash risk'));
  assert.ok(js.includes("querySelector('#beginnerExampleBtn')"));
  const toggle = js.slice(js.indexOf('beginner example toggle'), js.indexOf('v82 admin/owner view'));
  assert.ok(!toggle.includes('localStorage'), 'example toggle must not write storage');
  assert.ok(css.includes('.beginner-steps'));
});

check('English search aliases reach Arabic destinations', () => {
  const core = require('../public/platform-core.js');
  const price = core.searchPlatform('price', {});
  assert.ok(price.length && price[0].route === '#/pricing', JSON.stringify(price[0]));
  const stock = core.searchPlatform('inventory', {});
  assert.ok(stock.length > 0);
  const backup = core.searchPlatform('backup', {});
  assert.ok(backup.length > 0);
});

check('manifest English LTR, PWA fields present', () => {
  const m = JSON.parse(read('public/manifest.webmanifest'));
  assert.strictEqual(m.lang, 'en'); assert.strictEqual(m.dir, 'ltr');
  assert.ok(m.name.startsWith('Qarari') && m.display === 'standalone' && m.icons.length >= 3);
  assert.ok(!/[\u0600-\u06FF]/.test(JSON.stringify(m)));
});

console.log('sector-v82 checks:', passed);
