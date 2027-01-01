// v52: رحلة مستخدم حقيقي — لا «-0»، هدف يعيد التحليل وحده، نسخة احتياطية كاملة
const assert = require('assert');
const fs = require('fs');
const read = p => fs.readFileSync(p, 'utf8');
const html = read('public/index.html'), js = read('public/platform.js'), intel = read('public/intelligence.js');
const ops = read('public/decision-ops.js'), core = read('public/platform-core.js'), shop = read('public/shop.js'), sw = read('public/sw.js');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('ختم v52 وكسر كاش وعامل خدمة', () => {
  assert.ok(html.includes('>v52<') && html.includes('إصدار v52') && html.includes('محسّن v52'));
  for (const a of ['platform.css', 'ai-config.js', 'platform-core.js', 'platform.js', 'decision-ops.js', 'accessibility.js'])
    assert.ok(html.includes(a + '?v=v52'), a);
  assert.ok(sw.includes('qarari-shell-v52'));
});

check('لا صفر سالب في أي منسّق أرقام', () => {
  // رحلة التسعير: ربح سعر التعادل -0.00 كان يظهر «-0 ج.م»
  assert.ok(js.includes('const v = Math.round(n * 100) / 100; return (v === 0 ? 0 : v)'), 'pricing fmt');
  assert.strictEqual((js.match(/\(v === 0 \? 0 : v\)/g) || []).length >= 3, true, 'platform fmts');
  assert.ok(intel.includes("(Number(n) === 0 ? 0 : Number(n)).toLocaleString('ar-EG'"), 'intel fmt');
  assert.ok(ops.includes("(v === 0 ? 0 : v).toLocaleString"), 'ops fmtNum');
  assert.ok(core.includes("(Number(n) === 0 ? 0 : Number(n)).toLocaleString"), 'core money');
  assert.strictEqual((core.match(/Number\(v\)===0\?0:Number\(v\)/g) || []).length, 2, 'chart fmtV');
  assert.ok(shop.includes("(Number(v)||0) === 0 ? 0 : Number(v)"), 'shop money');
  assert.strictEqual((-0).toLocaleString('ar-EG-u-nu-latn').includes('-0'), true, 'المشكلة أصلية في JS');
  assert.strictEqual((0).toLocaleString('ar-EG-u-nu-latn'), '0');
});

check('تغيير الهدف يعيد التحليل وحده بلا ضغطة إضافية', () => {
  assert.ok(intel.includes('goalTimer = setTimeout'), 'debounce');
  assert.ok(intel.includes("if (num(p.sellPrice || p.price) > 0) runIntel()"), 'auto run');
  assert.ok(!intel.includes('اضغط «حلّل قراري الآن» لحساب احتمال بلوغه'), 'لا خطوة زائدة');
  assert.ok(intel.includes('جارٍ حساب احتمال بلوغه'), 'رسالة فورية');
});

check('النسخة الاحتياطية تشمل الهدف والسيناريوهات وسهولة الاستخدام والثيم', () => {
  const m = js.match(/const BACKUP_KEYS = \[([^\]]+)\]/);
  assert.ok(m, 'BACKUP_KEYS موجودة');
  for (const k of ['platform-goal-net-v1', 'platform-scenarios-v1', 'tawwar-access-v1', 'platform-theme'])
    assert.ok(m[1].includes("'" + k + "'"), k);
  // المفاتيح السرية تبقى خارج النسخ دائمًا
  assert.ok(!m[1].includes('platform-ai-profile-keys'), 'مفاتيح النماذج خارج النسخة');
  assert.ok(!m[1].includes('platform-own-model-key'), 'مفتاح النموذج الخاص خارج النسخة');
});

console.log('improve-v52: ' + passed + '/' + passed);
