// v45: إصلاح وحدة الاحتمالات + اختصار خطوات + سرعة كسولة + توحيد بصري مقاس
const assert = require('assert');
const fs = require('fs');
const I = require('../public/intelligence.js');
const Sim = require('../public/sim-engine.js');
const html = fs.readFileSync('public/index.html', 'utf8');
const js = fs.readFileSync('public/platform.js', 'utf8');
const css = fs.readFileSync('public/platform.css', 'utf8');
const sw = fs.readFileSync('public/sw.js', 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log(name + ': ناجح'); }

check('ختم v78 وكسر كاش وعامل خدمة', () => {
  assert.ok(html.includes('>v78<') && html.includes('إصدار v78') && html.includes('محسّن v78'));
  for (const a of ['platform.css','platform.js','platform-core.js','accessibility.js','ai-config.js','decision-ops.js'])
    assert.ok(html.includes(a + '?v=v78'), a);
  assert.ok(sw.includes('qarari-shell-v78'));
});
check('وحدة الاحتمالات: 0.02% لا تُعرض 2% و0.5% لا تصبح خطرة', () => {
  const e = I.explainProbability({ netP5: 7134, netP50: 13633, netP95: 20876, netCvar5: 5737,
    lossProbability: 0.02, cashNegativeProbability: 0.5 }, {});
  assert.ok(e.lines.join(' ').includes('احتمال شهر خاسر: 0.02%'), e.lines.join(' | '));
  assert.ok(e.lines.join(' ').includes('احتمال نقد سالب خلال الشهر: 0.5%'));
  assert.ok(!e.verdict.includes('خطرة'));
  const risky = I.explainProbability({ netP5: -100, netP50: 500, netP95: 2000, netCvar5: -400,
    lossProbability: 45, cashNegativeProbability: 30 }, {});
  assert.ok(risky.verdict.includes('خطرة') && risky.lines.join(' ').includes('45%'));
});
check('مقارنة سيناريوهات بنسب مئوية صحيحة الوحدة', () => {
  const cmp = I.compareScenarios([
    { name: 'آمن', summary: { netP50: 8000, netP5: 2000, netCvar5: 1000, lossProbability: 0.5, cashNegativeProbability: 0.1 } },
    { name: 'مخاطر', summary: { netP50: 9000, netP5: -6000, netCvar5: -9000, lossProbability: 40, cashNegativeProbability: 30 } },
  ]);
  assert.strictEqual(cmp.winner.name, 'آمن');
  assert.ok(cmp.note.includes('0.5%') && cmp.note.includes('40%'), cmp.note);
});
check('اختصار خطوات: لصق يعاين/يستخرج وملف فاتورة يستخرج فورًا', () => {
  assert.ok(js.includes("$('#importText').addEventListener('paste'"));
  assert.ok(js.includes("invTextEl.addEventListener('paste'"));
  assert.ok(js.includes("invFileEl.addEventListener('change'"));
  assert.ok(html.includes('راجعها') || js.includes('لم يُحفظ شيء بعد'), 'مراجعة بشرية باقية');
});
check('سرعة: ذكاء القرار كسول لا في الفتح الأول ولا هيكل عامل الخدمة', () => {
  assert.ok(!html.includes('<script defer src="intelligence.js'), 'لا وسم تحميل أول');
  assert.ok(js.includes("sc.src = 'intelligence.js?v=v78'"));
  assert.ok(!sw.includes("'intelligence.js"), 'خارج هيكل الفتح');
});
check('بصري مقاس: أدوات هاتف مدمجة ورقائق سطر واحد وقطاعات متساوية', () => {
  assert.ok(css.includes('@media(max-width:420px){\n  .tool-grid{grid-template-columns:minmax(0,1fr)}'));
  assert.ok(css.includes('.msg-chip{white-space:nowrap;padding-inline:4px;font-size:.92rem;min-height:52px}'));
  assert.ok(css.includes('.sector-grid{align-items:stretch}'));
});

// فرضيات احتمالات إضافية فوق فرضيات v38
const proj = { capital:100000, marketingBudget:5000, sellPrice:399, productCost:180, packaging:15, shipping:40,
  adPerSale:25, feePercent:2.5, feeFixed:5, returnRatePercent:10, monthlyDemand:300, currentStock:300,
  capacity:500, leadTimeDays:7, orderCost:200, fixedMonthly:3000 };
check('فرضية: النسب المئوية مرتبة وCVaR تحت P5', () => {
  const r = Sim.runSimulation(proj, Sim.currentPlan(proj), { trials: 50000, seed: 42 });
  assert.ok(r.netP5 <= r.netP10 && r.netP10 <= r.netP25 && r.netP25 <= r.netP50 &&
            r.netP50 <= r.netP75 && r.netP75 <= r.netP90 && r.netP90 <= r.netP95,
            [r.netP5, r.netP50, r.netP95].join(','));
  assert.ok(r.netCvar5 <= r.netP5, r.netCvar5 + ' <= ' + r.netP5);
  assert.ok(r.cashP5 <= r.cashP50 && r.cashP50 <= r.cashP95);
});
check('فرضية: الاحتمالات نسب مئوية داخل 0-100 وفواصلها تحتويها', () => {
  const r = Sim.runSimulation(proj, Sim.currentPlan(proj), { trials: 50000, seed: 42 });
  for (const [p, ci] of [[r.lossProbability, r.lossCi95], [r.cashNegativeProbability, r.cashNegCi95]]) {
    assert.ok(p >= 0 && p <= 100, 'percent bounds ' + p);
    assert.ok(ci[0] <= p && p <= ci[1], 'ci contains ' + p + ' in ' + ci);
  }
});
console.log('improve-v45: ' + passed + '/' + passed);
