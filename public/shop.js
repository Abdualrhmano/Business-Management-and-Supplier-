'use strict';
const KEY = 'shop-manager-v1';
const $ = (s) => document.querySelector(s);
const money = (v) => { try { return new Intl.NumberFormat('ar-EG-u-nu-latn', { style:'currency', currency: state.settings.currency }).format((Number(v)||0) === 0 ? 0 : Number(v)); }
  catch (_) { return (Number(v)||0).toLocaleString('ar-EG-u-nu-latn') + ' ' + ShopCore.currencySymbol(state.settings); } };
const invLabel = (n) => ShopCore.invoiceLabel(state.settings, n);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = (prefix='id') => ShopCore.makeId(prefix);
let loadWarning = '';
let state = load();

function demo() {
  const s1 = uid(), s2 = uid();
  const p = (name, sku, category, supplierId, cost, price, stock, minStock) => ({ id: uid(), name, sku, category, supplierId, cost, price, stock, minStock });
  return {
    suppliers: [
      { id: s1, name: 'أحمد سامي', phone: '01000000000', company: 'النور للتوريدات', balance: 2500, notes: 'بيانات تجريبية' },
      { id: s2, name: 'سارة محمود', phone: '01100000000', company: 'البركة للجملة', balance: 0, notes: 'بيانات تجريبية' }
    ],
    products: [
      p('سكر 1 كجم', 'SKU-001', 'مواد غذائية', s1, 32, 40, 48, 10),
      p('أرز 5 كجم', 'SKU-002', 'مواد غذائية', s1, 145, 175, 6, 8),
      p('زيت 1 لتر', 'SKU-003', 'مواد غذائية', s2, 68, 85, 0, 6),
      p('شاي 250 جم', 'SKU-004', 'مشروبات', s2, 55, 72, 30, 8)
    ],
    invoices: [], customers: [], purchases: [], movements: [], returns: [], payments: [], seq: 1001, returnSeq: 5001, dataMode:'demo', settings:{ shopName:'محل تجريبي', logoText:'م', currency:'EGP', taxRate:0, defaultDiscount:0, invoicePrefix:'INV-', onboarded:false }
  };
}
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return ShopCore.migrateState(JSON.parse(raw));
  } catch (e) {
    // Keep the unreadable original for recovery instead of silently losing it.
    try { const raw = localStorage.getItem(KEY); if (raw) localStorage.setItem(KEY + '-backup-unreadable', raw); } catch (_) {}
    loadWarning = 'تعذّرت قراءة البيانات المحفوظة؛ حُفظت نسختها الأصلية للاسترداد وبدأنا ببيانات تجريبية.';
  }
  return ShopCore.migrateState(demo());
}
const BACKUP_KEY = KEY + '-auto-backups', META_KEY = KEY + '-meta';
function readBackups() { try { return ShopCore.pruneBackups(JSON.parse(localStorage.getItem(BACKUP_KEY) || '[]'), 5); } catch (_) { return []; } }
function writeBackups(list) { try { localStorage.setItem(BACKUP_KEY, JSON.stringify(ShopCore.pruneBackups(list, 5))); return true; } catch (_) { return false; } }
function takeBackup(reason='تلقائية') {
  const snap = ShopCore.createBackupSnapshot(state); snap.reason = reason;
  const ok = writeBackups([snap, ...readBackups()]);
  if (ok) { try { const m = JSON.parse(localStorage.getItem(META_KEY)||'{}'); m.lastBackupAt = snap.createdAt; localStorage.setItem(META_KEY, JSON.stringify(m)); } catch(_){} }
  return ok ? snap : null;
}
function meta() { try { return JSON.parse(localStorage.getItem(META_KEY) || '{}'); } catch (_) { return {}; } }
function save() {
  const errors = ShopCore.validateState(state);
  if (errors.length) { toast('لم يُحفظ: ' + errors[0]); render(); return false; }
  try { localStorage.setItem(KEY, JSON.stringify({ ...state, schemaVersion: ShopCore.SCHEMA_VERSION }));
    if (ShopCore.shouldAutoBackup(meta().lastBackupAt, new Date().toISOString(), 60000)) takeBackup('تلقائية بعد حفظ'); }
  catch (e) {
    toast('فشل الحفظ المحلي (قد تكون المساحة ممتلئة). صدّر نسخة JSON الآن حتى لا تضيع بياناتك.');
    render(); return false;
  }
  render(); return true;
}
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2600); }
const supplierName = (id) => (state.suppliers.find(s => s.id === id) || {}).name || '—';

document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.tabs button,.tab').forEach(x => x.classList.remove('active'));
  b.classList.add('active'); $('#tab-' + b.dataset.tab).classList.add('active');
  if (b.dataset.tab === 'invoices' && typeof refreshInvoiceLines === 'function') refreshInvoiceLines();
}));
document.querySelectorAll('[data-reset]').forEach(b => b.addEventListener('click', () => document.getElementById(b.dataset.reset).reset()));

function formData(form) { return Object.fromEntries(new FormData(form).entries()); }
$('#supplierForm').addEventListener('submit', (e) => {
  e.preventDefault(); const d = formData(e.target);
  const item = { id: d.id || uid(), name: d.name.trim(), phone: d.phone.trim(), company: d.company.trim(), balance: Number(d.balance) || 0, notes: d.notes.trim() };
  const i = state.suppliers.findIndex(s => s.id === item.id);
  if (i >= 0) { item.openingBalance = (Number(state.suppliers[i].openingBalance)||0) + (item.balance - (Number(state.suppliers[i].balance)||0)); state.suppliers[i] = item; }
  else { item.openingBalance = item.balance; state.suppliers.push(item); }
  e.target.reset(); save(); toast('تم حفظ المورد');
});
$('#productForm').addEventListener('submit', (e) => {
  e.preventDefault(); const d = formData(e.target);
  const i = state.products.findIndex(p => p.id === d.id);
  const wantedStock = Number(d.stock) || 0;
  if (wantedStock < 0) return toast('المخزون لا يمكن أن يكون سالبًا');
  try {
    if (i >= 0) {
      const old = state.products[i];
      const item = { ...old, name: d.name.trim(), sku: d.sku.trim(), category: d.category.trim(), supplierId: d.supplierId,
        cost: Number(d.cost) || 0, price: Number(d.price) || 0, minStock: Number(d.minStock) || 0 };
      state.products[i] = item;
      if (wantedStock !== old.stock) {
        const applied = ShopCore.adjustStock(state.products, state.movements, item.id, wantedStock, d.stockReason);
        state.products = applied.products; state.movements = applied.movements;
      }
    } else {
      const item = { id: uid('prod'), name: d.name.trim(), sku: d.sku.trim(), category: d.category.trim(), supplierId: d.supplierId,
        cost: Number(d.cost) || 0, price: Number(d.price) || 0, stock: 0, minStock: Number(d.minStock) || 0 };
      state.products.push(item);
      if (wantedStock > 0) {
        const applied = ShopCore.recordMovements(state.products, state.movements,
          [{ productId: item.id, type: 'opening', delta: wantedStock, reason: 'رصيد افتتاحي عند إضافة المنتج' }]);
        state.products = applied.products; state.movements = applied.movements;
      }
    }
  } catch (err) { return toast(err.message); }
  e.target.reset(); save(); toast('تم حفظ المنتج');
});

