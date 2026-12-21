import assert from 'node:assert';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { createHandler } from '../worker/ai-proxy.mjs';
const require = createRequire(import.meta.url);
const P = require('../public/platform-core.js');

// الافتراضي OpenRouter ونموذجه المجاني الأول في القائمة المسموحة الحالية
assert.strictEqual(P.MODEL_PROVIDERS[0].id, 'openrouter');
assert.strictEqual(P.normalizeModelSettings({}).provider, 'openrouter');
assert.strictEqual(P.normalizeModelSettings({}).openrouterMode, 'auto');
assert.strictEqual(P.OPENROUTER_DEFAULT_MODEL, 'meta-llama/llama-3.3-70b-instruct:free');
assert.deepStrictEqual(P.OPENROUTER_MODELS, ['meta-llama/llama-3.3-70b-instruct:free', 'openrouter/free', 'qwen/qwen3-coder:free']);
// ترحيل مرة واحدة: إعداد قديم محلي يصبح OpenRouter، واختيار صريح لاحق يبقى
const migrated = P.applyOpenRouterDefault({ provider: 'local' });
assert.strictEqual(migrated.provider, 'openrouter'); assert.strictEqual(migrated.openrouterDefaultApplied, true);
assert.strictEqual(P.applyOpenRouterDefault({ provider: 'local', openrouterDefaultApplied: true }).provider, 'local');
assert.strictEqual(P.applyOpenRouterDefault(null).provider, 'openrouter');
// سلسلة بدائل وأخطاء مفهومة
assert.deepStrictEqual(P.openrouterModelChain('openrouter/free'), ['openrouter/free', 'meta-llama/llama-3.3-70b-instruct:free', 'qwen/qwen3-coder:free']);
for (const [st, word] of [[401,'مرفوض'],[402,'رصيد'],[404,'غير متاح'],[429,'حد معدل'],[500,'خادم']])
  assert.ok(P.openrouterErrorHint(st).includes(word), 'hint ' + st);

// الوسيط: 429 على الافتراضي ثم نجاح البديل المجاني، دون تسريب
const ORIGIN = 'https://abdualrhmano.github.io';
const seen = [];
const fakeFetch = async (url, opts) => {
  const body = JSON.parse(opts.body); seen.push(body.model);
  if (body.model === P.OPENROUTER_DEFAULT_MODEL)
    return new Response(JSON.stringify({ error: { message: 'leak-secret' } }), { status: 429 });
  return new Response(JSON.stringify({ choices: [{ message: { content: ' رد البديل ' } }] }), { status: 200 });
};
const req = body => new Request('https://proxy.example/api/ai', { method: 'POST',
  headers: { Origin: ORIGIN, 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.9' },
  body: JSON.stringify(body) });
let h = createHandler({ fetch: fakeFetch });
let r = await h(req({ messages: [{ role: 'user', content: 'خطة' }] }), { OPENROUTER_API_KEY: 'test-not-real' });
assert.strictEqual(r.status, 200);
let j = await r.json();
assert.strictEqual(j.text, 'رد البديل'); assert.strictEqual(j.model, 'openrouter/free');
assert.strictEqual(j.fallbackFrom, P.OPENROUTER_DEFAULT_MODEL);
assert.deepStrictEqual(seen, [P.OPENROUTER_DEFAULT_MODEL, 'openrouter/free']);
assert.ok(!JSON.stringify(j).includes('leak') && !JSON.stringify(j).includes('test-not-real'));
// كل البدائل 429 => رسالة حد معدل واضحة
h = createHandler({ fetch: async () => new Response('{}', { status: 429 }) });
r = await h(req({ messages: [{ role: 'user', content: 'خطة' }] }), { OPENROUTER_API_KEY: 'test-not-real' });
assert.strictEqual(r.status, 429);
assert.strictEqual((await r.json()).error.code, 'upstream_rate_limited');
// مفتاح مرفوض على الوسيط => رسالة تحديث السر دون تسريب
h = createHandler({ fetch: async () => new Response(JSON.stringify({error:{message:'leak'}}), { status: 401 }) });
r = await h(req({ messages: [{ role: 'user', content: 'خطة' }] }), { OPENROUTER_API_KEY: 'test-not-real' });
assert.strictEqual(r.status, 502);
const errText = await r.text();
assert.ok(errText.includes('OPENROUTER_API_KEY') && !errText.includes('leak'));

// الواجهة: بطاقة OpenRouter أولًا بمسارين ومفتاح محلي وحذف، ولا مفتاح في النسخ
const index = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const orIdx = index.indexOf('value="openrouter"'), ownIdx = index.indexOf('value="own"');
assert.ok(orIdx > 0 && orIdx < ownIdx, 'openrouter card first');
for (const m of ['OpenRouter (الافتراضي المختار)', 'name="openrouterMode" value="proxy"', 'name="openrouterMode" value="direct"',
  'id="openrouterLocalKey"', 'id="openrouterDeleteKeyBtn"', 'ألغِ القديم المكشوف'])
  assert.ok(index.includes(m), 'marker ' + m);
const platformJs = fs.readFileSync(new URL('../public/platform.js', import.meta.url), 'utf8');
assert.ok(platformJs.includes('applyOpenRouterDefault') && platformJs.includes('auth/key'), 'default + test wired');
assert.ok(!/BACKUP_KEYS[^\n]*shop-openrouter-key/.test(platformJs), 'local key excluded from backup');
const shopJs = fs.readFileSync(new URL('../public/shop.js', import.meta.url), 'utf8');
assert.ok(shopJs.includes('applyOpenRouterDefault') && shopJs.includes('openrouterModelChain'), 'shop default wired');
const docs = fs.readFileSync(new URL('../docs/ai-proxy-deploy-ar.md', import.meta.url), 'utf8');
assert.ok(docs.includes('مفتاحًا جديدًا') && docs.includes('ألغِ المفتاح القديم المكشوف') && docs.includes('المسار 2'), 'docs steps');
console.log('openrouter-default: all tests passed');
