// اختبارات لوحة المؤشرات + مقارنة السيناريوهات + تنبيه التعادل + تأجيل السكربتات
const assert = require('assert');
const fs = require('fs');
const P = require('../public/platform-core.js');
const read = f => fs.readFileSync(f, 'utf8');
for (const n of ['dashboardSummary', 'compareScenarios', 'breakEvenAlert'])
  assert.strictEqual(typeof P[n], 'function', n + ' exists');

const proj = { sellPrice: 399, productCost: 180, packaging: 15, shipping: 40, adPerSale: 25,
  feeFixed: 5, feePercent: 2.5, returnRatePercent: 10, monthlyDemand: 300, currency: 'ج.م' };

// لوحة فارغة صادقة: لا أرقام مختلقة
const empty = P.dashboardSummary({});
assert.strictEqual(empty.hasAnyData, false);
assert.ok(empty.cards.every(c => c.value === null && c.state === 'empty'), 'empty cards null');
assert.strictEqual(empty.nextAction.route, '#/report');

// لوحة ببيانات حقيقية
const d = P.dashboardSummary({ project: proj, today: '2026-12-21',
  versions: [{ at: '2026-12-20T00:00:00Z', readiness: 83, breakEven: 302.86, margin: 21.09, netMonthly: 17239 }],
  tasks: [{ title: 'متأخرة', status: 'todo', due: '2026-12-19', priority: 'عالية' },
          { title: 'منجزة', status: 'done', due: '2026-12-18' }],
  weekly: [{ week: 'أ1', orders: 60, sales: 23940, spend: 1000 }, { week: 'أ2', orders: 80, sales: 31920, spend: 1000 }] });
assert.strictEqual(d.hasAnyData, true);
const card = id => d.cards.find(c => c.id === id);
assert.strictEqual(card('readiness').value, 83);
assert.strictEqual(card('margin').value, 21.09);
assert.ok(card('margin').sub.includes('302.86'), 'break-even in margin sub');
assert.strictEqual(card('tasks').value, 1); assert.strictEqual(card('tasks').state, 'bad');
assert.strictEqual(card('weekly').value, 70);
assert.ok(card('weekly').sub.includes('مقابل الخطة'), 'plan comparison present');
assert.strictEqual(d.nextAction.route, '#/decisions', 'overdue first');

// بيع بخسارة يتصدر الخطوة الجاية عند غياب متأخرات
const losing = P.dashboardSummary({ project: { ...proj, sellPrice: 250 },
  versions: [{ at: '2026-12-20', readiness: 40 }] });
assert.strictEqual(card.call ? losing.cards.find(c => c.id === 'margin').state : '', 'bad');
assert.strictEqual(losing.nextAction.route, '#/pricing');

// مثال موسوم لا يمر كبيانات حقيقية صامتًا
assert.strictEqual(P.dashboardSummary({ project: { ...proj, example: true } }).example, true);

// مقارنة سيناريوهات: حتى 4، أفضل صف، فروق، حكم
const versions = [
  { at: '2026-12-21', readiness: 90, breakEven: 290, margin: 25, netMonthly: 20000 },
  { at: '2026-12-20', readiness: 83, breakEven: 302.86, margin: 21.09, netMonthly: 17239 },
  { at: '2026-12-19', readiness: 70, breakEven: 320, margin: 15, netMonthly: 9000 },
  { at: '2026-12-18', readiness: 60, breakEven: 340, margin: 10, netMonthly: 4000 },
  { at: '2026-12-17', readiness: 99, breakEven: 200, margin: 40, netMonthly: 99999 }];
const cmp = P.compareScenarios(versions);
assert.strictEqual(cmp.count, 4, 'capped at 4, fifth ignored');
assert.strictEqual(cmp.enough, true);
assert.ok(cmp.rows.every(r => r.bestIndex === 0), 'newest best in every row');
assert.strictEqual(cmp.rows[0].deltas[1], -7, 'delta vs previous column');
assert.ok(cmp.verdict.includes('الأحدث'), 'verdict names winner');
assert.strictEqual(P.compareScenarios([]).enough, false);
assert.ok(P.compareScenarios([versions[0]]).emptyMessage.includes('إصدار واحد'));
const tie = P.compareScenarios([{ readiness: 80, breakEven: 300, margin: 20, netMonthly: 100 },
                                { readiness: 80, breakEven: 300, margin: 20, netMonthly: 100 }]);
assert.ok(tie.rows.every(r => r.bestIndex === null), 'ties have no fake winner');
const partial = P.compareScenarios([{ readiness: 80, breakEven: null, margin: 20, netMonthly: null },
                                    { readiness: 70, breakEven: 300, margin: 18, netMonthly: 500 }]);
