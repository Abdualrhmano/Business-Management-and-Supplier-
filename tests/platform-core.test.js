const assert = require('assert');
const P = require('../public/platform-core.js');
const f = { business: 'مخبز الحي', industry: 'طعام', audience: 'أسر الحي', budget: '5000 ج.م', goal: 'مضاعفة المبيعات', details: 'منافس كبير قريب', cost: 60, price: 100 };
assert.strictEqual(P.TOOLS.length, 7, 'seven tools');
for (const t of P.TOOLS) {
  const prompt = P.buildPrompt(t.id, f);
  assert.ok(prompt.includes('مخبز الحي') && prompt.length > 200, t.id + ' prompt');
  const tpl = P.templateResult(t.id, f);
  assert.ok(tpl.includes('قالب محلي') && tpl.length > 200, t.id + ' template works without key');
}
const pm = P.pricingMath(60, 100);
assert.strictEqual(pm.margin, 40); assert.strictEqual(pm.profit, 40);
assert.ok(Math.abs(pm.price50 - 120) < 0.01);
assert.strictEqual(P.pricingMath(0, 100), null);
assert.ok(P.templateResult('pricing', f).includes('هامش الربح: 40%'));
const req = P.buildOpenRouterRequest({ toolId: 'plan', fields: f });
assert.strictEqual(req.url, 'https://openrouter.ai/api/v1/chat/completions');
assert.ok(req.body.model.includes(':free'));
assert.ok(!JSON.stringify(req).match(/sk-or-[A-Za-z0-9]{10}/), 'no key material in request builder');
assert.strictEqual(P.parseOpenRouterResponse({ choices: [{ message: { content: ' خطة ' } }] }), 'خطة');
assert.throws(() => P.parseOpenRouterResponse({ choices: [] }));
// حاسبة التسعير: مثال الجنيه الجاهز
const calc = P.pricingCalc({ productCost: 180, packaging: 15, shipping: 40, adPerSale: 25, feePercent: 2.5, feeFixed: 5, returnRatePercent: 10, sellPrice: 399, costChangePercent: 10 });
assert.strictEqual(calc.fixedCosts, 265);
assert.ok(Math.abs(calc.breakEven - 302.86) < 0.01, 'break-even ' + calc.breakEven);
assert.ok(Math.abs(calc.profit - 84.13) < 0.01, 'profit ' + calc.profit);
assert.strictEqual(calc.losing, false);
assert.strictEqual(calc.scenarios.length, 3);
assert.ok(Math.abs(calc.scenarios[0].profit) < 0.01, 'break-even scenario profit ~0');
assert.ok(calc.scenarios[2].profit > calc.scenarios[1].profit, '+15% price more profit');
assert.ok(calc.reprice.newBreakEven > calc.breakEven, 'cost up -> break-even up');
assert.ok(calc.reprice.priceForSameProfit > 399 && calc.reprice.priceForSameMargin > calc.reprice.priceForSameProfit);
const losing = P.pricingCalc({ productCost: 180, packaging: 15, shipping: 40, adPerSale: 25, feePercent: 2.5, feeFixed: 5, returnRatePercent: 10, sellPrice: 250 });
assert.strictEqual(losing.losing, true); assert.ok(losing.profit < 0);
assert.strictEqual(P.pricingCalc({ sellPrice: 0, productCost: 10 }), null);
assert.strictEqual(P.pricingCalc({ sellPrice: 100, productCost: 10, feePercent: 60, returnRatePercent: 50 }), null, 'rates >=100% rejected');
// قوالب واتساب العشرة
assert.strictEqual(P.MESSAGE_TEMPLATES.length, 10);
const ids = P.MESSAGE_TEMPLATES.map(t => t.id);
for (const id of ['supplier-negotiate', 'payment-reminder', 'price-increase', 'delay-apology', 'order-confirm', 'follow-up', 'offer', 'win-back', 'thanks', 'price-inquiry']) assert.ok(ids.includes(id), id);
const msg = P.renderMessage('order-confirm', { name: 'سارة', business: 'بوتيك نور', product: 'فستان', amount: '450 ج.م', city: 'القاهرة', date: 'بكرة' });
assert.ok(msg.includes('سارة') && msg.includes('بوتيك نور') && msg.includes('450') && !msg.includes('{'), 'message vars filled');
assert.ok(!P.renderMessage('thanks', {}).includes('{'), 'fallbacks fill all vars');
// خطة أسبوعية واهتمام Pro
const week = P.weeklyPlan({ business: 'بوتيك نور', product: 'فستان', city: 'القاهرة', channel: 'واتساب' }, 'أبيع 20 قطعة');
assert.ok(week.includes('بوتيك نور') && week.includes('السبت') && week.includes('الجمعة'));
assert.ok(P.proInterestText({ business: 'بوتيك نور' }).includes('99') && P.proInterestText({}).includes('تجريبية'));
console.log('platform-core: all tests passed');
// تقرير المشروع الكامل ومحرك القرارات الحتمي
const proj = { business: 'بوتيك نور', industry: 'ملابس حريمي', product: 'فستان صيفي', city: 'القاهرة', country: 'مصر', stage: 'بداية', team: 2, capital: 50000, marketingBudget: 5000, sellPrice: 399, productCost: 180, packaging: 15, shipping: 40, adPerSale: 25, feePercent: 2.5, feeFixed: 5, returnRatePercent: 10, monthlyDemand: 300, currentStock: 120, capacity: 600, leadTimeDays: 7, orderCost: 200, holdingRatePercent: 25, fixedMonthly: 3000, channels: 'واتساب وإنستجرام', audience: 'سيدات القاهرة', competitors: 'محلات محلية', suppliers: 'مورد قماش واحد', goal90: 'بيع 900 قطعة', constraints: 'سيولة محدودة',
  supplierCandidates: [ { name: 'مورد أ', price: 5, quality: 4, leadTime: 4, reliability: 5, payment: 3 }, { name: 'مورد ب', price: 3, quality: 2, leadTime: 2, reliability: 2, payment: 5 } ] };
