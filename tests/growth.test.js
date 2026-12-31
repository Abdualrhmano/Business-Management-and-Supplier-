// اختبارات واجهات النمو: استيراد/تصدير، مهام، رسوم SVG، تجربة وملاحظات واحتكاك.
// تُشغَّل بعد إضافة الواجهات إلى public/platform-core.js:  node tests/growth.test.js
const assert = require('assert');
const P = require('../public/platform-core.js');

// كل الواجهات المطلوبة موجودة كدوال
for (const name of ['parseDelimited', 'mapImportColumns', 'importTable', 'toCsv',
  'productsCsvRows', 'weeklyCsvRows', 'reportCsvRows', 'tasksFromDecisions', 'taskAlerts',
  'chartLineSvg', 'chartBarsSvg', 'trialSteps', 'trialExample', 'feedbackText', 'frictionSummary']) {
  assert.strictEqual(typeof P[name], 'function', 'PlatformCore.' + name + ' is a function');
}

const flat = rows => rows.map(r => (Array.isArray(r) ? r.join('|') : String(r))).join('\n');
const countOf = v => (Array.isArray(v) ? v.length : Number(v));

// ===== parseDelimited: CSV باقتباس وفواصل داخل الخلايا =====
const csv = 'المنتج,السعر,ملاحظة\r\n"فستان, صيفي","1,250.50","قال ""ممتاز"""\r\nبلوزة,299,عادية\r\n';
const parsed = P.parseDelimited(csv);
assert.strictEqual(parsed.delimiter, ',', 'comma delimiter detected');
assert.deepStrictEqual(parsed.headers, ['المنتج', 'السعر', 'ملاحظة'], 'headers parsed');
assert.strictEqual(parsed.rows.length, 2, 'two data rows, trailing CRLF ignored');
assert.strictEqual(parsed.rows[0][0], 'فستان, صيفي', 'quoted comma kept inside cell');
assert.strictEqual(String(parsed.rows[0][1]).replace(/[٬,]/g, ''), '1250.50', 'quoted thousands number kept');
assert.strictEqual(parsed.rows[0][2], 'قال "ممتاز"', 'escaped double quotes unescaped');
assert.ok(Array.isArray(parsed.warnings), 'warnings is an array');

// سطر جديد داخل خلية مقتبسة لا يكسر الصف
const multi = P.parseDelimited('name,note\n"أ","سطر أول\nسطر ثانٍ"\n"ب","تمام"');
assert.strictEqual(multi.rows.length, 2, 'embedded newline stays in one row');
assert.ok(String(multi.rows[0][1]).includes('سطر ثانٍ'), 'embedded newline content kept');

// TSV ولصق Excel (تابات + خلايا مقتبسة + BOM)
const tsv = P.parseDelimited('﻿المنتج\tالسعر\tالمخزون\nفستان\t٣٩٩\t٨٠\n"بلوزة\tقطن"\t299\t40');
assert.strictEqual(tsv.delimiter, '\t', 'tab delimiter detected (Excel paste)');
assert.deepStrictEqual(tsv.headers, ['المنتج', 'السعر', 'المخزون'], 'BOM stripped from first header');
assert.strictEqual(tsv.rows.length, 2);
assert.strictEqual(tsv.rows[1][0], 'بلوزة\tقطن', 'quoted tab kept inside cell');
// أرقام عربية: تبقى قابلة للقراءة (محفوظة أو مطبّعة) ولا تضيع
assert.ok(/٣٩٩|399/.test(String(tsv.rows[0][1])), 'arabic-indic digits preserved or normalized');

// مدخل فارغ/تالف: لا انهيار، تحذير واضح
const empty = P.parseDelimited('');
assert.deepStrictEqual(empty.headers, []); assert.deepStrictEqual(empty.rows, []);
assert.ok(empty.warnings.length >= 1, 'empty input warns');
const ragged = P.parseDelimited('a,b,c\n1,2\n3,4,5');
assert.ok(ragged.warnings.length >= 1, 'ragged row warns');
console.log('parseDelimited: ok');

