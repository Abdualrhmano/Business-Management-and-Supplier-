'use strict';
const KEY = 'shop-manager-v1';
const $ = (s) => document.querySelector(s);
const money = (v) => new Intl.NumberFormat('ar-EG', { style: 'currency', currency: 'EGP' }).format(Number(v) || 0);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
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
    invoices: [], seq: 1001
  };
}
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const d = JSON.parse(raw); if (d && Array.isArray(d.products)) return d; }
  } catch (e) { /* fall through to demo */ }
  return demo();
}
function save() { localStorage.setItem(KEY, JSON.stringify(state)); render(); }
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2600); }
const supplierName = (id) => (state.suppliers.find(s => s.id === id) || {}).name || '—';

document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.tabs button,.tab').forEach(x => x.classList.remove('active'));
  b.classList.add('active'); $('#tab-' + b.dataset.tab).classList.add('active');
}));
document.querySelectorAll('[data-reset]').forEach(b => b.addEventListener('click', () => document.getElementById(b.dataset.reset).reset()));

function formData(form) { return Object.fromEntries(new FormData(form).entries()); }
$('#supplierForm').addEventListener('submit', (e) => {
  e.preventDefault(); const d = formData(e.target);
  const item = { id: d.id || uid(), name: d.name.trim(), phone: d.phone.trim(), company: d.company.trim(), balance: Number(d.balance) || 0, notes: d.notes.trim() };
  const i = state.suppliers.findIndex(s => s.id === item.id);
  if (i >= 0) state.suppliers[i] = item; else state.suppliers.push(item);
  e.target.reset(); save(); toast('تم حفظ المورد');
});
$('#productForm').addEventListener('submit', (e) => {
  e.preventDefault(); const d = formData(e.target);
  const item = { id: d.id || uid(), name: d.name.trim(), sku: d.sku.trim(), category: d.category.trim(), supplierId: d.supplierId,
    cost: Number(d.cost) || 0, price: Number(d.price) || 0, stock: Number(d.stock) || 0, minStock: Number(d.minStock) || 0 };
  const i = state.products.findIndex(p => p.id === item.id);
  if (i >= 0) state.products[i] = item; else state.products.push(item);
  e.target.reset(); save(); toast('تم حفظ المنتج');
});

