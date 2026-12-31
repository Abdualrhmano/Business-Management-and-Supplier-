// v38: جولة شكل أعمق — إيقاع تحكم موحد وحدود أهدأ وتسلسل عناوين واحد
const assert = require('assert');
const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');
const css = fs.readFileSync('public/platform.css', 'utf8');
const intel = fs.readFileSync('public/intelligence.js', 'utf8');
const sw = fs.readFileSync('public/sw.js', 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log(name + ': ناجح'); }
check('ختم v38 وكسر كاش كامل', () => {
  assert.ok(html.includes('>v38<') && html.includes('إصدار v38') && html.includes('محسّن v38'));
  assert.ok(html.includes('ملفات ربط أي نموذج (مصلّح v38)'));
  for (const a of ['platform.css','ai-config.js','platform-core.js','platform.js','decision-ops.js','accessibility.js','intelligence.js'])
    assert.ok(html.includes(a + '?v=v38'), a);
  assert.ok(sw.includes('tawwar-shell-v38') && intel.includes('sim-engine.js?v=v38'));
  assert.ok(!html.includes('?v=v36') && !sw.includes('v36'));
});
check('عناصر تحكم بارتفاع موحد 52/44/56 وحقول 52', () => {
  assert.ok(css.includes('--control-h:52px;--control-h-sm:44px'));
  assert.ok(css.includes('.btn{min-height:var(--control-h)'));
  assert.ok(css.includes('.btn-small{min-height:var(--control-h-sm)'));
  assert.ok(css.includes('label input,label select{height:var(--control-h)'));
});
check('أزرار ذكاء القرار على خط الحقل لا ممتدة 85px', () => {
  assert.ok(css.includes('.intel-actions{align-items:end}'));
  assert.ok(css.includes('.intel-actions .btn{height:var(--control-h);min-height:var(--control-h);align-self:end;border-radius:999px}'));
  assert.ok(css.includes('@media(max-width:640px){.intel-actions .btn{height:auto;min-height:var(--control-h)}}'));
});
check('حدود أهدأ لبنر الجولة وزر سهولة الاستخدام', () => {
  assert.ok(css.includes('.tour-banner{border:1px solid rgba(34,211,238,.45)'));
  assert.ok(css.includes('.a11y-header-btn{border:1px solid rgba(34,211,238,.55)}'));
});
check('تسلسل عناوين وحشوة لوحات وجداول موحدة', () => {
  assert.ok(css.includes('.result-head h3,.panel>h3{font-size:1.12rem'));
  assert.ok(css.includes('.panel{padding:clamp(18px,2.6vw,26px)}'));
  assert.ok(css.includes('.model-card{padding:clamp(18px,2.6vw,26px)}'));
  assert.ok(css.includes('table th,table td{padding:11px 12px}'));
  assert.ok(css.includes('.workspace,.task-grid,.intel-grid,.sector-grid,.tool-grid{gap:16px}'));
});
check('حركة محروسة ومكاسب سابقة لم تُكسر', () => {
  assert.ok(css.includes('@media(prefers-reduced-motion:reduce){\n  .btn,.task,.tool,.sector-card{transition:none}'));
  assert.ok(css.includes('.tabbar-wrap{display:grid;grid-template-columns:44px minmax(0,1fr) 44px'));
  assert.ok(css.includes('.model-legacy{grid-column:1/-1;display:flex;gap:14px'));
  assert.ok(css.includes('#ownBaseUrl{direction:ltr;text-align:left;unicode-bidi:isolate}'));
});
console.log('visual-polish12-v38: ' + passed + '/' + passed);
