// v83: fix v77 device notes (SW not controlling + old cache beside current, beginner cards centered)
const assert = require('assert');
const fs = require('fs');
const read = p => fs.readFileSync(p, 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('v83 stamps and cache', () => {
  const html = read('public/index.html'), sw = read('public/sw.js');
  assert.ok(html.includes('>v83<') && html.includes('إصدار v83') && html.includes('محسّن v83'));
  assert.ok(sw.includes('qarari-shell-v83') && sw.includes('i18n-en.js?v=v83'));
  assert.ok(!html.includes('v77') && !sw.includes('v77'));
});

check('SW activates before precaching: install only skipWaiting', () => {
  const sw = read('public/sw.js');
  const install = sw.slice(sw.indexOf("addEventListener('install'"), sw.indexOf("addEventListener('activate'"));
  assert.ok(install.includes('event.waitUntil(self.skipWaiting())'), 'install resolves immediately');
  assert.ok(!install.includes('cache.add'), 'no 17-file precache blocking activation');
  const ensure = sw.slice(sw.indexOf('async function ensureShell'), sw.indexOf("addEventListener('install'"));
  assert.ok(ensure.indexOf('caches.open(CACHE)') < ensure.indexOf('caches.delete'), 'current cache created before old deleted');
  assert.ok(ensure.indexOf('clients.claim') < ensure.indexOf('cache.add'), 'claim before background precache');
});

check('registration is immediate with a stable script URL', () => {
  const js = read('public/platform.js');
  assert.ok(js.includes("navigator.serviceWorker.register('sw.js',{updateViaCache:'none'})"), 'stable URL, network byte check');
  assert.ok(!js.includes("register('sw.js?"), 'no version-query script URL anywhere');
  const reg = js.slice(js.indexOf("if('serviceWorker' in navigator"), js.indexOf('وجهة إعدادات النموذج'));
  assert.ok(!reg.includes("addEventListener('load'"), 'no waiting for window load');
  assert.ok(reg.includes("if(reg.waiting) reg.waiting.postMessage({type:'SKIP_WAITING'})"), 'waiting worker driven at once');
  assert.ok(js.includes("sessionStorage.getItem('tawwar-sw-reloaded-v83')"), 'per-version reload guard');
});

check('admin drives activation, deletes stale caches unconditionally, honest state', () => {
  const js = read('public/platform.js');
  const admin = js.slice(js.indexOf('v83 admin/owner view'));
  assert.ok(admin.includes("navigator.serviceWorker.register('sw.js',{updateViaCache:'none'})"), 'admin registers stable URL');
  assert.ok(admin.includes('await reg.update()'), 'admin forces update check');
  assert.ok(!admin.includes('refresh once'), 'no useless refresh advice');
  assert.ok(admin.includes('controlling this page'));
  assert.ok(admin.includes('reloads the page normally once by itself'), 'v83: automatic normal reload remedy');
  assert.ok(!admin.includes('close this tab'), 'no close-tab advice');
  assert.ok(admin.includes('ENSURE_SHELL'), 'admin asks active worker to claim and create current cache');
  assert.ok(admin.includes("k.indexOf('qarari-shell-')===0&&k!==CURRENT_CACHE"), 'stale caches identified');
  assert.ok(!admin.includes('stale.length&&navigator.serviceWorker'), 'deletion not gated on controller');
  assert.ok(admin.includes('no older Qarari caches remain'), 'consistent cache wording');
  assert.ok(!admin.includes('only the current cache remains'), 'no contradictory cache wording');
  assert.ok(!admin.includes('localStorage.setItem') && !admin.includes('localStorage.removeItem'), 'admin never writes user data');
});

check('beginner step cards left-aligned like sector/destination cards', () => {
  const css = read('public/platform.css');
  assert.ok(css.includes('.beginner-start{margin:22px 0;padding:20px;border:1px solid var(--line);border-radius:var(--r-lg);background:var(--surface);text-align:left}'));
  assert.ok(css.includes('.beginner-steps li{display:flex;flex-direction:column;align-items:flex-start;'));
  assert.ok(css.includes('.beginner-steps b,.beginner-steps span{text-align:left}'));
  assert.ok(css.includes('.beginner-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px;justify-content:flex-start}'));
});

console.log('sector-v83 checks:', passed);
