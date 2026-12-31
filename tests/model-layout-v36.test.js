'use strict';
// انحدار v39: فراغ خلفية ~200px أسفل OpenRouter وحقل رابط مقصوص «/v1»
// على جهاز المستخدم في v35 (988×567). القياس قبل: فراغ 247px، حقل 172px
// ونصه 204px، تلميح مفتاح 235px مقابل 204px متاحة عند 360.
const assert = require('assert');
const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');
const css = fs.readFileSync('public/platform.css', 'utf8');
const platformJs = fs.readFileSync('public/platform.js', 'utf8');
const sw = fs.readFileSync('public/sw.js', 'utf8');
let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log('ok -', name); };

check('عمودان صريحان متوازنان: OpenRouter+الوسيط يمينًا والباقي يسارًا', () => {
  const legacy = html.slice(html.indexOf('class="model-legacy"'), html.indexOf('class="panel model-actions"'));
  const order = ['model-card-openrouter', 'model-proxy', 'model-card-own', 'model-card-claude', 'model-card-local']
    .map(c => legacy.indexOf(c));
  assert.ok(order.every(i => i >= 0), 'كل البطاقات الخمس داخل الحاوية');
  assert.deepStrictEqual([...order].sort((a, b) => a - b), order, 'ترتيب العمودين كما صُمم للتوازن');
  assert.strictEqual((legacy.match(/model-legacy-col/g) || []).length, 2, 'عمودان فقط');
  assert.strictEqual((html.match(/id="proxyUrl"/g) || []).length, 1, 'حقل وسيط واحد لا مكرر');
  assert.ok(css.includes('.model-legacy-col{flex:1 1 0;min-width:0;display:flex;flex-direction:column;gap:14px}'),
    'عمودان متساويا العرض بارتفاع طبيعي');
  assert.ok(css.includes('.model-legacy .model-card{width:100%;margin:0}'), 'لا هامش سفلي يصنع فراغًا');
  // عند الضيق عمود واحد بترتيب الخيارات ثم الوسيط أخيرًا
  for (const rule of ['.model-card-openrouter{order:1}', '.model-card-own{order:2}',
    '.model-card-claude{order:3}', '.model-card-local{order:4}', '.model-proxy{order:5}']) {
    assert.ok(css.includes(rule), rule);
  }
  // كل خيار وشرحه باقٍ كاملًا وClaude عبر الوسيط مشروح
  for (const marker of ['OpenRouter (الافتراضي المختار)', 'نموذجي الخاص (متوافق OpenAI)',
    'Claude عبر الوسيط الخلفي', 'قالب محلي بلا نموذج', 'رابط الوسيط الخلفي', 'ANTHROPIC_API_KEY']) {
    assert.ok(html.includes(marker), marker);
  }
});

check('حقل الرابط الأساسي بعرض كامل LTR معزول والقيمة كما هي', () => {
  assert.ok(html.includes('id="ownBaseUrl" dir="ltr" value="http://localhost:11434/v1"'),
    'القيمة الكاملة لم تتغير');
  assert.ok(css.includes('.model-card-own .row{grid-template-columns:1fr}'),
    'صف الرابط/النموذج مكدّس فالحقل بعرض البطاقة كاملًا');
  assert.ok(css.includes('#ownBaseUrl{direction:ltr;text-align:left;unicode-bidi:isolate}'),
    'اتجاه LTR معزول فلا ينعكس آخر العنوان');
});

check('تلميح المفتاح الاختياري قصير كامل غير مقصوص', () => {
  assert.ok(html.includes('id="ownModelKey" type="password" dir="ltr" autocomplete="off" placeholder="غالبًا فارغ مع Ollama"'),
    'تلميح قصير يفيض عنه الحقل عند 360 و988');
  assert.ok(!html.includes('اتركه فارغًا لـOllama المحلي غالبًا'), 'التلميح الطويل المقصوص أزيل');
  assert.ok(css.includes('#ownModelKey::placeholder{font-size:.9rem}'), 'خط تلميح أصغر قليلًا');
});

check('أختام v39 وكسر كاش وعامل خدمة', () => {
  assert.ok(html.includes('>v41<') && html.includes('إصدار v41') && html.includes('مصلّح v41') && html.includes('محسّن v41'));
  assert.ok(!html.includes('v35'), 'لا ختم قديم في الصفحة');
  for (const a of ['platform.css', 'platform.js', 'platform-core.js', 'intelligence.js', 'accessibility.js', 'ai-config.js', 'decision-ops.js']) {
    assert.ok(html.includes(a + '?v=v41'), a);
  }
  assert.ok(sw.includes('tawwar-shell-v41') && sw.includes('platform.css?v=v41'));
  assert.ok(platformJs.includes("register('sw.js?v=v41'"));
});

console.log('model-layout-v39: ' + passed + '/' + passed);
