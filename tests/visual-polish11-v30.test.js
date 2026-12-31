// v39: جولة شكل أعمق — بلا يتامى شبكات، هاتف LTR، بطاقات نموذج داخل حدودها
const assert = require('assert');
const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');
const css = fs.readFileSync('public/platform.css', 'utf8');
const intel = fs.readFileSync('public/intelligence.js', 'utf8');
const sw = fs.readFileSync('public/sw.js', 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log(name + ': ناجح'); }
check('ختم v39 وكسر كاش كامل', () => {
  assert.ok(html.includes('>v41<') && html.includes('إصدار v41') && html.includes('محسّن v41'));
  for (const a of ['platform.css','ai-config.js','platform-core.js','platform.js','decision-ops.js','accessibility.js','intelligence.js'])
    assert.ok(html.includes(a + '?v=v41'), a);
  assert.ok(sw.includes('tawwar-shell-v41') && intel.includes('sim-engine.js?v=v41'));
  assert.ok(!html.includes('?v=v29') && !sw.includes('v29'));
});
check('إجراءات ذكاء القرار بلا زر يتيم عند كل عرض', () => {
  assert.ok(css.includes('.intel-actions{grid-template-columns:repeat(5,minmax(0,1fr));align-items:stretch}'));
  assert.ok(css.includes('.intel-actions #intelMemoBtn,.intel-actions #intelMemoCopyBtn{grid-column:span 3}'));
});
check('رؤوس جدول الصدمات سطر واحد بما فيها ارتباط بالسوق', () => {
  assert.ok(css.includes('#projectModelForm .sim-table th{white-space:nowrap;padding-inline:10px}'));
  assert.ok(css.includes('#projectModelForm .sim-table th:last-child{white-space:normal;min-width:150px}'));
});
check('قوالب الرسائل 5+5 بلا يتيم ومعاينة على قدر المحتوى', () => {
  assert.ok(css.includes('.msg-grid{grid-template-columns:repeat(5,minmax(0,1fr))}'));
  assert.ok(css.includes('.chat-preview{min-height:190px;display:flex;flex-direction:column}'));
  assert.ok(css.includes('.chat-preview .chat-bubble{margin-block:auto}'));
});
check('رقم الهاتف اتجاه لاتيني معزول ومثال أرقام فقط', () => {
  assert.ok(html.includes('dir="ltr" placeholder="2010xxxxxxxx"'));
  assert.ok(css.includes('input[type="tel"]{direction:ltr;text-align:left;unicode-bidi:isolate}'));
  assert.ok(!html.includes('placeholder="مثال: 2010'));
});
check('بطاقات قطاعية بارتفاع طبيعي وبطاقات نموذج بعنوان داخلها', () => {
  assert.ok(css.includes('.sector-grid{align-items:start}'));
  assert.ok(css.includes('.model-card legend{float:right;width:100%'));
  assert.ok(css.includes('.model-choice:has(input:checked)'));
  assert.ok(html.includes('و <bdi>Claude</bdi>'));
});
check('مكاسب سابقة لم تُكسر: تبويب طرفي وحارس كامل العرض', () => {
  assert.ok(css.includes('.tabbar-wrap{display:grid;grid-template-columns:44px minmax(0,1fr) 44px'));
  assert.ok(css.includes('.intel-grid>article:first-child{grid-column:1/-1}'));
});
console.log('visual-polish11-v39: ' + passed + '/' + passed);
