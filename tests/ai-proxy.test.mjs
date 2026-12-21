import assert from 'node:assert';
import { createRequire } from 'node:module';
import { createHandler } from '../worker/ai-proxy.mjs';
const require = createRequire(import.meta.url);
const P = require('../public/platform-core.js');

const ORIGIN = 'https://abdualrhmano.github.io';
const env = { OPENROUTER_API_KEY: 'test-secret-not-real', ANTHROPIC_API_KEY: 'test-anthropic-not-real', RATE_LIMIT_PER_MINUTE: '2' };
let upstreamCalls = 0, lastAuth = '', lastAnthropicKey = '', lastAnthropicBody = null, failUpstream = false;
const fakeFetch = async (url, opts) => {
  upstreamCalls++;
  if (url === 'https://api.anthropic.com/v1/messages') {
    lastAnthropicKey = opts.headers['x-api-key'];
    assert.strictEqual(opts.headers['anthropic-version'], '2023-06-01');
    lastAnthropicBody = JSON.parse(opts.body);
    if (failUpstream) return new Response(JSON.stringify({ error: { message: 'leak test-anthropic-not-real' } }), { status: 500 });
    return new Response(JSON.stringify({ content: [{ type: 'text', text: ' رد Claude ' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  lastAuth = opts.headers.Authorization;
  assert.strictEqual(url, 'https://openrouter.ai/api/v1/chat/completions');
  const body = JSON.parse(opts.body);
  assert.ok(body.messages.length >= 1);
  if (failUpstream) return new Response(JSON.stringify({ error: { message: 'leak test-secret-not-real prompt' } }), { status: 500 });
  return new Response(JSON.stringify({ choices: [{ message: { content: ' رد النموذج ' } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
const req = (body, origin = ORIGIN, path = '/api/ai', method = 'POST') => new Request('https://proxy.example' + path, {
  method, headers: { Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.7' },
  body: method === 'POST' ? JSON.stringify(body) : undefined,
});
const good = { messages: [{ role: 'user', content: 'خطة تسويق' }] };

// نجاح + المفتاح يذهب للخادم فقط ولا يظهر في الرد
let h = createHandler({ fetch: fakeFetch });
let r = await h(req(good), env);
assert.strictEqual(r.status, 200);
let j = await r.json();
assert.strictEqual(j.text, 'رد النموذج');
assert.strictEqual(lastAuth, 'Bearer test-secret-not-real');
assert.ok(!JSON.stringify(j).includes('test-secret'), 'key never in response');
assert.strictEqual(r.headers.get('Access-Control-Allow-Origin'), ORIGIN);

// health دون أسرار
r = await h(req(null, ORIGIN, '/health', 'GET'), env);
j = await r.json();
assert.strictEqual(j.ok, true); assert.strictEqual(j.aiConfigured, true);
assert.ok(!JSON.stringify(j).includes('test-secret'));

// CORS مرفوض
r = await h(req(good, 'https://evil.example'), env);
assert.strictEqual(r.status, 403);

// نموذج غير مسموح
h = createHandler({ fetch: fakeFetch });
r = await h(req({ ...good, model: 'paid/expensive' }), env);
assert.strictEqual(r.status, 400);
assert.strictEqual((await r.json()).error.code, 'model_not_allowed');

// مدخل ضخم
h = createHandler({ fetch: fakeFetch });
r = await h(req({ messages: [{ role: 'user', content: 'x'.repeat(70000) }] }), env);
assert.strictEqual(r.status, 413);

// حد معدل لكل IP (2/دقيقة في بيئة الاختبار)
h = createHandler({ fetch: fakeFetch });
assert.strictEqual((await h(req(good), env)).status, 200);
assert.strictEqual((await h(req(good), env)).status, 200);
r = await h(req(good), env);
assert.strictEqual(r.status, 429);
assert.strictEqual((await r.json()).error.code, 'rate_limited');

// خطأ مزود دون تسريب مفتاح أو prompt
failUpstream = true;
h = createHandler({ fetch: fakeFetch });
r = await h(req(good), env);
assert.strictEqual(r.status, 502);
const errText = await r.text();
assert.ok(!errText.includes('test-secret') && !errText.includes('leak'), 'upstream error never leaked');
failUpstream = false;

// مفتاح إيقاف وغياب تهيئة
h = createHandler({ fetch: fakeFetch });
assert.strictEqual((await h(req(good), { ...env, AI_ENABLED: 'false' })).status, 503);
assert.strictEqual((await h(req(good), {})).status, 503);

// الواجهة: بناء طلب الوسيط ورفض غير HTTPS
assert.strictEqual(P.proxyEndpoint('https://x.workers.dev/'), 'https://x.workers.dev/api/ai');
assert.strictEqual(P.proxyEndpoint('https://x.workers.dev/api/ai'), 'https://x.workers.dev/api/ai');
assert.strictEqual(P.proxyEndpoint('http://evil.example'), '');
assert.strictEqual(P.proxyEndpoint(''), '');
const pr = P.buildProxyRequest({ proxyUrl: 'https://x.workers.dev', body: { model: 'm', messages: good.messages } });
assert.ok(!JSON.stringify(pr).match(/sk-or-|Authorization/), 'no auth in proxy request');
assert.strictEqual(P.parseProxyResponse({ ok: true, text: ' تمام ' }), 'تمام');
assert.throws(() => P.parseProxyResponse({ ok: false, error: { message: 'x' } }));

// Claude عبر الوسيط: مفتاح Anthropic على الخادم فقط، نظام منفصل، رد نصي
h = createHandler({ fetch: fakeFetch });
r = await h(req({ provider: 'claude', model: 'claude-sonnet-4-5', messages: [{ role: 'system', content: 'حرر' }, { role: 'user', content: 'حسّن' }] }), env);
assert.strictEqual(r.status, 200);
j = await r.json();
assert.strictEqual(j.text, 'رد Claude'); assert.strictEqual(j.provider, 'anthropic');
assert.strictEqual(lastAnthropicKey, 'test-anthropic-not-real');
assert.ok(!JSON.stringify(j).includes('test-anthropic'), 'anthropic key never in response');
assert.strictEqual(lastAnthropicBody.system, 'حرر');
assert.deepStrictEqual(lastAnthropicBody.messages, [{ role: 'user', content: 'حسّن' }]);
// health يوضح المزودين دون أسرار
r = await h(req(null, ORIGIN, '/health', 'GET'), env);
j = await r.json();
assert.deepStrictEqual(j.providers, { openrouter: true, anthropic: true });
assert.ok(!JSON.stringify(j).includes('test-'));
// نموذج Claude غير مسموح + مزود غير مهيأ
h = createHandler({ fetch: fakeFetch });
r = await h(req({ provider: 'anthropic', model: 'claude-unknown', messages: good.messages }), env);
assert.strictEqual(r.status, 400);
h = createHandler({ fetch: fakeFetch });
r = await h(req({ provider: 'anthropic', messages: good.messages }), { OPENROUTER_API_KEY: 'x' });
assert.strictEqual(r.status, 503);
assert.strictEqual((await r.json()).error.code, 'provider_not_configured');
// خطأ Claude دون تسريب
failUpstream = true;
h = createHandler({ fetch: fakeFetch });
r = await h(req({ provider: 'claude', messages: good.messages }), env);
assert.strictEqual(r.status, 502);
assert.ok(!(await r.text()).includes('test-anthropic'), 'anthropic upstream error never leaked');
failUpstream = false;
// طلب وسيط Claude من الواجهة بلا مفتاح + نموذج خاص
const cpr = P.buildProxyRequest({ proxyUrl: 'https://x.workers.dev', provider: 'claude', model: 'claude-haiku-4-5', body: { messages: good.messages } });
assert.strictEqual(cpr.body.provider, 'anthropic');
assert.ok(!JSON.stringify(cpr).match(/api[_-]?key|Authorization/i));
assert.strictEqual(P.ownModelEndpoint('http://localhost:11434/v1', 'chat'), 'http://localhost:11434/v1/chat/completions');
assert.ok(P.modelErrorHint(new Error('Failed to fetch'), 'http://localhost:11434/v1', 'https:').includes('CORS'));

console.log('ai-proxy: all tests passed, upstreamCalls=' + upstreamCalls);
