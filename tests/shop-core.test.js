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
assert.deepStrictEqual(s, { count: 2, revenue: 150, profit: 40, paid: 120, due: 30, returned: 0 });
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
assert.strictEqual(ledger.schemaVersion, 4);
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
assert.strictEqual(exported.schemaVersion, 4);
assert.ok(exported.exportedAt);
assert.ok(!JSON.stringify(exported).includes('sk-or'));
assert.ok(core.validateState({ products: [] }).length > 0);
assert.throws(() => core.migrateState(null));
assert.throws(() => core.migrateState({ products: [{ id:'x', name:'', stock:-3 }] }));
assert.throws(() => core.migrateState({ suppliers:[], customers:[], purchases:[], products:[],
  invoices:[{ id:'i1', number:7, items:[] }, { id:'i2', number:7, items:[] }] }), /رقم فاتورة مكرر/);
console.log('shop-core week1 ledger: passed');

// --- Week 2: returns, collections, supplier payments, cash ledger ---
let w2 = core.migrateState({
  suppliers: [{ id:'s1', name:'مورد', balance: 400 }], customers: [], seq: 1002,
  products: [{ id:'a', name:'سكر', stock: 6, minStock:1, cost:30, price:40 }],
  invoices: [{ id:'inv1', number:1001, customer:'عميل', date:'2026-12-19T10:00:00Z',
    subtotal:160, discount:0, tax:0, total:160, profit:40, paid:100,
    items:[{ productId:'a', name:'سكر', qty:4, price:40, cost:30 }] }],
  purchases: [{ id:'pur1', supplierId:'s1', productId:'a', productName:'سكر', qty:10,
    unitCost:30, total:300, paid:100, date:'2026-12-18T10:00:00Z' }]
});
assert.strictEqual(w2.schemaVersion, 4);
// Migration seeded cash entries for already-paid amounts; opening balance reconciles.
assert.strictEqual(core.cashSummary(w2.payments).inflow, 100);
assert.strictEqual(core.cashSummary(w2.payments).outflow, 100);
assert.strictEqual(w2.suppliers[0].openingBalance, 200); // 400 - 200 purchase due
assert.strictEqual(core.balancesReport(w2).allMatch, true);
assert.strictEqual(core.balancesReport(w2).customerDue, 60);

// Partial return: stock back, movement recorded, due/profit reduced, no cash refund yet.
w2 = core.createReturn(w2, { invoiceId:'inv1', items:[{ productId:'a', qty:1 }], reason:'عبوة تالفة' });
assert.strictEqual(w2.products[0].stock, 7);
assert.strictEqual(w2.movements[0].type, 'return');
assert.strictEqual(w2.returns[0].total, 40);
assert.strictEqual(w2.returns[0].refund, 0); // paid 100 <= effective 120
let net = core.invoiceNet(w2, w2.invoices[0]);
assert.deepStrictEqual({ eff:net.effectiveTotal, due:net.due, profit:net.profit }, { eff:120, due:20, profit:30 });
assert.strictEqual(core.returnableQty(w2, w2.invoices[0], 'a'), 3);
// Excess return and cancelled-invoice return rejected.
assert.throws(() => core.createReturn(w2, { invoiceId:'inv1', items:[{ productId:'a', qty:4 }] }), /تتجاوز/);
assert.throws(() => core.createReturn(w2, { invoiceId:'nope', items:[{ productId:'a', qty:1 }] }), /غير موجودة/);

// Collect remaining due; over-collection rejected; original total unchanged.
assert.throws(() => core.collectPayment(w2, { invoiceId:'inv1', amount:21 }), /يتجاوز المتبقي/);
w2 = core.collectPayment(w2, { invoiceId:'inv1', amount:20, method:'تحويل بنكي' });
assert.strictEqual(w2.invoices[0].total, 160);
assert.strictEqual(core.invoiceNet(w2, w2.invoices[0]).due, 0);
assert.strictEqual(w2.payments[0].category, 'تحصيل عميل');

// Return after full payment refunds cash out.
w2 = core.createReturn(w2, { invoiceId:'inv1', items:[{ productId:'a', qty:1 }] });
assert.strictEqual(w2.returns[0].refund, 40);
assert.strictEqual(w2.payments[0].direction, 'out');
net = core.invoiceNet(w2, w2.invoices[0]);
assert.deepStrictEqual({ eff:net.effectiveTotal, paidNet:net.paidNet, due:net.due, profit:net.profit },
  { eff:80, paidNet:80, due:0, profit:20 });
const w2sum = core.salesSummary(w2.invoices, w2);
assert.deepStrictEqual({ rev:w2sum.revenue, profit:w2sum.profit, returned:w2sum.returned },
  { rev:80, profit:20, returned:80 });

// Supplier payment on purchase, then supplier-level allocation; overpay rejected.
assert.throws(() => core.paySupplier(w2, { purchaseId:'pur1', amount:201 }), /يتجاوز المتبقي/);
w2 = core.paySupplier(w2, { purchaseId:'pur1', amount:150 });
assert.strictEqual(core.purchaseDue(w2.purchases[0]), 50);
assert.strictEqual(w2.suppliers[0].balance, 250);
assert.throws(() => core.paySupplier(w2, { supplierId:'s1', amount:251 }), /يتجاوز رصيد/);
w2 = core.paySupplier(w2, { supplierId:'s1', amount:250 }); // 50 to purchase + 200 opening
assert.strictEqual(core.purchaseDue(w2.purchases[0]), 0);
assert.strictEqual(w2.suppliers[0].balance, 0);
assert.strictEqual(w2.suppliers[0].openingBalance, 0);
assert.strictEqual(core.balancesReport(w2).allMatch, true);

