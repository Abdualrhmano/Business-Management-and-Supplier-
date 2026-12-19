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
  // Aggregate-only summary for the AI assistant: no phone numbers, no
  // customer names, no raw invoice rows leave the browser.
  function aiSummary(state) {
    const products = state.products || [], suppliers = state.suppliers || [], invoices = state.invoices || [];
    const sum = salesSummary(invoices);
    const sold = {};
    invoices.forEach(inv => (inv.items || []).forEach(it => {
      const row = sold[it.name] || (sold[it.name] = { name: it.name, qty: 0, revenue: 0 });
      row.qty += num(it.qty); row.revenue += num(it.qty) * num(it.price);
    }));
    const supplierOf = (id) => (suppliers.find(s => s.id === id) || {}).name || null;
    return {
      currency: 'EGP',
      totals: { invoices: sum.count, revenue: sum.revenue, profit: sum.profit,
        customerDue: sum.due, stockValueAtCost: stockValue(products),
        supplierDue: suppliers.reduce((s, x) => s + num(x.balance), 0),
        products: products.length, suppliers: suppliers.length },
      lowStock: lowStock(products).slice(0, 30).map(p => ({
        name: p.name, stock: num(p.stock), minStock: num(p.minStock), supplier: supplierOf(p.supplierId) })),
      topSelling: Object.values(sold).sort((a, b) => b.qty - a.qty).slice(0, 10),
      thinMargins: products.filter(p => num(p.price) > 0 && (num(p.price) - num(p.cost)) / num(p.price) < 0.15)
        .slice(0, 20).map(p => ({ name: p.name, cost: num(p.cost), price: num(p.price), stock: num(p.stock) })),
      purchases: (state.purchases || []).length
    };
  }
  const AI_TASKS = {
    analyze: 'حلّل مبيعات ومخزون المحل من الملخص التالي، واذكر أهم 5 ملاحظات و3 إجراءات عملية مرتبة بالأولوية.',
    reorder: 'اقترح خطة إعادة طلب من الموردين بناءً على نقص المخزون والأكثر مبيعًا: المنتج، الكمية المقترحة، والمورد، مع سبب مختصر لكل بند.',
    pricing: 'اقترح تعديلات تسعير للمنتجات ضعيفة الهامش أو بطيئة الحركة، مع السعر المقترح ومبرره، دون افتراض أسعار سوق خارجية.',
    message: 'صِغ رسالة عربية مهذبة وقصيرة جاهزة للإرسال (واتساب) بناءً على طلب المستخدم التالي وملخص المحل.'
  };
  function buildOpenRouterRequest({ model, task, question, summary }) {
    const instruction = AI_TASKS[task] || 'أجب عن سؤال صاحب المحل مستعينًا بملخص بيانات محله عند الحاجة.';
    const user = [instruction, question ? `طلب المستخدم: ${question}` : '',
      `ملخص بيانات المحل (مجمع فقط): ${JSON.stringify(summary)}`].filter(Boolean).join('\n\n');
    return {
      url: 'https://openrouter.ai/api/v1/chat/completions',
      body: {
        model: String(model || '').trim() || 'meta-llama/llama-3.3-70b-instruct:free',
        messages: [
          { role: 'system', content: 'أنت مساعد إدارة محل صغير. أجب بالعربية الواضحة وباختصار عملي، ولا تخترع أرقامًا غير موجودة في الملخص، ونبّه إذا كانت البيانات غير كافية.' },
          { role: 'user', content: user }
        ]
      }
    };
  }
  function applyPurchase(products, purchase) {
    return products.map(p => p.id === purchase.productId
      ? { ...p, stock: num(p.stock) + num(purchase.qty), cost: num(purchase.unitCost) || p.cost } : { ...p });
  }
  return { invoiceTotals, lowStock, stockValue, canSell, applySale, salesSummary, aiSummary, buildOpenRouterRequest, applyPurchase, AI_TASKS };
});
