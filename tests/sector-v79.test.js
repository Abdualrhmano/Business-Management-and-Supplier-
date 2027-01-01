// v84: fix v78 device notes (active worker but tab not controlled, current cache not created, contradictory cache wording, missing period)
const assert = require('assert');
const fs = require('fs');
const read = p => fs.readFileSync(p, 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('v84 stamps and cache', () => {
  const html = read('public/index.html'), sw = read('public/sw.js');
  assert.ok(html.includes('>v84<') && html.includes('إصدار v84') && html.includes('محسّن v84'));
  assert.ok(sw.includes('qarari-shell-v84') && sw.includes('i18n-en.js?v=v84'));
  assert.ok(!html.includes('v78') && !sw.includes('qarari-shell-v78') && !sw.includes('?v=v78'));
});

check('SW creates current cache before deleting old, ENSURE_SHELL claims and replies', () => {
  const sw = read('public/sw.js');
  const ensure = sw.slice(sw.indexOf('async function ensureShell'), sw.indexOf("addEventListener('install'"));
  assert.ok(ensure.indexOf('caches.open(CACHE)') < ensure.indexOf('caches.delete'), 'current cache exists before stale deletion');
  assert.ok(ensure.includes('self.clients.claim()'), 'claims clients');
  assert.ok(sw.includes("event.data.type === 'ENSURE_SHELL'"), 'message handler');
  assert.ok(sw.includes('port.postMessage({ ok: true, cache: r.cache'), 'replies with cache name and stored count');
  assert.ok(sw.includes("event.waitUntil(ensureShell())"), 'activate uses ensureShell');
});

check('registration asks active worker to claim a bypassed tab', () => {
  const js = read('public/platform.js');
  assert.ok(js.includes('if(reg.active && !navigator.serviceWorker.controller)')); assert.ok(js.includes("reg.active.postMessage({type:'ENSURE_SHELL'},[ch.port2])"));
  assert.ok(js.includes("sessionStorage.getItem('tawwar-sw-reloaded-v84')"), 'per-version reload guard');
});

check('admin ensures shell, names current cache, consistent punctuated wording', () => {
  const js = read('public/platform.js');
  const admin = js.slice(js.indexOf('v84 admin/owner view'));
  assert.ok(admin.includes("CURRENT_CACHE='qarari-shell-v84'"), 'current cache named');
  assert.ok(admin.includes('new MessageChannel()'), 'waits for worker reply');
  assert.ok(admin.includes("ck.indexOf(CURRENT_CACHE)>=0"), 'stale deletion only after current exists');
  assert.ok(admin.includes('registered and controlling this page.'));
  assert.ok(admin.includes('reloads the page normally once by itself'));
  assert.ok(!admin.includes('will not hand over'), 'wrong v78 advice gone');
  assert.ok(!admin.includes('only the current cache remains'), 'contradictory wording gone');
  assert.ok(admin.includes('is present with ') && admin.includes('stored shell file(s)'));
  assert.ok(admin.includes('is not created yet, so the offline shell is not stored'));
  assert.ok(admin.includes('no older Qarari caches remain.'));
  assert.ok(admin.includes('no older Qarari caches remain either.'));
  assert.ok(!admin.includes('localStorage.setItem') && !admin.includes('localStorage.removeItem'), 'admin never writes user data');
});

console.log('sector-v84 checks:', passed);
