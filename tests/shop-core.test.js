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
console.log('shop-core: 7/7 passed');
