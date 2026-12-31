// v29: جولة شكل — حارس بعرض كامل ومقياس تماسك، إجراءات متوازنة، خلية صدمات بسطر واحد
const assert = require('assert');
const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');
const css = fs.readFileSync('public/platform.css', 'utf8');
const intel = fs.readFileSync('public/intelligence.js', 'utf8');
const sw = fs.readFileSync('public/sw.js', 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log(name + ': ناجح'); }

check('ختم v39 وكسر كاش كامل', () => {
  assert.ok(html.includes('>v41<') && html.includes('إصدار v41'));
  for (const a of ['platform.css', 'ai-config.js', 'platform-core.js', 'platform.js', 'decision-ops.js', 'accessibility.js', 'intelligence.js'])
    assert.ok(html.includes(a + '?v=v41'), a);
  assert.ok(sw.includes('tawwar-shell-v41') && intel.includes('sim-engine.js?v=v41'));
  assert.ok(!html.includes('?v=v28') && !sw.includes('v28'));
});
check('حارس المدخلات شريط كامل العرض بمقياس تماسك مرئي', () => {
  assert.ok(css.includes('.intel-grid>article:first-child{grid-column:1/-1}'));
  assert.ok(css.includes('.intel-guard-meter{'));
  assert.ok(intel.includes('intel-guard-meter') && intel.includes('aria-label="درجة التماسك '));
});
check('إجراءات ذكاء القرار شبكة متوازنة لا زر وحيد بعرض الصف', () => {
  assert.ok(css.includes('.intel-actions{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr))'));
  assert.ok(css.includes('.intel-actions .btn{width:100%;min-height:52px}'));
});
check('خلية شدة الصدمة: الحقل والوحدة سطر واحد (20% لا تلف)', () => {
  assert.ok(css.includes('#projectModelForm .sim-table td{white-space:nowrap}'));
  assert.ok(css.includes('#projectModelForm .sim-table td input[type="number"]{display:inline-block;width:92px'));
  assert.ok(css.includes('#projectModelForm .sim-table td:last-child{white-space:normal'));
});
check('رأس قسم متماسك وبطاقات أرشق وحوار بحث على قدر النتائج', () => {
  assert.ok(css.includes('.section-head>div{flex:1 1 auto;min-width:0}'));
  assert.ok(css.includes('.section-head .sub{max-width:74ch;text-wrap:balance}'));
  assert.ok(css.includes('.tool{min-height:0;padding:15px}'));
  assert.ok(css.includes('.search-dialog{height:fit-content}'));
  assert.ok(css.includes('.result-head h3{border-inline-start:4px solid var(--c)'));
});
check('إصلاح التبويب الطرفي v28 لم يُكسر', () => {
  assert.ok(css.includes('.tabbar-wrap{display:grid;grid-template-columns:44px minmax(0,1fr) 44px'));
  assert.ok(css.includes('.sim-table th:first-child{white-space:nowrap'));
});
console.log('visual-polish10-v29: ' + passed + '/' + passed);
