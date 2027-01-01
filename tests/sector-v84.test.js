// v86: device notes from v83 — comparison-table cells start capitalised,
// no stray guillemet in compound chains, comparison tables fit at 1024
// with start alignment, mid-sentence fragments read correctly, and the
// Admin storage quota uses readable units.
const assert = require('assert');
const fs = require('fs');
const read = p => fs.readFileSync(p, 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('✓ ' + name); }

check('v86 stamps and cache', () => {
  const html = read('public/index.html'), sw = read('public/sw.js');
  assert.ok(html.includes('>v86<') && html.includes('إصدار v86'));
  assert.ok(sw.includes('qarari-shell-v86') && sw.includes('i18n-en.js?v=v86'));
  assert.ok(!html.includes('v83') && !sw.includes('qarari-shell-v83'));
});

check('alternative names and kinds capitalised in cells', () => {
  const i18n = read('public/i18n-en.js');
  for (const s of [') A cheaper, slower supplier', ') A channel with lower fees',
    ') A part-time assistant', ') A light new product', ') Spending',
    ') A faster, more expensive supplier', ') An extra shift', ') A full-time employee',
    '"Supplier · Default sensitivity', '"Channel · Default sensitivity',
    '"صرف قبل الذروة": "Spending before the peak"'])
    assert.ok(i18n.includes(s), s);
  for (const s of [') a cheaper', ') a channel', ') a part-time', ') a light',
    '"supplier ·', '"channel ·'])
    assert.ok(!i18n.includes(s), 'lowercase gone: ' + s);
  assert.ok(read('public/platform.css').includes('td small::first-letter'));
});

check('guillemets and RTL arrows replaced in every text node', () => {
  const i18n = read('public/i18n-en.js');
  assert.ok(i18n.includes("out = out.replace(/\\u2190/g, '\\u2192').replace(/[\\u00AB\\u00BB]/g, '\"')"));
  assert.ok(!i18n.includes("if (/[\\u0600-\\u06FF]/.test(s)) out = out.replace"),
    'no Arabic-presence gate that left a split » behind');
});

check('comparison tables wrap, align start, caption visible', () => {
  const css = read('public/platform.css');
  assert.ok(css.includes('.intel-table th,.intel-table td{padding:11px 12px;border-bottom:1px solid var(--line);text-align:start;white-space:normal'));
  assert.ok(css.includes('.intel-table caption{text-align:start'));
  assert.ok(css.includes('.intel-table{width:100%;border-collapse:collapse;min-width:0;table-layout:fixed}'));
  assert.ok(!css.includes('.intel-table th,.intel-table td{padding:11px 12px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}'));
  assert.ok(css.includes('.calc-table th,.calc-table td{border-bottom:1px solid var(--line);padding:11px 12px;text-align:start}'));
  assert.ok(css.includes('.onepager-table td small{text-align:start}'));
  assert.ok(css.includes('.intel-table,.cmp-table{min-width:0}'));
  assert.ok(css.includes('.intel-table td .nowrap,.cmp-table td .nowrap{white-space:normal}'));
});

check('mid-sentence fragments read correctly', () => {
  const i18n = read('public/i18n-en.js');
  assert.ok(i18n.includes('"من الإيراد": "of revenue"'));
  assert.ok(i18n.includes('"— أي": "— i.e."'));
  assert.ok(i18n.includes('"على": "on"'));
  assert.ok(i18n.includes('"مقابل صعب": "versus a hard scenario at"'));
  assert.ok(i18n.includes('"وجيد": "and a good scenario at"'));
  assert.ok(i18n.includes('"درجات افتراضية معلنة (": "Declared hypothetical scores ("'));
  assert.ok(read('public/platform.css').includes('.tpl-card small{line-height:1.65;color:var(--muted);font-size:.92rem}'));
});

check('admin storage quota in readable units', () => {
  const js = read('public/platform.js');
  assert.ok(js.includes("var u=['B','KB','MB','GB','TB']"));
  assert.ok(js.includes("toLocaleString('en-US'"));
  assert.ok(!js.includes("(n/1024).toFixed(1)+' KB'"), 'KB-only formatter gone');
  const bytes = n => { n = Number(n) || 0; const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0;
    while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
    const v = i === 0 ? String(Math.round(n))
      : n.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    return v + ' ' + u[i]; };
  assert.strictEqual(bytes(1958.1 * 1024), '1.9 MB');
  assert.strictEqual(bytes(10487718.1 * 1024), '10.0 GB');
  assert.strictEqual(bytes(512), '512 B');
});

console.log('sector-v86: ' + passed + ' checks passed');