$('#customerForm').addEventListener('submit', (e) => {
  e.preventDefault(); const d = formData(e.target);
  const item = { id: d.id || uid(), name: d.name.trim(), phone: d.phone.trim(), notes: d.notes.trim() };
  const i = state.customers.findIndex(c => c.id === item.id);
  if (i >= 0) state.customers[i] = item; else state.customers.push(item);
  e.target.reset(); save(); toast('تم حفظ العميل');
});
let purchaseSubmitting = false;
$('#purchaseForm').addEventListener('submit', (e) => {
  e.preventDefault(); if (purchaseSubmitting) return; const d = formData(e.target);
  const product = state.products.find(p => p.id === d.productId);
  if (!product) return toast('أضف منتجًا أولًا');
  const qty = Number(d.qty) || 0, unitCost = Number(d.unitCost) || 0, total = qty * unitCost;
  const paid = d.paid === '' ? total : Math.min(total, Number(d.paid) || 0);
  if (qty <= 0) return toast('كمية الشراء يجب أن تكون أكبر من صفر');
  purchaseSubmitting = true;
  const purchase = { id: uid('pur'), date: new Date().toISOString(), supplierId: d.supplierId,
    productId: d.productId, productName: product.name, qty, unitCost, total, paid, status: 'issued' };
  state.products = ShopCore.applyPurchase(state.products, { ...purchase, qty: 0 });
  const applied = ShopCore.recordMovements(state.products, state.movements,
    [{ productId: product.id, type: 'purchase', delta: qty, reason: 'فاتورة شراء', refType: 'purchase', refId: purchase.id }]);
  state.products = applied.products; state.movements = applied.movements;
  const supplier = state.suppliers.find(s => s.id === d.supplierId);
  if (supplier) supplier.balance = (Number(supplier.balance) || 0) + (total - paid);
  state.purchases.unshift(purchase);
  if (paid > 0) state = ShopCore.addCashEntry(state, { direction:'out', category:'دفع مورد', amount: paid,
    partyType:'supplier', partyId: d.supplierId, partyName: supplier ? supplier.name : '',
    refType:'purchase', refId: purchase.id, note:'مدفوع عند الشراء' });
  e.target.reset(); save(); purchaseSubmitting = false; toast('تم تسجيل الشراء وإضافة المخزون');
});

function addLine(productId = '', qty = 1) {
  const row = document.createElement('div'); row.className = 'line';
  row.innerHTML = `<label>المنتج<select class="lineProduct">${state.products.filter(p => !p.archived).map(p =>
    `<option value="${p.id}" ${p.id === productId ? 'selected' : ''} ${p.stock <= 0 ? 'disabled' : ''}>${esc(p.name)} — متاح ${p.stock} — ${money(p.price)}</option>`).join('')}</select></label>
    <label>الكمية<input class="lineQty" type="number" min="1" step="1" value="${qty}"></label>
    <label>سعر البيع<input class="linePrice" type="number" min="0" step="0.01"></label>
    <button type="button" class="danger">حذف</button>`;
  const syncPrice = () => { const p = state.products.find(x => x.id === row.querySelector('.lineProduct').value); row.querySelector('.linePrice').value = p ? p.price : 0; preview(); };
  row.querySelector('.lineProduct').addEventListener('change', syncPrice);
  row.querySelectorAll('input').forEach(i => i.addEventListener('input', preview));
  row.querySelector('button').addEventListener('click', () => { row.remove(); preview(); });
  $('#invoiceLines').appendChild(row); syncPrice();
}
function refreshInvoiceLines() {
  const box = $('#invoiceLines'); if (!box) return;
  const rows = [...box.querySelectorAll('.line')];
  if (!rows.length) { addLine(); return; }
  rows.forEach(row => {
    const sel = row.querySelector('.lineProduct');
    const keep = sel.value;
    sel.innerHTML = state.products.filter(p => !p.archived).map(p =>
      `<option value="${p.id}" ${p.stock <= 0 ? 'disabled' : ''}>${esc(p.name)} — متاح ${p.stock} — ${money(p.price)}</option>`).join('');
    if (keep && [...sel.options].some(o => o.value === keep && !o.disabled)) sel.value = keep;
    const p = state.products.find(x => x.id === sel.value);
    const priceEl = row.querySelector('.linePrice');
    if (p && !(Number(priceEl.value) > 0)) priceEl.value = p.price;
  });
  preview();
}
function invoiceItems() {
  return [...document.querySelectorAll('#invoiceLines .line')].map(row => {
    const id = row.querySelector('.lineProduct').value;
    const p = state.products.find(x => x.id === id) || {};
    return { productId: id, name: p.name || '', qty: Number(row.querySelector('.lineQty').value) || 0,
      price: Number(row.querySelector('.linePrice').value) || 0, cost: p.cost || 0 };
  }).filter(i => i.productId && i.qty > 0);
}
function preview() {
  const f = $('#invoiceForm');
  const t = ShopCore.invoiceTotals(invoiceItems(), f.discount.value, f.taxRate.value);
  $('#invoicePreview').textContent = `الإجمالي قبل الخصم ${money(t.subtotal)} — خصم ${money(t.discount)} — ضريبة ${money(t.tax)} — المستحق ${money(t.total)} — الربح المتوقع ${money(t.profit)}`;
}
$('#addLine').addEventListener('click', () => addLine());
$('#invoiceForm').addEventListener('input', () => { const e = $('#invoiceError'); if (e) e.textContent = ''; preview(); });
let invoiceSubmitting = false, invoiceRequestId = uid('req');
$('#invoiceForm').addEventListener('submit', (e) => {
  e.preventDefault();
  if (invoiceSubmitting) return; // double-click / repeated submit guard
  if (state.invoices.some(i => i.requestId === invoiceRequestId)) return toast('هذه الفاتورة أُصدرت أصلًا');
  const items = invoiceItems();
  const errBox = $('#invoiceError');
  if (!items.length) {
    const msg = state.products.some(p => !p.archived && p.stock > 0)
      ? 'لم تُصدر الفاتورة: اختر منتجًا متاحًا وكمية أكبر من صفر في سطر واحد على الأقل.'
      : 'لم تُصدر الفاتورة: لا منتجات متاحة بمخزون — أضف منتجًا بمخزون أولًا من تبويب المنتجات.';
    if (errBox) errBox.textContent = msg;
    return toast(msg);
  }
  if (errBox) errBox.textContent = '';
  invoiceSubmitting = true;
  const btn = e.target.querySelector('button.primary'); if (btn) btn.disabled = true;
  try {
    const invoice = { id: uid('inv'), requestId: invoiceRequestId, number: state.seq, date: new Date().toISOString(),
      customer: e.target.customer.value.trim() || 'عميل نقدي', items, status: 'issued' };
    const applied = ShopCore.recordMovements(state.products, state.movements,
      items.map(i => ({ productId: i.productId, productName: i.name, type: 'sale', delta: -i.qty,
        reason: 'فاتورة بيع ' + invoice.number, refType: 'invoice', refId: invoice.id })));
    const t = ShopCore.invoiceTotals(items, e.target.discount.value, e.target.taxRate.value);
    const paid = e.target.paid.value === '' ? t.total : Math.min(t.total, Number(e.target.paid.value) || 0);
    state.products = applied.products; state.movements = applied.movements;
    state.seq += 1;
    state.invoices.unshift({ ...invoice, ...t, paid });
    if (paid > 0) state = ShopCore.addCashEntry(state, { direction:'in', category:'تحصيل عميل', amount: paid,
      partyType:'customer', partyName: invoice.customer, refType:'invoice', refId: invoice.id,
      note:'مدفوع عند إصدار الفاتورة ' + invoice.number });
  } catch (err) {
    invoiceSubmitting = false; if (btn) btn.disabled = false;
    return toast(err.message);
  }
  e.target.reset(); $('#invoiceLines').innerHTML = ''; addLine();
  invoiceRequestId = uid('req'); invoiceSubmitting = false; if (btn) btn.disabled = false;
  save(); toast('تم إصدار الفاتورة وخصم المخزون');
});

