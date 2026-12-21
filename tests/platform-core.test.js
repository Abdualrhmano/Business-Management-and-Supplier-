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
console.log('platform-core: all tests passed');
