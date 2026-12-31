// v38: فواتير واستيراد أذكى وفرضيات احتمالات ورسوم أوضح وسرعة كسولة
const assert = require('assert');
const fs = require('fs');
const Core = require('../public/platform-core.js');
const Sim = require('../public/sim-engine.js');
const html = fs.readFileSync('public/index.html', 'utf8');
const js = fs.readFileSync('public/platform.js', 'utf8');
const ops = fs.readFileSync('public/decision-ops.js', 'utf8');
const sw = fs.readFileSync('public/sw.js', 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log(name + ': ناجح'); }

check('ختم v38 وكسر كاش وعامل خدمة', () => {
  assert.ok(html.includes('>v38<') && html.includes('إصدار v38'));
  for (const a of ['platform.css','platform.js','platform-core.js','intelligence.js','accessibility.js','ai-config.js','decision-ops.js'])
    assert.ok(html.includes(a + '?v=v38'), a);
  assert.ok(sw.includes('tawwar-shell-v38') && !sw.includes("'sim-engine.js'"));
});
check('اكتشاف نوع الاستيراد تلقائيًا من العناوين', () => {
  assert.strictEqual(Core.detectImportKind('المنتج,سعر البيع,التكلفة\nعباية,399,180').kind, 'products');
  assert.strictEqual(Core.detectImportKind('الأسبوع,مبيعات,طلبات\nأسبوع 1,12000,30').kind, 'sales');
  assert.strictEqual(Core.detectImportKind('البند,المبلغ,التاريخ\nإيجار,2500,2026-12-01').kind, 'expenses');
  assert.strictEqual(Core.detectImportKind('س,ص\n1,2').kind, null);
});
check('كشف تكرار داخل الملف ومقابل المسجل', () => {
  const recs = [{label:'إيجار',amount:2500,date:'2026-12-01'},{label:'إيجار',amount:2500,date:'2026-12-01'},{label:'إنترنت',amount:400,date:'2026-12-01'}];
  const d = Core.dedupeImportRecords(recs, 'expenses', [{label:'إنترنت',amount:400,date:'2026-12-01'}]);
  assert.strictEqual(d.fresh.length, 1);
  assert.strictEqual(d.duplicates.length, 2);
});
check('استخراج فاتورة عربية كاملة مع بنود وضريبة', () => {
  const p = Core.parseInvoiceText('المورد: شركة النور للخامات\nالتاريخ: 2026-12-01\nقماش قطن 1200\nخيوط وأزرار 300\nضريبة: 210\nالإجمالي: 1710');
  assert.strictEqual(p.supplier, 'شركة النور للخامات');
  assert.strictEqual(p.date, '2026-12-01');
  assert.strictEqual(p.total, 1710);
  assert.strictEqual(p.tax, 210);
  assert.strictEqual(p.items.length, 2);
  assert.strictEqual(p.confidence, 1);
  assert.strictEqual(p.warnings.length, 0);
});
check('فاتورة ناقصة تحذر ولا تخترع أرقامًا', () => {
  const p = Core.parseInvoiceText('فاتورة بيع\nشكرًا لتعاملكم');
  assert.strictEqual(p.total, null);
  assert.ok(p.warnings.length >= 2);
  assert.ok(p.confidence < 0.5);
});
check('قالب مصروف متكرر من آخر ثابت', () => {
  const r = Core.recurringExpenseFrom([{label:'إيجار مخزن',amount:2500,date:'2026-11-01',category:'ثابت'}], null, '2026-12-31');
  assert.deepStrictEqual([r.label, r.amount, r.date], ['إيجار مخزن', 2500, '2026-12-31']);
  assert.strictEqual(Core.recurringExpenseFrom([]), null);
});
check('واجهة فاتورة بمراجعة بشرية وتحميل كسول للمكتبات', () => {
  for (const id of ['invoiceFile','invoiceText','invoiceExtractBtn','invSupplier','invTotal','invoiceSaveBtn','recurringExpenseBtn'])
    assert.ok(html.includes('id="' + id + '"'), id);
  assert.ok(js.includes('vendor/xlsx.full.min.js') && js.includes('vendor/pdf.min.js') && js.includes('vendor/pdf.worker.min.js') && js.includes('tesseract.js@5'));
  assert.ok(js.includes('لا اعتماد صامت') || html.includes('لا اعتماد صامت'));
  assert.ok(!html.includes('tesseract') && !html.includes('sheetjs'), 'لا مكتبات ثقيلة في الفتح الأول');
});
check('سرعة: محرك المحاكاة كسول لا يُحمّل مع الفتح', () => {
  assert.ok(js.includes("if(location.hash.startsWith('#/project-model'))renderProjectModelOnce()"));
  assert.ok(ops.includes("if ((location.hash || '').includes('project-model')) ensureSim().then(renderOps)"));
});
check('رسوم: وسيلة إيضاح وشبكة وقيم منسقة وبديل نصي', () => {
  const svg = Core.chartBarsSvg([{label:'فعلي',value:12345,color:'#22d3ee'},{label:'خطة',value:10000,color:'#f59e0b'}],
    {title:'طلبات',unit:'طلب',legend:[{label:'فعلي',color:'#22d3ee'},{label:'خطة',color:'#f59e0b'}]});
  assert.ok(svg.includes('فعلي') && svg.includes('fill="#22d3ee"') && svg.includes('fill="#f59e0b"') && (svg.includes('12,345') || svg.includes('12٬345')));
  assert.ok(svg.includes('<desc>') && svg.includes('chart-alt'));
  const line = Core.chartLineSvg([{label:'شهر 1',value:1000},{label:'شهر 2',value:2500}],{title:'نقد',unit:'ج.م'});
  assert.ok(line.includes('<desc>') && line.includes('نقد'));
});