function editSupplier(id) {
  const s = state.suppliers.find(x => x.id === id); if (!s) return;
  const f = $('#supplierForm'); Object.entries(s).forEach(([k, v]) => { if (f.elements[k]) f.elements[k].value = v; });
  document.querySelector('[data-tab="suppliers"]').click(); f.scrollIntoView({ behavior: 'smooth' });
}
function editProduct(id) {
  const p = state.products.find(x => x.id === id); if (!p) return;
  const f = $('#productForm'); Object.entries(p).forEach(([k, v]) => { if (f.elements[k]) f.elements[k].value = v; });
  document.querySelector('[data-tab="products"]').click(); f.scrollIntoView({ behavior: 'smooth' });
}
function editCustomer(id) {
  const c = state.customers.find(x => x.id === id); if (!c) return;
  const f = $('#customerForm'); Object.entries(c).forEach(([k, v]) => { if (f.elements[k]) f.elements[k].value = v; });
  document.querySelector('[data-tab="customers"]').click(); f.scrollIntoView({ behavior: 'smooth' });
}
window.editSupplier = editSupplier; window.editProduct = editProduct; window.editCustomer = editCustomer;
window.removeCustomer = (id) => { if (confirm('حذف العميل؟ فواتيره تبقى كما هي.')) { state.customers = state.customers.filter(c => c.id !== id); save(); } };
window.removePurchase = (id) => {
  const p = state.purchases.find(x => x.id === id);
  if (!p || p.status === 'cancelled' || !confirm('إلغاء فاتورة الشراء بحركة عكسية؟ تبقى في السجل ولا تُحذف.')) return;
  try { state = ShopCore.cancelPurchase(state, id); }
  catch (err) { return toast(err.message + ' — المخزون الحالي أقل من كمية الشراء'); }
  const supplier = state.suppliers.find(s => s.id === p.supplierId);
  if (supplier) supplier.balance = Math.max(0, (Number(supplier.balance) || 0) - (p.total - p.paid));
  save(); toast('أُلغيت فاتورة الشراء وسُجلت الحركة العكسية');
};
window.removeSupplier = (id) => { if (confirm('حذف المورد؟')) { state.suppliers = state.suppliers.filter(s => s.id !== id); save(); } };
window.removeProduct = (id) => {
  const p = state.products.find(x => x.id === id); if (!p) return;
  const hasHistory = state.movements.some(m => m.productId === id) || state.invoices.some(i => i.items.some(it => it.productId === id));
  if (hasHistory) {
    if (!confirm('للمنتج سجل حركات/فواتير، فسيُؤرشف ويختفي من البيع مع بقاء سجله. متابعة؟')) return;
    p.archived = true;
  } else {
    if (!confirm('حذف المنتج نهائيًا؟')) return;
    state.products = state.products.filter(x => x.id !== id);
  }
  save();
};
window.removeInvoice = (id) => {
  const inv = state.invoices.find(i => i.id === id);
  if (!inv || inv.status === 'cancelled' || !confirm('إلغاء الفاتورة بحركات عكسية مرتبطة بها؟ تبقى في السجل ولا تُحذف من التاريخ.')) return;
  try { state = ShopCore.cancelInvoice(state, id); }
  catch (err) { return toast(err.message); }
  save(); toast('أُلغيت الفاتورة ورجعت الكميات بحركات عكسية موثقة');
};

['supplierSearch','productSearch','stockFilter','invoiceSearch','customerSearch','reportFrom','reportTo','movementProduct','movementType','cashDirection','cashSearch'].forEach(id =>
  document.getElementById(id).addEventListener('input', render));
$('#demoBtn').addEventListener('click', () => { if (confirm('استبدال البيانات الحالية ببيانات تجريبية؟ ستؤخذ لقطة احتياطية من الحالي أولًا.')) { takeBackup('قبل البيانات التجريبية'); state = ShopCore.migrateState(demo()); $('#invoiceLines').innerHTML = ''; addLine(); save(); } });
$('#cleanBtn').addEventListener('click', () => {
  if (!confirm('بدء نظيف ببيانات حقيقية فارغة؟ ستؤخذ لقطة احتياطية من الحالي أولًا وتبقى إعدادات المحل.')) return;
  if (!confirm('تأكيد أخير: مسح الصفوف الحالية من العرض والبدء فارغًا؟ اللقطة الاحتياطية تبقى للاستعادة.')) return;
  takeBackup('قبل البدء النظيف'); state = ShopCore.cleanStartState(state);
  $('#invoiceLines').innerHTML = ''; addLine(); save(); toast('بدأت ببيانات حقيقية فارغة');
});
$('#exportBtn').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(ShopCore.exportState(state), null, 2)], { type: 'application/json' }));
  a.download = 'shop-backup.json'; a.click(); URL.revokeObjectURL(a.href);
  try { const m = meta(); m.lastExportAt = new Date().toISOString(); localStorage.setItem(META_KEY, JSON.stringify(m)); } catch(_){}
  render();
});
$('#importFile').addEventListener('change', async (e) => {
  try {
    const imp = ShopCore.parseImport(await e.target.files[0].text()); // JSON + schema + integrity validation
    const d = imp.state;
    if (!confirm(`تحذير: سيُستبدل الحالي بنسخة مستوردة (${d.dataMode === 'demo' ? 'تجريبية' : 'حقيقية'}) فيها ${imp.counts.products} منتج و${imp.counts.invoices} فاتورة و${imp.counts.movements} حركة مخزون و${imp.counts.returns} مرتجع و${imp.counts.payments} حركة مالية. بصمة الملف ${imp.checksum}. ستؤخذ لقطة من الحالي أولًا. متابعة؟`)) return;
    takeBackup('قبل الاستيراد');
    state = d; $('#invoiceLines').innerHTML = ''; addLine(); save(); toast('تم استيراد النسخة والتحقق منها');
  } catch (err) { toast('ملف الاستيراد غير صالح: ' + err.message); }
  e.target.value = '';
});
$('#printReport').addEventListener('click', () => window.print());

