(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ShopCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const num = (v) => Math.max(0, Number(v) || 0);
  const SCHEMA_VERSION = 2;
  const MOVEMENT_TYPES = { opening:'رصيد افتتاحي', purchase:'شراء', sale:'بيع',
    sale_cancel:'إلغاء فاتورة بيع', purchase_cancel:'إلغاء فاتورة شراء',
    adjustment:'تسوية جرد', return:'مرتجع' };
  let idCounter = 0;
  function makeId(prefix='id') {
    idCounter += 1;
    return `${prefix}_${Date.now().toString(36)}_${idCounter.toString(36)}_${Math.random().toString(36).slice(2,8)}`;
  }
  function createMovement(d) {
    if (!d || !d.productId) throw new Error('حركة مخزون بلا منتج');
    if (!MOVEMENT_TYPES[d.type]) throw new Error('نوع حركة مخزون غير معروف');
    const delta = Number(d.delta);
    if (!Number.isFinite(delta) || delta === 0) throw new Error('كمية حركة المخزون يجب ألا تكون صفرًا');
    if (d.type === 'adjustment' && !String(d.reason||'').trim()) throw new Error('تسوية الجرد تحتاج سببًا مكتوبًا');
    return { id: d.id || makeId('mov'), date: d.date || new Date().toISOString(),
      productId: d.productId, productName: d.productName || '', type: d.type, delta,
      reason: String(d.reason||'').trim(), refType: d.refType || '', refId: d.refId || '',
      balanceAfter: d.balanceAfter };
  }
  // Apply movement drafts atomically: validate every resulting balance first,
  // so stock can never go negative and no partial movement set is recorded.
  function recordMovements(products, movements, drafts) {
    const next = products.map(p => ({ ...p }));
    const made = [];
    for (const draft of drafts) {
      const product = next.find(p => p.id === draft.productId);
      if (!product) throw new Error('منتج الحركة غير موجود');
      const balanceAfter = num(product.stock) + Number(draft.delta);
      if (!Number.isFinite(balanceAfter) || balanceAfter < 0) throw new Error('المخزون لا يكفي — لا يمكن أن يصبح سالبًا');
      const movement = createMovement({ ...draft, productName: draft.productName || product.name, balanceAfter });
      product.stock = balanceAfter;
      made.push(movement);
    }
    return { products: next, movements: [...made, ...(movements||[])] };
  }
  function rebuildStock(movements, productId) {
    return (movements||[]).filter(m => m.productId === productId)
      .reduce((sum,m) => sum + (Number(m.delta)||0), 0);
  }
  function adjustStock(products, movements, productId, newStock, reason) {
    const product = products.find(p => p.id === productId);
    if (!product) throw new Error('المنتج غير موجود');
    const target = Number(newStock);
    if (!Number.isFinite(target) || target < 0) throw new Error('المخزون الجديد لا يمكن أن يكون سالبًا');
    if (!String(reason||'').trim()) throw new Error('تغيير المخزون يدويًا يحتاج سبب تسوية جرد');
    const delta = target - num(product.stock);
    if (delta === 0) return { products, movements };
    return recordMovements(products, movements,
      [{ productId, type:'adjustment', delta, reason }]);
  }
  function validateState(state) {
    const errors = [];
    if (!state || typeof state !== 'object' || Array.isArray(state)) return ['البيانات ليست كائنًا صالحًا'];
    for (const key of ['suppliers','products','invoices','customers','purchases','movements'])
      if (!Array.isArray(state[key])) errors.push(`قائمة ${key} مفقودة أو غير صالحة`);
    if (errors.length) return errors;
    const seen = new Set();
    for (const p of state.products) {
      if (!p.id || seen.has('p'+p.id)) errors.push('معرف منتج مكرر أو مفقود');
      seen.add('p'+p.id);
      if (!String(p.name||'').trim()) errors.push('منتج بلا اسم');
      for (const f of ['cost','price','stock','minStock'])
        if (!Number.isFinite(Number(p[f])) || Number(p[f]) < 0) errors.push(`قيمة ${f} غير صالحة لمنتج ${p.name||''}`);
    }
    const invIds = new Set(), invNumbers = new Set();
    for (const inv of state.invoices) {
      if (!inv.id || invIds.has(inv.id)) errors.push('معرف فاتورة مكرر أو مفقود');
      invIds.add(inv.id);
      if (inv.number != null && invNumbers.has(inv.number)) errors.push('رقم فاتورة مكرر');
      invNumbers.add(inv.number);
      if (!Array.isArray(inv.items)) errors.push('بنود فاتورة غير صالحة');
    }
    const movIds = new Set();
    for (const m of state.movements) {
      if (!m.id || movIds.has(m.id)) errors.push('معرف حركة مخزون مكرر أو مفقود');
      movIds.add(m.id);
      if (!MOVEMENT_TYPES[m.type]) errors.push('نوع حركة مخزون غير معروف');
      if (!Number.isFinite(Number(m.delta)) || Number(m.delta) === 0) errors.push('كمية حركة مخزون غير صالحة');
      if (m.balanceAfter != null && Number(m.balanceAfter) < 0) errors.push('رصيد بعد حركة سالب');
    }
    return [...new Set(errors)];
  }
  // Upgrade old saved/imported data without losing it: fill missing lists and
  // synthesize opening movements from current balances so stock is rebuildable.
  function migrateState(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('ملف البيانات غير صالح');
    const state = { ...raw };
    for (const key of ['suppliers','products','invoices','customers','purchases','movements'])
      if (!Array.isArray(state[key])) state[key] = [];
    state.products = state.products.map(p => ({ ...p, id: p.id || makeId('prod'),
      stock: num(p.stock), cost: num(p.cost), price: num(p.price), minStock: num(p.minStock) }));
    state.invoices = state.invoices.map(inv => ({ status:'issued', ...inv, id: inv.id || makeId('inv') }));
    state.purchases = state.purchases.map(pu => ({ status:'issued', ...pu, id: pu.id || makeId('pur') }));
    if (!state.movements.length) {
      state.movements = state.products.filter(p => p.stock > 0).map(p => createMovement({
        productId:p.id, productName:p.name, type:'opening', delta:p.stock,
        reason:'رصيد افتتاحي عند ترحيل البيانات', balanceAfter:p.stock }));
    }
    const maxNumber = state.invoices.reduce((m,i)=>Math.max(m, Number(i.number)||0), 1000);
    state.seq = Math.max(Number(state.seq)||0, maxNumber + 1);
    state.schemaVersion = SCHEMA_VERSION;
    delete state.apiKey; delete state.openRouterKey;
    const errors = validateState(state);
    if (errors.length) throw new Error(errors.join('؛ '));
    return state;
  }
  function exportState(state) {
    const clean = migrateState(JSON.parse(JSON.stringify(state)));
    return { ...clean, schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString() };
  }
  function activeInvoices(invoices) { return (invoices||[]).filter(i => i.status !== 'cancelled'); }
  // Cancel (never erase) a sale invoice: keep the document, mark it cancelled,
  // and record linked reverse movements returning quantities to stock.
  function cancelInvoice(state, invoiceId, reason='إلغاء فاتورة بيع') {
    const invoice = (state.invoices||[]).find(i => i.id === invoiceId);
    if (!invoice) throw new Error('الفاتورة غير موجودة');
    if (invoice.status === 'cancelled') throw new Error('الفاتورة ملغاة أصلًا');
    const drafts = (invoice.items||[]).filter(i => state.products.some(p=>p.id===i.productId))
      .map(i => ({ productId:i.productId, productName:i.name, type:'sale_cancel',
        delta:num(i.qty), reason, refType:'invoice', refId:invoice.id }));
    const applied = drafts.length ? recordMovements(state.products, state.movements, drafts)
      : { products: state.products, movements: state.movements };
    return { ...state, products: applied.products, movements: applied.movements,
      invoices: state.invoices.map(i => i.id===invoiceId
        ? { ...i, status:'cancelled', cancelledAt:new Date().toISOString(), cancelReason:reason } : i) };
  }
  function cancelPurchase(state, purchaseId, reason='إلغاء فاتورة شراء') {
    const purchase = (state.purchases||[]).find(p => p.id === purchaseId);
    if (!purchase) throw new Error('فاتورة الشراء غير موجودة');
    if (purchase.status === 'cancelled') throw new Error('فاتورة الشراء ملغاة أصلًا');
    let applied = { products: state.products, movements: state.movements };
    if (state.products.some(p=>p.id===purchase.productId))
      applied = recordMovements(state.products, state.movements,
        [{ productId:purchase.productId, productName:purchase.productName, type:'purchase_cancel',
           delta:-num(purchase.qty), reason, refType:'purchase', refId:purchase.id }]);
    return { ...state, products: applied.products, movements: applied.movements,
      purchases: state.purchases.map(p => p.id===purchaseId
        ? { ...p, status:'cancelled', cancelledAt:new Date().toISOString(), cancelReason:reason } : p) };
  }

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
    return activeInvoices(invoices).reduce((a, inv) => ({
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
    activeInvoices(invoices).forEach(inv => (inv.items || []).forEach(it => {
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
  return { invoiceTotals, lowStock, stockValue, canSell, applySale, salesSummary, aiSummary, buildOpenRouterRequest, applyPurchase, AI_TASKS, SCHEMA_VERSION, MOVEMENT_TYPES, makeId, createMovement, recordMovements, rebuildStock, adjustStock, validateState, migrateState, exportState, activeInvoices, cancelInvoice, cancelPurchase };
});