// Manual expense + cash flow by category/period.
w2 = core.addCashEntry(w2, { direction:'out', category:'إيجار', amount:500, method:'نقدي',
  date:new Date().toISOString(), note:'إيجار المحل' });
const cash = core.cashSummary(w2.payments);
assert.strictEqual(cash.byCategory['إيجار'].out, 500);
assert.strictEqual(cash.inflow, 120); // 100 initial + 20 collection
assert.strictEqual(cash.net, cash.inflow - cash.outflow);
assert.strictEqual(core.cashSummary(w2.payments, new Date().toISOString().slice(0,10), new Date().toISOString().slice(0,10)).count >= 3, true);
assert.throws(() => core.addCashEntry(w2, { direction:'out', category:'إيجار', amount:0 }), /أكبر من صفر/);

// Export carries schema 3, returns/payments, and no key material.
const w2export = core.exportState(w2);
assert.strictEqual(w2export.schemaVersion, 4);
assert.strictEqual(w2export.returns.length, 2);
assert.ok(w2export.payments.length >= 6);
assert.ok(!JSON.stringify(w2export).includes('sk-or'));
// Cancel with returns is refused; re-migrating exported data loses nothing.
assert.throws(() => core.cancelInvoice(w2, 'inv1'), /مرتجعات/);
const w2again = core.migrateState(JSON.parse(JSON.stringify(w2export)));
assert.strictEqual(w2again.returns.length, 2);
assert.strictEqual(core.balancesReport(w2again).allMatch, true);
console.log('shop-core week2 returns/cash: passed');

// --- Week 3: settings, currency, sequence label, backups, demo/real ---
let w3 = core.migrateState({ suppliers:[], customers:[], purchases:[], invoices:[], products:[],
  settings:{ shopName:'محل النور', currency:'SAR', taxRate:15, defaultDiscount:10, invoicePrefix:'فاتورة-', apiKey:'sk-or-secret' } });
assert.strictEqual(w3.schemaVersion, 4);
assert.strictEqual(w3.settings.currency, 'SAR');
assert.strictEqual(core.currencySymbol(w3.settings), 'ر.س');
assert.strictEqual(core.invoiceLabel(w3.settings, 1001), 'فاتورة-1001');
assert.strictEqual(w3.dataMode, 'real');
assert.ok(!JSON.stringify(core.exportState(w3)).includes('sk-or'), 'settings must not carry keys');
assert.strictEqual(core.normalizeSettings({ currency:'XXX', taxRate:999 }).currency, 'EGP');
assert.strictEqual(core.normalizeSettings({ taxRate:999 }).taxRate, 100);
assert.strictEqual(core.normalizeSettings({ logoImage:'https://evil.example/x.png' }).logoImage, '');
assert.ok(core.normalizeSettings({ logoImage:'data:image/png;base64,AAAA' }).logoImage.startsWith('data:image/'));
// Schema 3 data migrates to 4 keeping rows and gaining defaults.
const w3old = core.migrateState(JSON.parse(JSON.stringify(core.exportState(w2))));
assert.strictEqual(w3old.schemaVersion, 4);
assert.strictEqual(w3old.returns.length, 2);
assert.strictEqual(w3old.settings.shopName, 'إدارة المحل والموردين');
// Backup snapshot: counts, size, checksum restore, tamper rejection, pruning.
const snap = core.createBackupSnapshot(w2, '2026-12-19T21:00:00Z');
assert.strictEqual(snap.counts.returns, 2);
assert.ok(snap.sizeBytes > 100 && snap.checksum);
assert.strictEqual(core.restoreBackup(snap).invoices.length, 1);
const tampered = JSON.parse(JSON.stringify(snap)); tampered.data.invoices = [];
assert.throws(() => core.restoreBackup(tampered), /بصمة/);
assert.ok(!JSON.stringify(snap).includes('sk-or'));
const many = Array.from({length:8},(_,i)=>({ id:'b'+i, createdAt:`2026-12-${10+i}T00:00:00Z`, data:{} }));
assert.strictEqual(core.pruneBackups(many, 5).length, 5);
assert.strictEqual(core.pruneBackups(many, 5)[0].id, 'b7');
assert.strictEqual(core.shouldAutoBackup('', '2026-12-19T21:01:00Z'), true);
assert.strictEqual(core.shouldAutoBackup('2026-12-19T21:00:30Z', '2026-12-19T21:01:00Z'), false);
assert.strictEqual(core.exportReminderDue('', '2026-12-19T21:00:00Z'), true);
assert.strictEqual(core.exportReminderDue('2026-12-19T00:00:00Z', '2026-12-19T21:00:00Z'), false);
assert.strictEqual(core.exportReminderDue('2026-12-01T00:00:00Z', '2026-12-19T21:00:00Z'), true);
// Import integrity + clean real start keeps settings, drops demo rows.
const imp = core.parseImport(JSON.stringify(core.exportState(w2)));
assert.strictEqual(imp.counts.invoices, 1);
assert.ok(imp.checksum);
assert.throws(() => core.parseImport('{not json'), /JSON/);
assert.throws(() => core.parseImport('{"products":[{"id":"x","name":"","stock":-1}]}'));
const clean = core.cleanStartState(w3);
assert.strictEqual(clean.dataMode, 'real');
assert.strictEqual(clean.products.length, 0);
assert.strictEqual(clean.settings.shopName, 'محل النور');
assert.strictEqual(clean.seq, 1001);
console.log('shop-core week3 settings/backups: passed');