function render() {
  const st = state.settings;
  $('#shopTitle').textContent = st.shopName;
  $('#shopSubtitle').textContent = [st.address, st.phone].filter(Boolean).join(' — ') || 'مخزون وفواتير وموردون وتقارير — يعمل محليًا على جهازك';
  $('#shopLogo').innerHTML = st.logoImage ? `<img alt="شعار المحل" src="${st.logoImage}">` : esc(st.logoText);
  const badge = $('#modeBadge');
  badge.textContent = state.dataMode === 'demo' ? 'وضع تجريبي — بيانات مثال' : 'وضع حقيقي';
  badge.classList.toggle('real', state.dataMode !== 'demo');
  $('#exportReminder').textContent = ShopCore.exportReminderDue(meta().lastExportAt, new Date().toISOString(), 7)
    ? 'تنبيه: مر وقت دون تصدير خارجي — صدّر نسخة JSON' : '';
  $('#modeText').textContent = state.dataMode === 'demo'
    ? 'أنت في الوضع التجريبي: الصفوف الظاهرة بيانات مثال للتجربة.'
    : 'أنت في الوضع الحقيقي: الصفوف الظاهرة بيانات محلك.';
  const setForm = $('#settingsForm');
  if (document.activeElement && !setForm.contains(document.activeElement)) {
    setForm.shopName.value = st.shopName; setForm.logoText.value = st.logoText; setForm.address.value = st.address;
    setForm.phone.value = st.phone; setForm.currency.value = st.currency; setForm.taxRate.value = st.taxRate;
    setForm.defaultDiscount.value = st.defaultDiscount; setForm.invoicePrefix.value = st.invoicePrefix;
  }
  const backups = readBackups();
  $('#backupStatus').textContent = backups.length
    ? `آخر لقطة: ${new Date(backups[0].createdAt).toLocaleString('ar-EG-u-nu-latn')} — ${backups.length} لقطة محفوظة محليًا.`
    : 'لا لقطات بعد؛ ستؤخذ أول لقطة مع أول حفظ.';
  $('#backupRows').innerHTML = backups.map(b =>
    `<div class="backupRow"><span>${new Date(b.createdAt).toLocaleString('ar-EG-u-nu-latn')}</span>
     <span>${b.dataMode === 'demo' ? 'تجريبية' : 'حقيقية'}</span><span>${(b.sizeBytes/1024).toFixed(1)} KB</span>
     <span>${b.counts.products} منتج / ${b.counts.invoices} فاتورة</span><small dir="ltr">${esc(b.checksum)}</small>
     <span>${esc(b.reason||'')}</span>
     <button onclick="restoreBackupById('${b.id}')">استعادة</button>
     <button class="danger" onclick="deleteBackupById('${b.id}')">حذف اللقطة</button></div>`).join('')
    || '<p class="empty">لا نسخ احتياطية محلية بعد.</p>';
  const invForm = $('#invoiceForm');
  if (!invForm.discount.value || Number(invForm.discount.value) === 0) invForm.discount.value = st.defaultDiscount;
  if (!invForm.taxRate.value || Number(invForm.taxRate.value) === 0) invForm.taxRate.value = st.taxRate;
  const sum = ShopCore.salesSummary(state.invoices, state);
  const low = ShopCore.lowStock(state.products.filter(p => !p.archived));
  $('#kpis').innerHTML = [
    ['مبيعات صافية بعد المرتجعات', money(sum.revenue)], ['الربح الصافي بعد المرتجعات', money(sum.profit)],
    ['متبقٍ على العملاء', money(sum.due)], ['قيمة المخزون بسعر الشراء', money(ShopCore.stockValue(state.products))],
    ['منتجات منخفضة/نافدة', low.length, low.length ? 'warn' : ''],
    ['مستحق للموردين', money(state.suppliers.reduce((s, x) => s + (Number(x.balance) || 0), 0))]
  ].map(([k, v, c]) => `<div class="kpi ${c || ''}"><span>${k}</span><strong>${v}</strong></div>`).join('');
  $('#lowStock').innerHTML = low.length ? low.map(p =>
    `<p>${esc(p.name)} — المتبقي <b>${p.stock}</b> (حد التنبيه ${p.minStock})</p>`).join('') : '<p class="empty">لا تنبيهات مخزون.</p>';
  $('#recentInvoices').innerHTML = state.invoices.length ? state.invoices.slice(0, 5).map(i =>
    `<p>فاتورة ${invLabel(i.number)} — ${esc(i.customer)} — ${money(i.total)}</p>`).join('') : '<p class="empty">لا فواتير بعد.</p>';

  $('#productSupplier').innerHTML = '<option value="">بدون مورد</option>' + state.suppliers.map(s =>
    `<option value="${s.id}">${esc(s.name)}</option>`).join('');
  const sq = $('#supplierSearch').value.trim();
  $('#supplierRows').innerHTML = state.suppliers
    .filter(s => !sq || `${s.name} ${s.company} ${s.phone}`.includes(sq))
    .map(s => `<tr><td>${esc(s.name)}</td><td>${esc(s.company)}</td><td dir="ltr">${esc(s.phone)}</td><td>${money(s.balance)}</td>
      <td>${state.products.filter(p => p.supplierId === s.id).length}</td>
      <td><button onclick="editSupplier('${s.id}')">تعديل</button> <button class="danger" onclick="removeSupplier('${s.id}')">حذف</button></td></tr>`).join('')
    || '<tr><td colspan="6" class="empty">لا موردين مطابقين.</td></tr>';

  const pq = $('#productSearch').value.trim(), sf = $('#stockFilter').value;
  $('#productRows').innerHTML = state.products.filter(p => !p.archived)
    .filter(p => (!pq || `${p.name} ${p.sku} ${p.category}`.includes(pq)) &&
      (sf === 'all' || (sf === 'low' && p.stock > 0 && p.stock <= p.minStock) || (sf === 'out' && p.stock <= 0)))
    .map(p => `<tr><td>${esc(p.name)}<br><small>${esc(p.sku)}</small></td><td>${esc(p.category)}</td><td>${esc(supplierName(p.supplierId))}</td>
      <td>${money(p.cost)}</td><td>${money(p.price)}</td><td>${p.stock}</td>
      <td><span class="badge ${p.stock <= 0 ? 'out' : p.stock <= p.minStock ? 'low' : ''}">${p.stock <= 0 ? 'نفد' : p.stock <= p.minStock ? 'منخفض' : 'متاح'}</span></td>
      <td><button onclick="editProduct('${p.id}')">تعديل</button> <button class="danger" onclick="removeProduct('${p.id}')">حذف</button></td></tr>`).join('')
    || '<tr><td colspan="8" class="empty">لا منتجات مطابقة.</td></tr>';

  const iq = $('#invoiceSearch').value.trim();
  $('#invoiceRows').innerHTML = state.invoices
    .filter(i => !iq || `${i.number} ${i.customer}`.includes(iq))
    .map(i => `<tr><td>${esc(invLabel(i.number))}</td><td>${new Date(i.date).toLocaleString('ar-EG-u-nu-latn')}</td><td>${esc(i.customer)}</td>
      <td>${money(ShopCore.invoiceNet(state,i).effectiveTotal)}${ShopCore.invoiceNet(state,i).returned ? `<br><small>مرتجع ${money(ShopCore.invoiceNet(state,i).returned)}</small>` : ''}</td><td>${money(ShopCore.invoiceNet(state,i).paidNet)}</td><td>${money(ShopCore.invoiceNet(state,i).due)}</td><td>${money(ShopCore.invoiceNet(state,i).profit)}</td>
      <td><button onclick="printInvoice('${i.id}')">طباعة</button> ${i.status === 'cancelled' ? '<span class="badge out">ملغاة</span>' : `<button class="danger" onclick="removeInvoice('${i.id}')">إلغاء بحركة عكسية</button>`}</td></tr>`).join('')
    || '<tr><td colspan="8" class="empty">لا فواتير مطابقة.</td></tr>';

  const cq = $('#customerSearch').value.trim();
  $('#customerRows').innerHTML = state.customers
    .filter(c => !cq || `${c.name} ${c.phone}`.includes(cq))
    .map(c => { const mine = ShopCore.activeInvoices(state.invoices).filter(i => i.customer === c.name);
      const bought = mine.reduce((s, i) => s + ShopCore.invoiceNet(state,i).effectiveTotal, 0);
      const due = mine.reduce((s, i) => s + ShopCore.invoiceNet(state,i).due, 0);
      return `<tr><td>${esc(c.name)}</td><td dir="ltr">${esc(c.phone)}</td><td>${mine.length}</td><td>${money(bought)}</td><td>${money(due)}</td>
      <td><button onclick="editCustomer('${c.id}')">تعديل</button> <button class="danger" onclick="removeCustomer('${c.id}')">حذف</button></td></tr>`; }).join('')
    || '<tr><td colspan="6" class="empty">لا عملاء بعد — أضف عميلًا أو اكتب اسمه في الفاتورة بنفس الاسم لربط مستحقاته.</td></tr>';

  $('#purchaseSupplier').innerHTML = '<option value="">بدون مورد</option>' + state.suppliers.map(s =>
    `<option value="${s.id}">${esc(s.name)}</option>`).join('');
  $('#purchaseProduct').innerHTML = state.products.filter(p => !p.archived).map(p =>
    `<option value="${p.id}">${esc(p.name)} — مخزون ${p.stock}</option>`).join('');
  refreshInvoiceLines();
  $('#purchaseRows').innerHTML = state.purchases.map(p =>
    `<tr><td>${new Date(p.date).toLocaleString('ar-EG-u-nu-latn')}</td><td>${esc(supplierName(p.supplierId))}</td><td>${esc(p.productName)}</td>
     <td>${p.qty}</td><td>${money(p.total)}</td><td>${money(p.paid)}</td><td>${money(ShopCore.purchaseDue(p))}</td>
     <td>${p.status === 'cancelled' ? '<span class="badge out">ملغاة</span>' : `<button class="danger" onclick="removePurchase('${p.id}')">إلغاء بحركة عكسية</button>`}</td></tr>`).join('')
    || '<tr><td colspan="8" class="empty">لا فواتير شراء بعد.</td></tr>';

  const from = $('#reportFrom').value, to = $('#reportTo').value;
  const filtered = ShopCore.activeInvoices(state.invoices).filter(i => { const d = i.date.slice(0, 10); return (!from || d >= from) && (!to || d <= to); });
  const rs = ShopCore.salesSummary(filtered, state);
  const byProduct = {};
  filtered.forEach(i => i.items.forEach(it => { byProduct[it.name] = (byProduct[it.name] || 0) + it.qty; }));
  const top = Object.entries(byProduct).sort((a, b) => b[1] - a[1]).slice(0, 10);
  $('#reportBody').innerHTML = `<div class="kpis">
    <div class="kpi"><span>فواتير الفترة</span><strong>${rs.count}</strong></div>
    <div class="kpi"><span>إيراد الفترة</span><strong>${money(rs.revenue)}</strong></div>
    <div class="kpi"><span>ربح الفترة</span><strong>${money(rs.profit)}</strong></div>
    <div class="kpi"><span>متبقٍ على العملاء</span><strong>${money(rs.due)}</strong></div>
    <div class="kpi"><span>مرتجعات الفترة (من فواتيرها)</span><strong>${money(rs.returned)}</strong></div></div>
    ${(() => { const cash = ShopCore.cashSummary(state.payments, from, to);
      const bal = ShopCore.balancesReport(state);
      return `<div class="kpis">
      <div class="kpi"><span>قبض الفترة</span><strong>${money(cash.inflow)}</strong></div>
      <div class="kpi"><span>صرف الفترة</span><strong>${money(cash.outflow)}</strong></div>
      <div class="kpi"><span>صافي التدفق النقدي</span><strong>${money(cash.net)}</strong></div>
      <div class="kpi"><span>مستحق العملاء الكلي</span><strong>${money(bal.customerDue)}</strong></div>
      <div class="kpi"><span>مستحق الموردين الكلي</span><strong>${money(bal.supplierDue)}</strong></div>
      <div class="kpi ${bal.allMatch ? '' : 'warn'}"><span>مطابقة أرصدة الموردين للسجل</span><strong>${bal.allMatch ? 'مطابقة ✓' : 'يوجد فرق — راجع الأرصدة'}</strong></div></div>
      <article class="card"><h2>التدفق النقدي حسب التصنيف</h2>${Object.entries(cash.byCategory).length
        ? Object.entries(cash.byCategory).map(([c,v]) => `<p>${esc(c)} — قبض ${money(v.in)} — صرف ${money(v.out)}</p>`).join('')
        : '<p class="empty">لا حركات مالية في الفترة.</p>'}</article>`; })()}
    <article class="card"><h2>الأكثر مبيعًا في الفترة</h2>${top.length ? top.map(([n, q]) => `<p>${esc(n)} — ${q} وحدة</p>`).join('') : '<p class="empty">لا مبيعات في الفترة.</p>'}</article>`;
  const mp = $('#movementProduct'), mt = $('#movementType');
  const keepP = mp.value, keepT = mt.value;
  mp.innerHTML = '<option value="">كل المنتجات</option>' + state.products.map(p =>
    `<option value="${p.id}">${esc(p.name)}${p.archived ? ' (مؤرشف)' : ''}</option>`).join('');
  mp.value = keepP; mt.value = keepT;
  $('#movementRows').innerHTML = state.movements
    .filter(m => (!keepP || m.productId === keepP) && (!keepT || m.type === keepT))
    .slice(0, 300)
    .map(m => `<tr><td>${new Date(m.date).toLocaleString('ar-EG-u-nu-latn')}</td><td>${esc(m.productName)}</td>
      <td>${esc(ShopCore.MOVEMENT_TYPES[m.type] || m.type)}</td>
      <td dir="ltr">${m.delta > 0 ? '+' : ''}${m.delta}</td><td>${m.balanceAfter ?? '—'}</td>
      <td>${esc(m.reason || '—')}${m.refId ? `<br><small dir="ltr">${esc(m.refId)}</small>` : ''}</td>
      <td><small dir="ltr">${esc(m.id)}</small></td></tr>`).join('')
    || '<tr><td colspan="7" class="empty">لا حركات مخزون مطابقة.</td></tr>';

  // Cash tab selects + rows (preserve current selections across renders)
  const keep = (id) => document.getElementById(id).value;
  const [keepRet, keepCol, keepPayPur, keepPaySup] = [keep('returnInvoice'), keep('collectInvoice'), keep('payPurchase'), keep('paySupplier')];
  const active = ShopCore.activeInvoices(state.invoices);
  $('#returnInvoice').innerHTML = active.map(i =>
    `<option value="${i.id}">فاتورة ${i.number} — ${esc(i.customer)} — صافي ${money(ShopCore.invoiceNet(state,i).effectiveTotal)}</option>`).join('');
  $('#collectInvoice').innerHTML = active.filter(i => ShopCore.invoiceNet(state,i).due > 0).map(i =>
    `<option value="${i.id}">فاتورة ${i.number} — ${esc(i.customer)} — متبقٍ ${money(ShopCore.invoiceNet(state,i).due)}</option>`).join('')
    || '<option value="">لا فواتير عليها متبقٍ</option>';
  $('#payPurchase').innerHTML = '<option value="">— دفع على رصيد المورد —</option>' + state.purchases
    .filter(p => ShopCore.purchaseDue(p) > 0).map(p =>
    `<option value="${p.id}">${esc(supplierName(p.supplierId))} — ${esc(p.productName)} — متبقٍ ${money(ShopCore.purchaseDue(p))}</option>`).join('');
  $('#paySupplier').innerHTML = '<option value="">— اختر موردًا —</option>' + state.suppliers
    .filter(x => x.balance > 0).map(x => `<option value="${x.id}">${esc(x.name)} — مستحق ${money(x.balance)}</option>`).join('');
  if (keepRet) $('#returnInvoice').value = keepRet;
  if (keepCol) $('#collectInvoice').value = keepCol;
  $('#payPurchase').value = keepPayPur; $('#paySupplier').value = keepPaySup;
  renderReturnLines();
  $('#returnRows').innerHTML = state.returns.length ? state.returns.map(r =>
    `<p>مرتجع ${r.number} — فاتورة ${invLabel(r.invoiceNumber)} — ${esc(r.customer)} — ${r.items.map(i=>`${esc(i.name)} × ${i.qty}`).join('، ')} — قيمة ${money(r.total)}${r.refund ? ` — رُد نقدًا ${money(r.refund)}` : ''}${r.reason ? ` — ${esc(r.reason)}` : ''}</p>`).join('')
    : '<p class="empty">لا مرتجعات مسجلة.</p>';
  const cd = $('#cashDirection').value, cq2 = $('#cashSearch').value.trim();
  $('#cashRows').innerHTML = state.payments
    .filter(p => (!cd || p.direction === cd) && (!cq2 || `${p.category} ${p.partyName} ${p.note}`.includes(cq2)))
    .slice(0, 300)
    .map(p => `<tr><td>${new Date(p.date).toLocaleString('ar-EG-u-nu-latn')}</td>
      <td><span class="badge ${p.direction === 'in' ? '' : 'low'}">${p.direction === 'in' ? 'قبض' : 'صرف'}</span></td>
      <td>${esc(p.category)}</td><td>${esc(p.partyName || '—')}</td><td>${money(p.amount)}</td>
      <td>${esc(p.method)}</td><td>${esc(p.note || '—')}</td></tr>`).join('')
    || '<tr><td colspan="7" class="empty">لا حركات مالية مطابقة.</td></tr>';
  preview();
}