// ===== mapImportColumns: عناوين عربي/إنجليزي وبترتيب مختلف =====
const pm = P.mapImportColumns(['المخزون', 'اسم المنتج', 'عمود زائد', 'سعر البيع', 'التكلفة', 'الوحدات المباعة'], 'products');
assert.deepStrictEqual(
  { name: pm.name, price: pm.price, cost: pm.cost, units: pm.units, stock: pm.stock },
  { name: 1, price: 3, cost: 4, units: 5, stock: 0 }, 'arabic product headers mapped by index');
const pmEn = P.mapImportColumns(['Stock', ' product name ', 'PRICE', 'Cost', 'Units Sold'], 'products');
assert.deepStrictEqual(
  { name: pmEn.name, price: pmEn.price, cost: pmEn.cost, units: pmEn.units, stock: pmEn.stock },
  { name: 1, price: 2, cost: 3, units: 4, stock: 0 }, 'english headers mapped, case/space tolerant');
const sm = P.mapImportColumns(['الإنفاق الإعلاني', 'الأسبوع', 'عدد الطلبات', 'المبيعات', 'النقدية'], 'sales');
assert.deepStrictEqual(
  { week: sm.week, sales: sm.sales, orders: sm.orders, cash: sm.cash, spend: sm.spend },
  { week: 1, sales: 3, orders: 2, cash: 4, spend: 0 }, 'arabic sales headers mapped');
const em = P.mapImportColumns(['Category', 'Amount', 'Date', 'Label'], 'expenses');
assert.deepStrictEqual(
  { label: em.label, amount: em.amount, date: em.date, category: em.category },
  { label: 3, amount: 1, date: 2, category: 0 }, 'english expense headers mapped');
console.log('mapImportColumns: ok');

// ===== importTable: منتجات بأرقام عربية وعملات وفواصل آلاف =====
const productsText = [
  'المنتج,السعر,التكلفة,الوحدات,المخزون',
  'فستان صيفي,٣٩٩,١٨٠,٢٠٠,٨٠',
  '"حقيبة جلد","1,250.50","٧٥٠٫٢٥",40,15',
  'بلوزة,299 ج.م,120,100,40',
].join('\n');
const impP = P.importTable(productsText, 'products');
assert.strictEqual(impP.kind, 'products');
assert.deepStrictEqual(impP.headers, ['المنتج', 'السعر', 'التكلفة', 'الوحدات', 'المخزون']);
assert.strictEqual(impP.mapping.name, 0); assert.strictEqual(impP.mapping.stock, 4);
assert.strictEqual(impP.records.length, 3, 'all product rows imported');
assert.deepStrictEqual(impP.records[0], { name: 'فستان صيفي', price: 399, cost: 180, units: 200, stock: 80 },
  'arabic-indic digits converted to numbers');
assert.strictEqual(impP.records[1].price, 1250.5, 'thousands separator parsed');
assert.strictEqual(impP.records[1].cost, 750.25, 'arabic decimal separator parsed');
assert.strictEqual(impP.records[2].price, 299, 'currency suffix stripped');

// صف ناقص ورقم غير صالح: تحذير وتخطٍّ، والباقي يكمل
const badProducts = [
  'name,price,cost,units,stock',
  'جيد,100,60,10,5',
  ',200,90,10,5',          // بلا اسم
  'بلا سعر,,90,10,5',      // سعر ناقص
  'سعر تالف,abc,90,10,5',  // رقم غير صالح
  'جيد آخر,150,80,7,3',
].join('\n');
const impBad = P.importTable(badProducts, 'products');
assert.strictEqual(impBad.records.length, 2, 'only valid rows kept: ' + JSON.stringify(impBad.records));
assert.deepStrictEqual(impBad.records.map(r => r.name), ['جيد', 'جيد آخر'], 'valid rows survive bad neighbours');
assert.ok(impBad.warnings.length >= 3, 'one warning per skipped row: ' + JSON.stringify(impBad.warnings));
const warnText = impBad.warnings.map(w=>typeof w==='string'?w:('صف '+w.row+': '+w.message)).join('\n');
assert.ok(/ناقص|مفقود|missing|incomplete/i.test(warnText), 'missing-field warning wording');
assert.ok(/غير صالح|invalid|رقم/i.test(warnText), 'invalid-number warning wording');
assert.ok(/3|4|5/.test(warnText), 'warnings point at row numbers');

