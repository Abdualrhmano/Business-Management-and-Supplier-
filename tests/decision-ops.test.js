// طبقة قرارات تشغيلية: تركيب/تكامل/تنفيذ باعتماد/مراقبة/حواجز/حزم/حالة/FAQ/تسليم
const assert = require('assert');
const fs = require('fs');
const core = require('../public/platform-core.js');
const ops = require('../public/decision-ops.js');
const Sim = require('../public/sim-engine.js');
const html = fs.readFileSync('public/index.html', 'utf8');
const js = fs.readFileSync('public/decision-ops.js', 'utf8');

const project = { ...core.trialExample(), capital: 20000, capacity: 400, fixedMonthly: 2000 };
const model = Sim.normalizeProjectModel(project, null);
const pipe = Sim.pipeline(project, null, model);

// 1) خريطة تركيب 8 عقد بقيم وقيود وحالة وروابط وأثر تالٍ
const chain = ops.decisionChain(project, pipe, model);
assert.deepStrictEqual(chain.nodes.map(n => n.id),
  ['pricing', 'demand', 'capacity', 'stock', 'purchasing', 'cash', 'marketing', 'execution']);
chain.nodes.forEach(n => {
  assert.ok(n.route.startsWith('#/') && n.constraint && n.effect && ['ok', 'warn', 'blocked'].includes(n.status), 'node ' + n.id);
});
const svg = ops.chainSvg(chain);
assert.ok(svg.includes('<svg') && (svg.match(/data-chain-node=/g) || []).length === 8, 'svg 8 nodes');
assert.ok(html.includes('id="decisionOps"') && js.includes('data-chain-card'), 'chain UI wired');

// 2) تكامل بمعاينة واعتماد وسجل مصدر، بلا كتابة في المعاينة
const shopImp = core.importShopData({ settings: { shopName: 'محلي' }, dataMode: 'real',
  products: [{ name: 'عباية', price: 450, cost: 200, stock: 60 }], suppliers: [{ company: 'مورد أ' }] });
const prev = ops.integrationPreview(project, shopImp, 'أداة المحل المحلية');
assert.ok(prev.diffs.some(d => d.field === 'sellPrice' && d.to === 450), 'preview diff price');
assert.strictEqual(project.sellPrice, core.trialExample().sellPrice, 'preview does not mutate');
const applied = ops.applyIntegration(project, shopImp, 'أداة المحل المحلية', '2026-12-23T00:00:00Z');
assert.strictEqual(applied.project.sellPrice, 450);
assert.ok(applied.provenance.length >= 2 && applied.provenance.every(x => x.source.includes('المحل')), 'provenance log');
assert.ok(js.includes('opsImportShopBtn') && js.includes('اعتمد التكامل'), 'integration UI');

// 3) حواجز: سعر تحت التعادل يمنع، وإجهاد معلن
const bad = { ...project, sellPrice: 100 };
const gBad = ops.guardrails(bad, Sim.pipeline(bad, null, Sim.normalizeProjectModel(bad, null)), model);
assert.strictEqual(gBad.allowed, false, 'below break-even blocked');
assert.ok(gBad.blocks.length >= 1 && gBad.stress.demandFactor === 0.8 && gBad.stress.costFactor === 1.15, 'stress declared');
const gOk = ops.guardrails(project, pipe, model);
assert.ok('allowed' in gOk && Array.isArray(gOk.warnings), 'guardrails shape');

