// v37: إصلاحات عيوب اختبار المستخدم الحقيقي الأحد عشر — انحدار آلي لكل قابل للاختبار
const assert = require('assert');
const fs = require('fs');
const C = require('../public/platform-core.js');
const I = require('../public/intelligence.js');
const html = fs.readFileSync('public/index.html', 'utf8');
const css = fs.readFileSync('public/platform.css', 'utf8');
const platform = fs.readFileSync('public/platform.js', 'utf8');
const intel = fs.readFileSync('public/intelligence.js', 'utf8');
const shop = fs.readFileSync('public/shop.js', 'utf8');
const shopHtml = fs.readFileSync('public/shop.html', 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log(name + ': ناجح'); }

check('1 حقل هاتف مخصص في ملف النشاط ولا تسرب رقم لقناة الأسبوع', () => {
  assert.ok(/name="phone" type="tel"[^>]*dir="ltr"[^>]*autocomplete="tel"/.test(html.slice(html.indexOf('id="profileForm"'))));
  assert.ok(platform.includes("profile.phone"), 'phone reflected to messages');
  const plan = C.weeklyPlan({ business: 'بوتيك نور', product: 'فستان', city: 'القاهرة', channel: '01000000000' });
  assert.ok(!plan.includes('01000000000') && plan.includes('على واتساب'), 'phone not leaked as channel');
  assert.strictEqual(C.cleanChannel('واتساب وإنستجرام'), 'واتساب وإنستجرام');
});

check('2 نتيجة الأدوات Markdown آمن موسوم ولا تبقى نتيجة أداة أخرى', () => {
  assert.ok(platform.includes('renderMarkdownSafe') && platform.includes("createElement(h[1].length <= 2 ? 'h4' : 'h5')"));
  assert.ok(!/r\.textContent = text/.test(platform), 'raw ### no longer dumped');
  assert.ok(platform.includes('resultsByTool') && html.includes('id="resultToolLabel"'));
  assert.ok(platform.includes('نتائج الأدوات الأخرى محفوظة'), 'switching hides other tool result');
});

check('3 بانر المرتجعات يعكس المدخل 12% بالضبط', () => {
  const base = { sellPrice: 449, productCost: 200, packaging: 15, shipping: 40, adPerSale: 25, feeFixed: 5, feePercent: 3, returnRatePercent: 10, currency: 'ج.م' };
  const alert = C.breakEvenAlert(base, { ...base, returnRatePercent: 12 });
  assert.ok(alert.message.includes('مرتجعات % 10 ← 12'), alert.message);
  assert.ok(platform.includes('مرتجعات مطبقة') && platform.includes('كما أدخلتها'), 'applied returns labeled in report');
  assert.ok(platform.includes('مقارنة بأساسك عند فتح الصفحة'), 'banner basis labeled');
});

check('4 نموذج المشروع: شرح صدمات وأثر وحفظ تلقائي وأساس صافي الخط', () => {
  assert.ok(platform.includes('الصدمات لا تغيّر خريطة القرار الحتمية'));
  assert.ok(platform.includes('shockImpactText') && platform.includes('اتحفظ نموذج المشروع تلقائيًا'));
  assert.ok(platform.includes('متوسط صافي شهري (خط الأنابيب)') && platform.includes('لا يقارن مباشرة بصافي التقرير'));
  assert.ok(platform.includes('حد النقد الصلب الحالي'));
});

check('5 ذكاء القرار: 7/30/90 دائمًا ومنزلقات ماذا لو وبحث مباشر', () => {
  const calm = I.actionPlan({ current: { price: 449, marketing: 3000 }, summary: { netP50: 5000, netCvar5: 1000, lossProbability: 0.05, cashNegativeProbability: 0.02 } });
  for (const h of ['٧ أيام', '٣٠ يومًا', '٩٠ يومًا'])
    assert.ok(calm.tasks.some(t => t.horizon === h), 'horizon ' + h);
  const est = I.whatIfEstimate({ netP5: 1000, netP50: 5000, netP95: 9000 }, 5000, 6500);
  assert.strictEqual(est.delta, 1500); assert.strictEqual(est.netEstimate, 6500);
  assert.ok(est.lossEstimatePercent < 5 && est.note.includes('لا إعادة محاكاة'));
  assert.ok(intel.includes("['price','السعر %'],['demand','الطلب %'],['cost','التكلفة %']") && intel.includes('intelWi-'));
  assert.strictEqual(C.searchPlatform('ذكاء القرار')[0].route, '#/intelligence');
});

check('6 استيراد CSV عربي بفاصلة عربية ومرادفات وغلطة التراجع', () => {
  const ar = C.importTable('اسم المنتج، سعر البيع، التكلفة، الكمية\nفستان صيفي،449،200،10', 'products');
  assert.strictEqual(ar.records.length, 1); assert.strictEqual(ar.records[0].stock, 10);
  const en = C.importTable('name,price,cost,quantity\nDress,449,200,7', 'products');
  assert.strictEqual(en.records.length, 1); assert.strictEqual(en.records[0].stock, 7);
  const sold = C.importTable('product,selling price,purchase price,quantity sold,inventory\nDress,449,200,30,7', 'products');
  assert.strictEqual(sold.records[0].units, 30); assert.strictEqual(sold.records[0].stock, 7);
  assert.ok(platform.includes("$('#importPreviewBtn').onclick=()=>renderImportPreview()"), 'click event not passed as manual mapping');
  assert.strictEqual(C.importTable('اسم المنتج، سعر البيع\nفستان،449','products',{type:'click'}).records.length,1,'event-like object ignored');
  assert.ok(!platform.includes('اتتراجع') && platform.includes('تم التراجع عن آخر استيراد'));
});

check('7 المحل: قائمة فاتورة تُحدّث فورًا وخطأ إصدار فارغ واضح', () => {
  assert.ok(shop.includes('function refreshInvoiceLines()'));
  assert.ok(shop.includes('refreshInvoiceLines();'), 'called from render/tab');
  assert.ok(shopHtml.includes('id="invoiceError"') && shop.includes('لم تُصدر الفاتورة'));
});

check('8 الشريط اللاصق تحت الهيدر بارتفاعه الفعلي', () => {
  assert.ok(css.includes('.tabbar-wrap{top:var(--topbar-h,64px)}'));
  assert.ok(platform.includes("setProperty('--topbar-h'") && css.includes('.topbar{z-index:60}'));
});

check('9 بحث تسعير يفتح الحاسبة أولًا', () => {
  assert.strictEqual(C.searchPlatform('تسعير')[0].route, '#/pricing');
});

check('10 نجاح استيراد النسخة المشفرة مرئي ويبقى بعد إعادة التحميل', () => {
  assert.ok(platform.includes('نجح الاستيراد') && platform.includes('tawwar-backup-imported'));
  assert.ok(platform.includes('نجح استيراد النسخة الاحتياطية'));
});

check('11 معاينة الرسائل على قدر محتواها', () => {
  assert.ok(css.includes('#messages .workspace{align-items:start}'));
  assert.ok(css.includes('#messages .msg-preview-panel{display:block;align-self:start}'));
  assert.ok(html.includes('msg-preview-panel'));
});

check('إصدار v37 أختام وكسر كاش وعامل خدمة', () => {
  assert.ok(html.includes('>v37<') && html.includes('إصدار v37') && html.includes('محسّن v37'));
  assert.ok(fs.readFileSync('public/sw.js', 'utf8').includes('tawwar-shell-v37'));
  assert.ok(!html.includes('?v=v30'));
});

console.log('real-user-fixes-v37: ' + passed + '/' + passed);
