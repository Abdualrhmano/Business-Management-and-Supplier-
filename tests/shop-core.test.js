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

// --- Week 1: inventory movement ledger ---
let ledger = core.migrateState({
  suppliers: [], customers: [], purchases: [], invoices: [], seq: 1001,
  products: [{ id:'a', name:'سكر', stock:10, minStock:2, cost:30, price:40 },
             { id:'b', name:'شاي', stock:0, minStock:1, cost:50, price:70 }]
});
assert.strictEqual(ledger.schemaVersion, 2);
assert.strictEqual(ledger.movements.length, 1); // opening only for stocked product
assert.strictEqual(ledger.movements[0].type, 'opening');
assert.strictEqual(core.rebuildStock(ledger.movements, 'a'), 10);
assert.ok(ledger.movements[0].id.startsWith('mov_'));

// Sale + purchase movements keep rebuild == stock; oversell rejected atomically.
let applied = core.recordMovements(ledger.products, ledger.movements,
  [{ productId:'a', type:'sale', delta:-3, refType:'invoice', refId:'inv1' },
   { productId:'b', type:'purchase', delta:5, refType:'purchase', refId:'pur1' }]);
assert.strictEqual(applied.products[0].stock, 7);
assert.strictEqual(core.rebuildStock(applied.movements, 'a'), 7);
assert.strictEqual(core.rebuildStock(applied.movements, 'b'), 5);
assert.strictEqual(applied.movements[0].balanceAfter, 7);
assert.throws(() => core.recordMovements(applied.products, applied.movements,
  [{ productId:'a', type:'sale', delta:-99 }]), /سالبًا/);
assert.throws(() => core.recordMovements(applied.products, applied.movements,
  [{ productId:'a', type:'sale', delta:0 }]));
assert.throws(() => core.recordMovements(applied.products, applied.movements,
  [{ productId:'a', type:'bogus', delta:1 }]));

// Manual adjustment requires a reason and cannot go negative.
assert.throws(() => core.adjustStock(applied.products, applied.movements, 'a', 6, ''), /سبب/);
assert.throws(() => core.adjustStock(applied.products, applied.movements, 'a', -1, 'جرد'), /سالبًا/);
const adjusted = core.adjustStock(applied.products, applied.movements, 'a', 6, 'جرد فعلي: علبة تالفة');
assert.strictEqual(adjusted.products[0].stock, 6);
assert.strictEqual(adjusted.movements[0].type, 'adjustment');
assert.strictEqual(core.rebuildStock(adjusted.movements, 'a'), 6);

// Cancel invoice: document kept, reverse movement linked, totals exclude it.
let shop = core.migrateState({
  suppliers: [], customers: [], purchases: [], seq: 1005,
  products: [{ id:'a', name:'سكر', stock:4, minStock:1, cost:30, price:40 }],
  invoices: [{ id:'inv9', number:1004, customer:'عميل', total:80, profit:20, paid:80,
               items:[{ productId:'a', name:'سكر', qty:2, price:40 }] }]
});
shop = core.cancelInvoice(shop, 'inv9');
assert.strictEqual(shop.invoices.length, 1);
assert.strictEqual(shop.invoices[0].status, 'cancelled');
assert.strictEqual(shop.products[0].stock, 6);
assert.strictEqual(shop.movements[0].type, 'sale_cancel');
assert.strictEqual(shop.movements[0].refId, 'inv9');
assert.strictEqual(core.salesSummary(shop.invoices).revenue, 0);
assert.throws(() => core.cancelInvoice(shop, 'inv9'), /ملغاة أصلًا/);
assert.strictEqual(shop.seq, 1005);

// Cancel purchase blocked when stock already sold below purchased qty.
let shop2 = core.migrateState({
  suppliers: [], customers: [], invoices: [], seq: 1001,
  products: [{ id:'a', name:'سكر', stock:2, minStock:1, cost:30, price:40 }],
  purchases: [{ id:'pur9', productId:'a', productName:'سكر', qty:5, total:150, paid:150 }]
});
assert.throws(() => core.cancelPurchase(shop2, 'pur9'), /سالبًا/);

// Validation + export: schemaVersion present, no key material, bad data rejected.
const exported = core.exportState(ledger);
assert.strictEqual(exported.schemaVersion, 2);
assert.ok(exported.exportedAt);
assert.ok(!JSON.stringify(exported).includes('sk-or'));
assert.ok(core.validateState({ products: [] }).length > 0);
assert.throws(() => core.migrateState(null));
assert.throws(() => core.migrateState({ products: [{ id:'x', name:'', stock:-3 }] }));
assert.throws(() => core.migrateState({ suppliers:[], customers:[], purchases:[], products:[],
  invoices:[{ id:'i1', number:7, items:[] }, { id:'i2', number:7, items:[] }] }), /رقم فاتورة مكرر/);
console.log('shop-core week1 ledger: passed');