// --- Week 2: returns & cash ---
document.querySelectorAll('.methodSelect').forEach(sel =>
  sel.innerHTML = ShopCore.PAYMENT_METHODS.map(m => `<option>${m}</option>`).join(''));
$('#cashCategory').innerHTML = ShopCore.CASH_CATEGORIES.map(c => `<option>${c}</option>`).join('');
function renderReturnLines() {
  const inv = state.invoices.find(i => i.id === $('#returnInvoice').value);
  $('#returnLines').innerHTML = inv ? inv.items.map(it => {
    const left = ShopCore.returnableQty(state, inv, it.productId);
    return `<div class="line"><span>${esc(it.name)} — مباع ${it.qty} — قابل للمرتجع ${left}</span>
      <label>كمية المرتجع<input type="number" min="0" max="${left}" step="1" value="0" data-return-product="${it.productId}"></label></div>`;
  }).join('') : '<p class="empty">لا فواتير بيع قابلة للمرتجع.</p>';
}
$('#returnInvoice').addEventListener('change', renderReturnLines);
let returnSubmitting = false;
$('#returnForm').addEventListener('submit', (e) => {
  e.preventDefault(); if (returnSubmitting) return;
  const d = formData(e.target);
  const items = [...document.querySelectorAll('[data-return-product]')]
    .map(inp => ({ productId: inp.dataset.returnProduct, qty: Number(inp.value) || 0 })).filter(i => i.qty > 0);
  if (!items.length) return toast('حدد كمية مرتجع لبند واحد على الأقل');
  if (!confirm('تسجيل المرتجع؟ سيرجع للمخزون بحركة مسجلة ويقلل المستحق والربح.')) return;
  returnSubmitting = true;
  try { state = ShopCore.createReturn(state, { invoiceId: d.invoiceId, items, reason: d.reason, method: d.method }); }
  catch (err) { returnSubmitting = false; return toast(err.message); }
  returnSubmitting = false; e.target.reset(); save(); toast('تم تسجيل المرتجع');
});
$('#collectForm').addEventListener('submit', (e) => {
  e.preventDefault(); const d = formData(e.target);
  try { state = ShopCore.collectPayment(state, { invoiceId: d.invoiceId, amount: d.amount, method: d.method, note: d.note }); }
  catch (err) { return toast(err.message); }
  e.target.reset(); save(); toast('تم تسجيل التحصيل في سجل الخزينة');
});
$('#paySupplierForm').addEventListener('submit', (e) => {
  e.preventDefault(); const d = formData(e.target);
  try { state = ShopCore.paySupplier(state, { purchaseId: d.purchaseId, supplierId: d.supplierId, amount: d.amount, method: d.method, note: d.note }); }
  catch (err) { return toast(err.message); }
  e.target.reset(); save(); toast('تم تسجيل الدفع للمورد في سجل الخزينة');
});
$('#cashForm').addEventListener('submit', (e) => {
  e.preventDefault(); const d = formData(e.target);
  try { state = ShopCore.addCashEntry(state, { direction: d.direction, category: d.category,
    amount: d.amount, method: d.method, note: d.note,
    date: d.date ? new Date(d.date + 'T12:00:00').toISOString() : undefined }); }
  catch (err) { return toast(err.message); }
  e.target.reset(); save(); toast('تم تسجيل الحركة المالية');
});

