// مصفوفة شاملة: كل وجهة وأداة ومحرك وصفحة ثابتة وPWA وروابط وأزرار
const assert = require('assert');
const fs = require('fs');
const Core = require('../public/platform-core.js');
const Sim = require('../public/sim-engine.js');
const Shop = require('../public/shop-core.js');
const read = p => fs.readFileSync(p, 'utf8');
const html = read('public/index.html'), js = read('public/platform.js'), ops = read('public/decision-ops.js'), a11y = read('public/accessibility.js');
const proj = { capital:100000, marketingBudget:5000, sellPrice:399, productCost:180, packaging:15, shipping:40,
  adPerSale:25, feePercent:2.5, feeFixed:5, returnRatePercent:10, monthlyDemand:300, currentStock:300,
  capacity:500, leadTimeDays:7, orderCost:200, fixedMonthly:3000, channels:'واتساب ومتجر', currency:'ج.م' };
let passed = 0; const matrix = [];
function check(name, fn) { try { const d = fn(); passed++; matrix.push(name + ': ناجح' + (d ? ' (' + d + ')' : '')); }
  catch (e) { matrix.push(name + ': فاشل — ' + e.message); throw e; } }

// الوجهات
const views = [...new Set([...html.matchAll(/data-view="([^"]+)"/g)].map(m => m[1]))];
check('وجهات hash', () => { assert.strictEqual(views.length, 15, views.join(',')); return views.join('/'); });
check('روابط داخلية لها وجهة', () => {
  const routes = [...new Set([...html.matchAll(/href="#\/([a-z-]*)"/g)].map(m => m[1] || 'home'))];
  for (const r of routes) assert.ok(views.includes(r), 'route without view: ' + r);
  return routes.length + ' رابطًا';
});
check('أزرار بلا فعل', () => {
  const ids = [...html.matchAll(/<button[^>]*id="([^"]+)"/g)].map(m => m[1]);
  const intel = read('public/intelligence.js');
  const dead = ids.filter(id => !js.includes(id) && !ops.includes(id) && !a11y.includes(id) && !intel.includes(id) && id !== 'modelSaveBtn');
  assert.deepStrictEqual(dead, []); return ids.length + ' زرًا';
});
check('صفحات ثابتة وSEO وقانونية', () => {
  for (const f of ['guide.html','privacy.html','terms.html','landing.html','pricing-guide.html','project-report-guide.html','whatsapp-messages-guide.html','robots.txt','sitemap.xml'])
    assert.ok(fs.existsSync('public/' + f) && read('public/' + f).length > 20, f);
  return '9 ملفات';
});
check('PWA وعامل خدمة', () => {
  const man = JSON.parse(read('public/manifest.webmanifest'));
  assert.ok(man.icons.length >= 3 && man.display === 'standalone');
  for (const i of man.icons) assert.ok(fs.existsSync('public/' + i.src), i.src);
  assert.ok(read('public/sw.js').includes('qarari-shell-v64'));
  return man.icons.length + ' أيقونات';
});

// الأدوات السبع والتقرير
check('الأدوات السبع', () => {
  assert.strictEqual(Core.TOOLS.length, 7);
  for (const t of Core.TOOLS) assert.ok(Core.templateResult(t.id, proj).length > 50, t.id);
  return Core.TOOLS.map(t => t.id).join('/');
});
check('التقرير 23 قسمًا', () => {
  const rep = Core.buildProjectReport(proj);
  const secs = Core.splitReportSections(typeof rep === 'string' ? rep : rep.markdown || rep.text || '');
  assert.ok(secs.length >= 23, 'sections=' + secs.length); return secs.length + ' قسمًا';
});
check('تسعير ورسائل وأسبوع', () => {
  assert.ok(Core.pricingCalc(proj).breakEven > 0);
  assert.ok(Core.MESSAGE_TEMPLATES.length >= 10 && Core.renderMessage(Core.MESSAGE_TEMPLATES[0].id, proj).length > 20);
  assert.ok(Core.weeklyPlan(proj).length > 200);
});
check('بحث فوري ووضع فاتح وسحب تبويبات (علامات)', () => {
  for (const m of ['globalSearchBtn','themeToggleBtn','tabbarReset','tabbarLive']) assert.ok(html.includes(m), m);
  assert.ok(Core.searchPlatform('تسعير').length >= 1);
});

// نموذج المشروع والقرارات
check('نموذج مشروع وخط أنابيب وخريطة وتنفيذ/مراقبة', () => {
  assert.ok(Sim.pipeline(proj).converged);
  for (const m of ['decisionOpsPanel','sectorSuites','illustrativeCase','decisionFaq']) assert.ok(html.includes(m), m);
  assert.ok(ops.includes('TawwarDecisionOps'));
});
check('محاكاة وبذرة وتقارب وإلغاء وحدود', () => {
  const a = Sim.runSimulation(proj, Sim.currentPlan(proj), { trials: 20000, seed: 42 });
  const b = Sim.runSimulation(proj, Sim.currentPlan(proj), { trials: 20000, seed: 42 });
  assert.strictEqual(a.netP50, b.netP50, 'same seed identical');
  assert.ok(a.convergence && a.monthly.length === 12);
  const job = Sim.createSimJob(proj, Sim.currentPlan(proj), { trials: 1000000, seed: 1 });
  job.step(2000); job.cancel(); assert.ok(job.summary().partial, 'cancel partial');
  const capped = Sim.createSimJob(proj, Sim.currentPlan(proj), { trials: 1e12, seed: 'x' });
  assert.strictEqual(capped.total, 10000000, 'trials cap'); assert.strictEqual(capped.seed, 42, 'seed sanitize');
  const garbage = Sim.runSimulation({ sellPrice: -5, monthlyDemand: NaN }, {}, { trials: 2000, seed: 3 });
  assert.ok(Number.isFinite(garbage.netMean), 'garbage finite');
  return 'وسيط ' + a.netP50;
});
check('بحث أفضل خطة واحتمالات متقدمة', () => {
  const s = Sim.runSearch(proj, { screenPlans: 60, screenTrials: 200, evolvePlans: 20, finalists: 3, finalTrials: 4000, seed: 42 });
  assert.ok(s.best && s.current);
  const adv = Sim.advancedProbability(proj, Sim.currentPlan(proj), { trials: 4000, seed: 42 });
  assert.ok(adv && (adv.sobol || adv.indices || adv.tail || adv.realOptions), 'advanced keys ' + Object.keys(adv).join(','));
});
check('استيراد CSV وتصدير', () => {
  const rows = Core.parseDelimited('name,price\nأ,10\nب,20');
  assert.ok(rows.rows.length >= 2);
  assert.ok(Core.toCsv([['a','b'],[1,2]]).includes('a,b') || Core.toCsv([['a','b'],[1,2]]).length > 3);
});
check('قرارات ومهام وتنبيهات', () => {
  const tasks = Core.tasksFromDecisions([{ title: 'اختبار', due: '2026-12-24' }]);
  assert.ok(Array.isArray(tasks));
  assert.strictEqual(Core.taskAlerts(tasks, '2026-12-23').total, 1);
});
check('نموذج/OpenRouter دون مفتاح حقيقي', () => {
  const req = Core.buildOpenRouterRequest('اختبار', { model: Core.OPENROUTER_DEFAULT_MODEL });
  assert.ok(JSON.stringify(req).includes(Core.OPENROUTER_DEFAULT_MODEL));
  assert.ok(!/sk-[A-Za-z0-9]{20,}/.test(html + js + ops), 'no real key in code');
});
check('محل جانبي', () => {
  assert.ok(fs.existsSync('public/shop.html'));
  const st = Shop.cleanStartState ? Shop.cleanStartState() : null;
  assert.ok(st && typeof st === 'object');
  assert.ok(Shop.invoiceTotals([{ qty: 2, price: 50 }]).total >= 100 || Shop.invoiceTotals([{ qty: 2, price: 50 }]).subtotal >= 100);
});
check('تصميم polish1', () => {
  const css = read('public/platform.css');
  for (const m of ['polish1','focus-ring','empty-state','prefers-reduced-motion','@media print','tabular-nums']) assert.ok(css.includes(m), m);
  assert.ok(html.includes('platform.css?v=v64'));
});
check('worker حماية أخطاء وتقدم', () => {
  const w = read('public/sim-worker.js');
  assert.ok(w.includes('lastSummaryAt') && (w.match(/catch/g) || []).length >= 3);
});

(async () => {
  const enc = await Core.encryptBackup(JSON.stringify({ a: 1 }), 'pass-test-123');
  const dec = await Core.decryptBackup(enc, 'pass-test-123');
  assert.ok(String(dec).includes('"a"'), 'encrypted backup roundtrip');
  passed++; matrix.push('نسخ مشفر ذهاب/عودة: ناجح');
  console.log(matrix.join('\n'));
  console.log('full-matrix: ' + passed + ' ناجح، 0 فاشل');
})().catch(e => { console.log(matrix.join('\n')); console.error('full-matrix FAIL', e.message); process.exit(1); });
