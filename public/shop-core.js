(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ShopCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const num = (v) => Math.max(0, Number(v) || 0);
  const SCHEMA_VERSION = 4;
  const CASH_CATEGORIES = ['تحصيل عميل','دفع مورد','مرتجع مبيعات','إيجار','مرتبات','كهرباء ومياه','نقل وشحن','صيانة','تسويق','مصروف آخر','إيراد آخر'];
  const PAYMENT_METHODS = ['نقدي','تحويل بنكي','محفظة إلكترونية','بطاقة','أخرى'];
  const round2 = (v) => Math.round((Number(v)||0) * 100) / 100;
  const CURRENCIES = { EGP:'ج.م', SAR:'ر.س', AED:'د.إ', KWD:'د.ك', QAR:'ر.ق', USD:'$', EUR:'€' };
  const DEFAULT_SETTINGS = { shopName:'إدارة المحل والموردين', logoText:'م', logoImage:'',
    address:'', phone:'', currency:'EGP', taxRate:0, defaultDiscount:0,
    invoicePrefix:'INV-', onboarded:false };
  function normalizeSettings(raw) {
    const d = { ...DEFAULT_SETTINGS, ...(raw && typeof raw === 'object' ? raw : {}) };
    delete d.apiKey; delete d.openRouterKey;
    return { shopName: String(d.shopName||'').trim().slice(0,80) || DEFAULT_SETTINGS.shopName,
      logoText: String(d.logoText||'م').trim().slice(0,3) || 'م',
      logoImage: (typeof d.logoImage === 'string' && d.logoImage.startsWith('data:image/') && d.logoImage.length <= 200000) ? d.logoImage : '',
      address: String(d.address||'').trim().slice(0,160), phone: String(d.phone||'').trim().slice(0,40),
      currency: CURRENCIES[d.currency] ? d.currency : 'EGP',
      taxRate: Math.min(100, num(d.taxRate)), defaultDiscount: num(d.defaultDiscount),
      invoicePrefix: String(d.invoicePrefix||'INV-').trim().slice(0,12) || 'INV-',
      onboarded: !!d.onboarded };
  }
  function currencySymbol(settings) { return CURRENCIES[normalizeSettings(settings).currency]; }
  function invoiceLabel(settings, number) { return normalizeSettings(settings).invoicePrefix + number; }
  function checksum(text) { let h=5381; const t=String(text); for(let i=0;i<t.length;i++) h=((h<<5)+h+t.charCodeAt(i))>>>0; return h.toString(16); }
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
    for (const key of ['suppliers','products','invoices','customers','purchases','movements','returns','payments'])
      if (!Array.isArray(state[key])) errors.push(`قائمة ${key} مفقودة أو غير صالحة`);
    if (errors.length) return errors;
    if (state.settings != null && (typeof state.settings !== 'object' || Array.isArray(state.settings))) errors.push('إعدادات المحل غير صالحة');
    if (state.dataMode != null && !['demo','real'].includes(state.dataMode)) errors.push('وضع البيانات غير معروف');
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
    const retIds = new Set();
    for (const r of state.returns) {
      if (!r.id || retIds.has(r.id)) errors.push('معرف مرتجع مكرر أو مفقود');
      retIds.add(r.id);
      if (!r.invoiceId) errors.push('مرتجع بلا فاتورة أصلية');
      if (!Array.isArray(r.items) || !r.items.length) errors.push('بنود مرتجع غير صالحة');
      if (!Number.isFinite(Number(r.total)) || Number(r.total) < 0) errors.push('قيمة مرتجع غير صالحة');
    }
    const payIds = new Set();
    for (const p of state.payments) {
      if (!p.id || payIds.has(p.id)) errors.push('معرف حركة مالية مكرر أو مفقود');
      payIds.add(p.id);
      if (!['in','out'].includes(p.direction)) errors.push('اتجاه حركة مالية غير معروف');
      if (!Number.isFinite(Number(p.amount)) || Number(p.amount) <= 0) errors.push('مبلغ حركة مالية غير صالح');
    }
    return [...new Set(errors)];
  }
  function createCashEntry(d) {
    if (!d || !['in','out'].includes(d.direction)) throw new Error('اتجاه الحركة المالية غير معروف');
    const amount = round2(d.amount);
    if (!(amount > 0)) throw new Error('مبلغ الحركة المالية يجب أن يكون أكبر من صفر');
    return { id: d.id || makeId('cash'), date: d.date || new Date().toISOString(),
      direction: d.direction, category: String(d.category||'مصروف آخر').trim() || 'مصروف آخر',
      amount, method: PAYMENT_METHODS.includes(d.method) ? d.method : 'نقدي',
      partyType: d.partyType || '', partyId: d.partyId || '', partyName: d.partyName || '',
      refType: d.refType || '', refId: d.refId || '', note: String(d.note||'').trim() };
  }
  function returnsOf(state, invoiceId) {
    return ((state && state.returns) || []).filter(r => r.invoiceId === invoiceId && r.status !== 'cancelled');
  }
  function invoiceReturnsTotal(state, invoiceId) {
    return round2(returnsOf(state, invoiceId).reduce((s,r) => s + num(r.total), 0));
  }
  function invoiceRefundsTotal(state, invoiceId) {
    return round2(returnsOf(state, invoiceId).reduce((s,r) => s + num(r.refund), 0));
  }
  // Net figures after returns: effective total, retained paid, due, profit.
  function invoiceNet(state, invoice) {
    const returned = invoiceReturnsTotal(state, invoice.id);
    const refunded = invoiceRefundsTotal(state, invoice.id);
    const profitCut = round2(returnsOf(state, invoice.id).reduce((s,r) => s + (Number(r.profitReduction)||0), 0));
    const effectiveTotal = round2(Math.max(0, num(invoice.total) - returned));
    const paidNet = round2(Math.max(0, num(invoice.paid) - refunded));
    return { returned, refunded, effectiveTotal, paidNet,
      due: round2(Math.max(0, effectiveTotal - paidNet)),
      profit: round2((Number(invoice.profit)||0) - profitCut) };
  }
  function purchaseDue(purchase) {
    return purchase.status === 'cancelled' ? 0 : round2(Math.max(0, num(purchase.total) - num(purchase.paid)));
  }
  // Upgrade old saved/imported data without losing it: fill missing lists and
  // synthesize opening movements from current balances so stock is rebuildable.
  function migrateState(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('ملف البيانات غير صالح');
    const state = { ...raw };
    for (const key of ['suppliers','products','invoices','customers','purchases','movements','returns','payments'])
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
    state.returns = state.returns.map(r => ({ status:'issued', ...r, id: r.id || makeId('ret') }));
    // Week 2 migration: synthesize cash-ledger entries for amounts already
    // paid on old invoices/purchases so cash flow matches balances.
    if (!state.payments.length) {
      const seeded = [];
      for (const inv of state.invoices) if (num(inv.paid) > 0) seeded.push(createCashEntry({
        date: inv.date, direction:'in', category:'تحصيل عميل', amount: inv.paid,
        partyType:'customer', partyName: inv.customer || '', refType:'invoice', refId: inv.id,
        note:'مدفوع عند إصدار الفاتورة (ترحيل)' }));
      for (const pu of state.purchases) if (num(pu.paid) > 0) seeded.push(createCashEntry({
        date: pu.date, direction:'out', category:'دفع مورد', amount: pu.paid,
        partyType:'supplier', partyId: pu.supplierId || '', refType:'purchase', refId: pu.id,
        note:'مدفوع عند الشراء (ترحيل)' }));
      state.payments = seeded.sort((a,b) => String(b.date).localeCompare(String(a.date)));
    }
    // Supplier balance invariant: balance = openingBalance + active purchase dues.
    state.suppliers = state.suppliers.map(s => {
      const dues = state.purchases.filter(p => p.supplierId === s.id)
        .reduce((sum,p) => sum + purchaseDue(p), 0);
      const balance = Number(s.balance) || 0;
      return { ...s, balance,
        openingBalance: s.openingBalance != null ? Number(s.openingBalance) || 0 : round2(balance - dues) };
    });
    const maxNumber = state.invoices.reduce((m,i)=>Math.max(m, Number(i.number)||0), 1000);
    state.seq = Math.max(Number(state.seq)||0, maxNumber + 1);
    const maxReturn = state.returns.reduce((m,r)=>Math.max(m, Number(r.number)||0), 5000);
    state.returnSeq = Math.max(Number(state.returnSeq)||0, maxReturn + 1);
    state.settings = normalizeSettings(state.settings);
    state.dataMode = ['demo','real'].includes(state.dataMode) ? state.dataMode : 'real';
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
    if (returnsOf(state, invoiceId).length) throw new Error('للفاتورة مرتجعات مسجلة؛ أكمل المرتجع بدل إلغائها');
    const drafts = (invoice.items||[]).filter(i => state.products.some(p=>p.id===i.productId))
      .map(i => ({ productId:i.productId, productName:i.name, type:'sale_cancel',
        delta:num(i.qty), reason, refType:'invoice', refId:invoice.id }));
    const applied = drafts.length ? recordMovements(state.products, state.movements, drafts)
      : { products: state.products, movements: state.movements };
    const payments = num(invoice.paid) > 0
      ? [createCashEntry({ direction:'out', category:'مرتجع مبيعات', amount: invoice.paid,
          partyType:'customer', partyName: invoice.customer || '', refType:'invoice', refId: invoice.id,
          note:'رد المدفوع عند إلغاء الفاتورة' }), ...(state.payments||[])]
      : (state.payments||[]);
    return { ...state, products: applied.products, movements: applied.movements, payments,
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
    const payments = num(purchase.paid) > 0
      ? [createCashEntry({ direction:'in', category:'إيراد آخر', amount: purchase.paid,
          partyType:'supplier', partyId: purchase.supplierId || '', refType:'purchase', refId: purchase.id,
          note:'استرداد المدفوع عند إلغاء الشراء' }), ...(state.payments||[])]
      : (state.payments||[]);
    return { ...state, products: applied.products, movements: applied.movements, payments,
      purchases: state.purchases.map(p => p.id===purchaseId
        ? { ...p, status:'cancelled', cancelledAt:new Date().toISOString(), cancelReason:reason } : p) };
  }

  // --- Week 2: returns, collections, supplier payments, cash ledger ---
  function returnableQty(state, invoice, productId) {
    const sold = (invoice.items||[]).filter(i => i.productId === productId)
      .reduce((s,i) => s + num(i.qty), 0);
    const back = returnsOf(state, invoice.id)
      .flatMap(r => r.items||[]).filter(i => i.productId === productId)
      .reduce((s,i) => s + num(i.qty), 0);
    return Math.max(0, sold - back);
  }
  function createReturn(state, { invoiceId, items, reason='', method='نقدي', date } = {}) {
    const invoice = (state.invoices||[]).find(i => i.id === invoiceId);
    if (!invoice) throw new Error('الفاتورة الأصلية غير موجودة');
    if (invoice.status === 'cancelled') throw new Error('لا مرتجع على فاتورة ملغاة');
    const wanted = {};
    for (const it of (items||[])) if (num(it.qty) > 0)
      wanted[it.productId] = (wanted[it.productId]||0) + num(it.qty);
    const lines = Object.entries(wanted).map(([productId, qty]) => {
      const sold = (invoice.items||[]).find(i => i.productId === productId);
      if (!sold) throw new Error('منتج المرتجع غير موجود في الفاتورة الأصلية');
      if (qty > returnableQty(state, invoice, productId))
        throw new Error(`كمية مرتجع ${sold.name||''} تتجاوز المباع ناقص المرتجع سابقًا`);
      return { productId, name: sold.name, qty, price: num(sold.price), cost: num(sold.cost) };
    });
    if (!lines.length) throw new Error('اختر بندًا وكمية للمرتجع');
    const gross = lines.reduce((s,l) => s + l.qty * l.price, 0);
    const subtotal = num(invoice.subtotal) || (invoice.items||[]).reduce((s,i)=>s+num(i.qty)*num(i.price),0);
    const factor = subtotal > 0 ? num(invoice.total) / subtotal : 1; // discount+tax share
    const total = round2(gross * factor);
    const discountShare = subtotal > 0 ? num(invoice.discount) * gross / subtotal : 0;
    const profitReduction = round2(gross - discountShare - lines.reduce((s,l)=>s+l.qty*l.cost,0));
    const ret = { id: makeId('ret'), number: state.returnSeq || 5001, date: date || new Date().toISOString(),
      invoiceId, invoiceNumber: invoice.number, customer: invoice.customer || '',
      items: lines, total, profitReduction, reason: String(reason||'').trim(), status:'issued', refund: 0 };
    const applied = recordMovements(state.products, state.movements,
      lines.filter(l => state.products.some(p=>p.id===l.productId)).map(l => ({
        productId:l.productId, productName:l.name, type:'return', delta:l.qty,
        reason: ret.reason || `مرتجع فاتورة ${invoice.number}`, refType:'return', refId:ret.id })));
    // Cash refund only for the part already paid beyond the new effective total.
    const after = { ...state, returns: [ret, ...(state.returns||[])] };
    const net = invoiceNet(after, invoice);
    ret.refund = round2(Math.max(0, num(invoice.paid) - invoiceRefundsTotal(state, invoiceId) - net.effectiveTotal));
    const payments = ret.refund > 0
      ? [createCashEntry({ date: ret.date, direction:'out', category:'مرتجع مبيعات', amount: ret.refund,
          method, partyType:'customer', partyName: invoice.customer || '', refType:'return', refId: ret.id,
          note:`رد نقدي لمرتجع فاتورة ${invoice.number}` }), ...(state.payments||[])]
      : (state.payments||[]);
    return { ...state, products: applied.products, movements: applied.movements,
      returns: [ret, ...(state.returns||[])], payments,
      returnSeq: (state.returnSeq || 5001) + 1 };
  }
  function collectPayment(state, { invoiceId, amount, method='نقدي', date, note='' } = {}) {
    const invoice = (state.invoices||[]).find(i => i.id === invoiceId);
    if (!invoice) throw new Error('الفاتورة غير موجودة');
    if (invoice.status === 'cancelled') throw new Error('لا تحصيل على فاتورة ملغاة');
    const amt = round2(amount);
    if (!(amt > 0)) throw new Error('مبلغ التحصيل يجب أن يكون أكبر من صفر');
    const due = invoiceNet(state, invoice).due;
    if (amt > due + 0.001) throw new Error(`التحصيل يتجاوز المتبقي على الفاتورة (${due})`);
    const entry = createCashEntry({ date, direction:'in', category:'تحصيل عميل', amount: amt, method,
      partyType:'customer', partyName: invoice.customer || '', refType:'invoice', refId: invoice.id,
      note: note || `تحصيل على فاتورة ${invoice.number}` });
    return { ...state, payments: [entry, ...(state.payments||[])],
      invoices: state.invoices.map(i => i.id===invoiceId ? { ...i, paid: round2(num(i.paid)+amt) } : i) };
  }
  function paySupplier(state, { purchaseId='', supplierId='', amount, method='نقدي', date, note='' } = {}) {
    const amt = round2(amount);
    if (!(amt > 0)) throw new Error('مبلغ الدفع يجب أن يكون أكبر من صفر');
    let purchases = (state.purchases||[]).map(p => ({ ...p }));
    let suppliers = (state.suppliers||[]).map(s => ({ ...s }));
    let supplier;
    if (purchaseId) {
      const purchase = purchases.find(p => p.id === purchaseId);
      if (!purchase) throw new Error('فاتورة الشراء غير موجودة');
      if (purchase.status === 'cancelled') throw new Error('لا دفع على فاتورة شراء ملغاة');
      if (amt > purchaseDue(purchase) + 0.001)
        throw new Error(`الدفع يتجاوز المتبقي للمورد على هذه الفاتورة (${purchaseDue(purchase)})`);
      purchase.paid = round2(num(purchase.paid) + amt);
      supplier = suppliers.find(s => s.id === purchase.supplierId);
    } else {
      supplier = suppliers.find(s => s.id === supplierId);
      if (!supplier) throw new Error('اختر موردًا أو فاتورة شراء');
      if (amt > num(supplier.balance) + 0.001)
        throw new Error(`الدفع يتجاوز رصيد المورد المستحق (${num(supplier.balance)})`);
      // Allocate to oldest open purchases first, remainder against opening balance.
      let left = amt;
      for (const p of [...purchases].filter(p=>p.supplierId===supplierId && purchaseDue(p)>0)
             .sort((a,b)=>String(a.date).localeCompare(String(b.date)))) {
        const take = Math.min(left, purchaseDue(p));
        p.paid = round2(num(p.paid) + take); left = round2(left - take);
        if (left <= 0) break;
      }
      if (left > 0) supplier.openingBalance = round2((Number(supplier.openingBalance)||0) - left);
    }
    if (supplier) supplier.balance = round2(Math.max(0, num(supplier.balance) - amt));
    const entry = createCashEntry({ date, direction:'out', category:'دفع مورد', amount: amt, method,
      partyType:'supplier', partyId: supplier ? supplier.id : supplierId,
      partyName: supplier ? supplier.name : '', refType: purchaseId ? 'purchase' : 'supplier',
      refId: purchaseId || supplierId, note: note || 'دفعة لمورد' });
    return { ...state, purchases, suppliers, payments: [entry, ...(state.payments||[])] };
  }
  function addCashEntry(state, d = {}) {
    const entry = createCashEntry(d);
    return { ...state, payments: [entry, ...(state.payments||[])] };
  }
  function cashSummary(payments, from='', to='') {
    const rows = (payments||[]).filter(p => { const d = String(p.date||'').slice(0,10);
      return (!from || d >= from) && (!to || d <= to); });
    const byCategory = {};
    let inflow = 0, outflow = 0;
    for (const p of rows) {
      if (p.direction === 'in') inflow += num(p.amount); else outflow += num(p.amount);
      const row = byCategory[p.category] || (byCategory[p.category] = { in:0, out:0 });
      row[p.direction] = round2(row[p.direction] + num(p.amount));
    }
    return { count: rows.length, inflow: round2(inflow), outflow: round2(outflow),
      net: round2(inflow - outflow), byCategory };
  }
  // Balances must reconcile with the ledgers: customer due from net invoices,
  // supplier balance = opening + open purchase dues.
  function balancesReport(state) {
    const customerDue = round2(activeInvoices(state.invoices)
      .reduce((s,i) => s + invoiceNet(state, i).due, 0));
    const suppliers = (state.suppliers||[]).map(s => {
      const purchaseDues = round2((state.purchases||[]).filter(p=>p.supplierId===s.id)
        .reduce((sum,p)=>sum+purchaseDue(p),0));
      const expected = round2((Number(s.openingBalance)||0) + purchaseDues);
      return { id:s.id, name:s.name, balance: round2(num(s.balance)),
        openingBalance: round2(Number(s.openingBalance)||0), purchaseDues,
        expected, matches: Math.abs(expected - num(s.balance)) < 0.01 };
    });
    return { customerDue,
      supplierDue: round2(suppliers.reduce((s,x)=>s+x.balance,0)),
      suppliers, allMatch: suppliers.every(s=>s.matches) };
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
  function salesSummary(invoices, state) {
    return activeInvoices(invoices).reduce((a, inv) => {
      const net = state ? invoiceNet(state, inv)
        : { effectiveTotal:num(inv.total), profit:Number(inv.profit)||0,
            paidNet:num(inv.paid), due:Math.max(0,num(inv.total)-num(inv.paid)), returned:0 };
      return { count: a.count + 1, revenue: round2(a.revenue + net.effectiveTotal),
        profit: round2(a.profit + net.profit), paid: round2(a.paid + net.paidNet),
        due: round2(a.due + net.due), returned: round2((a.returned||0) + net.returned) };
    }, { count: 0, revenue: 0, profit: 0, paid: 0, due: 0, returned: 0 });
  }
  // Aggregate-only summary for the AI assistant: no phone numbers, no
  // customer names, no raw invoice rows leave the browser.
  function aiSummary(state) {
    const products = state.products || [], suppliers = state.suppliers || [], invoices = state.invoices || [];
    const sum = salesSummary(invoices, state);
    const sold = {};
    activeInvoices(invoices).forEach(inv => (inv.items || []).forEach(it => {
      const row = sold[it.name] || (sold[it.name] = { name: it.name, qty: 0, revenue: 0 });
      row.qty += num(it.qty); row.revenue += num(it.qty) * num(it.price);
    }));
    const supplierOf = (id) => (suppliers.find(s => s.id === id) || {}).name || null;
    return {
      currency: normalizeSettings(state.settings).currency,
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
  // --- Week 3: settings, backups, import integrity, demo/real separation ---
  function cleanStartState(previous) {
    const prev = previous ? migrateState(JSON.parse(JSON.stringify(previous))) : null;
    return migrateState({ suppliers:[], products:[], invoices:[], customers:[], purchases:[],
      movements:[], returns:[], payments:[], seq:1001, returnSeq:5001, dataMode:'real',
      settings:{ ...(prev ? prev.settings : {}), onboarded:true } });
  }
  function createBackupSnapshot(state, now) {
    const data = exportState(state);
    const text = JSON.stringify(data);
    return { id: makeId('bak'), createdAt: now || new Date().toISOString(),
      schemaVersion: SCHEMA_VERSION, dataMode: data.dataMode, sizeBytes: text.length,
      checksum: checksum(text), counts: { products:data.products.length, invoices:data.invoices.length,
        movements:data.movements.length, returns:data.returns.length, payments:data.payments.length },
      data };
  }
  function pruneBackups(backups, max=5) {
    return [...(backups||[])].filter(b=>b && b.id && b.data)
      .sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, Math.max(1,max));
  }
  function restoreBackup(snapshot) {
    if (!snapshot || !snapshot.data) throw new Error('لقطة النسخ الاحتياطي غير صالحة');
    if (snapshot.checksum && checksum(JSON.stringify(snapshot.data)) !== snapshot.checksum)
      throw new Error('بصمة النسخة الاحتياطية لا تطابق محتواها — لن تُستعاد');
    return migrateState(JSON.parse(JSON.stringify(snapshot.data)));
  }
  function shouldAutoBackup(lastAt, now, intervalMs=60000) {
    if (!lastAt) return true;
    return (new Date(now||Date.now()).getTime() - new Date(lastAt).getTime()) >= intervalMs;
  }
  function exportReminderDue(lastExportAt, now, days=7) {
    if (!lastExportAt) return true;
    return (new Date(now||Date.now()).getTime() - new Date(lastExportAt).getTime()) >= days*86400000;
  }
  function parseImport(text) {
    let parsed;
    try { parsed = JSON.parse(String(text||'')); } catch (_) { throw new Error('الملف ليس JSON صالحًا'); }
    const state = migrateState(parsed);
    return { state, counts:{ products:state.products.length, invoices:state.invoices.length,
      suppliers:state.suppliers.length, customers:state.customers.length,
      movements:state.movements.length, returns:state.returns.length, payments:state.payments.length },
      checksum: checksum(JSON.stringify(parsed)) };
  }
  return { invoiceTotals, lowStock, stockValue, canSell, applySale, salesSummary, aiSummary, buildOpenRouterRequest, applyPurchase, AI_TASKS, SCHEMA_VERSION, MOVEMENT_TYPES, CASH_CATEGORIES, PAYMENT_METHODS, makeId, createMovement, recordMovements, rebuildStock, adjustStock, validateState, migrateState, exportState, activeInvoices, cancelInvoice, cancelPurchase, createCashEntry, returnsOf, returnableQty, invoiceNet, purchaseDue, createReturn, collectPayment, paySupplier, addCashEntry, cashSummary, balancesReport, CURRENCIES, DEFAULT_SETTINGS, normalizeSettings, currencySymbol, invoiceLabel, checksum, cleanStartState, createBackupSnapshot, pruneBackups, restoreBackup, shouldAutoBackup, exportReminderDue, parseImport };
});