// مبيعات أسبوعية من لصق Excel (TSV)
const salesText = 'الأسبوع\tالمبيعات\tالطلبات\tالنقدية\tالإنفاق\n2026-W01\t٨٠٠٠\t٢٠\t٥٠٠٠\t١٠٠٠\n2026-W02\t9000\t24\t6200\t1000\nناقص\t\t10\t0\t0';
const impS = P.importTable(salesText, 'sales');
assert.strictEqual(impS.kind, 'sales');
assert.strictEqual(impS.records.length, 2, 'incomplete sales row skipped');
assert.deepStrictEqual(impS.records[0], { week: '2026-W01', sales: 8000, orders: 20, cash: 5000, spend: 1000 });
assert.strictEqual(impS.records[1].orders, 24);
assert.ok(impS.warnings.length >= 1, 'skipped sales row warned');

// مصروفات
const expText = 'البيان,المبلغ,التاريخ,الفئة\nإيجار المحل,٥٠٠٠,2026-12-01,تشغيل\n"خامات, قماش","12,500",2026-12-05,خامات\nتالف,xyz,2026-12-06,أخرى';
const impE = P.importTable(expText, 'expenses');
assert.strictEqual(impE.kind, 'expenses');
assert.strictEqual(impE.records.length, 2, 'invalid expense skipped');
assert.deepStrictEqual(impE.records[0], { label: 'إيجار المحل', amount: 5000, date: '2026-12-01', category: 'تشغيل' });
assert.strictEqual(impE.records[1].label, 'خامات, قماش');
assert.strictEqual(impE.records[1].amount, 12500);
assert.ok(impE.warnings.length >= 1);
console.log('importTable: ok');

// ===== toCsv: اقتباس صحيح وقابل لإعادة القراءة =====
const csvOut = P.toCsv([['الاسم', 'السعر', 'ملاحظة'], ['فستان, صيفي', 399, 'قال "ممتاز"'], ['سطر\nجديد', null, undefined]]);
assert.ok(csvOut.includes('"فستان, صيفي"'), 'comma cell quoted');
assert.ok(csvOut.includes('"قال ""ممتاز"""'), 'quotes doubled inside quoted cell');
assert.ok(csvOut.includes('"سطر\nجديد"'), 'newline cell quoted');
const roundTrip = P.parseDelimited(csvOut);
assert.strictEqual(roundTrip.rows.length, 2, 'csv roundtrip row count');
assert.strictEqual(roundTrip.rows[0][0], 'فستان, صيفي');
assert.strictEqual(roundTrip.rows[0][2], 'قال "ممتاز"');
assert.strictEqual(roundTrip.rows[1][0], 'سطر\nجديد');
assert.strictEqual(String(roundTrip.rows[1][1]), '', 'null becomes empty cell');
assert.strictEqual(P.toCsv([['a', 'b'], [1, 2]]).trim(), 'a,b\n1,2', 'plain cells unquoted');
console.log('toCsv: ok');

// ===== صفوف CSV جاهزة + دورة كاملة استيراد/تصدير =====
const prodRows = P.productsCsvRows([
  { name: 'فستان, صيفي', price: 399, cost: 180, units: 200, stock: 80 },
  { name: 'بلوزة', price: 299, cost: 120, units: 100, stock: 40 },
]);
assert.ok(Array.isArray(prodRows) && prodRows.length === 3, 'products header + 2 rows');
assert.ok(prodRows.every(r => Array.isArray(r)), 'productsCsvRows returns array of arrays');
const reimported = P.importTable(P.toCsv(prodRows), 'products');
assert.strictEqual(reimported.records.length, 2, 'exported products re-import fully');
assert.deepStrictEqual(reimported.records[0], { name: 'فستان, صيفي', price: 399, cost: 180, units: 200, stock: 80 },
  'products export/import roundtrip lossless');

