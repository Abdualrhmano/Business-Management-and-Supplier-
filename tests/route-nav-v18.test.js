// v20: السبب المثبت بمتصفح Chromium حقيقي — نقرة رابط hash تُطلق popstate أيضًا،
// فكان v17 يعامل التنقل الجديد كرجوع ويستعيد عمق الوجهة المحفوظ (1865) ويحرسه.
// الإصلاح: مؤشر إدخال tawwarIdx في history.state يميّز الجديد من الرجوع/التقدم الحقيقي.
const assert = require('assert');
const fs = require('fs');
const js = fs.readFileSync('public/platform.js', 'utf8');
const html = fs.readFileSync('public/index.html', 'utf8');
const sw = fs.readFileSync('public/sw.js', 'utf8');
let passed = 0;
const check = (n, fn) => { const d = fn(); passed++; console.log(n + ': ناجح' + (d ? ' (' + d + ')' : '')); };

check('1 مؤشر إدخال يميّز الجديد من الرجوع', () => {
  for (const s of ['tawwarIdx', 'currentEntryIdx',
    "pendingNavKind = 'new'",
    "idx < currentEntryIdx ? 'back' : idx > currentEntryIdx ? 'forward'",
    "pendingNavKind === 'back' || pendingNavKind === 'forward'"])
    assert.ok(js.includes(s), s);
  assert.ok(!js.includes('restoringScroll'), 'لا علم رجوع قديم يسرق النقرة');
  return 'popstate وحده لا يعني رجوعًا';
});
check('2 شريط مخفي يظهر باقتراب المؤشر من الأعلى', () => {
  assert.ok(js.includes("addEventListener('mousemove'") && js.includes('e.clientY < 150'));
  return 'تبويبات قابلة للنقر من العمق';
});
check('3 ختم v20 وكسر كاش', () => {
  assert.ok(html.includes('>v23<') && html.includes('إصدار v23') && html.includes('platform.js?v=v23'));
  assert.ok(sw.includes('tawwar-shell-v23'));
  return 'v20';
});
console.log('route-nav-v20: ' + passed + '/' + passed + ' ناجح');
