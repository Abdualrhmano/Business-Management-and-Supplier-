// v85: first-time testers must not silently inherit example core numbers,
// invalid core numbers get a plain-English fix list instead of a saved
// nonsense report or a silent dead click, headline capitalised, Admin
// paints local details before the slow service-worker check.
const assert = require('assert');
const fs = require('fs');
const read = p => fs.readFileSync(p, 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('v85 stamps and cache', () => {
  const html = read('public/index.html'), sw = read('public/sw.js');
  assert.ok(html.includes('>v85<') && html.includes('إصدار v85'));
  assert.ok(sw.includes('qarari-shell-v85') && sw.includes('i18n-en.js?v=v85'));
  assert.ok(!html.includes('v80') && !sw.includes('qarari-shell-v80'));
});

check('example core leftovers gated only for first-time users', () => {
  const js = read('public/platform.js');
  assert.ok(js.includes("['monthlyDemand', 300, 'demand 300/month']"));
  assert.ok(js.includes('function exampleLeftovers(data)'));
  assert.ok(js.includes('if (hadSavedProject || exampleConfirmed || !data) return [];'));
  assert.ok(js.includes("'These numbers are mine — continue'"));
  assert.ok(js.includes('Some numbers are still the example ones you have not changed yet: '));
});

check('invalid or unconfirmed numbers are never autosaved as the project', () => {
  const js = read('public/platform.js');
  assert.ok(js.includes('if (saveIt !== false && !coreProblems(o).length && !exampleLeftovers(o).length'));
});

check('core validation is plain English and blocks report and simulation', () => {
  const js = read('public/platform.js');
  assert.ok(js.includes('Selling price must be above zero'));
  assert.ok(js.includes('Expected monthly demand must be above zero'));
  assert.ok(js.includes('together they must stay below 100% of the price'));
  assert.ok(js.includes("showCoreProblems($('#reportStatus'), bad)"));
  assert.ok(js.includes("showCoreProblems($('#simOut'), bad)"));
  assert.ok(js.includes("'Fix these numbers first — nothing was saved: '"));
  assert.ok(read('public/index.html').includes('<form id="reportForm" novalidate>'), 'native bubbles on hidden steps must not swallow Create');
});

check('headline second sentence capitalised in English', () => {
  const i18n = read('public/i18n-en.js');
  assert.ok(i18n.includes('"لا بالإحساس.": "Not by gut feeling."'));
  assert.ok(!i18n.includes('"not by gut feeling."'));
});

check('admin paints local details before service-worker check', () => {
  const js = read('public/platform.js');
  const first = js.indexOf("paint('checking…','checking…','checking…')");
  const swCheck = js.indexOf("try{if(!('serviceWorker' in navigator))", first);
  assert.ok(first > 0 && swCheck > first, 'first paint precedes SW check');
  assert.ok(js.includes('function paint(swText,cachesText,estimateText)'));
  assert.ok(js.includes('paint(sw,cachesList,estimate);'));
});

console.log('sector-v85 checks:', passed);