const weekRows = P.weeklyCsvRows([
  { week: '2026-W01', sales: 8000, orders: 20, cash: 5000, spend: 1000 },
  { week: '2026-W02', sales: 9000, orders: 24, cash: 6200, spend: 1000 },
]);
assert.ok(Array.isArray(weekRows) && weekRows.length === 3, 'weekly header + 2 rows');
const reSales = P.importTable(P.toCsv(weekRows), 'sales');
assert.deepStrictEqual(reSales.records, [
  { week: '2026-W01', sales: 8000, orders: 20, cash: 5000, spend: 1000 },
  { week: '2026-W02', sales: 9000, orders: 24, cash: 6200, spend: 1000 },
], 'weekly export/import roundtrip lossless');

const reportRows = P.reportCsvRows({
  business: 'بوتيك نور', industry: 'ملابس حريمي', city: 'القاهرة', country: 'مصر',
  capital: 50000, marketingBudget: 5000, sellPrice: 399, productCost: 180, packaging: 15,
  shipping: 40, adPerSale: 25, feePercent: 2.5, feeFixed: 5, returnRatePercent: 10,
  monthlyDemand: 300, currentStock: 120, capacity: 600, leadTimeDays: 7,
  readiness: 72, pricing: { breakEven: 302.86, margin: 21 },
  decisions: [{ title: 'لا تنزل تحت سعر التعادل', why: 'الهامش', linked: 'السعر' }],
});
assert.ok(Array.isArray(reportRows) && reportRows.length >= 3, 'report rows present');
assert.ok(reportRows.every(r => Array.isArray(r)), 'reportCsvRows returns array of arrays');
const reportFlat = flat(reportRows);
assert.ok(reportFlat.includes('بوتيك نور'), 'report csv carries business name');
assert.ok(/302|72|399|50000/.test(reportFlat), 'report csv carries computed/input metrics');
const reportParsed = P.parseDelimited(P.toCsv(reportRows));
assert.strictEqual(reportParsed.rows.length, reportRows.length - 1, 'report csv parseable end to end');
console.log('csv rows: ok');

// ===== مهام من القرارات: أولوية وموعد ومسؤول وحالة ومعرف ثابت =====
const decisions = [
  { title: 'أوقف البيع بالسعر الحالي أو ارفعه فورًا', why: 'كل بيعة تخسر', linked: 'السعر ← التسويق' },
  { title: 'اطلب مخزونًا الآن', why: 'المخزون تحت نقطة الطلب', linked: 'الطلب ← المخزون' },
  { title: 'ركّز الميزانية على واتساب', why: 'أفضل قناة', linked: 'التسويق ← المخزون' },
];
const tasks = P.tasksFromDecisions(decisions, '2026-12-21');
assert.strictEqual(tasks.length, 3, 'one task per decision');
const dueOf = t => t.due || t.dueDate || t.deadline;
const ownerOf = t => t.owner || t.assignee || t.responsible;
for (const [i, t] of tasks.entries()) {
  assert.ok(t.id && typeof t.id === 'string', 'task id present');
  assert.ok(String(t.title).includes(decisions[i].title.slice(0, 12)), 'task title from decision: ' + t.title);
  assert.ok(t.priority != null && String(t.priority).length > 0, 'task priority set');
  assert.ok(/^\d{4}-\d{2}-\d{2}/.test(String(dueOf(t))), 'task due is ISO date: ' + dueOf(t));
  assert.ok(String(dueOf(t)) >= '2026-12-21', 'due not before start date');
  assert.ok(ownerOf(t) && String(ownerOf(t)).length > 0, 'task owner set');
  assert.strictEqual(t.status, 'todo', 'new tasks start as todo');
}
assert.strictEqual(new Set(tasks.map(t => t.id)).size, 3, 'task ids unique');
// معرف ثابت: نفس المدخلات = نفس المعرفات (لا عشوائية ولا وقت)
const tasksAgain = P.tasksFromDecisions(decisions, '2026-12-21');
assert.deepStrictEqual(tasksAgain.map(t => t.id), tasks.map(t => t.id), 'task ids deterministic');
// الأولوية الأعلى للقرار الأول العاجل أو موعده الأقرب
const prioRank = p => (/عال|high|عاجل/i.test(String(p)) ? 3 : /متوسط|medium/i.test(String(p)) ? 2 : /منخفض|low/i.test(String(p)) ? 1 : Number(p) || 0);
assert.ok(prioRank(tasks[0].priority) >= prioRank(tasks[2].priority) || String(dueOf(tasks[0])) <= String(dueOf(tasks[2])),
  'urgent first decision prioritised or scheduled first');