const dec = P.decisionEngine(proj);
assert.ok(dec.readiness >= 0 && dec.readiness <= 100 && dec.readinessParts.length === 6, 'readiness bounded');
assert.strictEqual(dec.readinessParts.reduce((a, x) => a + x.max, 0), 100, 'readiness weights sum 100');
assert.ok(Math.abs(dec.pricing.breakEven - 302.86) < 0.01, 'report break-even matches calculator');
assert.strictEqual(dec.reorderPoint, 105, 'reorder = 10/day*7 + 35 safety');
assert.ok(dec.eoq > 100 && dec.eoq < 300, 'EOQ sane ' + dec.eoq);
assert.strictEqual(dec.channels.reduce((a, c) => a + c.amount, 0), 5000, 'budget allocation sums exactly');
for (const c of dec.channels) assert.ok(c.percent <= c.maxPct + 1 && c.percent >= c.minPct - 1, 'channel constraints ' + c.id);
assert.strictEqual(dec.scenarios.length, 3);
assert.ok(dec.scenarios[2].netMonthly > dec.scenarios[1].netMonthly && dec.scenarios[1].netMonthly > dec.scenarios[0].netMonthly, 'scenarios ordered');
assert.strictEqual(dec.suppliers[0].name, 'مورد أ', 'weighted supplier scoring ranks best first');
assert.ok(dec.suppliers[0].score > dec.suppliers[1].score);
assert.ok(dec.decisions.length >= 4 && dec.decisions.every(x => x.title && x.why && x.linked), 'linked decisions explained');
const losingDec = P.decisionEngine({ ...proj, sellPrice: 250 });
assert.ok(losingDec.decisions[0].title.includes('أوقف'), 'losing price decision first');
const report = P.buildProjectReport(proj);
for (const sec of ['ملخص تنفيذي', 'العملاء: من وأين وكيف', 'عرض القيمة', 'التسعير والهامش', 'خطة التسويق 90 يومًا', 'المبيعات والمتابعة', 'الموزعون والوكلاء', 'نموذج تواصل', 'المخزون وإعادة الطلب', 'السيناريوهات', 'سجل المخاطر', 'خطة تنفيذ 7/30/60/90', 'أسبوع 13']) assert.ok(report.includes(sec), 'report section: ' + sec);
assert.ok(report.includes('302٫86') || report.includes('302.86'), 'report carries computed break-even');
assert.ok(report.includes('افتراض'), 'assumptions labelled');
const links = P.searchLinks(proj);
assert.deepStrictEqual(links.map(x => x.type), ['موردون', 'موزعون', 'وكلاء', 'عملاء']);
for (const g of links) for (const l of g.links) { assert.ok(/^https:\/\//.test(l.url), 'https link'); assert.ok(!l.url.includes(' '), 'encoded link'); }
assert.ok(links[0].links.some(l => l.url.includes('google.com/maps')), 'maps supplier search');
assert.ok(links[2].links.some(l => l.url.includes('linkedin.com')), 'linkedin agent search');
assert.ok(decodeURIComponent(links[0].links[0].url).includes('القاهرة'), 'search query uses city');
const polish = P.buildReportPolishRequest({ report });
assert.ok(polish.body.messages[1].content.includes('دون تغيير أي رقم'), 'polish keeps numbers');
assert.ok(!JSON.stringify(polish).match(/sk-or-[A-Za-z0-9]{10}/), 'no key material in polish builder');
const emptyReport = P.buildProjectReport({});
assert.ok(emptyReport.length > 2000 && emptyReport.includes('غير محسوب'), 'empty project report honest');
console.log('project-report: all tests passed');
// دفعة الشمولية: 23 قسمًا ومحرك موسع
const proj2 = { ...proj, goalUnits: 900, conversionRatePercent: 10, repeatOrders: 2, seasonality: 'صيفية',
  unknownFields: ['capacity'],
  products: [
    { name: 'فستان', price: 399, cost: 180, units: 200, stock: 80 },
    { name: 'بلوزة', price: 299, cost: 120, units: 100, stock: 40 },
    { name: 'خاسر', price: 200, cost: 190, units: 50, stock: 10 },
  ] };
const dec2 = P.decisionEngine(proj2);
assert.strictEqual(dec2.health.length, 8, '8 health scores');
assert.ok(dec2.health.every(h => h.score >= 0 && h.score <= 100 && h.band && h.driver), 'health bands/drivers');
assert.strictEqual(dec2.confidence.unknown, 1, 'unknown field counted');
assert.ok(dec2.confidence.rows.some(r => r.field === 'capacity' && r.state === 'مجهول'), 'unknown state');
assert.ok(dec2.confidence.completeness > 0 && dec2.confidence.completeness <= 100);
assert.strictEqual(dec2.products.length, 3);
assert.strictEqual(dec2.products[0].abc, 'A', 'top contributor is A');
assert.ok(dec2.products.some(x => x.abc === 'خاسر' && x.profit <= 0), 'loser flagged');
assert.ok(dec2.priceBands.floor < dec2.priceBands.target && dec2.priceBands.target < dec2.priceBands.ceiling, 'price bands ordered');
assert.strictEqual(dec2.forecast.length, 12);
assert.ok(dec2.forecast.every(m => m.low <= m.base && m.base <= m.high), 'forecast ranges');
assert.strictEqual(dec2.cashflow.length, 12);
assert.ok(dec2.cashflow.every(m => Number.isFinite(m.cash)), 'cashflow finite');
assert.strictEqual(dec2.funnel.leadsNeeded, 9000, 'reverse funnel leads');
assert.ok(dec2.cac > 0 && dec2.ltv > 0 && dec2.paybackOrders > 0, 'CAC/LTV/payback');
assert.ok(dec2.channelEconomics.every(c => c.cac == null || c.cac >= 0), 'channel CAC');
assert.strictEqual(dec2.sensitivity.length, 8, 'sensitivity ±10% x4');
assert.ok(dec2.sensitivity[0].net > dec2.sensitivity[1].net, 'price up beats price down');
assert.ok(dec2.reverseStress.demandDropToZeroPercent != null, 'reverse stress');
assert.ok(Array.isArray(dec2.risks) && Array.isArray(dec2.warnings));
const report2 = P.buildProjectReport(proj2);
const headings = report2.split('\n').filter(x => /^## \d+\)/.test(x));
assert.strictEqual(headings.length, 23, '23 report sections: ' + headings.length);
for (const sec of ['صفحة القرارات أولًا','ثقة البيانات والافتراضات','درجات الصحة','لقطة النشاط','محفظة المنتجات','توقع الطلب','القنوات وربحيتها','قمع عكسي','اللوجستيات','التدفق النقدي 12 شهرًا','الفريق والمسؤوليات','الحساسية واختبار الضغط','سجل المخاطر','مؤشرات بأهداف','7/30/60/90','تحقق قبل أن تدفع']) assert.ok(report2.includes(sec), 'section: ' + sec);
assert.ok(report2.includes('منتجات خاسرة'), 'losers in report');
// مدقق ذكاء آمن
assert.strictEqual(P.validatePolishedReport(report2, report2).ok, true, 'identical polish passes');
const tampered = P.validatePolishedReport(report2, report2 + '\nرقم جديد 987654');
assert.strictEqual(tampered.ok, false, 'new number rejected');
assert.ok(tampered.newNumbers.includes('987654'));
assert.strictEqual(P.validatePolishedReport('هامش 21%', 'هامش ٢١٪').ok, true, 'arabic digits normalized');
// استيراد محل ومقارنة إصدارات
const imp = P.importShopData({ dataMode:'real', settings:{shopName:'محل النور'}, products:[{name:'سكر',price:40,cost:32,stock:48}], suppliers:[{company:'النور للتوريدات'}] });
assert.strictEqual(imp.business, 'محل النور'); assert.strictEqual(imp.currentStock, 48); assert.strictEqual(imp.isDemo, false);
assert.strictEqual(P.importShopData({dataMode:'demo'}).isDemo, true);
const cmp = P.compareReportVersions({readiness:50,breakEven:300,margin:20,netMonthly:1000},{readiness:60,breakEven:290,margin:25,netMonthly:1500});
assert.deepStrictEqual(cmp, {readiness:10,breakEven:-10,margin:5,netMonthly:500});
assert.strictEqual(P.compareReportVersions(null, {}), null);
console.log('comprehensive-report: all tests passed');
// ===== خوارزميات متقدمة + تقسيم أقسام التقرير =====
const algoProj = { ...proj, salesHistory: [200, 220, 210, 260, 280, 300], inventoryBudget: 30000,
  products: [ { name: 'أ', price: 399, cost: 180, units: 200, stock: 50 }, { name: 'ب', price: 250, cost: 90, units: 150, stock: 10 } ] };
const ad = P.decisionEngine(algoProj);
// مونت كارلو: بذرة ثابتة = نتيجة قابلة لإعادة الإنتاج، واحتمالات ونطاقات مرتبة
const mc1 = P.monteCarlo(P.normalizeProject(algoProj), { trials: 500, seed: 7 });
const mc2 = P.monteCarlo(P.normalizeProject(algoProj), { trials: 500, seed: 7 });
assert.deepStrictEqual(mc1, mc2, 'monte carlo seeded reproducible');
assert.ok(mc1.netP10 <= mc1.netP50 && mc1.netP50 <= mc1.netP90, 'percentiles ordered');
assert.ok(mc1.lossProbability >= 0 && mc1.lossProbability <= 100 && mc1.trials === 500);
assert.ok(ad.monteCarlo && ad.monteCarlo.trials === 2000 && ad.monteCarlo.seed === 42);
// LP مزيج: قيود لا تُكسر
assert.ok(ad.mix && ad.mix.totalSpend <= 30000 + 0.01, 'LP budget constraint ' + ad.mix.totalSpend);
assert.ok(ad.mix.totalUnits <= 600 + 0.01, 'LP capacity constraint');
for (const row of ad.mix.plan) assert.ok(row.units <= (row.name === 'أ' ? 200 : 150) + 0.01, 'LP demand cap ' + row.name);
assert.ok(ad.mix.totalContribution > 0 && Array.isArray(ad.mix.shadowPrices));
// مرونة سعر
assert.ok(ad.elasticityTest.rows.length === 8 && ad.elasticityTest.assumed === true);
const etRows = ad.elasticityTest.rows;
assert.ok(etRows[0].units > etRows[7].units, 'higher price -> fewer units at negative elasticity');
assert.ok(etRows.some(r => r.price === ad.elasticityTest.bestTestPrice));
// تمهيد أسي
assert.ok(ad.smoothing && ad.smoothing.points === 6 && ad.smoothing.forecast.length === 6);
assert.ok(ad.smoothing.forecast[0].low <= ad.smoothing.forecast[0].units && ad.smoothing.forecast[0].units <= ad.smoothing.forecast[0].high);
assert.strictEqual(P.exponentialSmoothingForecast([1, 2]), null, 'smoothing needs 3+ points');
// مستوى خدمة واحتمال نفاد
assert.ok(ad.reorderSL.levels.length === 4);
assert.ok(ad.reorderSL.levels[3].reorderPoint >= ad.reorderSL.levels[0].reorderPoint, 'higher service -> more safety');
assert.ok(ad.reorderSL.stockoutProbability >= 0 && ad.reorderSL.stockoutProbability <= 100);
assert.strictEqual(ad.reorderSL.cvAssumed, false, 'CV from sales history');
// إعادة تموين بميزانية
assert.ok(ad.restock && ad.restock.spent <= 30000, 'restock within budget');
for (const r of ad.restock.plan) assert.ok(r.buy <= r.need, 'restock buy <= need');
// عوائد متناقصة: مجموع قريب من الميزانية وحدود محترمة
assert.ok(ad.diminishing && Math.abs(ad.diminishing.total - 5000) <= 30, 'diminishing total ' + ad.diminishing.total);
for (const r of ad.diminishing.rows) assert.ok(r.percent <= 41 && r.marginalCac > 0, 'diminishing bounds ' + r.id);
// تسجيل أسبوعي
const wl = P.analyzeWeeklyLog(
  [ { week: '1', sales: 8000, orders: 20, spend: 1000 }, { week: '2', sales: 9000, orders: 24, spend: 1000 }, { week: '3', sales: 10000, orders: 28, spend: 1000 } ],
  { weeklyOrders: 69, weeklySales: 27600, profitUnit: 84 });
assert.ok(wl && wl.weeks === 3 && wl.avgOrders === 24 && wl.trendOrdersPerWeek > 0);
assert.ok(wl.ordersVsPlanPercent < 70 && wl.alerts.length >= 1, 'weekly variance alert');
assert.strictEqual(P.analyzeWeeklyLog([], {}), null);
// شذوذ موسع
const anom = P.decisionEngine({ ...proj, conversionRatePercent: 90, repeatOrders: 50 });
assert.ok(anom.warnings.some(w => w.includes('تحويل')) && anom.warnings.some(w => w.includes('طلبات عميل')), 'anomaly warnings');
// تقرير: 23 قسمًا + خوارزميات مذكورة + تقسيم أقسام
const algoReport = P.buildProjectReport(algoProj);
assert.strictEqual((algoReport.match(/^## \d+\)/gm) || []).length, 23, 'still 23 sections');
for (const marker of ['مونت كارلو', 'مزيج منتجات مقيد', 'مرونة طلب', 'تمهيد أسي', 'مستوى خدمة', 'عوائد متناقصة', 'إعادة تموين', 'التسجيل الأسبوعي'])
  assert.ok(algoReport.includes(marker), 'report includes ' + marker);
const secs = P.splitReportSections(algoReport);
assert.ok(secs.length >= 24 && secs[1].title.includes('صفحة القرارات'), 'report sections split for UI nav: ' + secs.length);
console.log('advanced-algorithms: all tests passed');

// ===== محاكاة ملايين الاحتمالات وبحث أفضل خطة =====
const S = require('../public/sim-engine.js');
// هيستوجرام متدفق على توزيع معروف: منتظم 0..100
const hs = S.createStreamingStats(0, 100, 1000);
for (let i = 0; i < 100000; i++) hs.add((i + 0.5) / 1000);
assert.ok(Math.abs(hs.percentile(0.5) - 50) < 0.2, 'histogram median uniform ' + hs.percentile(0.5));
assert.ok(Math.abs(hs.percentile(0.1) - 10) < 0.2 && Math.abs(hs.percentile(0.9) - 90) < 0.2, 'histogram p10/p90 uniform');
assert.ok(Math.abs(hs.cvar(0.05) - 2.5) < 0.2, 'histogram CVaR5 uniform ' + hs.cvar(0.05));
assert.ok(Math.abs(hs.mean - 50) < 0.01 && Math.abs(hs.sd() - 28.87) < 0.1, 'welford mean/sd uniform');
// مستويات معلنة
assert.deepStrictEqual(S.SIM_LEVELS.map(l => l.trials), [50000, 1000000, 5000000], 'sim levels 50k/1M/5M');
// بذرة قابلة لإعادة الإنتاج + نسب مرتبة + فاصل ثقة
const simProj = { ...algoProj };
const curPlan = S.currentPlan(P.normalizeProject(simProj));
const sr1 = S.runSimulation(simProj, curPlan, { trials: 20000, seed: 42 });
const sr2 = S.runSimulation(simProj, curPlan, { trials: 20000, seed: 42 });
assert.deepStrictEqual(sr1, sr2, 'deep sim seeded reproducible');
assert.ok(sr1.netP5 <= sr1.netP10 && sr1.netP10 <= sr1.netP25 && sr1.netP25 <= sr1.netP50 && sr1.netP50 <= sr1.netP75 && sr1.netP75 <= sr1.netP90 && sr1.netP90 <= sr1.netP95, 'percentiles ordered');
assert.ok(sr1.netCvar5 <= sr1.netP5 + 1, 'CVaR below P5');
assert.ok(sr1.lossCi95[0] <= sr1.lossProbability && sr1.lossProbability <= sr1.lossCi95[1], 'loss CI contains estimate');
assert.ok(sr1.fillRate > 80 && sr1.fillRate <= 100, 'fill rate sane ' + sr1.fillRate);
// تقارب: الخطأ المعياري يقل مع العدد تقريبًا بجذر النسبة
const convSmall = S.runSimulation(simProj, curPlan, { trials: 10000, seed: 7 });
const convBig = S.runSimulation(simProj, curPlan, { trials: 160000, seed: 7 });
assert.ok(convBig.netSeMean < convSmall.netSeMean / 2.5, `convergence SE ${convSmall.netSeMean} -> ${convBig.netSeMean}`);
assert.ok(Math.abs(convBig.netP50 - convSmall.netP50) < convSmall.netSd * 0.15, 'median stable with more trials');
// إلغاء/جزئي موسوم بعدده
const partialJob = S.createSimJob(simProj, curPlan, { trials: 1000000, seed: 42 });
partialJob.step(20000); partialJob.cancel();
const partial = partialJob.summary();
assert.strictEqual(partial.trials, 20000); assert.strictEqual(partial.partial, true); assert.strictEqual(partial.cancelled, true);
// خطط مرشحة: قيود صلبة لا تُكسر في المشتقة المجدية
const lhs = S.lhsPlans(P.normalizeProject(simProj), 300, 99);
assert.strictEqual(lhs.length, 300);
let feasibleCount = 0;
for (const plan of lhs) {
  const d = S.derivePlan(simProj, plan);
  if (!d.feasible) continue;
  feasibleCount++;
  assert.ok(d.profitUnit > 0 && d.margin >= 3, 'feasible margin');
  assert.ok(d.expectedDemand <= simProj.capacity * 1.2 + 1, 'feasible capacity');
  assert.ok(d.stockTargetCost <= simProj.capital * 1.2 + 0.01, 'feasible stock budget');
}
assert.ok(feasibleCount > 100, 'many feasible candidates ' + feasibleCount);
// بحث أفضل خطة بميزانية اختبار صغيرة: عدّ فعلي، الحالية في النهائيين، الأفضل لا يقل درجة عن الحالية
const search = S.runSearch(simProj, { screenPlans: 300, screenTrials: 200, evolvePlans: 100, finalists: 5, finalTrials: 20000, seed: 42 });
assert.strictEqual(search.plansTested, 303 + 100 + 5, 'plans tested count ' + search.plansTested);
assert.strictEqual(search.trialsTested, 403 * 200 + 5 * 20000, 'trials tested exact ' + search.trialsTested);
assert.ok(search.current && search.best && search.conservative && search.growth, 'best/conservative/growth/current present');
assert.ok(search.best.score >= search.current.score - 0.01, 'best score >= current deep score');
assert.ok(search.best.derived.feasible, 'best feasible');
assert.ok(search.conservative.summary.cashNegativeProbability <= Math.max(...search.finalists.map(e => e.summary.cashNegativeProbability)), 'conservative risk sane');
// تطبيق خطة على حقول التقرير
const fields = S.planToFields(simProj, search.best.derived);
assert.strictEqual(fields.sellPrice, search.best.derived.sellPrice);
assert.strictEqual(fields.marketingBudget, search.best.derived.marketingBudget);
assert.strictEqual(fields.currentStock, search.best.derived.stockTarget);
// تقرير ما زال 23 قسمًا ويشير للوحة الملايين وحدود الدقة
const simReport = P.buildProjectReport(simProj);
assert.strictEqual((simReport.match(/^## \d+\)/gm) || []).length, 23, 'still 23 sections after sim panel');
assert.ok(simReport.includes('محاكاة ملايين الاحتمالات') && simReport.includes('لا تصحح'), 'report mentions deep sim and honesty limit');
console.log('million-simulation: all tests passed');

// ===== دفعة خطة Claude المؤجلة: أعماق/30 منتجًا/قطاعات/صنع-شراء/هجرية/نسخ مشفر/PWA =====
assert.deepStrictEqual(Object.keys(P.WIZARD_DEPTHS), ['quick','standard','full'], 'three wizard depths');
assert.ok(P.wizardDepthPlan('full').adds.includes('صنع'), 'full depth adds make-buy');
assert.strictEqual(P.wizardDepthPlan('bogus').id, 'standard', 'depth fallback standard');
assert.strictEqual(P.normalizeProject({ depth:'quick' }).depth, 'quick');
assert.strictEqual(P.normalizeProject({}).depth, 'standard', 'old data defaults standard');
// 30 منتجًا: اقتصاديات وABC وLP ضمن قيود
const manyProducts = Array.from({length:35}, (_,i)=>({name:'منتج '+(i+1), price:200+i*10, cost:80+i*3, units:10+i, stock:20}));
const manyProj = { ...algoProj, products:manyProducts, capacity:1000, inventoryBudget:100000 };
const manyDec = P.decisionEngine(manyProj);
assert.strictEqual(manyDec.products.length, 30, 'products capped at 30: '+manyDec.products.length);
assert.ok(manyDec.products.some(x=>x.abc==='A') && manyDec.products.every(x=>['A','B','C','خاسر'].includes(x.abc)), 'ABC over 30');
assert.ok(manyDec.mix && manyDec.mix.totalUnits <= 1000+0.01 && manyDec.mix.totalSpend <= 100000+0.01, 'LP constraints with 30 products');
assert.strictEqual(P.importShopData({products:manyProducts}).products.length, 30, 'shop import up to 30');
// قطاعات
assert.deepStrictEqual(Object.keys(P.SECTOR_PACKS), ['online','food','beauty','clothing','craft','services'], 'six sector packs');
for (const pack of Object.values(P.SECTOR_PACKS)) {
  assert.ok(pack.customerSegments.length && pack.supplierCategories.length && pack.distributorTypes.length, pack.id+' taxonomy');
  assert.ok(pack.searchTemplates.customers.length && pack.searchTemplates.suppliers.length, pack.id+' search templates');
  assert.ok(pack.monthlyFactors.length===12, pack.id+' seasons');
}
assert.strictEqual(P.sectorPackFor({industry:'ملابس حريمي'}).id, 'clothing', 'sector inferred clothing');
assert.strictEqual(P.sectorPackFor({sectorPack:'food', industry:'ملابس'}).id, 'food', 'explicit sector wins');
const sectorLinks = P.searchLinks({ ...algoProj, sectorPack:'clothing' });
assert.ok(sectorLinks[0].links.some(l=>decodeURIComponent(l.label).includes('قالب قطاع ملابس')), 'sector supplier search template');
// صنع أم شراء
const mb = P.makeVsBuy({ monthlyDemand:300, productCost:180, makeUnitCost:120, makeFixedMonthly:10000,
  makeCapacity:500, makeQualityScore:4, buyQualityScore:3, makeRiskScore:2, buyRiskScore:3 });
assert.strictEqual(mb.makeTotal, 46000); assert.strictEqual(mb.buyTotal, 54000);
assert.strictEqual(mb.breakEvenUnits, 167, 'make-buy break-even volume');
assert.ok(mb.recommendation.includes('الصنع أرخص') && mb.makeScore > mb.buyScore, 'make-buy recommendation/scores');
const mbCap = P.makeVsBuy({ monthlyDemand:900, productCost:180, makeUnitCost:100, makeCapacity:500 });
assert.ok(mbCap.capacityOk===false && mbCap.recommendation.includes('طاقة'), 'make capacity constraint');
const mbDefect = P.makeVsBuy({ monthlyDemand:100, productCost:100, makeUnitCost:90, makeDefectPercent:10 });
assert.strictEqual(mbDefect.makeEff, 100, 'defect-adjusted unit cost');
// موسمية هجرية أم القرى
const hijri = P.hijriSeasonality({ monthlyDemand:100, forecastStart:'2026-01', ramadanBoostPercent:30, eidBoostPercent:20 });
assert.strictEqual(hijri.rows.length, 12);
assert.ok(hijri.rows.some(r=>r.hijriName==='رمضان' && r.factor===1.3), 'ramadan factor from user boost');
assert.ok(hijri.rows.some(r=>r.event.includes('عيد الفطر') && r.factor===1.2), 'eid factor');
assert.ok(hijri.source.includes('أم القرى') || hijri.source.includes('جدولي'), 'hijri source documented: '+hijri.source);
const hijriForecast = P.demandForecast(P.normalizeProject({ monthlyDemand:100, seasonality:'هجرية (رمضان/عيدان)', forecastStart:'2026-01', ramadanBoostPercent:30, eidBoostPercent:20 }));
assert.ok(hijriForecast.some(m=>m.factor===1.3), 'hijri applied in 12m forecast');
const sectorForecast = P.demandForecast(P.normalizeProject({ monthlyDemand:100, seasonality:'قطاعية', sectorPack:'clothing' }));
assert.strictEqual(sectorForecast.length, 12);
// تقرير يربط الكل ويبقى 23 قسمًا
const fullReport = P.buildProjectReport({ ...algoProj, depth:'full', sectorPack:'clothing', hijriEnabled:true,
  forecastStart:'2026-01', ramadanBoostPercent:30, eidBoostPercent:20,
  makeUnitCost:120, makeFixedMonthly:10000, makeQualityScore:4, buyQualityScore:3, makeRiskScore:2, buyRiskScore:3 });
assert.strictEqual((fullReport.match(/^## \d+\)/gm)||[]).length, 23, 'still 23 sections full depth');
for (const marker of ['عمق المعالج','حزمة قطاع','صنع أم شراء','موسمية هجرية','رمضان','قالب قطاع'])
  assert.ok(fullReport.includes(marker), 'full report marker '+marker);
// PWA ملفات آمنة
const fs = require('fs');
const manifest = JSON.parse(fs.readFileSync(__dirname + '/../public/manifest.webmanifest','utf8'));
assert.strictEqual(manifest.display, 'standalone'); assert.ok(manifest.icons.length && manifest.start_url.includes('#/'));
const sw = fs.readFileSync(__dirname + '/../public/sw.js','utf8');
assert.ok(sw.includes('SHELL') && sw.includes("req.method !== 'GET'"), 'sw shell-only GET');
assert.ok(!sw.includes('localStorage') && !sw.includes('openrouter') && !sw.includes('ai-config.js\','), 'sw caches no data/keys/api');
const indexHtml = fs.readFileSync(__dirname + '/../public/index.html','utf8');
for (const marker of ['manifest.webmanifest','wizardDepth','منتجاتك حتى 30','backupExportBtn','installBtn','makeUnitCost','hijriEnabled'])
  assert.ok(indexHtml.includes(marker), 'index marker '+marker);
// نسخ مشفر: دورة كاملة وكلمة خاطئة تفشل
(async () => {
  const payload = { app:'tawwar-shoghlak', entries:{ 'platform-project':'{"business":"نور"}' } };
  const enc = await P.encryptBackup(payload, 'correct-password');
  assert.strictEqual(enc.format, P.BACKUP_FORMAT);
  assert.ok(!JSON.stringify(enc).includes('نور') && !JSON.stringify(enc).includes('correct-password'), 'ciphertext hides data/password');
  assert.deepStrictEqual(await P.decryptBackup(enc, 'correct-password'), payload, 'backup roundtrip');
  await assert.rejects(() => P.decryptBackup(enc, 'wrong-password'), /خاطئة/, 'wrong password fails');
  await assert.rejects(() => P.encryptBackup(payload, 'short'), /8/, 'short password rejected');
  console.log('claude-plan-deferred: all tests passed');
})().catch(e => { console.error(e); process.exit(1); });

// ===== واجهة/إطار + حساب خطة أعمق + مسارات نموذج =====
// موسمية هجرية داخل محرك الملايين: أثر فعلي بنفس البذرة
const hijriBase = { ...simProj, forecastStart: '2027-01', capacity: 2000 };
const hijriOff = S.runSimulation(hijriBase, S.currentPlan(P.normalizeProject(hijriBase)), { trials: 20000, seed: 42 });
const hijriOnProj = { ...hijriBase, hijriEnabled: true, ramadanBoostPercent: 80, eidBoostPercent: 40 };
const hijriOn = S.runSimulation(hijriOnProj, S.currentPlan(P.normalizeProject(hijriOnProj)), { trials: 20000, seed: 42 });
assert.strictEqual(hijriOff.hijriApplied, false);
assert.strictEqual(hijriOn.hijriApplied, true);
assert.ok(hijriOn.monthlyFactors.some(f => f > 1.5) && hijriOn.hijriEvents.some(e => e.event === 'رمضان'), 'hijri factors inside sim');
assert.ok(hijriOn.expectedSalesMonthly > hijriOff.expectedSalesMonthly * 1.05, `hijri raises sales ${hijriOff.expectedSalesMonthly} -> ${hijriOn.expectedSalesMonthly}`);
assert.ok(hijriOn.netP50 > hijriOff.netP50, 'hijri raises median net');
// سيولة شهرية لا سنوية فقط
assert.ok(hijriOn.monthlyCashNegativeRate != null && hijriOn.expectedNegativeCashMonths != null && hijriOn.minCashP50 != null, 'monthly liquidity metrics');
const tightProj = { ...simProj, capital: 3000, fixedMonthly: 9000, marketingBudget: 6000 };
const tight = S.runSimulation(tightProj, S.currentPlan(P.normalizeProject(tightProj)), { trials: 10000, seed: 42 });
assert.ok(tight.monthlyCashNegativeRate > 0 && tight.expectedNegativeCashMonths > 0, 'tight cash shows negative months ' + tight.monthlyCashNegativeRate);
// Morris: ترتيب روافع ببذرة ثابتة وقابل لإعادة الإنتاج
const morris1 = S.morrisSensitivity(simProj, curPlan, { seed: 42 });
const morris2 = S.morrisSensitivity(simProj, curPlan, { seed: 42 });
assert.deepStrictEqual(morris1, morris2, 'morris seeded reproducible');
assert.strictEqual(morris1.ranked.length, 8);
assert.ok(morris1.ranked[0].muStar >= morris1.ranked[7].muStar && morris1.ranked[0].muStar > 0, 'morris ranked');
assert.ok(morris1.method.includes('Morris'), 'morris method declared');
// باريتو: لا عنصر على الجبهة تهيمن عليه أخرى
const fakeEntries = [
  { plan: { label: 'a' }, summary: { netP50: 100, cashNegativeProbability: 30, monthlyCashNegativeRate: 10 } },
  { plan: { label: 'b' }, summary: { netP50: 90, cashNegativeProbability: 10, monthlyCashNegativeRate: 5 } },
  { plan: { label: 'c' }, summary: { netP50: 80, cashNegativeProbability: 20, monthlyCashNegativeRate: 8 } },
  { plan: { label: 'd' }, summary: { netP50: 120, cashNegativeProbability: 50, monthlyCashNegativeRate: 20 } },
];
assert.deepStrictEqual(S.paretoFront(fakeEntries).map(e => e.plan.label).sort(), ['a', 'b', 'd'], 'pareto front correct');
assert.ok(search.pareto.length >= 1 && search.sensitivity.ranked.length === 8, 'search carries pareto + morris');
assert.ok(search.objective.includes('سيولة شهري'), 'objective declares monthly liquidity constraint');
// مسارات نموذج: خاص متوافق OpenAI
assert.strictEqual(P.ownModelEndpoint('http://localhost:11434', 'chat'), 'http://localhost:11434/v1/chat/completions');
assert.strictEqual(P.ownModelEndpoint('http://localhost:11434/v1/', 'models'), 'http://localhost:11434/v1/models');
assert.strictEqual(P.ownModelEndpoint('https://example.com/v1/chat/completions', 'models'), 'https://example.com/v1/models');
assert.strictEqual(P.ownModelEndpoint('javascript:alert(1)', 'chat'), '');
const ownReq = P.buildOwnModelRequest({ baseUrl: 'http://localhost:11434/v1', model: 'qwen2.5:3b', body: { messages: [{ role: 'user', content: 'x' }] } });
assert.strictEqual(ownReq.body.model, 'qwen2.5:3b'); assert.strictEqual(ownReq.body.stream, false);
assert.deepStrictEqual(P.parseModelList({ data: [{ id: 'qwen2.5:3b' }, { id: 'qwen2.5-coder:1.5b' }] }), ['qwen2.5:3b', 'qwen2.5-coder:1.5b']);
assert.deepStrictEqual(P.MODEL_PROVIDERS.map(x => x.id), ['openrouter', 'profile', 'own', 'claude', 'local']);
assert.strictEqual(P.normalizeModelSettings({ provider: 'claude' }).claudeModel, 'claude-sonnet-4-5');
assert.strictEqual(P.normalizeModelSettings({ provider: 'bogus' }).provider, 'openrouter');
const claudeProxyReq = P.buildProxyRequest({ proxyUrl: 'https://x.workers.dev', provider: 'claude', model: 'claude-haiku-4-5', body: { messages: [] } });
assert.strictEqual(claudeProxyReq.body.provider, 'anthropic'); assert.strictEqual(claudeProxyReq.body.model, 'claude-haiku-4-5');
assert.ok(!JSON.stringify(claudeProxyReq).match(/api[_-]?key|Authorization/i), 'no key in proxy request');
// تلميحات خطأ CORS/مختلط/مهلة
assert.ok(P.modelErrorHint(new Error('Failed to fetch'), 'http://localhost:11434/v1', 'https:').includes('OLLAMA_ORIGINS'), 'cors hint ollama');
assert.ok(P.modelErrorHint(new Error('Failed to fetch'), 'http://192.168.1.5:8000/v1', 'https:').includes('محتوى مختلط'), 'mixed content hint');
assert.ok(P.modelErrorHint(new Error('مهلة الاتصال انتهت'), 'http://localhost:11434/v1', 'https:').includes('انتهت المهلة'), 'timeout hint');
// إطار وواجهة ونموذج في الملفات
const css = fs.readFileSync(__dirname + '/../public/platform.css', 'utf8');
for (const marker of ['overflow-x:clip', 'minmax(min(100%', '.model-card:has', 'prefers-reduced-motion', 'max-width:92vw'])
  assert.ok(css.includes(marker), 'frame css ' + marker);
const shopCss = fs.readFileSync(__dirname + '/../public/shop.css', 'utf8');
assert.ok(shopCss.includes('overflow-x:clip') && shopCss.includes('.tableWrap'), 'shop frame css');
for (const marker of ['data-view="model"', 'ownBaseUrl', 'claudeModel', 'modelTestBtn', 'qwen2.5-coder:1.5b', 'icon-192.png'])
  assert.ok(indexHtml.includes(marker), 'model view marker ' + marker);
assert.ok(manifest.icons.some(i => i.sizes === '192x192' && i.type === 'image/png'), 'manifest png 192');
assert.ok(manifest.icons.some(i => i.sizes === '512x512' && i.purpose === 'maskable'), 'manifest maskable');
const platformJs = fs.readFileSync(__dirname + '/../public/platform.js', 'utf8');
assert.ok(platformJs.includes('platform-model-settings') && platformJs.includes('TawwarModelSettings'), 'model settings wired');
assert.ok(!platformJs.includes("'platform-own-model-key','") && !/BACKUP_KEYS[^\n]*own-model-key/.test(platformJs), 'own key excluded from backup');
console.log('frame-plan-model: all tests passed');
