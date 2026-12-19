const assert = require('node:assert');
const core = require('../public/shop-core.js');

const t = core.invoiceTotals([{ qty: 2, price: 50, cost: 30 }, { qty: 1, price: 20, cost: 10 }], 20, 10);
assert.deepStrictEqual(
  { subtotal: t.subtotal, discount: t.discount, tax: t.tax, total: t.total, profit: t.profit },
  { subtotal: 120, discount: 20, tax: 10, total: 110, profit: 30 });

const products = [
  { id: 'a', stock: 5, minStock: 5, cost: 10 },
  { id: 'b', stock: 9, minStock: 2, cost: 20 }
];
assert.strictEqual(core.lowStock(products).length, 1);
assert.strictEqual(core.stockValue(products), 230);
assert.strictEqual(core.canSell(products, [{ productId: 'a', qty: 6 }]), false);
assert.strictEqual(core.applySale(products, [{ productId: 'a', qty: 2 }])[0].stock, 3);
assert.throws(() => core.applySale(products, [{ productId: 'a', qty: 99 }]));

const s = core.salesSummary([{ total: 100, profit: 30, paid: 70 }, { total: 50, profit: 10, paid: 50 }]);
assert.deepStrictEqual(s, { count: 2, revenue: 150, profit: 40, paid: 120, due: 30 });
const summary = core.aiSummary({
  suppliers: [{ id: 's1', name: 'مورد', phone: '0100', balance: 500 }],
  products: [{ id: 'a', name: 'سكر', supplierId: 's1', stock: 2, minStock: 5, cost: 38, price: 40 }],
  invoices: [{ customer: 'عميل سري', total: 80, profit: 4, paid: 50, items: [{ name: 'سكر', qty: 2, price: 40 }] }],
  purchases: [{ id: 'p1' }]
});
assert.strictEqual(summary.totals.customerDue, 30);
assert.strictEqual(summary.lowStock[0].supplier, 'مورد');
assert.strictEqual(summary.topSelling[0].qty, 2);
assert.strictEqual(summary.thinMargins.length, 1);
const summaryJson = JSON.stringify(summary);
assert.ok(!summaryJson.includes('0100') && !summaryJson.includes('عميل سري'), 'summary must exclude phones/customer names');

const req = core.buildOpenRouterRequest({ model: 'x/y:free', task: 'reorder', question: '', summary });
assert.strictEqual(req.url, 'https://openrouter.ai/api/v1/chat/completions');
assert.strictEqual(req.body.model, 'x/y:free');
assert.ok(req.body.messages[1].content.includes('إعادة طلب'));
assert.ok(!JSON.stringify(req).includes('sk-or'), 'request builder must not embed any key');
const reqDefault = core.buildOpenRouterRequest({ model: '  ', task: 'free', question: 'سؤال', summary });
assert.ok(reqDefault.body.model.endsWith(':free'));

const afterPurchase = core.applyPurchase([{ id: 'a', stock: 2, cost: 30 }], { productId: 'a', qty: 10, unitCost: 35 });
assert.deepStrictEqual(afterPurchase[0], { id: 'a', stock: 12, cost: 35 });
console.log('shop-core: 15/15 passed');
