(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ShopCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const num = (v) => Math.max(0, Number(v) || 0);
  function invoiceTotals(items, discount = 0, taxRate = 0) {
    const subtotal = items.reduce((s, i) => s + num(i.qty) * num(i.price), 0);
    const cost = items.reduce((s, i) => s + num(i.qty) * num(i.cost), 0);
    const disc = Math.min(subtotal, num(discount));
    const tax = (subtotal - disc) * num(taxRate) / 100;
    return { subtotal, discount: disc, tax, total: subtotal - disc + tax, profit: subtotal - disc - cost };
  }
  function lowStock(products) {
    return products.filter(p => num(p.stock) <= num(p.minStock));
  }
  function stockValue(products) {
    return products.reduce((s, p) => s + num(p.stock) * num(p.cost), 0);
  }
  function canSell(products, items) {
    const wanted = {};
    items.forEach(i => { wanted[i.productId] = (wanted[i.productId] || 0) + num(i.qty); });
    return Object.entries(wanted).every(([id, qty]) => {
      const p = products.find(x => x.id === id);
      return p && qty > 0 && qty <= num(p.stock);
    });
  }
  function applySale(products, items) {
    if (!canSell(products, items)) throw new Error('المخزون لا يكفي لإتمام الفاتورة');
    const next = products.map(p => ({ ...p }));
    items.forEach(i => { next.find(p => p.id === i.productId).stock -= num(i.qty); });
    return next;
  }
  function salesSummary(invoices) {
    return invoices.reduce((a, inv) => ({
      count: a.count + 1, revenue: a.revenue + num(inv.total),
      profit: a.profit + num(inv.profit), paid: a.paid + num(inv.paid),
      due: a.due + Math.max(0, num(inv.total) - num(inv.paid))
    }), { count: 0, revenue: 0, profit: 0, paid: 0, due: 0 });
  }
  return { invoiceTotals, lowStock, stockValue, canSell, applySale, salesSummary };
});
