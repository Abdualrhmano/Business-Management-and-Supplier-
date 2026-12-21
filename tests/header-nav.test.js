// اختبار منع رجوع ازدحام الهيدر: ميزانية عرض مقاسة + طبقات روابط + تبويبات SVG بلا إيموجي
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = read('public/index.html'), css = read('public/platform.css'), js = read('public/platform.js');

// روابط الهيدر: 7 قصيرة فقط، 4 أساسية + 3 طبقة ثانية، ولا عناوين طويلة مزدحمة
const nav = html.match(/<nav class="main-nav"[\s\S]*?<\/nav>/)[0];
const links = [...nav.matchAll(/<a href="([^"]+)"([^>]*)>([^<]+)<\/a>/g)];
assert.strictEqual(links.length, 7, 'header nav has 7 short links');
assert.strictEqual(links.filter(l => /nav-tier-2/.test(l[2])).length, 3, '3 tier-2 links');
for (const l of links) assert.ok(l[3].trim().length <= 8, 'short label: ' + l[3]);
for (const long of ['تقرير المشروع</a>', 'خطة الأسبوع</a>', 'التسجيل الأسبوعي</a>', 'تجربة 5 دقائق</a>']) {
  assert.ok(!nav.includes(long), 'no long crowded label ' + long);
}
// بقية الوجهات ما تزال متاحة في شريط التبويبات
for (const route of ['#/model', '#/data', '#/decisions', '#/trial', '#/advanced']) {
  assert.ok(html.includes('href="' + route + '"'), 'destination reachable ' + route);
}

// ميزانية العرض المقاسة (Noto Kufi Arabic Bold 16px): لا تداخل عند نقاط الكسر
const W = { 'التقرير': 57, 'التسعير': 65, 'الرسائل': 65, 'الأسبوع': 65, 'الأدوات': 62, 'التسجيل': 70, 'ملفي': 46 };
const linkW = (label, pad) => W[label] + pad * 2;
const tier1 = ['التقرير', 'التسعير', 'الرسائل', 'الأسبوع'].reduce((s, l) => s + linkW(l, 9), 0) + 6;
const tier2 = ['الأدوات', 'التسجيل', 'ملفي'].reduce((s, l) => s + linkW(l, 11), 0) + 6;
const brandNoDesc = 168, brandDesc = 305, actions = 96, cta = 134, gaps = 36;
const inner = vw => Math.min(vw, 1320) - 2 * Math.min(32, Math.max(14, vw * 0.03));
assert.ok(brandNoDesc + tier1 + actions + cta + gaps <= inner(861), 'fits at 861px');
assert.ok(brandNoDesc + tier1 + tier2 + actions + cta + gaps <= inner(1180), 'tier2 fits at 1180px');
assert.ok(brandDesc + tier1 + tier2 + actions + cta + gaps <= inner(1280), 'brand description fits at 1280px');
// حتى مع خط أعرض 10% من المقاس
assert.ok(brandNoDesc + tier1 * 1.1 + actions + cta + gaps <= inner(861), '10% wider font fits at 861px');
assert.ok(brandNoDesc + (tier1 + tier2) * 1.1 + actions + cta + gaps <= inner(1180), '10% wider font fits at 1180px');

// قواعد CSS المانعة للانكماش تحت المحتوى (سبب التداخل الأصلي)
for (const rule of [
  '.main-nav a{flex:0 0 auto;white-space:nowrap',
  '.main-nav .nav-tier-2{display:none}',
  '@media(min-width:1180px){.main-nav .nav-tier-2{display:inline-flex}}',
  '@media(min-width:1280px){.brand-text small{display:block}}',
  '.topbar-inner{max-width:1320px;flex-wrap:nowrap',
  '.brand{flex:0 0 auto',
  '.header-actions{flex:0 0 auto;margin-inline-start:0}',
  '.save-state{position:absolute;top:calc(100% + 8px)',
]) assert.ok(css.includes(rule), 'css rule ' + rule);
assert.ok(!/\.main-nav\{[^}]*overflow-x:auto/.test(css.slice(css.lastIndexOf('إصلاح الهيدر'))), 'header nav does not silently scroll');

// شريط التبويبات: SVG فقط بلا إيموجي، تدرج طرفي، أزرار تمرير، حالة نشطة، تمرير ناعم
const tabbar = html.match(/<nav class="tabbar"[\s\S]*?<\/nav>/)[0];
assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(tabbar), 'no emoji in tabbar');
assert.strictEqual((tabbar.match(/<use href="#ic-/g) || []).length, 13, '13 SVG tab icons');
for (const marker of ['tabbar-wrap', 'tabbarPrev', 'tabbarNext', 'ic-chevron']) assert.ok(html.includes(marker), 'html ' + marker);
for (const rule of ['.tabbar-wrap::before', '.tabbar-wrap::after', 'linear-gradient(to left,var(--tabbar-bg),transparent)',
  '.tabbar a{flex:0 0 auto;scroll-snap-align:start}', 'scroll-behavior:smooth', '.tabbar a.active']) {
  assert.ok(css.includes(rule), 'tabbar css ' + rule);
}
for (const marker of ['TawwarTabbarScroll', 'tabbarPrev', "scrollIntoView({ inline: 'nearest'", "'.main-nav a[data-nav]'"]) {
  assert.ok(js.includes(marker), 'js ' + marker);
}

// شريط الرجوع والعنوان كبسولة متناسقة، وعامل خدمة محدث وكسر كاش
assert.ok(html.includes('class="view-home"') && html.includes('view-bar-sep'), 'view bar pill');
assert.ok(css.includes('.view-bar{') && css.includes('border-radius:999px'), 'view bar css');
assert.ok(read('public/sw.js').includes('tawwar-shell-v5'), 'sw v5');
assert.ok(html.includes('platform.css?v=header2') && html.includes('platform.js?v=header2'), 'cache-busting query');
assert.ok(!/sk-or-[A-Za-z0-9]/.test(html + css + js), 'no key material');

console.log('header-nav: ok');