// فرضيات نموذج الاحتمالات
const proj = {capital:100000,marketingBudget:5000,sellPrice:399,productCost:180,packaging:15,shipping:40,adPerSale:25,feePercent:2.5,feeFixed:5,returnRatePercent:10,monthlyDemand:300,currentStock:300,capacity:500,leadTimeDays:7,orderCost:200,fixedMonthly:3000,currency:'ج.م'};
const plan = Sim.currentPlan(proj);
const allShocks = v => Object.fromEntries(Sim.SHOCK_CATALOG.map(s => [s.id, v]));
check('فرضية: بذرة ثابتة = نتيجة قابلة لإعادة الإنتاج', () => {
  const a = Sim.runSimulation(proj, plan, {trials:20000, seed:42});
  const b = Sim.runSimulation(proj, plan, {trials:20000, seed:42});
  assert.strictEqual(a.netP50, b.netP50);
});
check('فرضية: صدمات صفر أهدأ من مضاعفة (ذيل وخسارة)', () => {
  const calm = Sim.runSimulation(proj, plan, {trials:50000, seed:42, shockScale:allShocks(0)});
  const storm = Sim.runSimulation(proj, plan, {trials:50000, seed:42, shockScale:allShocks(2)});
  assert.ok(calm.netP5 > storm.netP5, calm.netP5 + ' > ' + storm.netP5);
  assert.ok(calm.lossProbability <= storm.lossProbability);
});
check('فرضية: سعر أعلى يرفع الوسيط في النطاق المعقول', () => {
  const hi = {...proj, sellPrice:499};
  const a = Sim.runSimulation(proj, plan, {trials:50000, seed:42});
  const b = Sim.runSimulation(hi, Sim.currentPlan(hi), {trials:50000, seed:42});
  assert.ok(b.netP50 > a.netP50);
});
check('فرضية: تقارب 50 ألفًا مقابل مليون في حدود 2%', () => {
  const a = Sim.runSimulation(proj, plan, {trials:50000, seed:42});
  const b = Sim.runSimulation(proj, plan, {trials:1000000, seed:42});
  assert.ok(Math.abs(a.netP50 - b.netP50) / Math.abs(b.netP50) < 0.02, a.netP50 + ' vs ' + b.netP50);
});
check('فرضية: مدخلات شاذة لا تنتج NaN', () => {
  for (const bad of [{...proj,monthlyDemand:-50},{...proj,sellPrice:0},{...proj,returnRatePercent:150},{...proj,capital:-9999},{...proj,monthlyDemand:0}]) {
    const r = Sim.runSimulation(bad, Sim.currentPlan(bad), {trials:5000, seed:1});
    assert.ok(Number.isFinite(r.netP50) && Number.isFinite(r.netP5), JSON.stringify(bad));
  }
});
check('فرضية: Sobol قريب من العشوائي في الوسيط', () => {
  const a = Sim.runSimulation(proj, plan, {trials:50000, seed:42});
  const b = Sim.runSimulation(proj, plan, {trials:50000, seed:42, sampler:'sobol'});
  assert.ok(Math.abs(a.netP50 - b.netP50) / Math.abs(a.netP50) < 0.05, a.netP50 + ' vs ' + b.netP50);
});
console.log('functional-v38: ' + passed + '/' + passed);
