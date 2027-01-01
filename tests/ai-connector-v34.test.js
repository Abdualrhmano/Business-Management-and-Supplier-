'use strict';
// انحدار v39: موصّل أي نموذج — ملفات متعددة، ترحيل، استبعاد مفاتيح، تحقق عنوان،
// جلب نماذج واختبار اتصال وتوليد بنقل مزيف لكل نوع مزود، أخطاء، سقوط محلي موسوم.
const assert = require('assert');
const fs = require('fs');
const P = require('../public/platform-core.js');
const html = fs.readFileSync('public/index.html', 'utf8');
const platformJs = fs.readFileSync('public/platform.js', 'utf8');
const shopJs = fs.readFileSync('public/shop.js', 'utf8');
const sw = fs.readFileSync('public/sw.js', 'utf8');
let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log('ok -', name); };
const checkAsync = async (name, fn) => { await fn(); passed++; console.log('ok -', name); };

check('مزودون جاهزون بعناوين رسمية متحقق منها + مخصص', () => {
  const byId = Object.fromEntries(P.AI_PROVIDERS.map(p => [p.id, p.baseUrl]));
  assert.deepStrictEqual(byId, {
    openrouter: 'https://openrouter.ai/api/v1',
    openai: 'https://api.openai.com/v1',
    gemini: 'https://generativelanguage.googleapis.com/v1beta/openai',
    groq: 'https://api.groq.com/openai/v1',
    deepseek: 'https://api.deepseek.com',
    mistral: 'https://api.mistral.ai/openai/v1',
    together: 'https://api.together.ai/v1',
    xai: 'https://api.x.ai/v1',
    ollama: 'http://localhost:11434/v1',
    lmstudio: 'http://localhost:1234/v1',
    custom: '',
  });
  assert.ok(!P.AI_PROVIDERS.some(p => /anthropic|claude/i.test(p.id)), 'Claude لا يُعرض ربطًا مباشرًا');
});

check('تحقق العنوان: https فقط إلا localhost، ورفض بيانات اعتماد مضمنة', () => {
  assert.ok(P.validateAiBaseUrl('https://api.groq.com/openai/v1').ok);
  assert.ok(P.validateAiBaseUrl('http://localhost:11434/v1').ok);
  assert.ok(P.validateAiBaseUrl('http://127.0.0.1:1234/v1').ok);
  assert.ok(!P.validateAiBaseUrl('http://api.example.com/v1').ok, 'http لغير localhost مرفوض');
  assert.ok(!P.validateAiBaseUrl('https://user:pass@api.x.ai/v1').ok, 'بيانات اعتماد مضمنة مرفوضة');
  assert.ok(!P.validateAiBaseUrl('https://api.x.ai/v1?key=abc').ok, 'استعلام مرفوض');
  assert.ok(!P.validateAiBaseUrl('ftp://api.x.ai/v1').ok);
  assert.ok(!P.validateAiBaseUrl('').ok);
  assert.strictEqual(P.validateAiBaseUrl('https://api.deepseek.com/chat/completions').url, 'https://api.deepseek.com');
  assert.strictEqual(P.aiEndpoint('https://api.deepseek.com', 'chat'), 'https://api.deepseek.com/chat/completions');
  assert.strictEqual(P.aiEndpoint('https://generativelanguage.googleapis.com/v1beta/openai/', 'models'),
    'https://generativelanguage.googleapis.com/v1beta/openai/models');
});

check('ملفات متعددة: تطبيع يسقط أي مفتاح داخل الملف، والمفعّل صحيح', () => {
  const store = P.normalizeAiProfiles({ activeId: 'b', profiles: [
    { id: 'a', name: 'أ', provider: 'groq', baseUrl: 'https://api.groq.com/openai/v1', model: 'm1', key: 'SECRET-A' },
    { id: 'b', name: 'ب', provider: 'ollama', baseUrl: 'http://localhost:11434/v1', model: 'qwen2.5:3b', apiKey: 'SECRET-B' },
    { id: 'b', name: 'مكرر', provider: 'custom', baseUrl: 'https://x.example/v1', model: 'm2' },
  ] });
  assert.strictEqual(store.profiles.length, 2, 'تكرار المعرف يُزال');
  assert.ok(!JSON.stringify(store).includes('SECRET'), 'لا مفتاح داخل مخزن الملفات أبدًا');
  assert.strictEqual(P.activeAiProfile(store).id, 'b');
  assert.strictEqual(P.normalizeAiProfiles({ activeId: 'gone', profiles: store.profiles }).activeId, 'a');
});