assert.strictEqual(partial.rows[1].bestIndex, null, 'single present value not crowned');

// تنبيه تعادل
assert.strictEqual(P.breakEvenAlert(proj, { ...proj }), null, 'no change no alert');
const up = P.breakEvenAlert(proj, { ...proj, productCost: 260 });
assert.strictEqual(up.level, 'warn');
assert.strictEqual(up.after.breakEven, 394.29);
assert.strictEqual(up.deltaBreakEven, 91.43);
assert.ok(up.priceForSameMargin > 399, 'restore-margin price above current');
assert.ok(up.message.includes('394.29') && up.message.includes('تكلفة المنتج'));
const cross = P.breakEvenAlert(proj, { ...proj, productCost: 320 });
assert.strictEqual(cross.crossedToLoss, true); assert.strictEqual(cross.level, 'danger');
assert.ok(cross.message.includes('تحت التعادل'));
const recover = P.breakEvenAlert({ ...proj, sellPrice: 250 }, proj);
assert.strictEqual(recover.recovered, true); assert.strictEqual(recover.level, 'ok');
const invalid = P.breakEvenAlert(proj, { ...proj, feePercent: 60, returnRatePercent: 50 });
assert.strictEqual(invalid.level, 'warn'); assert.ok(invalid.message.includes('لا تكفي'));

// واجهة وأداء: حاويات موجودة، سكربتات مؤجلة، كاش مرفوع، محرك محاكاة كسول
const html = read('public/index.html'), js = read('public/platform.js'), sw = read('public/sw.js');
for (const id of ['homeDashboard', 'homeDashboardBody', 'scenarioPanel', 'scenarioCompare', 'calcPriceAlert', 'reportPriceAlert'])
  assert.ok(html.includes('id="' + id + '"'), id + ' in html');
assert.ok((html.match(/<script defer /g) || []).length === 6, 'six deferred scripts incl decision-ops + accessibility + intelligence v27');
assert.ok(html.includes('platform.css?v=v39') && html.includes('platform.js?v=v39'), 'cache bust dash2');
assert.ok(sw.includes('tawwar-shell-v39'), 'sw v6');
assert.ok(js.includes('dashboardSummary') && js.includes('compareScenarios') && js.includes('breakEvenAlert'), 'ui wired');
assert.ok(js.includes("sc.src = 'sim-engine.js'"), 'sim engine still lazy');
assert.ok(!html.includes('<script src="sim-engine.js"'), 'sim engine not in initial html');
const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
assert.strictEqual(ids.length, new Set(ids).size, 'no duplicate ids');
assert.ok(!/100vw/.test(read('public/platform.css')), 'no 100vw frame break');
console.log('dashboard-scenarios: all tests passed');

// عيوب اختبار متصفح المستخدم: أرقام غربية، عنوان رسم، إشعار حفظ، Esc، إيموجي
assert.strictEqual((50000).toLocaleString('ar-EG-u-nu-latn'), '50,000', 'western digits render');
for (const f of ['public/platform.js', 'public/platform-core.js', 'public/shop.js'])
  assert.ok(!read(f).includes("'ar-EG'"), f + ' no bare ar-EG (arabic-indic digits)');
const chart = P.chartBarsSvg([{ label: 'P50', value: 16276 }], { title: 'توزيع الصافي الشهري', unit: 'ج.م' });
assert.ok(chart.includes('chart-title') && chart.indexOf('chart-head') < chart.indexOf('<svg'), 'RTL chart title above frame');
const chart2 = P.chartLineSvg([{ label: 'شهر 1', value: 5 }], { title: 'النقد', unit: 'ج.م' });
assert.ok(chart2.includes('chart-title') && chart2.indexOf('chart-head') < chart2.indexOf('<svg'), 'line chart title above frame');
const css = read('public/platform.css');
assert.ok(css.includes('.save-state{position:fixed;bottom:calc(84px'), 'save toast bottom, not over tabs');
assert.ok(css.includes('pointer-events:none}'), 'save toast never blocks touch');
const pjs = read('public/platform.js');
assert.ok(pjs.includes("e.key === 'Escape'") && pjs.includes('dialog.close()'), 'Esc closes search');
for (const f of ['public/index.html', 'public/platform.js', 'public/platform-core.js', 'public/shop.js']) {
  const src = read(f);
  assert.ok(!/[⚠✅\u{1F000}-\u{1FAFF}]/u.test(src), f + ' no remaining content emoji');
}
assert.ok(P.TOOLS.every(t => /^ic-/.test(t.icon)), 'tool icons are SVG symbols');
assert.ok(pjs.includes('<use href="#${t.icon}">'), 'tool grid renders SVG icons');
console.log('browser-defect-fixes: ok');
