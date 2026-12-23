// v26: إتاحة وسهولة استخدام للجميع — لوحة وصول، وضع سهل، جولة، مساعدة، تباين محسوب
const assert = require('assert');
const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');
const css = fs.readFileSync('public/platform.css', 'utf8');
const a11y = fs.readFileSync('public/accessibility.js', 'utf8');
const sw = fs.readFileSync('public/sw.js', 'utf8');
let passed = 0;
function check(name, fn) { const d = fn(); passed++; console.log(name + ': ناجح' + (d ? ' (' + d + ')' : '')); }

// تباين WCAG محسوب من قيم CSS الفعلية
function lum(hex) {
  const c = [1, 3, 5].map(i => parseInt(hex.substr(i, 2), 16) / 255)
    .map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratio(fg, bg) { const a = lum(fg), b = lum(bg); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); }
function vars(block) {
  const out = {};
  for (const m of block.matchAll(/(--[\w-]+):(#[0-9a-fA-F]{3,6})(?=[;}])/g))
    out[m[1]] = m[2].length === 4 ? '#' + [...m[2].slice(1)].map(c => c + c).join('') : m[2];
  return out;
}
const dark = vars(css.match(/:root\{[^}]*\}/)[0]);
const light = vars(css.match(/html\[data-theme="light"\]\{[^}]*\}/)[0]);
const hcDark = Object.assign({}, dark, vars(css.match(/html\[data-a11y-contrast="high"\]\{[^}]*\}/)[0]));
const hcLight = Object.assign({}, light, vars(css.match(/html\[data-theme="light"\]\[data-a11y-contrast="high"\]\{[^}]*\}/)[0]));

check('تباين نص ≥4.5 في فاتح/داكن/تباين عالٍ', () => {
  const sets = [['داكن', dark], ['فاتح', light], ['عالٍ داكن', hcDark], ['عالٍ فاتح', hcLight]];
  const report = [];
  for (const [name, v] of sets) {
    for (const key of ['--text', '--muted']) {
      const r = ratio(v[key], v['--bg']);
      assert.ok(r >= 4.5, name + ' ' + key + ' = ' + r.toFixed(2));
      report.push(name + ' ' + key.slice(2) + ' ' + r.toFixed(1));
    }
    // عناصر كبيرة/أيقونات ≥3
    const ra = ratio(v['--a'], v['--bg']);
    assert.ok(ra >= 3, name + ' accent = ' + ra.toFixed(2));
    report.push(name + ' accent ' + ra.toFixed(1));
  }
  return report.join('، ');
});

check('لوحة إعدادات وصول ظاهرة في الهيدر والتذييل', () => {
  for (const id of ['a11yBtn', 'footerA11yBtn', 'a11yDialog', 'a11yResetBtn', 'helpBtn', 'footerTourBtn'])
    assert.ok(html.includes('id="' + id + '"'), id);
  assert.ok(html.includes('سهولة الاستخدام'), 'نص ظاهر لا أيقونة فقط');
  for (const v of ['90', '100', '112', '125', '150'])
    assert.ok(html.includes('name="a11yFont" value="' + v + '"'), 'font ' + v);
  for (const id of ['a11yContrast', 'a11yMotion', 'a11yEasy', 'a11yTouch'])
    assert.ok(html.includes('id="' + id + '"'), id);
  return 'خط 100/112/125/150 + 4 مفاتيح + إعادة افتراضي';
});

check('حفظ محلي وتطبيق فوري وبقاء بعد تحديث', () => {
  assert.ok(a11y.includes("localStorage.setItem(KEY"), 'save');
  assert.ok(html.includes("localStorage.getItem('tawwar-access-v1')"), 'inline apply before paint');
  assert.ok(css.includes('html[data-a11y-font="150"]{font-size:24px}'), 'font scale css');
  assert.ok(css.includes('html[data-a11y-motion="reduced"]'), 'reduced motion css');
  assert.ok(css.includes('html[data-a11y-touch="large"]'), 'large touch css');
  return 'tawwar-access-v1';
});

check('قارئ شاشة ولوحة مفاتيح', () => {
  assert.ok(html.includes('data-skip-main') && html.includes('تخطَّ إلى المحتوى الرئيسي'), 'skip link');
  assert.ok(html.includes('<main id="mainContent" tabindex="-1"'), 'main landmark');
  assert.ok(html.includes('id="a11yLive" role="status" aria-live="polite"'), 'live polite');
  assert.ok(html.includes('id="a11yAlert" role="alert"'), 'live alert');
  assert.ok(css.includes(':focus-visible{outline:3px'), 'focus visible');
  assert.ok(a11y.includes('lastOpener') && a11y.includes('focus()'), 'focus restore');
  return 'skip + landmarks + live + focus';
});

check('وضع سهل ومساعدة سياقية وجولة', () => {
  assert.ok(a11y.includes('EASY_NOTES') && a11y.includes('ببساطة'), 'easy notes');
  assert.ok(css.includes('html[data-a11y-easy="on"] .easy-note{display:block'), 'easy note css');
  assert.ok(a11y.includes('foldAdvanced'), 'fold advanced');
  assert.ok(a11y.includes("btn.className = 'help-btn'") && a11y.includes('مساعدة: شرح'), 'help buttons');
  assert.ok(html.includes('id="tourDialog"') && html.includes('id="tourBanner"'), 'tour');
  assert.ok(a11y.includes('tawwar-tour-v1'), 'tour once');
  return 'شرح مبسط + ؟ + جولة 5 خطوات';
});

check('رسائل خطأ سهلة وحقول صحيحة واتصال', () => {
  assert.ok(a11y.includes('showFieldError') && a11y.includes('aria-invalid'), 'field errors');
  assert.ok(html.includes('type="tel"') && html.includes('autocomplete="tel"'), 'tel field');
  assert.ok(html.includes('autocomplete="name"') && html.includes('autocomplete="organization"'), 'autocomplete');
  assert.ok(html.includes('id="offlineBanner"') && a11y.includes("addEventListener('offline'"), 'offline honest');
  assert.ok(css.includes('.field-error') && css.includes('⚠') === false, 'error icon+text in js');
  return 'خطأ + إصلاح + مكان الحقل';
});

check('أهداف لمس ≥44 وختم v26 وكاش', () => {
  assert.ok(css.includes('.icon-btn{min-width:44px;min-height:44px}'), '44px');
  assert.ok(html.includes('>v26<') && html.includes('إصدار v26') && html.includes('accessibility.js?v=v26'));
  assert.ok(sw.includes('tawwar-shell-v26') && sw.includes('accessibility.js?v=v26'), 'sw shell');
  return 'v26';
});

console.log('accessibility: ' + passed + '/' + passed + ' ناجح');