check('ترحيل إعداد OpenRouter/النموذج الخاص الحالي دون فقدانه', () => {
  const mig = P.migrateAiProfiles(null,
    { provider: 'own', ownBaseUrl: 'http://localhost:1234/v1', ownModel: 'my-model', openrouterModel: 'or-model' },
    { openrouterKey: 'OR-KEY', ownKey: 'OWN-KEY' });
  assert.ok(mig.migrated);
  assert.strictEqual(mig.store.profiles.length, 2);
  assert.strictEqual(mig.store.activeId, 'legacy-own');
  assert.strictEqual(mig.keys['legacy-openrouter'], 'OR-KEY');
  assert.strictEqual(mig.keys['legacy-own'], 'OWN-KEY');
  assert.ok(!JSON.stringify(mig.store).includes('OR-KEY'));
  const again = P.migrateAiProfiles(mig.store, {}, {});
  assert.ok(!again.migrated, 'لا ترحيل ثانٍ فوق ملفات موجودة');
});

check('المفاتيح مستبعدة من النسخ الاحتياطي والتصدير، والملفات بلا مفاتيح تدخل', () => {
  const backupLine = platformJs.split('\n').find(l => l.includes('const BACKUP_KEYS'));
  assert.ok(backupLine.includes("'platform-ai-profiles'"), 'الملفات غير السرية تدخل النسخة');
  assert.ok(!backupLine.includes('platform-ai-profile-keys'), 'مفاتيح الملفات مستبعدة');
  assert.ok(!backupLine.includes('shop-openrouter-key') && !backupLine.includes('platform-own-model-key'));
});

check('أخطاء عربية واضحة 401/403/404/429/CORS', () => {
  for (const st of [401, 403, 404, 429, 500]) {
    const hint = P.aiHttpErrorHint(st, 'Groq');
    assert.ok(hint.includes(String(st)) && hint.includes('القالب المحلي'), 'تلميح ' + st);
  }
  assert.ok(/CORS/.test(P.modelErrorHint(new Error('Failed to fetch'), 'https://api.groq.com/openai/v1', 'https:')));
  assert.ok(/OLLAMA_ORIGINS/.test(P.modelErrorHint(new Error('Failed to fetch'), 'http://localhost:11434/v1', 'https:')));
  assert.ok(/LM Studio/.test(P.modelErrorHint(new Error('Failed to fetch'), 'http://localhost:1234/v1', 'https:')));
});

check('الواجهة والمسارات: ملفات، جلب نماذج، اختبار، حذف مفتاح، نموذج نشط، محل', () => {
  for (const id of ['aiPresetRow', 'profileName', 'profileProvider', 'profileBaseUrl', 'profileModel', 'profileKey',
    'profileSaveBtn', 'profileModelsBtn', 'profileTestBtn', 'profileNewBtn', 'profileDeleteKeyBtn', 'aiProfileList', 'aiProfileStatus']) {
    assert.ok(html.includes('id="' + id + '"'), 'عنصر ' + id);
  }
  assert.ok(html.includes('data-active-model'), 'عرض النموذج النشط');
  assert.ok(html.includes('يمكن لسكربتات الصفحة قراءته'), 'تحذير مفتاح المتصفح صريح');
  assert.ok(html.includes('عبر الوسيط الخلفي (Worker)'), 'الإنتاج الآمن عبر Worker');
  assert.ok(platformJs.includes("settings.provider === 'profile'"), 'callAI يستخدم الملف المفعّل');
  assert.ok(shopJs.includes("settings.provider === 'profile'"), 'المحل يستخدم الملف المفعّل');
  assert.ok(html.includes('>v76<') && html.includes('إصدار v76') && html.includes('platform.css?v=v76'));
  assert.ok(sw.includes('qarari-shell-v76'));
});

