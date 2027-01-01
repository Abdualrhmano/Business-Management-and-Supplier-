// v45: إشارة سطور مدى الحساسية — لا «+-» في العوامل العكسية
const assert = require('assert');
const fs = require('fs');
const I = require('../public/intelligence.js');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log(name + ': ناجح'); }

check('رقم موقّع: إشارة ملتصقة وصفر بلا إشارة', () => {
  assert.strictEqual(I.fmtSigned(87), '+٨٧');
  assert.ok(I.fmtSigned(-87).endsWith('-٨٧'), I.fmtSigned(-87));
  assert.strictEqual(I.fmtSigned(0), '0', 'صفر غربي واضح لا يبدو كنقطة على الجهاز');
  assert.strictEqual(I.fmtSigned(0.4), '0', 'يقرَّب لصفر فلا +0');
  assert.strictEqual(I.fmtSigned(null), '—');
  assert.strictEqual(I.fmtSigned(6445), '+٦٬٤٤٥');
});

check('مدى عامل عكسي مرتّب من الأصغر للأكبر بلا +-', () => {
  // صرف التسويق على جهاز المستخدم: -10% يرفع الصافي و+10% يخفضه
  const marketing = { label: 'صرف التسويق', lowDelta: 87, highDelta: -87 };
  const range = I.tornadoRange(marketing);
  assert.ok(!range.includes('+-') && !range.includes('-+'), range);
  assert.ok(range.indexOf('-٨٧') < range.indexOf('+٨٧'), range);
  const stock = I.tornadoRange({ lowDelta: 45, highDelta: -45 });
  assert.ok(stock.indexOf('-٤٥') < stock.indexOf('+٤٥'), stock);
});

check('مدى عامل مباشر يبقى كما كان مقروءًا والقيم لا تتغير', () => {
  const price = I.tornadoRange({ lowDelta: -8575, highDelta: 6367 });
  assert.ok(price.includes('-٨٬٥٧٥') && price.includes('+٦٬٣٦٧'), price);
  assert.ok(price.indexOf('-٨٬٥٧٥') < price.indexOf('+٦٬٣٦٧'), price);
  const tor = I.tornadoSensitivity(1000, [
    { id: 'marketing', label: 'صرف التسويق', lowNet: 1087, highNet: 913 },
  ]);
  assert.strictEqual(tor.rows[0].lowDelta, 87);
  assert.strictEqual(tor.rows[0].highDelta, -87);
  assert.strictEqual(tor.rows[0].swing, 174);
});

check('مذكرة القرار تستخدم المدى المرتّب الموقّع', () => {
  const memo = I.decisionMemo({ business: 'مثال',
    summary: { netP5: 100, netP50: 500, netP95: 900, netCvar5: 50, lossProbability: 1, cashNegativeProbability: 2 },
    tornado: { rows: [{ label: 'صرف التسويق', lowDelta: 87, highDelta: -87 }] } });
  assert.ok(memo.includes('صرف التسويق'), memo);
  assert.ok(!memo.includes('+-'), memo);
  assert.ok(memo.indexOf('-٨٧') < memo.indexOf('+٨٧'), memo);
});

check('واجهة: عزل اتجاه الرقم الموقّع ولا + ثابتة في سطر المدى', () => {
  const intel = fs.readFileSync('public/intelligence.js', 'utf8');
  const css = fs.readFileSync('public/platform.css', 'utf8');
  assert.ok(intel.includes('signedHtml(Math.min(r.lowDelta, r.highDelta))'));
  assert.ok(intel.includes('signedHtml(Math.max(r.lowDelta, r.highDelta))'));
  assert.ok(!intel.includes("' … +' + fmt(r.highDelta)"), 'لا + ثابتة');
  assert.ok(intel.includes('signedHtml(est.delta)'), 'دلتا المنزلقات موقعة بنفس الصيغة');
  assert.ok(css.includes('.signed-num{direction:ltr;unicode-bidi:isolate'));
  assert.ok(css.includes('.intel-slider output{direction:ltr'));
});

check('ختم v54 وكسر كاش وعامل خدمة', () => {
  const html = fs.readFileSync('public/index.html', 'utf8');
  const js = fs.readFileSync('public/platform.js', 'utf8');
  const sw = fs.readFileSync('public/sw.js', 'utf8');
  const intel = fs.readFileSync('public/intelligence.js', 'utf8');
  assert.ok(html.includes('>v54<') && html.includes('إصدار v54') && html.includes('محسّن v54'));
  for (const a of ['platform.css', 'platform.js', 'platform-core.js', 'accessibility.js', 'ai-config.js', 'decision-ops.js'])
    assert.ok(html.includes(a + '?v=v54'), a);
  assert.ok(js.includes("sc.src = 'intelligence.js?v=v54'"));
  assert.ok(intel.includes("sc.src = 'sim-engine.js?v=v54'"));
  assert.ok(sw.includes('qarari-shell-v54'));
});

console.log('signed-range-v45: ' + passed + '/' + passed);
