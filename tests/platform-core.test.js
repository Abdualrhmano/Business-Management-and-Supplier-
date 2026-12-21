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