function addLine(productId = '', qty = 1) {
  const row = document.createElement('div'); row.className = 'line';
  row.innerHTML = `<label>المنتج<select class="lineProduct">${state.products.map(p =>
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
$('#invoiceForm').addEventListener('input', preview);
$('#invoiceForm').addEventListener('submit', (e) => {
  e.preventDefault(); const items = invoiceItems();
  if (!items.length) return toast('أضف منتجًا واحدًا على الأقل');
  try { state.products = ShopCore.applySale(state.products, items); }
  catch (err) { return toast(err.message); }
  const t = ShopCore.invoiceTotals(items, e.target.discount.value, e.target.taxRate.value);
  const paid = e.target.paid.value === '' ? t.total : Math.min(t.total, Number(e.target.paid.value) || 0);
  state.invoices.unshift({ id: uid(), number: state.seq++, date: new Date().toISOString(),
    customer: e.target.customer.value.trim() || 'عميل نقدي', items, ...t, paid });
  e.target.reset(); $('#invoiceLines').innerHTML = ''; addLine(); save(); toast('تم إصدار الفاتورة وخصم المخزون');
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
window.editSupplier = editSupplier; window.editProduct = editProduct;
window.removeSupplier = (id) => { if (confirm('حذف المورد؟')) { state.suppliers = state.suppliers.filter(s => s.id !== id); save(); } };
window.removeProduct = (id) => { if (confirm('حذف المنتج؟')) { state.products = state.products.filter(p => p.id !== id); save(); } };
window.removeInvoice = (id) => {
  const inv = state.invoices.find(i => i.id === id); if (!inv || !confirm('حذف الفاتورة وإرجاع كمياتها للمخزون؟')) return;
  inv.items.forEach(i => { const p = state.products.find(x => x.id === i.productId); if (p) p.stock += i.qty; });
  state.invoices = state.invoices.filter(i => i.id !== id); save(); toast('حُذفت الفاتورة ورجعت الكميات للمخزون');
};

['supplierSearch','productSearch','stockFilter','invoiceSearch','reportFrom','reportTo'].forEach(id =>
  document.getElementById(id).addEventListener('input', render));
$('#demoBtn').addEventListener('click', () => { if (confirm('استبدال البيانات الحالية ببيانات تجريبية؟')) { state = demo(); $('#invoiceLines').innerHTML = ''; addLine(); save(); } });
$('#exportBtn').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
  a.download = 'shop-backup.json'; a.click(); URL.revokeObjectURL(a.href);
});
$('#importFile').addEventListener('change', async (e) => {
  try {
    const d = JSON.parse(await e.target.files[0].text());
    if (!Array.isArray(d.suppliers) || !Array.isArray(d.products) || !Array.isArray(d.invoices)) throw new Error('bad');
    state = d; $('#invoiceLines').innerHTML = ''; addLine(); save(); toast('تم استيراد النسخة');
  } catch (err) { toast('ملف الاستيراد غير صالح'); }
});
$('#printReport').addEventListener('click', () => window.print());

function render() {
  const sum = ShopCore.salesSummary(state.invoices);
  const low = ShopCore.lowStock(state.products);
  $('#kpis').innerHTML = [
    ['مبيعات كل الفواتير', money(sum.revenue)], ['الربح المسجل', money(sum.profit)],
    ['متبقٍ على العملاء', money(sum.due)], ['قيمة المخزون بسعر الشراء', money(ShopCore.stockValue(state.products))],
    ['منتجات منخفضة/نافدة', low.length, low.length ? 'warn' : ''],
    ['مستحق للموردين', money(state.suppliers.reduce((s, x) => s + (Number(x.balance) || 0), 0))]
  ].map(([k, v, c]) => `<div class="kpi ${c || ''}"><span>${k}</span><strong>${v}</strong></div>`).join('');
  $('#lowStock').innerHTML = low.length ? low.map(p =>
    `<p>${esc(p.name)} — المتبقي <b>${p.stock}</b> (حد التنبيه ${p.minStock})</p>`).join('') : '<p class="empty">لا تنبيهات مخزون.</p>';
  $('#recentInvoices').innerHTML = state.invoices.length ? state.invoices.slice(0, 5).map(i =>
    `<p>فاتورة ${i.number} — ${esc(i.customer)} — ${money(i.total)}</p>`).join('') : '<p class="empty">لا فواتير بعد.</p>';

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
  $('#productRows').innerHTML = state.products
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
    .map(i => `<tr><td>${i.number}</td><td>${new Date(i.date).toLocaleString('ar-EG')}</td><td>${esc(i.customer)}</td>
      <td>${money(i.total)}</td><td>${money(i.paid)}</td><td>${money(Math.max(0, i.total - i.paid))}</td><td>${money(i.profit)}</td>
      <td><button class="danger" onclick="removeInvoice('${i.id}')">حذف وإرجاع مخزون</button></td></tr>`).join('')
    || '<tr><td colspan="8" class="empty">لا فواتير مطابقة.</td></tr>';

  const from = $('#reportFrom').value, to = $('#reportTo').value;
  const filtered = state.invoices.filter(i => { const d = i.date.slice(0, 10); return (!from || d >= from) && (!to || d <= to); });
  const rs = ShopCore.salesSummary(filtered);
  const byProduct = {};
  filtered.forEach(i => i.items.forEach(it => { byProduct[it.name] = (byProduct[it.name] || 0) + it.qty; }));
  const top = Object.entries(byProduct).sort((a, b) => b[1] - a[1]).slice(0, 10);
  $('#reportBody').innerHTML = `<div class="kpis">
    <div class="kpi"><span>فواتير الفترة</span><strong>${rs.count}</strong></div>
    <div class="kpi"><span>إيراد الفترة</span><strong>${money(rs.revenue)}</strong></div>
    <div class="kpi"><span>ربح الفترة</span><strong>${money(rs.profit)}</strong></div>
    <div class="kpi"><span>متبقٍ على العملاء</span><strong>${money(rs.due)}</strong></div></div>
    <article class="card"><h2>الأكثر مبيعًا في الفترة</h2>${top.length ? top.map(([n, q]) => `<p>${esc(n)} — ${q} وحدة</p>`).join('') : '<p class="empty">لا مبيعات في الفترة.</p>'}</article>`;
  preview();
}
addLine();
render();
