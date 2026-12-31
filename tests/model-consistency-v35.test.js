'use strict';
// انحدار v37: مصدر حقيقة واحد للمسار النشط + بطاقات قديمة بارتفاع طبيعي.
// عيب v34 على جهاز المستخدم: راديو OpenRouter محدد وملف OpenRouter موسوم «المفعّل الآن»
// لأن الترحيل فعّل activeId دون نقل provider.
const assert = require('assert');
const fs = require('fs');
const P = require('../public/platform-core.js');
const html = fs.readFileSync('public/index.html', 'utf8');
const css = fs.readFileSync('public/platform.css', 'utf8');
const platformJs = fs.readFileSync('public/platform.js', 'utf8');
const sw = fs.readFileSync('public/sw.js', 'utf8');
let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log('ok -', name); };

const migratedStore = P.migrateAiProfiles(null,
  { provider: 'openrouter', openrouterModel: 'or-model', ownModel: 'own-model' }, {}).store;

check('مصالحة حالة v34: ملف OpenRouter المكافئ يصبح هو المسار النشط', () => {
  const rec = P.reconcileAiPath(
    { provider: 'openrouter', openrouterMode: 'auto', openrouterModel: 'or-model' }, migratedStore);
  assert.ok(rec.changed);
  assert.strictEqual(rec.settings.provider, 'profile');
  assert.strictEqual(rec.settings.pathVersion, 35);
  assert.strictEqual(P.activeAiProfile(migratedStore).id, 'legacy-openrouter');
});

check('مصالحة النموذج الخاص المكافئ، ولا مصالحة مع وسيط أو اختيار صريح لاحق', () => {
  const ownStore = P.migrateAiProfiles(null, { provider: 'own' }, {}).store;
  assert.strictEqual(P.reconcileAiPath({ provider: 'own' }, ownStore).settings.provider, 'profile');
  // OpenRouter عبر وسيط مضبوط يبقى مسارًا قديمًا صريحًا (الملف لا يعادل الوسيط)
  const proxy = P.reconcileAiPath(
    { provider: 'openrouter', openrouterMode: 'proxy', proxyUrl: 'https://w.example' }, migratedStore);
  assert.strictEqual(proxy.settings.provider, 'openrouter');
  assert.strictEqual(proxy.settings.pathVersion, 35);
  // اختيار صريح بعد v37 لا يُفرض عليه شيء
  const explicit = P.reconcileAiPath(
    { provider: 'openrouter', pathVersion: 35 }, migratedStore);
  assert.ok(!explicit.changed);
  assert.strictEqual(explicit.settings.provider, 'openrouter');
  // Claude/محلي يبقيان كما هما مع ختم المصالحة
  for (const provider of ['claude', 'local']) {
    const rec = P.reconcileAiPath({ provider }, migratedStore);
    assert.strictEqual(rec.settings.provider, provider);
    assert.strictEqual(rec.settings.pathVersion, 35);
  }
  // بلا ملفات بعد: لا ختم، حتى تتم المصالحة بعد الترحيل الأول
  const fresh = P.reconcileAiPath({ provider: 'openrouter' }, null);
  assert.ok(!fresh.changed && fresh.settings.pathVersion === 0);
});

check('المؤشرات كلها من provider وحده: راديو ووسم وشارة واختيار فوري', () => {
  assert.ok(platformJs.includes('reconcileAiPath'), 'المصالحة موصولة بالتحميل');
  assert.ok(platformJs.includes("const profilePathActive = window.TawwarModelSettings.load().provider === 'profile'"),
    'وسم المفعّل الآن مشروط بمسار الملفات');
  assert.ok(platformJs.includes('المختار عند تفعيل مسار الملفات'), 'لا وسم مفعّل كاذب خارج مساره');
  assert.ok(platformJs.includes('اختيار أي مسار ينعكس فورًا'), 'اختيار المسار يُحفظ فورًا');
  assert.ok(!platformJs.includes('querySelector(\'input[name="modelProvider"][value="profile"]\').checked = true'),
    'زر مزود جاهز لا يحدد راديو دون تفعيل فعلي');
  assert.ok(!platformJs.includes('querySelector(\'input[name="modelProvider"][value="own"]\').checked = true'),
    'مثال نموذج خاص لا يحدد راديو دون تفعيل فعلي');
  assert.ok(platformJs.includes("provider: 'local'"), 'حذف آخر ملف يرجع للقالب المحلي');
});

check('بطاقات قديمة بارتفاع طبيعي في عمودين صريحين متوازنين مع بطاقة الوسيط', () => {
  assert.ok(html.includes('class="model-legacy"'), 'حاوية البطاقات القديمة');
  assert.strictEqual((html.match(/model-legacy-col/g) || []).length, 2, 'عمودان صريحان');
  assert.ok(html.includes('model-card model-card-local'), 'بطاقة القالب داخل التخطيط المتوازن');
  assert.strictEqual((html.match(/id="proxyUrl"/g) || []).length, 1, 'بطاقة وسيط واحدة داخل التوازن');
  assert.ok(css.includes('.model-card{min-height:0}'), 'لا ارتفاع مفروض يساوي البطاقات');
  assert.ok(css.includes('.model-legacy{grid-column:1/-1;display:flex;gap:14px'), 'عمودان متوازنان عند الواسع');
  assert.ok(css.includes('@media(max-width:860px)'), 'عمود واحد عند الضيق');
  assert.ok(css.includes('.model-legacy-col{display:contents}'), 'ترتيب واحد عند الهاتف');
  assert.ok(!css.includes('.model-legacy{grid-column:1/-1;columns:'), 'لا أعمدة CSS متسلسلة تترك فراغ خلفية');
  // كل خيار وشرحه باقٍ، وClaude عبر الوسيط مشروح
  for (const marker of ['OpenRouter (الافتراضي المختار)', 'نموذجي الخاص (متوافق OpenAI)',
    'Claude عبر الوسيط الخلفي', 'قالب محلي بلا نموذج', 'ANTHROPIC_API_KEY']) {
    assert.ok(html.includes(marker), marker);
  }
});

check('أختام v37 وكسر كاش وعامل خدمة', () => {
  assert.ok(html.includes('>v37<') && html.includes('إصدار v37') && html.includes('مصلّح v37'));
  for (const a of ['platform.css', 'platform.js', 'platform-core.js', 'intelligence.js', 'accessibility.js']) {
    assert.ok(html.includes(a + '?v=v37'), a);
  }
  assert.ok(sw.includes('tawwar-shell-v37'));
  assert.ok(platformJs.includes("register('sw.js?v=v37'"));
});

console.log('model-consistency-v37: ' + passed + '/' + passed);