// --- Week 3: settings, backups, onboarding, printable invoice ---
let pendingLogo = null;
$('#settingsForm').logoFile.addEventListener('change', (e) => {
  const file = e.target.files[0]; if (!file) return;
  if (file.size > 150000) { toast('صورة الشعار كبيرة؛ اختر صورة أصغر من 150KB'); e.target.value=''; return; }
  const reader = new FileReader();
  reader.onload = () => { pendingLogo = String(reader.result || ''); toast('جاهزة — اضغط حفظ الإعدادات'); };
  reader.readAsDataURL(file);
});
$('#removeLogo').addEventListener('click', () => { pendingLogo = ''; toast('ستُزال الصورة عند حفظ الإعدادات'); });
$('#settingsForm').addEventListener('submit', (e) => {
  e.preventDefault(); const d = formData(e.target);
  state.settings = ShopCore.normalizeSettings({ ...state.settings, shopName:d.shopName, logoText:d.logoText,
    logoImage: pendingLogo !== null ? pendingLogo : state.settings.logoImage,
    address:d.address, phone:d.phone, currency:d.currency, taxRate:d.taxRate,
    defaultDiscount:d.defaultDiscount, invoicePrefix:d.invoicePrefix });
  pendingLogo = null;
  const invForm = $('#invoiceForm');
  invForm.discount.value = state.settings.defaultDiscount; invForm.taxRate.value = state.settings.taxRate;
  save(); toast('حُفظت إعدادات المحل وانعكست على الواجهة والفواتير');
});
$('#backupNow').addEventListener('click', () => {
  const snap = takeBackup('يدوية');
  render(); toast(snap ? 'أُخذت لقطة احتياطية محلية الآن' : 'تعذّر حفظ اللقطة — المساحة المحلية ممتلئة، صدّر JSON');
});
window.restoreBackupById = (id) => {
  const snap = readBackups().find(b => b.id === id); if (!snap) return;
  if (!confirm(`استعادة لقطة ${new Date(snap.createdAt).toLocaleString('ar-EG-u-nu-latn')}؟ ستؤخذ لقطة من الحالي أولًا ثم يُستبدل.`)) return;
  try { const restored = ShopCore.restoreBackup(snap); takeBackup('قبل الاستعادة'); state = restored; }
  catch (err) { return toast(err.message); }
  $('#invoiceLines').innerHTML = ''; addLine(); save(); toast('استُعيدت النسخة الاحتياطية بعد التحقق من بصمتها');
};
window.deleteBackupById = (id) => {
  if (!confirm('حذف هذه اللقطة الاحتياطية المحلية؟')) return;
  writeBackups(readBackups().filter(b => b.id !== id)); render();
};
window.printInvoice = (id) => {
  const inv = state.invoices.find(i => i.id === id); if (!inv) return;
  const st = state.settings, net = ShopCore.invoiceNet(state, inv);
  const customer = state.customers.find(c => c.name === inv.customer);
  $('#printInvoice').innerHTML = `<div class="invoiceDoc">
    <header><div><h1>${esc(st.shopName)}</h1><p>${esc(st.address)}</p><p dir="ltr">${esc(st.phone)}</p></div>
    <div><h2>فاتورة بيع ${esc(invLabel(inv.number))}</h2><p>${new Date(inv.date).toLocaleString('ar-EG-u-nu-latn')}</p>
    ${inv.status === 'cancelled' ? '<p><b>ملغاة</b></p>' : ''}</div></header>
    <p><b>العميل:</b> ${esc(inv.customer)}${customer && customer.phone ? ` — <span dir="ltr">${esc(customer.phone)}</span>` : ''}</p>
    <table><thead><tr><th>المنتج</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th></tr></thead>
    <tbody>${inv.items.map(it => `<tr><td>${esc(it.name)}</td><td>${it.qty}</td><td>${money(it.price)}</td><td>${money(it.qty*it.price)}</td></tr>`).join('')}</tbody></table>
    <div class="totals">
      <div>المجموع قبل الخصم: ${money(inv.subtotal)}</div>
      <div>الخصم: ${money(inv.discount)}</div>
      <div>الضريبة: ${money(inv.tax)}</div>
      ${net.returned ? `<div>مرتجعات: ${money(net.returned)}</div>` : ''}
      <div><b>الإجمالي المستحق: ${money(net.effectiveTotal)}</b></div>
      <div>المدفوع: ${money(net.paidNet)}</div>
      <div><b>المتبقي: ${money(net.due)}</b></div>
    </div>
    <footer>فاتورة داخلية لتنظيم المحل؛ ليست ادعاء امتثال ضريبي أو فوترة إلكترونية معتمدة.</footer>
  </div>`;
  document.body.classList.add('printing-invoice');
  window.print();
  setTimeout(() => document.body.classList.remove('printing-invoice'), 500);
};
if (!state.settings.onboarded) $('#onboarding').hidden = false;
$('#onboardDone').addEventListener('click', () => {
  state.settings = { ...state.settings, onboarded:true };
  $('#onboarding').hidden = true; save();
});

