// v39: صغائر فحص جهاز المستخدم — طرفيا التبويبات من كل مسار، بطاقة خطة،
// عنوان هاتف، منزلق ماذا لو بلا حفظ
const assert = require('assert');
const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');
const css = fs.readFileSync('public/platform.css', 'utf8');
const platform = fs.readFileSync('public/platform.js', 'utf8');
const intel = fs.readFileSync('public/intelligence.js', 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log(name + ': ناجح'); }

check('1 وصول الوجهة يجمع الرئيسية والتسجيل والنشط كاملة متى أمكن', () => {
  assert.ok(platform.includes('function tabbarArrival(activeEl)'), 'arrival alignment exists');
  assert.ok(platform.includes("['home', 'weekly']"), 'edge tabs required together');
  assert.ok(platform.includes('window.TawwarTabbarArrival = tabbarArrival'));
  assert.ok(platform.includes('if (window.TawwarTabbarArrival) window.TawwarTabbarArrival(a);'),
    'route arrival uses it from every path');
  assert.ok(platform.includes('tabbarArrival(activeTab)'), 'first load uses it');
  assert.ok(platform.includes('protectedFull'), 'settle align never sacrifices a full edge tab');
  assert.ok(platform.includes("x.a.dataset.tab === 'home' || x.a.dataset.tab === 'weekly'"));
});

check('2 بطاقة خطة 7/30/90 كاملة العرض ومهامها ثلاث متوازنة', () => {
  assert.ok(html.includes('intel-plan-panel'));
  assert.ok(css.includes('.intel-grid>.intel-plan-panel{grid-column:1/-1}'));
  assert.ok(css.includes('#intelPlan{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))'));
  assert.ok(css.includes('@media(max-width:760px){#intelPlan{grid-template-columns:1fr}}'));
});

check('3 عنوان هاتف الملف محتوى داخل حدود حقله', () => {
  assert.ok(html.includes('class="profile-phone-label"><span>رقم هاتف النشاط / واتساب</span>'));
  assert.ok(css.includes('.profile-grid label{min-width:0}'));
  assert.ok(css.includes('.profile-phone-label>span{display:block;max-width:100%;overflow-wrap:anywhere}'));
});

check('4 منزلق ماذا لو تقدير فقط بلا مؤشر حفظ', () => {
  assert.ok(intel.includes('type="range" data-no-save id="intelWi-'));
  assert.ok(platform.includes("el.type === 'range'"), 'range inputs excluded from save indicator');
  assert.ok(platform.includes('el.dataset.noSave != null'), 'data-no-save excluded');
  assert.ok(intel.includes("addEventListener('input', wiUpdate)"), 'instant estimate kept');
});

check('إصدار v40 أختام وكسر كاش وعامل خدمة', () => {
  assert.ok(html.includes('>v40<') && html.includes('إصدار v40') && html.includes('محسّن v40'));
  assert.ok(fs.readFileSync('public/sw.js', 'utf8').includes('tawwar-shell-v40'));
  assert.ok(!html.includes('?v=v32') && platform.includes("register('sw.js?v=v40'"));
  assert.ok(intel.includes('sim-engine.js?v=v40'));
});

console.log('device-minors-v39: ' + passed + '/' + passed);
