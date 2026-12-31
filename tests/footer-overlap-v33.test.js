// v39: تداخل فوتر فحص جهاز المستخدم — صندوق إخلاء المسؤولية المنقّط
// لا يتداخل مع أي رابط فوتر (فحص جهاز v32 عند 988×623 أبلغ تداخله مع
// «حاسبة التسعير»؛ في Chromium نظيف قِيست فجوة 32px بلا تداخل، فالإصلاح
// تحصين بنيوي: احتواء حتمي داخل العمود + فجوة أوسع + روابط فوقه طبقةً)
const assert = require('assert');
const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');
const css = fs.readFileSync('public/platform.css', 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log(name + ': ناجح'); }

check('1 صندوق إخلاء المسؤولية محتوى داخل عمود العلامة حتمًا', () => {
  assert.ok(css.includes('.footer-brand,.footer-nav{min-width:0}'));
  assert.ok(css.includes('.footer-brand .note{width:100%;max-width:min(420px,100%);margin-inline:0;position:relative;z-index:0}'),
    'disclaimer note can never exceed its column');
});

check('2 فجوة أعمدة أوسع وروابط الفوتر فوق الصندوق طبقةً', () => {
  assert.ok(css.includes('.footer-inner{column-gap:40px}'));
  assert.ok(css.includes('.footer-nav{position:relative;z-index:1}'),
    'footer links paint above the disclaimer box');
  assert.ok(css.includes('.footer-nav a,.footer-nav .footer-link-btn{max-width:100%}'));
  assert.ok(css.includes('@media(max-width:860px){.footer-inner{column-gap:32px}}'));
});

check('3 كل روابط الفوتر موجودة ومنها حاسبة التسعير', () => {
  const footer = html.slice(html.indexOf('<footer>'), html.indexOf('</footer>'));
  for (const t of ['تقرير المشروع الكامل', 'حاسبة التسعير', 'رسائل واتساب', 'خطة الأسبوع',
    'التسجيل الأسبوعي', 'أدوات التطوير', 'ملف نشاطي', 'دليل الاستخدام', 'الخصوصية',
    'شروط الاستخدام', 'أداة إدارة المحل', 'إعدادات سهولة الاستخدام', 'جولة تعريفية قصيرة']) {
    assert.ok(footer.includes(t), 'footer link present: ' + t);
  }
  assert.ok(footer.includes('الأرقام تقديرية على مدخلاتك'), 'disclaimer text kept');
});

check('إصدار v48 أختام وكسر كاش وعامل خدمة', () => {
  assert.ok(html.includes('>v48<') && html.includes('إصدار v48') && html.includes('محسّن v48'));
  assert.ok(fs.readFileSync('public/sw.js', 'utf8').includes('tawwar-shell-v48'));
  assert.ok(!html.includes('?v=v32'));
  assert.ok(fs.readFileSync('public/platform.js', 'utf8').includes("register('sw.js?v=v48'"));
  assert.ok(fs.readFileSync('public/intelligence.js', 'utf8').includes('sim-engine.js?v=v48'));
});

console.log('footer-overlap-v39: ' + passed + '/' + passed);
