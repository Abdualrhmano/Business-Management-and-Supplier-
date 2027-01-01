// v56: قراري — إعادة تسمية كاملة، تحذير قديم يختفي، شكل أنظف
const assert = require('assert');
const fs = require('fs');
const read = p => fs.readFileSync(p, 'utf8');
const html = read('public/index.html'), js = read('public/platform.js'),
  core = read('public/platform-core.js'), sw = read('public/sw.js'),
  css = read('public/platform.css'), manifest = read('public/manifest.webmanifest');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('ختم v79 وكسر كاش وعامل خدمة قراري', () => {
  assert.ok(html.includes('>v79<') && html.includes('إصدار v79') && html.includes('محسّن v79'));
  for (const a of ['platform.css', 'ai-config.js', 'platform-core.js', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v79'), a);
  assert.ok(sw.includes('qarari-shell-v79'), 'كاش قراري');
  assert.ok(sw.includes('k !== CACHE'), 'الكاش القديم يُحذف عند التفعيل فالاسم الجديد آمن');
});

check('الاسم قراري Qarari في كل موضع يراه المستخدم', () => {
  assert.ok(html.includes('<title>قراري —'), 'عنوان الصفحة بلا تكرار v79');
  assert.ok((html.match(/<strong>قراري<\/strong>/g) || []).length >= 2, 'علامة ترويسة وتذييل بلا تكرار');
  assert.ok(manifest.includes('"name": "Qarari') && manifest.includes('"short_name": "Qarari"'), 'manifest وPWA');
  for (const f of ['guide', 'privacy', 'terms', 'landing', 'pricing-guide', 'project-report-guide', 'whatsapp-messages-guide', 'shop'])
    assert.ok(read('public/' + f + '.html').includes('قراري'), f);
  assert.ok(read('index.html').includes('قراري Qarari'), 'جذر الموقع');
  for (const [name, src] of [['index', html], ['core', core], ['platform', js], ['css', css], ['sw', sw], ['manifest', manifest]])
    assert.ok(!src.includes('طوّر شغلك') || name === 'core', name + ' بلا الاسم القديم');
  assert.ok(js.includes("'X-Title': 'Qarari'"), 'عنوان النموذج');
  assert.ok(read('public/shop.js').includes("'X-Title': 'Qarari Shop'"), 'عنوان المحل');
});

check('مفاتيح التخزين والرابط لم يتغيرا حتى لا تضيع البيانات', () => {
  assert.ok(js.includes("const DRAFT_KEY = 'platform-drafts-v1'"), 'مفتاح المسودات كما هو');
  assert.ok(core.includes('platform-') || js.includes('platform-'), 'مفاتيح platform- كما هي');
});

check('بحث قراري وQarari والاسم القديم يصل للرئيسية وذكاء القرار', () => {
  const { searchPlatform } = require('../public/platform-core.js');
  for (const q of ['قراري', 'Qarari', 'طوّر شغلك', 'طور شغلك']) {
    const r = searchPlatform(q);
    assert.ok(r.length && (r[0].route === '#/' || r[0].route === '#/intelligence'), q + ' ← ' + (r[0] && r[0].route));
  }
});

check('التحذير القديم يختفي فور تصحيح الأرقام (سيناريو الجهاز)', () => {
  // سالب ثم تصحيح 180: renderCalc الصالح يصفّر حالة «راجع الأرقام» فورًا بلا إرسال
  assert.ok(js.includes("stOk.textContent.startsWith('راجع الأرقام')"), 'فحص الحالة القديمة');
  assert.ok(js.includes("stOk.className = 'note ok'; stOk.textContent = 'اتحسبت بالأرقام اللي دخلتها.'"), 'استبدال فوري');
  const fixAt = js.indexOf('stOk'), rowsAt = js.indexOf('const rows = c.scenarios.map');
  assert.ok(fixAt > 0 && fixAt < rowsAt, 'الإصلاح في مسار الحساب الصالح قبل عرض النتائج');
});

check('شكل أنظف: لا بنفسجي خارج السماوي/الذهبي وانحناءات موحدة', () => {
  for (const src of [css, html, read('public/icon.svg')])
    assert.ok(!/#8b5cf6|#7c3aed|139,92,246|124,58,237/i.test(src), 'لا بنفسجي');
  assert.ok(css.includes('v56: قراري — شكل أنظف'), 'كتلة v56');
  assert.ok(css.includes('.card,.panel{box-shadow:var(--shadow-sm)}'), 'ظل موحد');
});

console.log('qarari-v56: ' + passed + '/' + passed);