assert.deepStrictEqual(P.tasksFromDecisions([], '2026-12-21'), [], 'no decisions, no tasks');
console.log('tasksFromDecisions: ok');

// ===== تنبيهات المهام =====
const setDue = (t, d) => ({ ...t, due: d, dueDate: d, deadline: d });
const alertTasks = [
  setDue({ ...tasks[0], status: 'todo' }, '2026-12-20'),   // متأخرة
  setDue({ ...tasks[1], status: 'todo' }, '2026-12-26'),   // قريبة (غدًا من 25)
  setDue({ ...tasks[2], status: 'todo' }, '2027-02-01'),   // بعيدة
  setDue({ ...tasks[0], id: tasks[0].id + '-done', status: 'done' }, '2026-12-10'), // منجزة ولو فات موعدها
];
const alerts = P.taskAlerts(alertTasks, '2026-12-25');
assert.strictEqual(countOf(alerts.overdue), 1, 'one overdue (done excluded)');
assert.strictEqual(countOf(alerts.dueSoon), 1, 'one due soon');
assert.strictEqual(countOf(alerts.done), 1, 'one done');
assert.strictEqual(countOf(alerts.total), 4, 'total counts all tasks');
const noAlerts = P.taskAlerts([], '2026-12-25');
assert.strictEqual(countOf(noAlerts.overdue) + countOf(noAlerts.dueSoon) + countOf(noAlerts.done) + countOf(noAlerts.total), 0,
  'empty task list, zero alerts');
console.log('taskAlerts: ok');

// ===== رسوم SVG: viewBox ودور ووصف وهروب HTML وحدود =====
function assertSvg(svg, label) {
  assert.ok(typeof svg === 'string' && svg.includes('<svg') && svg.indexOf('chart-head') < svg.indexOf('<svg'), label + ' head above svg string');
  assert.ok(/viewBox="[\d.\- ]+"/.test(svg), label + ' has viewBox');
  assert.ok(svg.includes('role="img"'), label + ' role=img for a11y');
  assert.ok(/<desc[ >]/.test(svg) || /<title[ >]/.test(svg), label + ' has desc/title');
  assert.ok(!/NaN|Infinity|undefined/.test(svg), label + ' no NaN/Infinity/undefined');
  const vb = svg.match(/viewBox="([\d.\-]+) ([\d.\-]+) ([\d.\-]+) ([\d.\-]+)"/).slice(1).map(Number);
  const coords = [...svg.matchAll(/\b(?:x|cx|x1|x2)="([\d.\-]+)"/g)].map(m => Number(m[1]));
  const ycoords = [...svg.matchAll(/\b(?:y|cy|y1|y2)="([\d.\-]+)"/g)].map(m => Number(m[1]));
  for (const x of coords) assert.ok(x >= vb[0] - 0.01 && x <= vb[0] + vb[2] + 0.01, label + ' x inside viewBox: ' + x);
  for (const y of ycoords) assert.ok(y >= vb[1] - 0.01 && y <= vb[1] + vb[3] + 0.01, label + ' y inside viewBox: ' + y);
  const pts = (svg.match(/points="([^"]+)"/) || [])[1];
  if (pts) for (const pair of pts.trim().split(/\s+/)) {
    const [x, y] = pair.split(',').map(Number);
    assert.ok(x >= vb[0] - 0.01 && x <= vb[0] + vb[2] + 0.01 && y >= vb[1] - 0.01 && y <= vb[1] + vb[3] + 0.01,
      label + ' polyline point inside viewBox: ' + pair);
  }
}
const line = P.chartLineSvg(
  [{ label: 'أسبوع 1', value: 8000 }, { label: 'أسبوع 2', value: 9000 }, { label: 'أسبوع 3', value: 7500 }],
  { title: 'المبيعات الأسبوعية', unit: 'ج.م' });
