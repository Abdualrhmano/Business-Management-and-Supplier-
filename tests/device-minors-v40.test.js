// v40: صغائر فحص جهاز v39 — زر فاتورة، شريط حقل النص، صيغة التاريخ
const assert = require('assert');
const fs = require('fs');
const Core = require('../public/platform-core.js');
const html = fs.readFileSync('public/index.html', 'utf8');
const css = fs.readFileSync('public/platform.css', 'utf8');
const js = fs.readFileSync('public/platform.js', 'utf8');
const sw = fs.readFileSync('public/sw.js', 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log(name + ': ناجح'); }

check('ختم v41 وكسر كاش وعامل خدمة', () => {
  assert.ok(html.includes('>v41<') && html.includes('إصدار v41') && html.includes('محسّن v41'));
  for (const a of ['platform.css','platform.js','platform-core.js','intelligence.js','accessibility.js','ai-config.js','decision-ops.js'])
    assert.ok(html.includes(a + '?v=v41'), a);
  assert.ok(sw.includes('tawwar-shell-v41'));
});
check('(أ) زرا الاستخراج والمثال سطر واحد بارتفاع موحد', () => {
  assert.ok(css.includes('#invoiceForm .actions .btn{flex:1 1 0;min-width:0;white-space:nowrap'));
  assert.ok(html.includes('id="invoiceExtractBtn"') && html.includes('استخرج الحقول للمراجعة'));
  assert.ok(html.includes('id="invoiceExampleBtn"') && html.includes('مثال فاتورة'));
});
check('(ب) نص نائب الفاتورة على قدر أسطر الحقل بلا شريط زائد', () => {
  const m = html.match(/<textarea id="invoiceText" rows="(\d+)" placeholder="([^"]*)">/);
  assert.ok(m, 'حقل نص الفاتورة موجود');
  assert.strictEqual(m[2].split('&#10;').length, Number(m[1]), 'أسطر النائب = rows');
});
check('(ج) التاريخ يوم/شهر/سنة عرضًا وحفظًا ISO صحيحًا', () => {
  assert.ok(html.includes('<input id="invDate" type="text" inputmode="numeric"'));
  assert.ok(html.includes('التاريخ (يوم/شهر/سنة)') && html.includes('placeholder="01/12/2026"'));
  assert.ok(!html.includes('id="invDate" type="date"'));
  assert.strictEqual(Core.invoiceDateDisplay('2026-12-01'), '01/12/2026');
  assert.strictEqual(Core.invoiceDateDisplay(''), '');
  assert.strictEqual(Core.parseInvoiceDateInput('01/12/2026'), '2026-12-01');
  assert.strictEqual(Core.parseInvoiceDateInput('1-2-2026'), '2026-02-01');
  assert.strictEqual(Core.parseInvoiceDateInput('2026-12-01'), '2026-12-01');
  assert.strictEqual(Core.parseInvoiceDateInput('٠١/١٢/٢٠٢٦'), '2026-12-01');
  assert.strictEqual(Core.parseInvoiceDateInput('31/02/2026'), null, 'تاريخ مستحيل مرفوض');
  assert.strictEqual(Core.parseInvoiceDateInput('كلام'), null);
  assert.strictEqual(Core.parseInvoiceDateInput(''), '');
  assert.ok(js.includes('PlatformCore.invoiceDateDisplay(parsed.date)'));
  assert.ok(js.includes('PlatformCore.parseInvoiceDateInput'));
  const parsed = Core.parseInvoiceText('المورد: شركة النور\nالتاريخ: 01/12/2026\nقماش 1200\nالإجمالي: 1200');
  assert.strictEqual(parsed.date, '2026-12-01');
});
console.log('device-minors-v40: ' + passed + '/' + passed);
