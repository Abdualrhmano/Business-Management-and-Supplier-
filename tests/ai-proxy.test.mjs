import assert from 'node:assert';
import { createRequire } from 'node:module';
import { createHandler } from '../worker/ai-proxy.mjs';
const require = createRequire(import.meta.url);
const P = require('../public/platform-core.js');

const ORIGIN = 'https://abdualrhmano.github.io';
const env = { OPENROUTER_API_KEY: 'test-secret-not-real', RATE_LIMIT_PER_MINUTE: '2', DAILY_LIMIT: '10' };
let upstreamCalls = 0, lastAuth = '', failUpstream = false;
const fakeFetch = async (url, opts) => {
  upstreamCalls++; lastAuth = opts.headers.Authorization;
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

console.log('ai-proxy: all tests passed, upstreamCalls=' + upstreamCalls);