assertSvg(line, 'line chart');
assert.ok(line.includes('المبيعات الأسبوعية'), 'line title shown');
assert.ok(line.includes('ج.م'), 'line unit shown');
assert.ok(/<polyline|<path/.test(line), 'line drawn as polyline/path');
// هروب HTML في العنوان والتسميات
const evilLine = P.chartLineSvg(
  [{ label: '<img src=x onerror=alert(1)>', value: 5 }, { label: 'ب', value: 9 }],
  { title: '<script>alert(1)</script>', unit: '<b>ج</b>' });
assertSvg(evilLine, 'evil line chart');
assert.ok(!evilLine.includes('<script>') && !evilLine.includes('<img'), 'line chart escapes HTML');
assert.ok(evilLine.includes('&lt;script&gt;'), 'escaped title visible as text');
// نقطة واحدة وفارغ وقيم سالبة/صفرية لا تنهار
assertSvg(P.chartLineSvg([{ label: 'واحد', value: 42 }], { title: 'نقطة', unit: '' }), 'single point line');
assertSvg(P.chartLineSvg([], { title: 'فارغ', unit: 'ج.م' }), 'empty line');
assertSvg(P.chartLineSvg([{ label: 'أ', value: -500 }, { label: 'ب', value: 0 }, { label: 'ج', value: 500 }],
  { title: 'ربح وخسارة', unit: 'ج.م' }), 'negative line');

const bars = P.chartBarsSvg(
  [{ label: 'واتساب', value: 2500 }, { label: 'إنستجرام', value: 1500 }, { label: 'فيسبوك', value: 1000 }],
  { title: 'توزيع الميزانية', unit: 'ج.م' });
assertSvg(bars, 'bar chart');
assert.ok(bars.includes('توزيع الميزانية') && bars.includes('ج.م'), 'bars title/unit shown');
assert.strictEqual((bars.match(/<rect/g) || []).length >= 3, true, 'one rect per bar at least');
assert.ok(bars.includes('واتساب'), 'bar labels shown');
const evilBars = P.chartBarsSvg([{ label: '"><svg onload=alert(1)>', value: 10 }], { title: 'x" onmouseover="alert(1)', unit: '' });
assertSvg(evilBars, 'evil bar chart');
assert.ok(!evilBars.includes('onload=alert(1)>') && !evilBars.includes('onmouseover="alert'), 'bar chart escapes HTML/attrs');
assertSvg(P.chartBarsSvg([], { title: 'فارغ', unit: '' }), 'empty bars');
assertSvg(P.chartBarsSvg([{ label: 'خاسر', value: -200 }, { label: 'رابح', value: 300 }], { title: 'صافي', unit: 'ج.م' }), 'negative bars');
console.log('charts: ok');

