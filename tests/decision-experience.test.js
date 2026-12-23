// تجربة قرار بهوية عربية خاصة: وعد ومؤشرات محرك حقيقية وحزم قرار ومراحل خمس وبطاقات حكم ومقارنة
const assert = require('assert');
const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');
const css = fs.readFileSync('public/platform.css', 'utf8');
const js = fs.readFileSync('public/platform.js', 'utf8');
const core = require('../public/platform-core.js');

// وعد قصير ومشكلة/حل ومؤشرات من محركنا لا عملاء مختلقين
for (const m of ['قرّر بالأرقام', 'لا بالإحساس', 'المشكلة', 'الحل عندنا', 'engine-metrics', '>23<', '5 ملايين', '>12<', 'حزم قطاعية بافتراضات موسومة'])
  assert.ok(html.includes(m), 'hero marker ' + m);
assert.ok(!/عميل|شركة تستخدم|٪ رضا|% رضا/.test(html.split('engine-metrics')[1].split('problem-solution')[0]), 'no invented customer metrics');

// حزم قطاعية مرقمة كأسئلة قرار تطابق حزم المحرك الست
const cards = [...html.matchAll(/data-sector="([a-z]+)"/g)].map(m => m[1]);
assert.deepStrictEqual(cards.sort(), Object.keys(core.SECTOR_PACKS).sort(), 'sector cards match engine packs');
assert.ok(js.includes("project.sectorPack = pack") && js.includes("location.hash = '#/report'"), 'sector card opens report with pack');
assert.ok(html.includes('افتراضات إرشادية منخفضة الثقة'), 'assumptions labeled');

// مسار 5 مراحل في الرئيسية والتقرير ونموذج المشروع + ملخص افتراضات ظاهر
assert.strictEqual((html.match(/data-stage-rail/g) || []).length, 3, 'stage rail home+report+model');
for (const stage of ['عرّف مشروعك', 'صرّح بافتراضاتك', 'قيود وأهداف', 'احسب وحاكِ', 'نفّذ وراقب'])
  assert.ok(html.includes(stage), 'stage ' + stage);
assert.strictEqual((html.match(/data-assumptions/g) || []).length, 2, 'assumptions summary visible');
assert.ok(js.includes('assumptionsText') && js.includes('markStages'), 'stage/assumptions logic');

// بطاقات حكم رقمية أعلى التقرير تشمل صافي واحتمالات محاكاة
for (const m of ['صافي شهري أساسي', 'احتمال شهر خاسر (محاكاة)', 'احتمال نقد سالب (محاكاة)', '__lastSimSummary'])
  assert.ok(js.includes(m), 'verdict card ' + m);

// جدول مقارنة دراسة ثابتة مقابل نموذج حي
for (const m of ['compare-table', 'دراسة جدوى ثابتة', 'نموذجك الحي هنا', 'تسجيل أسبوعي يعاير النموذج'])
  assert.ok(html.includes(m), 'compare ' + m);

// هوية خاصة سماوي/ذهبي لا برتقالي مكوك، وحركة تحترم reduced-motion، وهاتف
assert.ok(css.includes('--gold:#e8c476') && css.includes('--sky:#38bdf8'), 'own sky/gold identity');
assert.ok(css.includes('@media(prefers-reduced-motion:reduce)') && css.includes('.sector-card{transition:none}'), 'reduced motion');
assert.ok(css.includes('@media(max-width:640px)') && css.includes('.sector-grid{grid-template-columns:1fr}'), 'phone layout');
assert.ok(html.includes('platform.css?v=decision1') && html.includes('platform.js?v=decision1'), 'cache bust decision1');
assert.ok(fs.readFileSync('public/sw.js', 'utf8').includes('tawwar-shell-v11'), 'sw v11');
// لا كسر وجهات/سحب تبويبات
for (const m of ['data-tab="project-model"', 'tabbarReset', 'pmAdvancedBtn', 'simSearchBtn'])
  assert.ok(html.includes(m), 'destination intact ' + m);
console.log('decision-experience ok');
