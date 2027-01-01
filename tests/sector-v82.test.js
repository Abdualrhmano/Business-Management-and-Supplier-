// v83: backup import must never silently destroy current data — a safety
// copy is saved first and undo survives the reload; a backup with no known
// keys is rejected instead of announced as success; unknown keys are
// counted. Device notes: home table cells capitalised, badge reads New,
// Admin storage placeholders stay neutral until the check finishes.
const assert = require('assert');
const fs = require('fs');
const read = p => fs.readFileSync(p, 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('v83 stamps and cache', () => {
  const html = read('public/index.html'), sw = read('public/sw.js');
  assert.ok(html.includes('>v83<') && html.includes('إصدار v83'));
  assert.ok(sw.includes('qarari-shell-v83') && sw.includes('i18n-en.js?v=v83'));
  assert.ok(!html.includes('v81') && !sw.includes('qarari-shell-v81'));
});

check('pre-import safety copy saved before any replacement, import aborts without it', () => {
  const js = read('public/platform.js');
  assert.ok(js.includes("const PREIMPORT_KEY='platform-preimport-snapshot-v1';"));
  const snapAt = js.indexOf('localStorage.setItem(PREIMPORT_KEY,JSON.stringify(safety))');
  const writeAt = js.indexOf('keys.forEach(k=>localStorage.setItem(k,data.entries[k]));');
  assert.ok(snapAt > 0 && writeAt > snapAt, 'safety copy must precede the overwrite');
  assert.ok(js.includes('تعذر حفظ نسخة أمان من بياناتك الحالية'));
  assert.ok(js.includes('safety.absent.push(k)'), 'absent keys recorded so undo removes imported-only keys');
});

check('undo button persists after reload and restores pre-import state', () => {
  const html = read('public/index.html'), js = read('public/platform.js');
  assert.ok(html.includes('id="backupUndoBtn"'));
  assert.ok(js.includes('undoImportBtn.hidden=!localStorage.getItem(PREIMPORT_KEY)'));
  assert.ok(js.includes("(snap.absent||[]).filter(k=>BACKUP_KEYS.includes(k)).forEach(k=>localStorage.removeItem(k));"));
  assert.ok(js.includes('localStorage.removeItem(PREIMPORT_KEY)'), 'snapshot cleared after undo');
});

check('zero known keys rejected, unknown keys counted in confirm', () => {
  const js = read('public/platform.js');
  assert.ok(js.includes('if(!keys.length) throw new Error('));
  assert.ok(js.includes('هذه النسخة لا تحتوي أي مفتاح بيانات معروف'));
  assert.ok(js.includes('const ignored=Object.keys(data.entries).length-keys.length;'));
});

check('safety snapshot never enters the backup itself', () => {
  const js = read('public/platform.js');
  const backupKeys = js.match(/const BACKUP_KEYS = \[([^\]]+)\]/)[1];
  assert.ok(!backupKeys.includes('preimport'));
});

check('device notes: capitalised cells, New badge, neutral storage placeholders', () => {
  const i18n = read('public/i18n-en.js'), html = read('public/index.html'), js = read('public/platform.js');
  assert.ok(i18n.includes('"Hard and soft, preventing a plan'));
  assert.ok(i18n.includes('"Visible and tagged with their source'));
  assert.ok(!html.includes('>new v83<') && html.includes('جديد v83'));
  assert.ok(js.includes("var sw='checking…',cachesList='checking…',estimate='checking…';"));
  assert.ok(!js.includes("cachesList='not checked.'"));
});

check('new backup strings translated', () => {
  const i18n = read('public/i18n-en.js');
  assert.ok(i18n.includes('"Undo the last backup import"'));
  assert.ok(i18n.includes('contains no known Qarari data keys'));
  assert.ok(i18n.includes('you can undo afterwards'));
});

console.log('sector-v83: ' + passed + ' checks passed');
