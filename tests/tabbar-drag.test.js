// اختبار سلوكي لشريط التبويبات القابل للسحب: يشغّل كود platform.js فعليًا على DOM مزيف
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = read('public/index.html'), css = read('public/platform.css'), js = read('public/platform.js');

// علامات ثابتة
for (const marker of ['tabbarReset', 'tabbarLive', 'platform.css?v=polish1', 'platform.js?v=polish1', 'draggable="false"']) {
  assert.ok(html.includes(marker), 'html ' + marker);
}
for (const rule of ['.tabbar{cursor:grab;touch-action:pan-y', '.tabbar.dragging{cursor:grabbing',
  '.tabbar a.reorder-lift', '.tabbar-reset{', '-webkit-user-drag:none']) {
  assert.ok(css.includes(rule), 'css ' + rule);
}
assert.ok(read('public/sw.js').includes('tawwar-shell-v13'), 'sw v8');
for (const marker of ['DRAG_THRESHOLD = 6', 'LONG_PRESS_MS = 500', 'startMomentum', 'platform-tab-order',
  'suppressClick', "addEventListener('wheel'", "e.key === 'ArrowLeft'", 'setPointerCapture']) {
  assert.ok(js.includes(marker), 'js ' + marker);
}

// ===== DOM مزيف =====
class El {
  constructor(tab) {
    this.dataset = tab ? { tab } : {};
    this.children = []; this.parent = null; this.hidden = false;
    this.scrollLeft = 0; this.scrollWidth = 1600; this.clientWidth = 800;
    this.handlers = {}; this.focused = false;
    const set = new Set();
    this.classList = {
      add: c => set.add(c), remove: (...cs) => cs.forEach(c => set.delete(c)),
      contains: c => set.has(c), toggle: (c, on) => on ? set.add(c) : set.delete(c)
    };
    this._classes = set;
  }
  get lastElementChild() { return this.children[this.children.length - 1] || null; }
  get nextElementSibling() {
    if (!this.parent) return null;
    const i = this.parent.children.indexOf(this);
    return this.parent.children[i + 1] || null;
  }
  appendChild(el) {
    if (el.parent) el.parent.children.splice(el.parent.children.indexOf(el), 1);
    el.parent = this; this.children.push(el); return el;
  }
  insertBefore(el, ref) {
    if (el.parent) el.parent.children.splice(el.parent.children.indexOf(el), 1);
    el.parent = this; this.children.splice(this.children.indexOf(ref), 0, el); return el;
  }
  querySelectorAll(sel) { return sel.includes('data-tab') ? this.children.slice() : []; }
  querySelector(sel) { return sel.includes('active') ? this.children.find(c => c._classes.has('active')) || null : null; }
  addEventListener(type, fn) { (this.handlers[type] = this.handlers[type] || []).push(fn); }
  dispatch(type, ev) {
    ev.type = type; ev.preventDefault = ev.preventDefault || (() => { ev._prevented = true; });
    ev.stopPropagation = ev.stopPropagation || (() => { ev._stopped = true; });
    (this.handlers[type] || []).forEach(fn => fn(ev));
    return ev;
  }
  closest(sel) { return sel.includes('data-tab') && this.dataset.tab ? this : null; }
  focus() { this.focused = true; if (this._doc) this._doc.activeElement = this; }
  scrollIntoView() {}
  scrollBy(o) { this.scrollLeft += o.left; }
  setPointerCapture() {}
  getBoundingClientRect() {
    if (this.dataset.tab && this.parent) {
      const i = this.parent.children.indexOf(this);
      const left = 800 - (i + 1) * 100; // RTL: الأول يمينًا
      return { left, right: left + 100, width: 100, top: 0, bottom: 50 };
    }
    return { left: 0, right: 800, width: 800, top: 0, bottom: 60 };
  }
}
const IDS = ['home', 'project-model', 'report', 'pricing', 'messages', 'week', 'weekly', 'tools', 'profile', 'model', 'data', 'decisions', 'trial', 'advanced'];
function buildWorld(savedOrder) {
  const bar = new El(); IDS.forEach(id => bar.appendChild(new El(id)));
  bar.children[1]._classes.add('active');
  const els = { tabbar: bar, tabbarPrev: new El(), tabbarNext: new El(), tabbarReset: new El(), tabbarLive: new El() };
  els.tabbarReset.hidden = true;
  const store = {};
  if (savedOrder) store['platform-tab-order'] = JSON.stringify(savedOrder);
  const rafQueue = [];
  const sandbox = {
    console, setTimeout, clearTimeout, performance,
    document: { getElementById: id => els[id] || null, activeElement: null },
    localStorage: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; }
    },
    navigator: {},
    requestAnimationFrame: fn => { rafQueue.push(fn); return rafQueue.length; },
    cancelAnimationFrame: () => {}
  };
  sandbox.window = {
    matchMedia: () => ({ matches: false }),
    addEventListener: () => {}
  };
  sandbox.globalThis = sandbox;
  const start = js.indexOf('// ===== شريط التبويبات: أزرار');
  const end = js.indexOf('// ===== نسخ احتياطي مشفر');
  assert.ok(start > 0 && end > start, 'tabbar IIFE found');
  Object.values(els).forEach(el => { el._doc = sandbox.document; });
  bar.children.forEach(el => { el._doc = sandbox.document; });
  vm.createContext(sandbox);
  vm.runInContext(js.slice(start, end), sandbox);
  return { bar, els, store, rafQueue, document: sandbox.document };
}
const order = bar => bar.children.map(c => c.dataset.tab);
const tab = (bar, id) => bar.children.find(c => c.dataset.tab === id);
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  // ترتيب محفوظ يُطبق، والرئيسية مثبّتة أولًا، وزر إعادة الضبط يظهر
  let w = buildWorld(['pricing', 'home', 'report', 'bogus']);
  assert.deepStrictEqual(order(w.bar).slice(0, 3), ['home', 'pricing', 'report'], 'saved order applied, home pinned');
  assert.strictEqual(order(w.bar).length, 14, 'all tabs present');
  assert.strictEqual(w.els.tabbarReset.hidden, false, 'reset visible with custom order');
  w.els.tabbarReset.dispatch('click', {});
  assert.deepStrictEqual(order(w.bar), IDS, 'reset restores default order');
  assert.strictEqual(w.store['platform-tab-order'], undefined, 'reset clears saved order');

  // نقرة عادية بلا سحب لا تُكتم
  w = buildWorld(null);
  let t = tab(w.bar, 'pricing');
  w.bar.dispatch('pointerdown', { pointerId: 1, button: 0, clientX: 500, clientY: 10, target: t });
  w.bar.dispatch('pointermove', { pointerId: 1, clientX: 503, clientY: 10, target: t });
  w.bar.dispatch('pointerup', { pointerId: 1, clientX: 503, clientY: 10, target: t });
  let click = w.bar.dispatch('click', { target: t });
  assert.ok(!click._prevented, 'plain tap click not suppressed');

  // سحب بالفأرة: يمرّر، ويكتم نقرة الإفلات، ويبدأ زخمًا
  w.bar.scrollLeft = 0;
  w.bar.dispatch('pointerdown', { pointerId: 2, button: 0, clientX: 400, clientY: 10, target: t });
  w.bar.dispatch('pointermove', { pointerId: 2, clientX: 460, clientY: 10, target: t });
  assert.strictEqual(w.bar.scrollLeft, -60, 'drag right scrolls toward RTL end');
  assert.ok(w.bar._classes.has('dragging'), 'grabbing state during drag');
  w.bar.dispatch('pointermove', { pointerId: 2, clientX: 520, clientY: 10, target: t });
  w.bar.dispatch('pointerup', { pointerId: 2, clientX: 520, clientY: 10, target: t });
  click = w.bar.dispatch('click', { target: t });
  assert.ok(click._prevented && click._stopped, 'release click suppressed after drag');
  assert.ok(!w.bar._classes.has('dragging'), 'dragging class removed');
  assert.ok(w.rafQueue.length > 0, 'momentum scheduled after fast drag');
  const before = w.bar.scrollLeft;
  let now = performance.now();
  for (let i = 0; i < 5 && w.rafQueue.length; i++) { now += 16; w.rafQueue.shift()(now); }
  assert.ok(w.bar.scrollLeft < before, 'momentum keeps scrolling same direction');

  // عجلة أفقية تمرّر، والرأسية لا تُختطف
  const sl = w.bar.scrollLeft;
  let wheel = w.bar.dispatch('wheel', { deltaX: 120, deltaY: 0, deltaMode: 0 });
  assert.ok(wheel._prevented && w.bar.scrollLeft === sl - 120, 'horizontal wheel scrolls bar');
  wheel = w.bar.dispatch('wheel', { deltaX: 0, deltaY: 120, deltaMode: 0 });
  assert.ok(!wheel._prevented, 'vertical wheel left to page');

  // أسهم لوحة المفاتيح: اليسار = التالي في RTL
  tab(w.bar, 'report').focus();
  w.bar.dispatch('keydown', { key: 'ArrowLeft' });
  assert.strictEqual(w.document.activeElement.dataset.tab, 'pricing', 'ArrowLeft moves to next tab');
  w.bar.dispatch('keydown', { key: 'ArrowRight' });
  assert.strictEqual(w.document.activeElement.dataset.tab, 'report', 'ArrowRight moves back');
  w.bar.dispatch('keydown', { key: 'End' });
  assert.strictEqual(w.document.activeElement.dataset.tab, 'advanced', 'End jumps to last');

  // ضغط مطول ثم سحب يعيد الترتيب ويحفظه ويكتم النقرة
  w = buildWorld(null);
  t = tab(w.bar, 'advanced'); // أقصى اليسار
  w.bar.dispatch('pointerdown', { pointerId: 3, button: 0, clientX: 50, clientY: 10, target: t });
  await sleep(560);
  assert.ok(t._classes.has('reorder-lift'), 'long press lifts tab');
  w.bar.dispatch('pointermove', { pointerId: 3, clientX: 660, clientY: 10, target: t }); // قرب اليمين بعد الرئيسية
  w.bar.dispatch('pointerup', { pointerId: 3, clientX: 660, clientY: 10, target: t });
  assert.strictEqual(order(w.bar)[0], 'home', 'home stays pinned first');
  assert.strictEqual(order(w.bar)[1], 'advanced', 'tab reordered near front');
  assert.deepStrictEqual(JSON.parse(w.store['platform-tab-order']), order(w.bar), 'new order saved locally');
  assert.strictEqual(w.els.tabbarReset.hidden, false, 'reset appears after reorder');
  click = w.bar.dispatch('click', { target: t });
  assert.ok(click._prevented, 'reorder release click suppressed');

  // حركة سريعة قبل الضغط المطول = سحب تمرير لا إعادة ترتيب
  w = buildWorld(null);
  t = tab(w.bar, 'pricing');
  w.bar.dispatch('pointerdown', { pointerId: 4, button: 0, clientX: 400, clientY: 10, target: t });
  w.bar.dispatch('pointermove', { pointerId: 4, clientX: 470, clientY: 10, target: t });
  await sleep(560);
  assert.ok(!t._classes.has('reorder-lift'), 'fast move cancels long press');
  w.bar.dispatch('pointerup', { pointerId: 4, clientX: 470, clientY: 10, target: t });

  console.log('tabbar-drag: all passed');
})().catch(e => { console.error(e); process.exit(1); });