// ===== تجربة موجهة: خمس خطوات ومثال مصري وملاحظات بلا حسّاس =====
const steps = P.trialSteps();
assert.ok(Array.isArray(steps) && steps.length === 5, 'exactly five trial steps');
const stepText = s => (typeof s === 'string' ? s : [s.id, s.title, s.label, s.text, s.description].filter(Boolean).join(' '));
for (const s of steps) assert.ok(stepText(s).trim().length > 3, 'each trial step described');
const stepIds = steps.map(s => (typeof s === 'object' ? s.id : s));
if (stepIds.every(Boolean)) assert.strictEqual(new Set(stepIds).size, 5, 'trial step ids unique');

const example = P.trialExample();
const exampleText = typeof example === 'string' ? example : JSON.stringify(example);
assert.ok(/[\u0600-\u06FF]/.test(exampleText), 'trial example in Arabic');
assert.ok(/مصر|القاهرة|الجيزة|الإسكندرية|جنيه|ج\.م/.test(exampleText), 'trial example is Egyptian');
assert.ok(example && typeof example === 'object', 'trial example is usable data, not just prose');
if (Array.isArray(example.products)) {
  assert.ok(example.products.length >= 1 && example.products.every(p => p.name && Number.isFinite(Number(p.price))),
    'example products usable');
}

const feedback = P.feedbackText({
  stepsDone: 3, rating: 4, notes: 'التسعير واضح، الاستيراد يحتاج شرحًا',
  apiKey: 'sk-or-SECRETSECRET', email: 'owner@example.com', phone: '01001234567',
  business: 'بوتيك نور السري', password: 'hunter2secret',
});
assert.ok(typeof feedback === 'string' && feedback.length > 10, 'feedback text produced');
assert.ok(feedback.includes('4'), 'feedback carries rating');
assert.ok(feedback.includes('3'), 'feedback carries steps done');
assert.ok(feedback.includes('التسعير واضح'), 'feedback carries user notes');
for (const secret of ['sk-or-SECRETSECRET', 'owner@example.com', '01001234567', 'بوتيك نور السري', 'hunter2secret']) {
  assert.ok(!feedback.includes(secret), 'feedback leaks no sensitive data: ' + secret);
}
const feedbackArr = P.feedbackText({ stepsDone: ['pricing', 'report', 'import'], rating: 5, notes: '' });
assert.ok(feedbackArr.includes('5') && /3|pricing|import/.test(feedbackArr), 'feedback accepts steps array');
console.log('trial/feedback: ok');

// ===== ملخص الاحتكاك: عدّ الخطوات =====
function frictionCount(summary, step) {
  if (Array.isArray(summary)) {
    const row = summary.find(r => r && (r.step === step || r.id === step || r.name === step || r.type === step));
    return row ? Number(row.count != null ? row.count : row.total) : 0;
  }
  const buckets = [summary.byStep, summary.steps, summary.counts, summary.byType, summary];
  for (const b of buckets) if (b && typeof b === 'object' && b[step] != null) return countOf(b[step].count != null ? b[step].count : b[step]);
  return 0;
}
const friction = P.frictionSummary([
  { step: 'pricing' }, { step: 'pricing' }, { step: 'import' },
  { step: 'report' }, { step: 'pricing' }, { step: 'import' },
]);
assert.strictEqual(frictionCount(friction, 'pricing'), 3, 'pricing friction counted');
assert.strictEqual(frictionCount(friction, 'import'), 2, 'import friction counted');
assert.strictEqual(frictionCount(friction, 'report'), 1, 'report friction counted');
if (!Array.isArray(friction) && friction.total != null) assert.strictEqual(Number(friction.total), 6, 'friction total');
const frictionStr = P.frictionSummary(['pricing', 'pricing', 'tasks']);
assert.strictEqual(frictionCount(frictionStr, 'pricing'), 2, 'string events counted');
assert.strictEqual(frictionCount(frictionStr, 'tasks'), 1, 'string events counted 2');
const frictionEmpty = P.frictionSummary([]);
assert.strictEqual(frictionCount(frictionEmpty, 'pricing'), 0, 'empty friction is zero');
console.log('frictionSummary: ok');

console.log('growth: all tests passed');
