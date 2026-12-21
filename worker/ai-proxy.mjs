// وسيط ذكاء خلفي لمنصة «طوّر شغلك» — Cloudflare Worker أو Express.
// المفاتيح أسرار خادم فقط (OPENROUTER_API_KEY و/أو ANTHROPIC_API_KEY في متغيرات البيئة المشفرة)،
// لا يصل للمتصفح ولا يُسجَّل، ولا تُسجَّل الـprompts. النقل HTTPS من المنصة.
const DEFAULT_ORIGINS = ['https://abdualrhmano.github.io'];
const DEFAULT_MODELS = [
  'meta-llama/llama-3.3-70b-instruct:free',
  'openrouter/free',
  'qwen/qwen3-coder:free',
];
const DEFAULT_CLAUDE_MODELS = ['claude-sonnet-4-5', 'claude-haiku-4-5', 'claude-opus-4-5'];
const UPSTREAMS = {
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
  anthropic: 'https://api.anthropic.com/v1/messages',
};

const csv = (v, d) => {
  const list = String(v == null ? '' : v).split(',').map(x => x.trim()).filter(Boolean);
  return list.length ? list : d;
};
const intIn = (v, d, min, max) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d;
};

export function createHandler(deps = {}) {
  const upstreamFetch = deps.fetch || ((...a) => fetch(...a));
  const now = deps.now || (() => Date.now());
  const perIp = new Map(); // تقريبي داخل نسخة التشغيل الواحدة
  let dayKey = '', dayCount = 0;

  function config(env) {
    return {
      keys: { openrouter: env.OPENROUTER_API_KEY || '', anthropic: env.ANTHROPIC_API_KEY || '' },
      origins: csv(env.ALLOWED_ORIGINS, DEFAULT_ORIGINS),
      models: { openrouter: csv(env.ALLOWED_MODELS, DEFAULT_MODELS), anthropic: csv(env.ALLOWED_CLAUDE_MODELS, DEFAULT_CLAUDE_MODELS) },
      perMinute: intIn(env.RATE_LIMIT_PER_MINUTE, 10, 1, 120),
      daily: intIn(env.DAILY_LIMIT, 200, 1, 100000),
      maxBody: intIn(env.MAX_BODY_BYTES, 131072, 4096, 1048576),
      maxPrompt: intIn(env.MAX_PROMPT_CHARS, 60000, 1000, 200000),
      maxTokens: intIn(env.MAX_TOKENS, 4000, 64, 8000),
      timeoutMs: intIn(env.TIMEOUT_MS, 45000, 1000, 120000),
      enabled: String(env.AI_ENABLED == null ? 'true' : env.AI_ENABLED).toLowerCase() !== 'false',
    };
  }
  function json(status, body, origin) {
    const h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    if (origin) { h['Access-Control-Allow-Origin'] = origin; h['Vary'] = 'Origin'; }
    return new Response(JSON.stringify(body), { status, headers: h });
  }
  const fail = (status, code, message, origin) => json(status, { ok: false, error: { code, message } }, origin);

  return async function handle(request, env = {}) {
    const cfg = config(env);
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const originOk = cfg.origins.includes(origin);

    if (url.pathname === '/health' || url.pathname === '/api/health') {
      if (request.method !== 'GET') return fail(405, 'method_not_allowed', 'الطريقة غير مسموحة.', originOk ? origin : '');
      return json(200, { ok: true, service: 'tawwar-ai-proxy',
        aiConfigured: Boolean(cfg.keys.openrouter || cfg.keys.anthropic),
        providers: { openrouter: Boolean(cfg.keys.openrouter), anthropic: Boolean(cfg.keys.anthropic) },
        aiEnabled: cfg.enabled }, originOk ? origin : '');
    }
    if (url.pathname !== '/api/ai') return fail(404, 'not_found', 'المسار غير موجود.', originOk ? origin : '');

    if (request.method === 'OPTIONS') {
      if (!originOk) return fail(403, 'origin_not_allowed', 'الأصل غير مسموح.');
      return new Response(null, { status: 204, headers: {
        'Access-Control-Allow-Origin': origin, 'Vary': 'Origin',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '600', 'Cache-Control': 'no-store',
      } });
    }
    if (request.method !== 'POST') return fail(405, 'method_not_allowed', 'الطريقة غير مسموحة.', originOk ? origin : '');
    if (!originOk) return fail(403, 'origin_not_allowed', 'الأصل غير مسموح.');
    if (!cfg.enabled) return fail(503, 'ai_disabled', 'الذكاء متوقف مؤقتًا من الإدارة.', origin);

    const declared = Number(request.headers.get('Content-Length') || 0);
    if (declared > cfg.maxBody) return fail(413, 'body_too_large', 'الطلب كبير جدًا.', origin);
    let raw;
    try { raw = await request.text(); } catch (_) { return fail(400, 'bad_body', 'تعذّرت قراءة الطلب.', origin); }
    if (new TextEncoder().encode(raw).length > cfg.maxBody) return fail(413, 'body_too_large', 'الطلب كبير جدًا.', origin);
    let body;
    try { body = JSON.parse(raw); } catch (_) { return fail(400, 'bad_json', 'الطلب ليس JSON صالحًا.', origin); }

    const messages = body && body.messages;
    if (!Array.isArray(messages) || messages.length < 1 || messages.length > 8) {
      return fail(400, 'bad_messages', 'الرسائل غير صالحة.', origin);
    }
    let promptChars = 0;
    for (const m of messages) {
      if (!m || !['system', 'user', 'assistant'].includes(m.role) || typeof m.content !== 'string' || !m.content.trim()) {
        return fail(400, 'bad_messages', 'الرسائل غير صالحة.', origin);
      }
      promptChars += m.content.length;
    }
    if (promptChars > cfg.maxPrompt) return fail(413, 'prompt_too_large', 'النص طويل جدًا.', origin);

    const provider = body.provider === 'anthropic' || body.provider === 'claude' ? 'anthropic' : 'openrouter';
    if (!cfg.keys[provider]) return fail(503, 'provider_not_configured',
      provider === 'anthropic' ? 'Claude غير مهيأ على الوسيط بعد: ضع ANTHROPIC_API_KEY كسر على الخادم.' : 'OpenRouter غير مهيأ على الوسيط بعد: ضع OPENROUTER_API_KEY كسر على الخادم.', origin);
    const model = typeof body.model === 'string' && body.model.trim() ? body.model.trim() : cfg.models[provider][0];
    if (!cfg.models[provider].includes(model)) return fail(400, 'model_not_allowed', 'النموذج غير مسموح لهذا المزود على الوسيط.', origin);
    const temperature = Number.isFinite(body.temperature) ? Math.min(1.5, Math.max(0, body.temperature)) : 0.7;
    const maxTokens = intIn(body.max_tokens, 1600, 64, cfg.maxTokens);

    // حدود تقريبية: لكل IP في الدقيقة + حد يومي عام (داخل نسخة التشغيل)
    const ip = (deps.getClientIp && deps.getClientIp(request)) ||
      request.headers.get('CF-Connecting-IP') ||
      String(request.headers.get('X-Forwarded-For') || '').split(',')[0].trim() || 'unknown';
    const t = now();
    const today = new Date(t).toISOString().slice(0, 10);
    if (today !== dayKey) { dayKey = today; dayCount = 0; }
    if (dayCount >= cfg.daily) return fail(429, 'daily_limit', 'وصلنا حد اليوم، جرّب بكرة أو استخدم القالب المحلي.', origin);
    const entry = perIp.get(ip) || { count: 0, start: t };
    if (t - entry.start >= 60000) { entry.count = 0; entry.start = t; }
    if (entry.count >= cfg.perMinute) return fail(429, 'rate_limited', 'طلبات كتير بسرعة، استنى دقيقة.', origin);
    entry.count += 1; perIp.set(ip, entry); dayCount += 1;
    if (perIp.size > 5000) { // تنظيف خفيف حتى لا تنمو الذاكرة بلا حد
      for (const [k, v] of perIp) if (t - v.start >= 60000) perIp.delete(k);
    }

    // OpenRouter الافتراضي: عند حد المعدل/غياب النموذج جرّب البدائل المجانية المسموحة بالترتيب
    const modelChain = provider === 'openrouter'
      ? [model, ...cfg.models.openrouter.filter(m => m !== model)] : [model];
    let lastStatus = 0;
    for (const tryModel of modelChain) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);
      let upstream;
      try {
        if (provider === 'anthropic') {
          const system = messages.filter(m => m.role === 'system').map(m => m.content).join('\n');
          const chat = messages.filter(m => m.role !== 'system');
          upstream = await upstreamFetch(UPSTREAMS.anthropic, {
            method: 'POST', signal: controller.signal,
            headers: { 'Content-Type': 'application/json', 'x-api-key': cfg.keys.anthropic, 'anthropic-version': '2023-06-01' },
            body: JSON.stringify({ model: tryModel, max_tokens: maxTokens, temperature, ...(system ? { system } : {}), messages: chat }),
          });
        } else {
          upstream = await upstreamFetch(UPSTREAMS.openrouter, {
            method: 'POST', signal: controller.signal,
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.keys.openrouter, 'HTTP-Referer': origin, 'X-Title': 'Tawwar Shoghlak' },
            body: JSON.stringify({ model: tryModel, messages, temperature, max_tokens: maxTokens }),
          });
        }
      } catch (_) {
        return fail(502, 'upstream_unreachable', 'تعذّر الوصول لمزود النموذج، جرّب تاني أو استخدم القالب المحلي.', origin);
      } finally { clearTimeout(timer); }
      if (!upstream.ok) {
        lastStatus = upstream.status;
        // لا نمرر نص خطأ المزود أبدًا حتى لا يتسرب شيء؛ البديل فقط عند 429/404
        if (provider === 'openrouter' && (upstream.status === 429 || upstream.status === 404)) continue;
        break;
      }
      let data;
      try { data = await upstream.json(); } catch (_) { return fail(502, 'upstream_bad_response', 'رد المزود غير مفهوم.', origin); }
      const text = provider === 'anthropic'
        ? (data && Array.isArray(data.content) ? data.content.filter(b => b && b.type === 'text').map(b => b.text).join('') : '')
        : (data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content);
      if (!text || !String(text).trim()) return fail(502, 'upstream_empty', 'النموذج رجّع ردًا فارغًا.', origin);
      return json(200, { ok: true, text: String(text).trim(), model: tryModel, provider,
        ...(tryModel !== model ? { fallbackFrom: model } : {}) }, origin);
    }
    if (provider === 'openrouter' && lastStatus === 429)
      return fail(429, 'upstream_rate_limited', 'حد معدل OpenRouter حتى بعد تجربة البدائل المجانية — استنى دقيقة وجرّب تاني، أو استخدم القالب المحلي.', origin);
    if (provider === 'openrouter' && (lastStatus === 401 || lastStatus === 403))
      return fail(502, 'upstream_auth', 'مفتاح OpenRouter على الوسيط مرفوض — حدّث OPENROUTER_API_KEY كسر على الخادم بمفتاح جديد، أو استخدم القالب المحلي.', origin);
    if (provider === 'openrouter' && lastStatus === 404)
      return fail(502, 'upstream_model', 'نماذج OpenRouter المسموحة غير متاحة الآن — جرّب بعد قليل، أو استخدم القالب المحلي.', origin);
    return fail(502, 'upstream_error', 'مزود النموذج رد بخطأ، جرّب تاني أو استخدم القالب المحلي.', origin);
  };
}

const handler = createHandler();
export default { fetch: (request, env) => handler(request, env) };
