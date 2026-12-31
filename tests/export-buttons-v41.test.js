// v41: توحيد أزرار بطاقة «تصدير ومصروف متكرر» — سطر واحد وارتفاع واحد
const assert = require('assert');
const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');
const css = fs.readFileSync('public/platform.css', 'utf8');
const sw = fs.readFileSync('public/sw.js', 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log(name + ': ناجح'); }

check('ختم v41 وكسر كاش وعامل خدمة', () => {
  assert.ok(html.includes('>v41<') && html.includes('إصدار v41') && html.includes('محسّن v41'));
  for (const a of ['platform.css','platform.js','platform-core.js','intelligence.js','accessibility.js','ai-config.js','decision-ops.js'])
    assert.ok(html.includes(a + '?v=v41'), a);
  assert.ok(sw.includes('tawwar-shell-v41'));
});
check('الأزرار الأربعة موجودة بنصوصها', () => {
  for (const [id, text] of [['exportProductsBtn','تصدير المنتجات CSV'],['exportWeeklyBtn2','تصدير الأسبوعي CSV'],['exportExpensesBtn','تصدير المصروفات CSV'],['recurringExpenseBtn','كرّر آخر مصروف ثابت']])
    assert.ok(html.includes('id="' + id + '"') && html.includes(text), id);
  assert.ok(html.includes('class="actions data-export-actions"'));
});
check('شبكة عمودين متساويين وسطر واحد بارتفاع موحد', () => {
  assert.ok(css.includes('.data-export-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}'));
  assert.ok(css.includes('.data-export-actions .btn{flex:none;min-width:0;white-space:nowrap;padding-inline:8px;font-size:.94rem;min-height:52px}'));
});
check('الهاتف والخط الكبير عمود واحد بلا قصّ', () => {
  assert.ok(css.includes('@media(max-width:560px){.data-export-actions{grid-template-columns:minmax(0,1fr)}}'));
  assert.ok(css.includes('html[data-a11y-font="150"] .data-export-actions{grid-template-columns:minmax(0,1fr)}'));
});
console.log('export-buttons-v41: ' + passed + '/' + passed);