// 4) تنفيذ باعتماد: معاينة فروق، كتابة مهام/أسبوع/رسائل/محل، منع تكرار، سجل
const plan = ops.executionPlan(project, pipe, [{ title: 'قرار من التقرير' }]);
assert.ok(plan.diffs.length === 4 && plan.tasks.length >= 5 && plan.week.days.length === 7 && plan.messages.length === 2);
assert.ok(plan.note.includes('لا إرسال خارجي'), 'no external send');
const res1 = ops.applyExecution({ tasks: [], shop: { settings: {} } }, plan, '2026-12-23T00:00:00Z');
assert.strictEqual(res1.addedCount, plan.tasks.length);
assert.ok(res1.shop.decisionTargets.targetPrice > 0 && res1.logEntry.outcome.includes('بانتظار'));
const res2 = ops.applyExecution({ tasks: res1.tasks, shop: res1.shop }, plan, '2026-12-24T00:00:00Z');
assert.strictEqual(res2.addedCount, 0, 'dedupe same plan');
assert.ok(js.includes('opsExecuteBtn') && js.includes('platform-exec-undo') && js.includes('تراجع عن آخر تنفيذ'), 'execute+undo UI');

// 5) مراقبة حلقة مغلقة بعتبات واقتراح إعادة حساب
const noData = ops.monitor([], project);
assert.strictEqual(noData.status, 'no-data');
const weekly = [{ week: 'أ1', orders: 10, sales: 4000, cash: 5000, spend: 500 },
  { week: 'أ2', orders: 9, sales: 3600, cash: 4500, spend: 500 }];
const mon = ops.monitor(weekly, project);
assert.ok(['warn', 'alert'].includes(mon.status) && mon.deviationPercent < -15, 'deviation alert ' + mon.deviationPercent);
assert.ok(mon.suggestion.includes('أعد حساب') && mon.calibration.includes('بايزية'), 'recalc+calibration');
const okMon = ops.monitor([{ week: 'أ1', orders: Math.round(project.monthlyDemand / 4.33), sales: 9000, cash: 9000, spend: 100 }], project);
assert.strictEqual(okMon.status, 'ok');

// 6) حزم ست بأسئلة وقدرات، حالة توضيحية موسومة، FAQ، تسليم صادق
const suites = ops.sectorSuites();
assert.strictEqual(suites.length, 6);
suites.forEach(s => assert.ok(s.questions.length >= 3 && s.capabilities.length >= 3 && s.note.includes('منخفضة الثقة'), 'suite ' + s.id));
const c = ops.illustrativeCase();
assert.ok(c.label.includes('ليس عميلًا حقيقيًا') && c.before.netMonthly != null && c.after.netMonthly >= c.before.netMonthly, 'illustrative case');
assert.ok(c.stack.length >= 3 && c.note.includes('مرونة') || c.solution.includes('مرونة'));
assert.ok(ops.faq().length >= 6 && ops.faq().some(f => f.a.includes('لا وعد')));
const delivery = ops.deliveryOptions();
assert.ok(delivery.some(o => o.id === 'api' && o.status.includes('لا خادم API عام')), 'honest API');
const bundle = ops.exportBundle({ project, tasks: res1.tasks }, '2026-12-23T00:00:00Z');
assert.strictEqual(bundle.format, 'tawwar-decision-bundle-v1');
assert.ok(!JSON.stringify(bundle).includes('sk-or'), 'no keys in bundle');
assert.ok(ops.embedCardHtml({ price: '<script>', demand: 10, margin: 20 }).includes('&lt;script&gt;'), 'embed escaped');
for (const m of ['id="sectorSuites"', 'id="illustrativeCase"', 'id="decisionFaq"', 'decision-ops.js?v=polish2'])
  assert.ok(html.includes(m), 'html ' + m);
assert.ok(fs.readFileSync('public/sw.js', 'utf8').includes('tawwar-shell-v14'), 'sw v12');
assert.ok(fs.readFileSync('public/platform.css', 'utf8').includes('.chain-card.chain-blocked'), 'chain css');
// هوية خاصة لا برتقالي مكوك ولا نصوصه
assert.ok(!js.includes('makkook') && !js.includes('DIOS'), 'no copied brand');
console.log('decision-ops ok | chain', chain.nodes.map(n => n.id + ':' + n.status).join(','),
  '| guard allowed', gOk.allowed, 'stressNet', gOk.stress.netMonthly,
  '| case before/after net', c.before.netMonthly, c.after.netMonthly, '| monitor', mon.status, mon.deviationPercent + '%');
