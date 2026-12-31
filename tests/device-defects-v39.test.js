// v39: إصلاح عيوب جهاز v38 الثلاثة — إيضاح رسم، بطاقة أداة، فراغ بيانات
const assert = require('assert');
const fs = require('fs');
const Core = require('../public/platform-core.js');
const html = fs.readFileSync('public/index.html', 'utf8');
const css = fs.readFileSync('public/platform.css', 'utf8');
const sw = fs.readFileSync('public/sw.js', 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log(name + ': ناجح'); }

check('ختم v39 وكسر كاش وعامل خدمة', () => {
  assert.ok(html.includes('>v41<') && html.includes('إصدار v41') && html.includes('محسّن v41'));
  for (const a of ['platform.css','platform.js','platform-core.js','intelligence.js','accessibility.js','ai-config.js','decision-ops.js'])
    assert.ok(html.includes(a + '?v=v41'), a);
  assert.ok(sw.includes('tawwar-shell-v41'));
});
check('(أ) وسيلة الإيضاح والعنوان HTML فوق الرسم لا داخل منطقة الأعمدة', () => {
  const svg = Core.chartBarsSvg(
    [{label:'السعر',value:14942,color:'#22d3ee'},{label:'صرف التسويق',value:174,color:'#22d3ee'}],
    {title:'مدى تأرجح الصافي عند ±10%',unit:'ج.م',legend:[{label:'مدى التأرجح',color:'#22d3ee'}]});
  const headAt = svg.indexOf('chart-head'), svgAt = svg.indexOf('<svg');
  assert.ok(headAt > -1 && headAt < svgAt, 'رأس الرسم قبل svg');
  assert.ok(svg.includes('chart-legend-item') && svg.includes('مدى التأرجح'));
  assert.ok(svg.includes('viewBox="0 0 400 300"'), 'viewBox أصغر فخط أكبر فعليًا');
  assert.ok(!svg.slice(svgAt).includes('مدى التأرجح'), 'لا نص إيضاح داخل منطقة الأعمدة');
  assert.ok(svg.includes('14,942') || svg.includes('14٬942'));
  assert.ok(css.includes('.chart-svg text{font-size:14px}'));
  const line = Core.chartLineSvg([{label:'شهر 1',value:1000}],{title:'نقد',unit:'ج.م'});
  assert.ok(line.indexOf('chart-head') < line.indexOf('<svg'));
});
check('(ب) شبكة أدوات متوازنة بلا بطاقة ممتدة وحيدة', () => {
  assert.ok(css.includes('.tool-grid{grid-template-columns:repeat(12,minmax(0,1fr))}'));
  assert.ok(css.includes('.tool-grid>.tool{grid-column:span 3}'));
  assert.ok(css.includes('.tool-grid>.tool:nth-child(n+5):nth-last-child(-n+3){grid-column:span 4}'));
  assert.ok(css.includes('.tool-grid>.tool:last-child{grid-column:span 2}'));
  assert.strictEqual(Core.TOOLS.length, 7);
});
check('(ج) التصدير في عمود المعاينة وحقول نصية أقصر', () => {
  const sideAt = html.indexOf('class="data-side"');
  const previewAt = html.indexOf('id="importPreviewTitle"');
  const exportAt = html.indexOf('id="exportProductsBtn"');
  const invoiceAt = html.indexOf('id="invoiceForm"');
  assert.ok(sideAt > -1 && sideAt < previewAt && previewAt < exportAt && exportAt < invoiceAt);
  for (const id of ['exportProductsBtn','exportWeeklyBtn2','exportExpensesBtn','recurringExpenseBtn','importApplyBtn','importUndoBtn','invoiceExtractBtn','invoiceSaveBtn'])
    assert.ok(html.includes('id="' + id + '"'), id);
  assert.ok(html.includes('<textarea id="importText" rows="5"'));
  assert.ok(html.includes('<textarea id="invoiceText" rows="4"'));
  assert.ok(css.includes('.data-side{display:grid;gap:16px'));
});
console.log('device-defects-v39: ' + passed + '/' + passed);
