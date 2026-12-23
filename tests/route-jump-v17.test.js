// محاكاة تنقل عميق v17: زخم بعد النقر + anchoring/رندر متأخر + رجوع حقيقي + مستخدم حقيقي
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const js = fs.readFileSync('public/platform.js', 'utf8');
const html = fs.readFileSync('public/index.html', 'utf8');
let passed = 0;
const check = (n, fn) => { const d = fn(); passed++; console.log(n + ': ناجح' + (d ? ' (' + d + ')' : '')); };

const block = js.slice(js.indexOf('// [route-jump-start]'), js.indexOf('// [route-jump-end]'));
assert.ok(block.length > 500, 'route-jump block');

function makeEnv(startY) {
  let now = 100000;
  const listeners = {};
  const timers = [];
  const rafQ = [];
  let roCb = null;
  const env = {
    scrollY: startY,
    listeners, timers,
    advance(ms) {
      now += ms;
      timers.filter(t => !t.done && t.at <= now).sort((a, b) => a.at - b.at)
        .forEach(t => { t.done = true; t.fn(); });
      while (rafQ.length) rafQ.shift()();
    },
    fire(ev, arg) { (listeners[ev] || []).forEach(f => f(arg || {})); },
    resize() { if (roCb) roCb(); },
    shiftTo(y) { env.scrollY = y; env.fire('scroll'); }, // anchoring/زخم يحرّك فعليًا ثم حدث تمرير
  };
  const classList = { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } };
  const sandbox = {
    Date: { now: () => now },
    setTimeout: (fn, ms) => { timers.push({ fn, at: now + ms, done: false }); return timers.length; },
    requestAnimationFrame: fn => { rafQ.push(fn); },
    document: {
      documentElement: { classList, set scrollTop(v) { env.scrollY = v; }, get scrollTop() { return env.scrollY; } },
      body: { set scrollTop(v) { env.scrollY = v; }, get scrollTop() { return env.scrollY; } },
    },
    window: null,
  };
  sandbox.window = {
    get scrollY() { return env.scrollY; },
    scrollTo: o => { env.scrollY = o.top; },
    addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
    ResizeObserver: class { constructor(cb) { roCb = cb; } observe() {} disconnect() {} },
  };
  sandbox.ResizeObserver = sandbox.window.ResizeObserver;
  vm.createContext(sandbox);
  vm.runInContext(block + '\n;globalThis.__jumpToY = jumpToY;', sandbox);
  env.jumpToY = sandbox.__jumpToY;
  env.window = sandbox.window;
  return env;
}

check('1 تبويب من عمق 5000: زخم عجلة بعد النقر لا يسرق القفزة', () => {
  const e = makeEnv(5000);
  e.jumpToY(0);
  assert.strictEqual(e.scrollY, 0);
  e.advance(50);
  e.fire('wheel'); e.shiftTo(3200); // زخم متبقٍّ يحرّك الصفحة الجديدة
  assert.strictEqual(e.scrollY, 0, 'انحراف الزخم صُحّح فورًا');
  e.fire('touchmove'); e.shiftTo(4100);
  assert.strictEqual(e.scrollY, 0);
  e.advance(400);
  assert.strictEqual(e.scrollY, 0);
  return '5000→0 رغم زخم عند 50ms';
});

check('2 هيدر/بطاقة من عمق 5000: رندر متأخر وanchoring بعد 450ms يُصحَّحان', () => {
  const e = makeEnv(5000);
  e.jumpToY(0);
  e.advance(900); // بعد انتهاء حارس v16 القديم
  e.shiftTo(2600); // anchoring مع نمو المحتوى
  assert.strictEqual(e.scrollY, 0, 'anchoring عند 900ms صُحّح');
  e.advance(500); // 1400ms
  e.scrollY = 1800; e.resize(); // رندر متأخر غيّر الارتفاع
  assert.strictEqual(e.scrollY, 0, 'ResizeObserver أعاد التأكيد');
  e.advance(300); // 1700ms: انتهى الحارس
  e.shiftTo(900);
  assert.strictEqual(e.scrollY, 900, 'بعد الحارس لا قتال مع التمرير');
  return 'حارس 1600ms يغطي الرندر المتأخر';
});

check('3 رجوع حقيقي يستعيد موضعه المحفوظ محروسًا', () => {
  const e = makeEnv(0);
  e.jumpToY(3400); // هدف الاستعادة
  assert.strictEqual(e.scrollY, 3400);
  e.advance(100); e.shiftTo(0); // انحراف anchoring
  assert.strictEqual(e.scrollY, 3400);
  assert.ok(js.includes("pendingNavKind === 'back'") && js.includes('tawwarIdx'), 'رجوع حقيقي بمؤشر إدخال فقط');
  assert.ok(js.includes('const targetY = isBack ? (scrollPositions[location.hash'), 'هدف رجوع محفوظ');
  return 'استعادة 3400 محروسة';
});

check('4 تمرير مستخدم حقيقي بعد السماح يلغي الحارس', () => {
  const e = makeEnv(5000);
  e.jumpToY(0);
  e.advance(800); // بعد سماح 700ms
  e.fire('wheel');
  e.shiftTo(1200);
  assert.strictEqual(e.scrollY, 1200, 'لا قتال مع المستخدم');
  const e2 = makeEnv(5000);
  e2.jumpToY(0); e2.advance(800);
  e2.fire('keydown', { key: 'PageDown' });
  e2.shiftTo(700);
  assert.strictEqual(e2.scrollY, 700);
  return 'wheel/PageDown بعد 700ms يحرّران';
});

check('5 كل مداخل التنقل تمر بالحارس وختم v20', () => {
  // تبويبات وهيدر وبطاقات كلها روابط hash تصل hashchange→applyRoute→jumpToY قبل/بعد التبديل
  assert.ok((html.match(/href="#\//g) || []).length >= 20, 'روابط hash');
  assert.strictEqual((js.match(/jumpToY\(targetY\)/g) || []).length, 3, 'تعريف + قفزة قبل وبعد التبديل');
  assert.ok(js.includes('cancelRouteJump()') && js.includes('TawwarCancelRouteJump'), 'استثناء تمرير مقصود');
  assert.ok(html.includes('>v21<') && html.includes('إصدار v21') && html.includes('platform.js?v=v21'));
  return 'مدخل واحد محروس + v20';
});
console.log('route-jump-v17: ' + passed + '/' + passed + ' ناجح');
