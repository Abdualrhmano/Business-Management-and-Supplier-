// جولة شكل خامسة v23: عيوب فحص جهاز v21 — ملف عربي، فاصل تذييل، بطاقة 13 ممتدة، سهم اختيار
const assert = require('assert');
const fs = require('fs');
const css = fs.readFileSync('public/platform.css', 'utf8');
const html = fs.readFileSync('public/index.html', 'utf8');
const js = fs.readFileSync('public/platform.js', 'utf8');
const sw = fs.readFileSync('public/sw.js', 'utf8');
let passed = 0;
function check(name, fn) { const d = fn(); passed++; console.log(name + ': ناجح' + (d ? ' (' + d + ')' : '')); }
const tail = css.slice(css.indexOf('جولة شكل خامسة v22'));
check('1 زر ملف عربي مخصص بلا إنجليزي أصلي ظاهر', () => {
  assert.strictEqual((html.match(/class="file-picker"/g) || []).length, 2);
  assert.strictEqual((html.match(/اختر ملفًا/g) || []).length, 2);
  assert.strictEqual((html.match(/لم يُختر ملف/g) || []).length, 2);
  assert.ok(html.includes('id="importFile"') && html.includes('id="backupFile"'));
  assert.ok(tail.includes('.file-picker input[type="file"]{position:absolute;inset:0'));
  assert.ok(tail.includes('opacity:0'));
  assert.ok(js.includes("querySelectorAll('.file-picker input[type=\"file\"]')"));
  assert.ok(js.includes("nameEl.textContent=f?f.name:'لم يُختر ملف'"));
  // الاستيراد نفسه لم يتغير
  assert.ok(js.includes("$('#importFile').onchange=async"));
  assert.ok(js.includes("$('#backupFile').files[0]"));
  return 'ملفان عربيان + اسم بعد الاختيار';
});
check('2 فاصل تذييل بعد ختم الإصدار', () => {
  assert.ok(html.includes('إصدار v24</span> <span class="footer-sep"'));
  assert.ok(tail.includes('.footer-sep{margin-inline-end:10px'));
  assert.ok(tail.includes('.footer-brand .note .version-stamp{margin-inline-end:10px'));
  return 'فاصل · + هامش';
});
check('3 البطاقة الأخيرة 13 تمتد بعرض الصف', () => {
  assert.ok(html.includes('<span class="task-num">13</span>'));
  assert.ok(tail.includes('.task-grid .task:last-child{grid-column:1/-1}'));
  return 'grid-column 1/-1';
});
check('4 سهم اختيار أكبر وأوضح', () => {
  assert.ok(tail.includes('label select{background-size:9px 9px'));
  assert.ok(tail.includes('padding-left:44px'));
  return '9px بدل 6px';
});
check('ختم v23 وكسر كاش', () => {
  assert.ok(html.includes('>v24<') && html.includes('إصدار v24') && html.includes('platform.css?v=v24') && html.includes('platform.js?v=v24'));
  assert.ok(sw.includes('tawwar-shell-v24'));
  assert.ok(js.includes("register('sw.js?v=v24'"));
  assert.ok(!html.includes('v21') && !sw.includes('v21'));
  return 'v23';
});
console.log('visual-polish6: ' + passed + '/' + passed + ' ناجح');