// --- AI assistant (OpenRouter). The key lives only in this browser. ---
const AI_KEY = 'shop-openrouter-key', AI_MODEL = 'shop-openrouter-model';
$('#aiKey').value = localStorage.getItem(AI_KEY) || '';
$('#aiModel').value = localStorage.getItem(AI_MODEL) || $('#aiModel').value;
$('#aiSaveKey').addEventListener('click', () => {
  const key = $('#aiKey').value.trim();
  if (key) localStorage.setItem(AI_KEY, key); else localStorage.removeItem(AI_KEY);
  localStorage.setItem(AI_MODEL, $('#aiModel').value.trim());
  toast(key ? 'حُفظ المفتاح في متصفحك فقط' : 'لا مفتاح محفوظ');
});
$('#aiClearKey').addEventListener('click', () => {
  localStorage.removeItem(AI_KEY); $('#aiKey').value = ''; toast('حُذف المفتاح من المتصفح');
});
$('#aiRun').addEventListener('click', async () => {
  const key = ($('#aiKey').value.trim() || localStorage.getItem(AI_KEY) || '');
  const status = $('#aiStatus'), result = $('#aiResult'), btn = $('#aiRun');
  // مسار النموذج من وجهة «نموذجي» بالمنصة: خاص / Claude / OpenRouter عبر وسيط / محلي
  let settings = null;
  try { const raw = localStorage.getItem('platform-model-settings'); settings = PlatformCore.applyOpenRouterDefault(raw ? JSON.parse(raw) : {}); localStorage.setItem('platform-model-settings', JSON.stringify(settings)); }
  catch (_) { settings = PlatformCore.applyOpenRouterDefault({}); }
  if (settings.provider === 'local') {
    status.textContent = 'مسار النموذج الحالي «قالب محلي» — الافتراضي OpenRouter من وجهة «نموذجي» بالمنصة الرئيسية. باقي النظام يعمل كاملًا بدونه.'; return;
  }
  const task = $('#aiTask').value, question = $('#aiQuestion').value.trim();
  if ((task === 'message' || task === 'free') && !question) { status.textContent = 'اكتب طلبك أو سؤالك أولًا.'; return; }
  const req = ShopCore.buildOpenRouterRequest({ model: $('#aiModel').value, task, question, summary: ShopCore.aiSummary(state) });
  btn.disabled = true; status.textContent = 'جارٍ سؤال المساعد…'; result.hidden = true;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('مهلة الاتصال انتهت')), 90000);
  try {
    let text;
    if (settings.provider === 'profile') {
      let store = null, keys = {};
      try { store = JSON.parse(localStorage.getItem('platform-ai-profiles') || 'null'); } catch (_) {}
      try { keys = JSON.parse(localStorage.getItem('platform-ai-profile-keys') || '{}') || {}; } catch (_) {}
      const profile = PlatformCore.activeAiProfile(store);
      if (!profile) throw new Error('لا ملف ربط مفعّل بعد — أضف ملفًا وفعّله في وجهة «نموذجي» بالمنصة الرئيسية.');
      const built = PlatformCore.buildAiProfileRequest({ profile, body: req.body });
      if (!built) throw new Error('ملف الربط «' + profile.name + '» ناقص: راجع العنوان واسم النموذج في وجهة «نموذجي».');
      const headers = { 'Content-Type': 'application/json' };
      if (keys[profile.id]) headers.Authorization = 'Bearer ' + keys[profile.id];
      let res;
      try { res = await fetch(built.url, { method: 'POST', headers, body: JSON.stringify(built.body), signal: controller.signal }); }
      catch (e) { throw new Error(PlatformCore.modelErrorHint(e, profile.baseUrl, location.protocol)); }
      if (!res.ok) throw new Error(PlatformCore.aiHttpErrorHint(res.status, PlatformCore.aiProviderById(profile.provider).label));
      text = PlatformCore.parseOpenRouterResponse(await res.json());
      status.textContent = 'تم بنموذج «' + profile.name + '» (' + profile.model + ').';
    } else if (settings.provider === 'own') {
      const own = PlatformCore.buildOwnModelRequest({ baseUrl: settings.ownBaseUrl, model: settings.ownModel, body: req.body });
      if (!own) throw new Error('رابط نموذجك الخاص غير صالح — راجعه في إعدادات النموذج.');
      const headers = { 'Content-Type': 'application/json' };
      const ownKey = localStorage.getItem('platform-own-model-key') || '';
      if (ownKey) headers.Authorization = 'Bearer ' + ownKey;
      let res;
      try { res = await fetch(own.url, { method: 'POST', headers, body: JSON.stringify(own.body), signal: controller.signal }); }
      catch (e) { throw new Error(PlatformCore.modelErrorHint(e, settings.ownBaseUrl, location.protocol)); }
      if (!res.ok) throw new Error('خادم نموذجك رد HTTP ' + res.status);
      text = PlatformCore.parseOpenRouterResponse(await res.json());
    } else if (settings.provider === 'openrouter' && !(settings.openrouterMode === 'proxy' || ((settings.openrouterMode || 'auto') === 'auto' && (settings.proxyUrl || window.TAWWAR_AI_PROXY_URL)))) {
      // OpenRouter بمفتاح محلي للتجربة الفورية + بدائل مجانية عند حد المعدل
      if (!key) throw new Error('OpenRouter هو الافتراضي ويحتاج خطوة واحدة: ضع مفتاحك الجديد هنا محليًا للتجربة، أو انشر الوسيط وضع رابطه في وجهة «نموذجي» للإنتاج.');
      let lastStatus = 0;
      for (const model of PlatformCore.openrouterModelChain(settings.openrouterModel)) {
        const res = await fetch(req.url, { method: 'POST', signal: controller.signal,
          headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json',
            'HTTP-Referer': location.href, 'X-Title': 'Tawwar Shoghlak Shop' },
          body: JSON.stringify({ ...req.body, model }) });
        const data = await res.json().catch(() => ({}));
        if (res.ok) { text = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content; break; }
        lastStatus = res.status;
        if (res.status !== 429 && res.status !== 404) break;
      }
      if (!text) throw new Error(PlatformCore.openrouterErrorHint(lastStatus));
    } else if (settings.provider === 'claude' || settings.provider === 'openrouter') {
      const proxy = PlatformCore.buildProxyRequest({ proxyUrl: settings.proxyUrl || window.TAWWAR_AI_PROXY_URL || '', body: req.body,
        provider: settings.provider, model: settings.provider === 'claude' ? settings.claudeModel : settings.openrouterModel });
      if (!proxy) throw new Error('رابط الوسيط الخلفي غير مضبوط بعد — انشره وضع رابطه في وجهة «نموذجي»، أو استخدم مفتاح OpenRouter المحلي هنا للتجربة.');
      const res = await fetch(proxy.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(proxy.body), signal: controller.signal });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(res.status === 429 ? PlatformCore.openrouterErrorHint(429) : ((data.error && data.error.message) || `HTTP ${res.status}`));
      text = PlatformCore.parseProxyResponse(data);
    }
    if (!text) throw new Error('رد فارغ من النموذج');
    result.textContent = text; result.hidden = false; if (!/^تم بنموذج/.test(status.textContent)) status.textContent = 'تم.';
  } catch (err) {
    status.textContent = `تعذّر الاتصال بالمساعد: ${err.message}. باقي النظام يعمل كاملًا.`;
  } finally { clearTimeout(timer); btn.disabled = false; }
});
$('#bugForm').addEventListener('submit', e => {
  e.preventDefault();
  const f = new FormData(e.target);
  $('#bugText').value = [
    'بلاغ إدارة المحل والموردين',
    `النوع: ${f.get('kind')}`,
    `أين: ${f.get('where') || 'غير محدد'}`,
    `التفاصيل: ${f.get('detail')}`,
    `الوقت: ${new Date().toISOString()}`,
    `المتصفح: ${navigator.userAgent}`,
    'ملحوظة: لا بيانات محل ولا مفاتيح في هذا البلاغ.'
  ].join('\n');
  toast('جهز نص البلاغ — انسخه أو نزّله وأرسله بنفسك');
});
$('#bugCopy').addEventListener('click', async () => {
  if (!$('#bugText').value) { toast('جهّز نص البلاغ أولًا'); return; }
  try { await navigator.clipboard.writeText($('#bugText').value); toast('نُسخ البلاغ'); }
  catch { $('#bugText').select(); toast('حدد النص وانسخه يدويًا'); }
});
$('#bugDownload').addEventListener('click', () => {
  if (!$('#bugText').value) { toast('جهّز نص البلاغ أولًا'); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([$('#bugText').value], { type: 'text/plain;charset=utf-8' }));
  a.download = 'shop-bug-report.txt'; a.click(); URL.revokeObjectURL(a.href);
});

addLine();
render();
if (loadWarning) toast(loadWarning);
