// اختبارات دفعة الشكل والتطوير: بحث، ربط يدوي، تنبيهات ذكية، بطاقة قرار، إطار ووضع فاتح وطباعة.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const P = require('../public/platform-core.js');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

// بحث فوري: وجهات وأدوات وأقسام تقرير ومهام، مع تطبيع عربي
for (const name of ['normalizeSearchText','searchPlatform','keyboardShortcuts','smartTaskAlerts','decisionCardData','importFields']) {
  assert.strictEqual(typeof P[name], 'function', 'PlatformCore.' + name);
}
assert.ok(P.searchPlatform('تسعير').some(r => r.route === '#/pricing' || r.route === '#/tool/pricing'));
assert.ok(P.searchPlatform('الموردين').some(r => r.route === '#/report/14'), 'supplier report section found');
assert.strictEqual(P.REPORT_SEARCH_SECTIONS.length, 23, '23 report sections searchable');
const taskHit = P.searchPlatform('اطلب خامات', { tasks: [{ id: 't1', title: 'اطلب خامات العبايات', priority: 'عالية', due: '2026-12-22', status: 'todo' }] });
assert.ok(taskHit.some(r => r.type === 'مهمة' && r.taskId === 't1'), 'task searchable');
assert.ok(P.searchPlatform('').length >= 10, 'empty query suggests destinations');
assert.deepStrictEqual(P.searchPlatform('ززززز'), [], 'no invented results');
assert.ok(P.keyboardShortcuts().some(s => /Ctrl/.test(s.keys) && /بحث/.test(s.action)));

// ربط أعمدة يدوي: عناوين غير معروفة تصبح قابلة للاستيراد، والتجاهل والتكرار آمنان
const manual = P.importTable('عمود أ,عمود ب,عمود ج\nعباية,399,180', 'products', { name: 0, price: 1, cost: 2, units: -1, stock: -1 });
assert.deepStrictEqual(manual.records, [{ name: 'عباية', price: 399, cost: 180, units: 0, stock: 0 }]);
const dup = P.importTable('أ,ب\nعباية,399', 'products', { name: 0, price: 0 });
assert.ok(dup.warnings.some(w => /أكثر من حقل/.test(w.message)), 'duplicate manual column warned');
assert.strictEqual(P.importFields('products').find(f => f.field === 'price').required, true);
assert.ok(P.importFields('expenses').some(f => f.label === 'المبلغ'));

// تنبيهات أذكى وبطاقة قرار
const smart = P.smartTaskAlerts([
  { title: 'متأخرة عاجلة', priority: 'عالية', due: '2026-12-20', status: 'todo' },
  { title: 'اليوم', priority: 'متوسطة', due: '2026-12-21', status: 'doing' },
  { title: 'منجزة', priority: 'عالية', due: '2026-12-01', status: 'done' },
], '2026-12-21');
assert.strictEqual(smart.overdue.length, 1);
assert.strictEqual(smart.dueToday.length, 1);
assert.strictEqual(smart.highPriority.length, 1, 'done excluded from high priority');
assert.strictEqual(smart.nextAction.title, 'متأخرة عاجلة');
assert.ok(/ابدأ/.test(smart.message));
const card = P.decisionCardData([
  { title: 'قرار ثانٍ', priority: 'منخفضة', due: '2026-12-28', owner: 'أنا', status: 'todo' },
  { title: 'قرار أول', priority: 'عالية', due: '2026-12-22', owner: 'أنا', status: 'todo' },
]);
assert.strictEqual(card.items[0].title, 'قرار أول');
assert.ok(/أنجزت 0 من 2/.test(card.progress));

// واجهة: أيقونات SVG موحدة، بحث، وضع فاتح، هاتف، حفظ وتراجع
const html = read('public/index.html'), css = read('public/platform.css'), js = read('public/platform.js');
assert.ok((html.match(/<use href="#ic-/g) || []).length >= 45, 'unified SVG icons used');
assert.ok(!/class="task-ic"[^>]*>[^<]*[\u{1F300}-\u{1FAFF}]/u.test(html), 'no emoji destination icons');
for (const marker of ['globalSearchDialog','globalSearchInput','themeToggleBtn','saveState','undoToast','mobile-bottom-nav','decisionCardBtn','reportPrintCover','reportPrintToc','shortcutList','تصدير PDF']) {
  assert.ok(html.includes(marker), 'index marker ' + marker);
}
for (const marker of ['html[data-theme="light"]','.mobile-bottom-nav','.search-dialog','.undo-toast','.save-state','.mapping-grid','@page','counter(page)','counter(pages)','report-print-cover','prefers-reduced-motion']) {
  assert.ok(css.includes(marker), 'css marker ' + marker);
}
assert.ok(!css.includes('100vw'), 'no 100vw frame breaker');
// فحص إطار منطقي لعروض 320/360/768/1280: نقاط كسر وشبكات لا تتجاوز الحاوية
for (const w of ['340px','420px','760px','860px','1180px']) assert.ok(css.includes(w), 'breakpoint ' + w);
assert.ok(css.includes('minmax(min(100%,240px),1fr)'), 'cards capped by container');
assert.ok(css.includes('overflow-x:clip'), 'horizontal overflow clipped');
assert.ok(css.includes('max-width:94vw'), 'search dialog inside frame');
for (const marker of ['searchPlatform','platform-theme','decisionCardData','data-import-map','smartTaskAlerts','reportSection','mobile-bottom-nav','ctrlKey','roundRect']) {
  assert.ok(js.includes(marker), 'js marker ' + marker);
}
assert.ok(!/sk-or-[A-Za-z0-9]/.test(html + css + js), 'no real key material');

// صفحات ثابتة بنفس الهوية وتوثيق
for (const f of ['landing.html','guide.html','pricing-guide.html','project-report-guide.html','whatsapp-messages-guide.html','privacy.html','terms.html']) {
  const page = read('public/' + f);
  assert.ok(page.includes('tawwar-shared-identity'), f + ' shared identity');
  assert.ok(page.includes('platform-theme'), f + ' theme preference');
  assert.ok(page.includes('overflow-x:clip'), f + ' frame');
}
assert.ok(read('public/guide.html').includes('بحث فوري واختصارات'));
assert.ok(read('public/privacy.html').includes('بحثك الفوري'));
assert.ok(read('public/sw.js').includes('tawwar-shell-v22'), 'service worker cache bumped');

console.log('design-ux: ok');