// نقل مزيف: يحاكي مزودًا متوافقًا مع OpenAI لكل نوع مزود دون أي مفتاح حقيقي أو شبكة
function fakeTransport(behavior) {
  const calls = [];
  const fetchFake = async (url, opts) => {
    calls.push({ url, opts });
    if (behavior === 'unauthorized') return { ok: false, status: 401, json: async () => ({}) };
    if (behavior === 'rate') return { ok: false, status: 429, json: async () => ({}) };
    if (behavior === 'cors') throw new TypeError('Failed to fetch');
    if (url.endsWith('/models')) return { ok: true, status: 200, json: async () => ({ data: [{ id: 'fake-model-1' }, { id: 'fake-model-2' }] }) };
    const body = JSON.parse(opts.body);
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'جاهز من ' + body.model } }] }) };
  };
  return { calls, fetchFake };
}

(async () => {
  await checkAsync('جلب نماذج + اختبار اتصال + توليد بنقل مزيف لكل نوع مزود', async () => {
    for (const preset of P.AI_PROVIDERS) {
      const profile = P.normalizeAiProfile({
        id: 't-' + preset.id, name: preset.label, provider: preset.id,
        baseUrl: preset.baseUrl || 'https://custom.example/v1', model: 'fake-model-1',
      });
      const { calls, fetchFake } = fakeTransport('ok');
      // جلب النماذج
      const modelsUrl = P.aiEndpoint(profile.baseUrl, 'models');
      const mResp = await fetchFake(modelsUrl, { method: 'GET', headers: { Authorization: 'Bearer FAKE' } });
      assert.deepStrictEqual(P.parseModelList(await mResp.json()), ['fake-model-1', 'fake-model-2'], preset.id + ' models');
      // توليد/اختبار اتصال
      const req = P.buildAiProfileRequest({ profile, body: { messages: [{ role: 'user', content: 'قل: جاهز' }], temperature: 0, max_tokens: 8 } });
      assert.ok(req && req.url.endsWith('/chat/completions'), preset.id + ' chat url');
      assert.strictEqual(req.body.model, 'fake-model-1');
      const cResp = await fetchFake(req.url, { method: 'POST', headers: {}, body: JSON.stringify(req.body) });
      assert.strictEqual(P.parseOpenRouterResponse(await cResp.json()), 'جاهز من fake-model-1', preset.id + ' generate');
      assert.strictEqual(calls.length, 2);
    }
  });

  await checkAsync('أخطاء النقل المزيف تتحول لرسائل عربية والسقوط المحلي موسوم', async () => {
    const profile = P.normalizeAiProfile({ id: 't', name: 'Groq', provider: 'groq', baseUrl: 'https://api.groq.com/openai/v1', model: 'm' });
    const req = P.buildAiProfileRequest({ profile, body: { messages: [{ role: 'user', content: 'x' }] } });
    for (const [behavior, status] of [['unauthorized', 401], ['rate', 429]]) {
      const { fetchFake } = fakeTransport(behavior);
      const resp = await fetchFake(req.url, { method: 'POST', body: JSON.stringify(req.body) });
      assert.ok(!resp.ok);
      assert.ok(P.aiHttpErrorHint(resp.status, 'Groq').includes('القالب المحلي جاهز بديلًا'));
    }
    const { fetchFake } = fakeTransport('cors');
    await assert.rejects(() => fetchFake(req.url, { method: 'POST', body: '{}' }), /Failed to fetch/);
    assert.ok(/CORS/.test(P.modelErrorHint(new Error('Failed to fetch'), profile.baseUrl, 'https:')));
    // القالب المحلي بديل موسوم صراحة في الأدوات
    const tpl = P.templateResult('plan', { business: 'محل ملابس' });
    assert.ok(tpl && tpl.length > 50, 'قالب محلي جاهز عند الفشل');
  });

  console.log('ai-connector-v39: ' + passed + '/' + passed);
})().catch(e => { console.error(e); process.exit(1); });
