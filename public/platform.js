(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const AI_KEY = 'shop-openrouter-key', AI_MODEL = 'shop-openrouter-model', HIST = 'platform-results', FORM = 'platform-form';
  let toolId = 'plan', lastResult = '', lastTitle = '';
  // الذكاء بمسارات: نموذج خاص متوافق OpenAI / Claude وOpenRouter عبر وسيط خلفي / قالب محلي
  const MODEL_SETTINGS = 'platform-model-settings', OWN_KEY = 'platform-own-model-key';
  function loadModelSettings() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(MODEL_SETTINGS) || 'null'); } catch (_) {}
    // الافتراضي OpenRouter بأمر المستخدم؛ ترحيل مرة واحدة للإعدادات القديمة ثم يُحفظ العلم
    let clean = PlatformCore.applyOpenRouterDefault(saved || {});
    // مصالحة v35 مرة واحدة: المسار النشط مصدره provider وحده (انظر reconcileAiPath)
    let rawStore = null;
    try { rawStore = JSON.parse(localStorage.getItem('platform-ai-profiles') || 'null'); } catch (_) {}
    const rec = PlatformCore.reconcileAiPath(clean, rawStore);
    clean = rec.settings;
    if (!saved || !saved.openrouterDefaultApplied || rec.changed) {
      try { localStorage.setItem(MODEL_SETTINGS, JSON.stringify(clean)); } catch (_) {}
    }
    return clean;
  }
  function saveModelSettings(settings) {
    const clean = PlatformCore.normalizeModelSettings(settings);
    try { localStorage.setItem(MODEL_SETTINGS, JSON.stringify(clean)); } catch (_) {}
    return clean;
  }
  // ملفات ربط أي نموذج v34: الملفات (بلا مفاتيح) في platform-ai-profiles وتدخل النسخ الاحتياطي،
  // والمفاتيح وحدها في platform-ai-profile-keys المستبعد من النسخ والتصدير دائمًا.
  const PROFILE_STORE = 'platform-ai-profiles', PROFILE_KEYS = 'platform-ai-profile-keys';
  function loadAiProfiles() {
    let store = null, keys = {};
    try { store = JSON.parse(localStorage.getItem(PROFILE_STORE) || 'null'); } catch (_) {}
    try { keys = JSON.parse(localStorage.getItem(PROFILE_KEYS) || '{}') || {}; } catch (_) {}
    if (!store || !Array.isArray(store.profiles) || !store.profiles.length) {
      const mig = PlatformCore.migrateAiProfiles(store, loadModelSettings(), {
        openrouterKey: localStorage.getItem(AI_KEY) || '', ownKey: localStorage.getItem(OWN_KEY) || '',
      });
      store = mig.store;
      keys = { ...mig.keys, ...keys };
      // ترحيل جديد: الملف المكافئ المفعّل هو المسار النشط نفسه فلا تناقض من أول فتح
      const rec = PlatformCore.reconcileAiPath(loadModelSettings(), store);
      if (rec.changed) { try { localStorage.setItem(MODEL_SETTINGS, JSON.stringify(rec.settings)); } catch (_) {} }
      try {
        localStorage.setItem(PROFILE_STORE, JSON.stringify(store));
        localStorage.setItem(PROFILE_KEYS, JSON.stringify(keys));
      } catch (_) {}
    }
    return { store: PlatformCore.normalizeAiProfiles(store), keys };
  }
  function saveAiProfiles(store, keys) {
    const clean = PlatformCore.normalizeAiProfiles(store);
    try {
      localStorage.setItem(PROFILE_STORE, JSON.stringify(clean));
      if (keys) localStorage.setItem(PROFILE_KEYS, JSON.stringify(keys));
    } catch (_) {}
    refreshActiveModelLabels();
    return clean;
  }
  function activeModelLabel() {
    const settings = loadModelSettings();
    if (settings.provider === 'profile') {
      const { store } = loadAiProfiles();
      const p = PlatformCore.activeAiProfile(store);
      return p ? ('النموذج النشط: ' + p.name + ' — ' + (p.model || 'بلا اسم نموذج بعد')) : 'النموذج النشط: ملف ربط (لا ملف مفعّل بعد)';
    }
    if (settings.provider === 'openrouter') return 'النموذج النشط: OpenRouter — ' + settings.openrouterModel;
    if (settings.provider === 'own') return 'النموذج النشط: نموذجي الخاص — ' + settings.ownModel;
    if (settings.provider === 'claude') return 'النموذج النشط: Claude عبر الوسيط — ' + settings.claudeModel;
    return 'النموذج النشط: قالب محلي بلا نموذج';
  }
  function refreshActiveModelLabels() {
    try {
      const label = activeModelLabel();
      document.querySelectorAll('[data-active-model]').forEach(el => { el.textContent = label; });
    } catch (_) {}
  }
  async function fetchAiModels(profile, key, signal) {
    const p = PlatformCore.normalizeAiProfile(profile || {});
    const url = PlatformCore.aiEndpoint(p.baseUrl, 'models');
    if (!url) throw new Error(PlatformCore.validateAiBaseUrl(p.baseUrl).error || 'العنوان الأساسي غير صالح.');
    const headers = {};
    if (key) headers.Authorization = 'Bearer ' + key;
    let resp;
    try { resp = await fetchWithTimeout(url, { method: 'GET', headers }, 20000, signal); }
    catch (e) { throw new Error(PlatformCore.modelErrorHint(e, p.baseUrl, location.protocol)); }
    if (!resp.ok) throw new Error(PlatformCore.aiHttpErrorHint(resp.status, PlatformCore.aiProviderById(p.provider).label) + ' (قائمة النماذج قد لا يدعمها هذا المزود — اكتب اسم النموذج يدويًا.)');
    return PlatformCore.parseModelList(await resp.json().catch(() => ({})));
  }
  // اختبار اتصال حقيقي برسالة قصيرة بلا أي بيانات نشاط، مع زمن الاستجابة
  async function testAiProfile(profile, key, signal) {
    const p = PlatformCore.normalizeAiProfile(profile || {});
    const v = PlatformCore.validateAiBaseUrl(p.baseUrl);
    if (!v.ok) throw new Error(v.error);
    if (!p.model) throw new Error('اكتب اسم النموذج أو اجلب قائمة النماذج واختر منها أولًا.');
    const req = PlatformCore.buildAiProfileRequest({ profile: p, body: {
      messages: [{ role: 'user', content: 'قل كلمة واحدة فقط: جاهز' }], temperature: 0, max_tokens: 8 } });
    const headers = { 'Content-Type': 'application/json' };
    if (key) headers.Authorization = 'Bearer ' + key;
    const t0 = Date.now();
    let resp;
    try { resp = await fetchWithTimeout(req.url, { method: 'POST', headers, body: JSON.stringify(req.body) }, 45000, signal); }
    catch (e) { throw new Error(PlatformCore.modelErrorHint(e, p.baseUrl, location.protocol)); }
    const ms = Date.now() - t0;
    if (!resp.ok) throw new Error(PlatformCore.aiHttpErrorHint(resp.status, PlatformCore.aiProviderById(p.provider).label));
    const text = PlatformCore.parseOpenRouterResponse(await resp.json().catch(() => ({})));
    return { ok: true, ms, model: p.model, message: 'متصل فعلًا بـ«' + p.name + '» — النموذج ' + p.model + ' رد في ' + ms + ' مللي ثانية: «' + String(text).slice(0, 60) + '». لم تُرسل أي بيانات نشاط.' };
  }
  async function fetchWithTimeout(url, opts, timeoutMs, signal) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('مهلة الاتصال انتهت')), timeoutMs || 60000);
    const onAbort = () => controller.abort(signal && signal.reason);
    if (signal) { if (signal.aborted) controller.abort(signal.reason); else signal.addEventListener('abort', onAbort, { once: true }); }
    try { return await fetch(url, { ...(opts || {}), signal: controller.signal }); }
    finally { clearTimeout(timer); if (signal) signal.removeEventListener('abort', onAbort); }
  }
  async function callAI(body, opts) {
    const o = opts || {};
    const settings = loadModelSettings();
    let hasSaved = false;
    try { hasSaved = !!localStorage.getItem(MODEL_SETTINGS); } catch (_) {}
    if (settings.provider === 'profile') {
      const { store, keys } = loadAiProfiles();
      const profile = PlatformCore.activeAiProfile(store);
      if (!profile) throw new Error('لا ملف ربط مفعّل بعد — أضف ملفًا في وجهة «نموذجي» وفعّله. القالب المحلي جاهز بديلًا.');
      const req = PlatformCore.buildAiProfileRequest({ profile, body });
      if (!req) throw new Error('ملف الربط «' + profile.name + '» ناقص: راجع العنوان الأساسي واسم النموذج في وجهة «نموذجي». القالب المحلي جاهز بديلًا.');
      const headers = { 'Content-Type': 'application/json' };
      const key = keys[profile.id] || '';
      if (key) headers.Authorization = 'Bearer ' + key;
      let resp;
      try { resp = await fetchWithTimeout(req.url, { method: 'POST', headers, body: JSON.stringify(req.body) }, o.timeoutMs || 90000, o.signal); }
      catch (e) { throw new Error(PlatformCore.modelErrorHint(e, profile.baseUrl, location.protocol)); }
      if (!resp.ok) throw new Error(PlatformCore.aiHttpErrorHint(resp.status, PlatformCore.aiProviderById(profile.provider).label));
      return PlatformCore.parseOpenRouterResponse(await resp.json());
    }
    if (settings.provider === 'own') {
      const req = PlatformCore.buildOwnModelRequest({ baseUrl: settings.ownBaseUrl, model: settings.ownModel, body });
      if (!req) throw new Error('رابط نموذجك الخاص غير صالح — راجعه في إعدادات النموذج.');
      const headers = { 'Content-Type': 'application/json' };
      const ownKey = localStorage.getItem(OWN_KEY) || '';
      if (ownKey) headers.Authorization = 'Bearer ' + ownKey;
      let resp;
      try { resp = await fetchWithTimeout(req.url, { method: 'POST', headers, body: JSON.stringify(req.body) }, o.timeoutMs || 90000, o.signal); }
      catch (e) { throw new Error(PlatformCore.modelErrorHint(e, settings.ownBaseUrl, location.protocol)); }
      if (!resp.ok) throw new Error('خادم نموذجك رد بخطأ HTTP ' + resp.status + ' — تأكد من اسم النموذج والمفتاح الاختياري. القالب المحلي جاهز بديلًا.');
      return PlatformCore.parseOpenRouterResponse(await resp.json());
    }
    if (settings.provider === 'openrouter') {
      const proxyUrl = settings.proxyUrl || window.TAWWAR_AI_PROXY_URL || '';
      const localKey = localStorage.getItem(AI_KEY) || '';
      const mode = settings.openrouterMode || 'auto';
      const useProxy = mode === 'proxy' || (mode === 'auto' && !!proxyUrl);
      if (useProxy) {
        const proxy = PlatformCore.buildProxyRequest({ proxyUrl, body, provider: 'openrouter', model: settings.openrouterModel });
        if (!proxy) throw new Error('مسار OpenRouter عبر الوسيط مختار لكن رابط Worker غير مضبوط — انشر الوسيط وضع رابطه في وجهة «نموذجي»، أو بدّل لمفتاحك المحلي للتجربة الفورية.');
        let resp;
        try { resp = await fetchWithTimeout(proxy.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(proxy.body) }, o.timeoutMs || 60000, o.signal); }
        catch (e) { throw new Error(PlatformCore.modelErrorHint(e, proxyUrl, location.protocol)); }
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) throw new Error(resp.status === 429 ? PlatformCore.openrouterErrorHint(429) : ((data.error && data.error.message) || PlatformCore.openrouterErrorHint(resp.status)));
        return PlatformCore.parseProxyResponse(data);
      }
      if (!localKey) throw new Error('OpenRouter هو الافتراضي لكنه يحتاج خطوة واحدة منك: ضع مفتاحك الجديد محليًا في وجهة «نموذجي» للتجربة الفورية، أو انشر الوسيط وضع رابط Worker للإنتاج. القالب المحلي يعمل الآن بديلًا.');
      // مفتاح محلي للتجربة: بدائل مجانية عند حد المعدل فقط
      let lastStatus = 0;
      for (const model of PlatformCore.openrouterModelChain(settings.openrouterModel)) {
        let resp;
        try {
          resp = await fetchWithTimeout('https://openrouter.ai/api/v1/chat/completions',
            { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + localKey, 'HTTP-Referer': location.href, 'X-Title': 'Qarari' },
              body: JSON.stringify({ ...body, model }) }, o.timeoutMs || 60000, o.signal);
        } catch (e) { throw new Error(PlatformCore.modelErrorHint(e, 'https://openrouter.ai', location.protocol)); }
        if (resp.ok) return PlatformCore.parseOpenRouterResponse(await resp.json());
        lastStatus = resp.status;
        if (resp.status !== 429 && resp.status !== 404) break;
      }
      throw new Error(PlatformCore.openrouterErrorHint(lastStatus));
    }
    if (settings.provider === 'claude') {
      const proxyUrl = settings.proxyUrl || window.TAWWAR_AI_PROXY_URL || '';
      const proxy = PlatformCore.buildProxyRequest({ proxyUrl, body, provider: 'claude', model: settings.claudeModel });
      if (!proxy) throw new Error('رابط الوسيط الخلفي غير مضبوط بعد — انشر الوسيط وضع رابطه في إعدادات النموذج، أو استخدم القالب المحلي.');
      let resp;
      try { resp = await fetchWithTimeout(proxy.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(proxy.body) }, o.timeoutMs || 60000, o.signal); }
      catch (e) { throw new Error(PlatformCore.modelErrorHint(e, proxyUrl, location.protocol)); }
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error((data.error && data.error.message) || 'HTTP ' + resp.status);
      return PlatformCore.parseProxyResponse(data);
    }
    return null; // قالب محلي صريح
  }
  // اختبار اتصال بلا أي بيانات نشاط: قائمة نماذج للخاص، وhealth للوسيط
  async function testModelConnection(settingsInput, signal) {
    const settings = PlatformCore.normalizeModelSettings(settingsInput || loadModelSettings());
    if (settings.provider === 'local') return { ok: true, message: 'القالب المحلي جاهز دائمًا دون اتصال.' };
    if (settings.provider === 'profile') {
      const { store, keys } = loadAiProfiles();
      const profile = PlatformCore.activeAiProfile(store);
      if (!profile) throw new Error('لا ملف ربط مفعّل بعد — أضف ملفًا وفعّله أولًا.');
      return testAiProfile(profile, keys[profile.id] || '', signal);
    }
    if (settings.provider === 'own') {
      const url = PlatformCore.ownModelEndpoint(settings.ownBaseUrl, 'models');
      if (!url) throw new Error('رابط نموذجك الخاص غير صالح.');
      const headers = {};
      const ownKey = localStorage.getItem(OWN_KEY) || '';
      if (ownKey) headers.Authorization = 'Bearer ' + ownKey;
      let resp;
      try { resp = await fetchWithTimeout(url, { method: 'GET', headers }, 15000, signal); }
      catch (e) { throw new Error(PlatformCore.modelErrorHint(e, settings.ownBaseUrl, location.protocol)); }
      if (!resp.ok) throw new Error('خادمك رد HTTP ' + resp.status + ' على قائمة النماذج — قد لا يدعمها أو يحتاج مفتاحًا. جرّب التوليد مباشرة أو راجع الإعدادات.');
      const models = PlatformCore.parseModelList(await resp.json().catch(() => ({})));
      return { ok: true, models, message: models.length
        ? 'متصل بنموذجك الخاص. النماذج المتاحة: ' + models.slice(0, 12).join('، ') + (models.includes(settings.ownModel) ? ' — ونموذجك المختار موجود.' : ' — تنبيه: نموذجك المختار ليس في القائمة.')
        : 'متصل بخادمك، لكنه لم يرجع قائمة نماذج مفهومة.' };
    }
    const proxyUrl = settings.proxyUrl || window.TAWWAR_AI_PROXY_URL || '';
    if (settings.provider === 'openrouter') {
      const localKey = localStorage.getItem(AI_KEY) || '';
      const mode = settings.openrouterMode || 'auto';
      const useProxy = mode === 'proxy' || (mode === 'auto' && !!proxyUrl);
      if (!useProxy) {
        if (!localKey) throw new Error('لا مفتاح OpenRouter محلي بعد ولا رابط وسيط — ضع مفتاحك الجديد في حقل المفتاح المحلي هنا للتجربة الفورية، أو انشر الوسيط للإنتاج.');
        let resp;
        try { resp = await fetchWithTimeout('https://openrouter.ai/api/v1/auth/key',
          { method: 'GET', headers: { Authorization: 'Bearer ' + localKey } }, 15000, signal); }
        catch (e) { throw new Error(PlatformCore.modelErrorHint(e, 'https://openrouter.ai', location.protocol)); }
        if (!resp.ok) throw new Error(PlatformCore.openrouterErrorHint(resp.status));
        const data = await resp.json().catch(() => ({}));
        const label = data && data.data && data.data.label ? ' (' + data.data.label + ')' : '';
        return { ok: true, message: 'مفتاح OpenRouter المحلي صالح' + label + ' — النموذج الافتراضي ' + settings.openrouterModel + '، وعند حد المعدل تُجرَّب البدائل المجانية. لم تُرسل أي بيانات نشاط.' };
      }
    }
    const endpoint = PlatformCore.proxyEndpoint(proxyUrl);
    if (!endpoint) throw new Error('رابط الوسيط غير مضبوط بعد — انشره وضع رابطه أولًا، أو بدّل OpenRouter لمفتاحك المحلي.');
    const healthUrl = endpoint.replace(/\/api\/ai$/, '/health');
    let resp;
    try { resp = await fetchWithTimeout(healthUrl, { method: 'GET' }, 15000, signal); }
    catch (e) { throw new Error(PlatformCore.modelErrorHint(e, proxyUrl, location.protocol)); }
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) throw new Error('الوسيط رد دون تأكيد سلامة — راجع رابط Worker ونشره.');
    const prov = settings.provider === 'claude' ? 'anthropic' : 'openrouter';
    const configured = data.providers ? !!data.providers[prov] : !!data.aiConfigured;
    return { ok: configured, message: configured
      ? 'الوسيط يعمل و' + (prov === 'anthropic' ? 'Claude' : 'OpenRouter') + ' مهيأ عليه بمفتاح سر على الخادم.'
      : 'الوسيط يعمل لكن ' + (prov === 'anthropic' ? 'ANTHROPIC_API_KEY' : 'OPENROUTER_API_KEY') + ' غير مضبوط كسر عليه بعد.' };
  }
  window.TawwarCallAI = callAI;
  window.TawwarModelSettings = { load: loadModelSettings, save: saveModelSettings, test: testModelConnection, OWN_KEY, AI_KEY,
    loadProfiles: loadAiProfiles, saveProfiles: saveAiProfiles, fetchModels: fetchAiModels, testProfile: testAiProfile,
    activeLabel: activeModelLabel, refreshActiveLabels: refreshActiveModelLabels, PROFILE_STORE, PROFILE_KEYS };
  refreshActiveModelLabels();
  const grid = $('#toolGrid');
  PlatformCore.TOOLS.forEach(t => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tool' + (t.id === toolId ? ' active' : ''); b.dataset.id = t.id;
    b.innerHTML = `<span class="ic" aria-hidden="true"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#${t.icon}"></use></svg></span><h3>${t.title}</h3><p>${t.desc}</p>`;
    b.onclick = () => { location.hash = '#/tool/' + t.id; };
    grid.appendChild(b);
  });
  // عرض Markdown آمن: عناوين وقوائم حقيقية، وكل نص يمر textContent فلا HTML خام من النموذج
  function renderMarkdownSafe(box, text) {
    box.textContent = '';
    const inline = (parent, str) => {
      String(str).split(/(\*\*[^*]+\*\*)/g).forEach(part => {
        if (/^\*\*[^*]+\*\*$/.test(part)) { const b = document.createElement('strong'); b.textContent = part.slice(2, -2); parent.appendChild(b); }
        else if (part) parent.appendChild(document.createTextNode(part.replace(/\*([^*]+)\*/g, '$1')));
      });
    };
    let list = null;
    String(text || '').split('\n').forEach(raw => {
      const line = raw.trim();
      if (!line) { list = null; return; }
      const h = line.match(/^(#{1,4})\s+(.*)$/);
      const li = line.match(/^[-*•]\s+(.*)$/) || line.match(/^\d+[).]\s+(.*)$/);
      if (h) { list = null; const el = document.createElement(h[1].length <= 2 ? 'h4' : 'h5'); el.className = 'md-h'; inline(el, h[2]); box.appendChild(el); }
      else if (li) {
        if (!list) { list = document.createElement('ul'); list.className = 'md-list'; box.appendChild(list); }
        const item = document.createElement('li'); inline(item, li[1]); list.appendChild(item);
      } else if (line.startsWith('>')) { list = null; const q = document.createElement('blockquote'); q.className = 'md-quote'; inline(q, line.replace(/^>\s*/, '')); box.appendChild(q); }
      else { list = null; const p = document.createElement('p'); p.className = 'md-p'; inline(p, line); box.appendChild(p); }
    });
  }
  const resultsByTool = {};
  function showResultBox(text, title) {
    const r = $('#result'); renderMarkdownSafe(r, text); r.classList.remove('empty');
    const lab = $('#resultToolLabel'); if (lab) lab.textContent = 'نتيجة: ' + title;
    $('#copyBtn').disabled = $('#dlBtn').disabled = false;
  }
  function selectTool(id, scroll) {
    toolId = id;
    document.querySelectorAll('.tool').forEach(el => el.classList.toggle('active', el.dataset.id === id));
    const t = PlatformCore.TOOLS.find(x => x.id === id);
    $('#formTitle').textContent = t.title;
    $('#formDesc').textContent = t.desc;
    $('#genBtn').textContent = t.cta + ' بالذكاء الاصطناعي';
    $('#priceRow').hidden = id !== 'pricing';
    // نتيجة أداة أخرى لا تبقى معروضة كأنها نتيجة الحالية؛ محفوظة في «نتائجي المحفوظة»
    const mine = resultsByTool[id];
    if (mine) { lastResult = mine.text; lastTitle = mine.title; showResultBox(mine.text, mine.title); }
    else {
      const r = $('#result');
      r.textContent = 'اختر «قالب فوري» أو ولّد بالذكاء وستظهر نتيجة «' + t.title + '» هنا منظمة. نتائج الأدوات الأخرى محفوظة أسفل في «نتائجي المحفوظة».';
      r.classList.add('empty');
      const lab = $('#resultToolLabel'); if (lab) lab.textContent = 'النتيجة — ' + t.title;
      $('#copyBtn').disabled = $('#dlBtn').disabled = true;
    }
  }
  function fields() {
    const f = new FormData($('#bizForm')), o = {};
    for (const [k, v] of f.entries()) o[k] = v;
    try { localStorage.setItem(FORM, JSON.stringify(o)); } catch (_) {}
    return o;
  }
  try {
    const saved = JSON.parse(localStorage.getItem(FORM) || '{}');
    for (const [k, v] of Object.entries(saved)) { const el = document.querySelector(`[name="${k}"]`); if (el) el.value = v; }
  } catch (_) {}
  function show(text, title) {
    lastResult = text; lastTitle = title;
    resultsByTool[toolId] = { text, title };
    showResultBox(text, title);
    saveHistory(title, text);
  }
  function history() { try { return JSON.parse(localStorage.getItem(HIST) || '[]'); } catch (_) { return []; } }
  function saveHistory(title, text) {
    const list = [{ title, text, at: new Date().toISOString() }, ...history()].slice(0, 20);
    try { localStorage.setItem(HIST, JSON.stringify(list)); } catch (_) {}
    renderHistory();
  }
  function renderHistory() {
    const ul = $('#history'); ul.innerHTML = '';
    const list = history();
    if (!list.length) { ul.innerHTML = '<li><small>لا نتائج محفوظة بعد</small></li>'; return; }
    list.forEach((h, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button'); b.type = 'button'; b.textContent = h.title;
      b.onclick = () => { lastResult = h.text; lastTitle = h.title; showResultBox(h.text, h.title + ' (محفوظة)'); };
      const sm = document.createElement('small'); sm.textContent = new Date(h.at).toLocaleDateString('ar-EG-u-nu-latn');
      const del = document.createElement('button'); del.type = 'button'; del.textContent = 'حذف'; del.setAttribute('aria-label', 'حذف النتيجة');
      del.onclick = () => { const l = history(); l.splice(i, 1); try { localStorage.setItem(HIST, JSON.stringify(l)); } catch (_) {} renderHistory(); };
      li.append(b, sm, del); ul.appendChild(li);
    });
  }
  renderHistory(); selectTool('plan', false); window.TawwarSelectTool = id => selectTool(id, false);
  $('#templateBtn').onclick = () => {
    const t = PlatformCore.TOOLS.find(x => x.id === toolId);
    show(PlatformCore.templateResult(toolId, fields()), t.title);
    $('#genStatus').textContent = 'تم إنشاء قالب محلي فوري. زر التوليد يستخدم ذكاء المنصة الخلفي عند تفعيله.';
  };
  $('#bizForm').addEventListener('submit', async e => {
    e.preventDefault();
    const t = PlatformCore.TOOLS.find(x => x.id === toolId);
    const btn = $('#genBtn'); btn.disabled = true; btn.textContent = 'جارٍ التوليد…';
    $('#genStatus').textContent = 'يتصل بذكاء المنصة…';
    try {
      const req = PlatformCore.buildOpenRouterRequest({ model: localStorage.getItem(AI_MODEL) || undefined, toolId, fields: fields() });
      const text = await callAI(req.body);
      if (text == null) {
        show(PlatformCore.templateResult(toolId, fields()), t.title);
        $('#genStatus').textContent = 'المسار الحالي قالب محلي، فأنشأت لك قالبًا فوريًا كاملًا. الافتراضي OpenRouter من وجهة «نموذجي» للتوليد الذكي.';
      } else {
        show(text, t.title);
        $('#genStatus').textContent = 'تم التوليد وحُفظت النتيجة في متصفحك.';
      }
    } catch (err) {
      show(PlatformCore.templateResult(toolId, fields()), t.title);
      $('#genStatus').textContent = 'تعذر التوليد الذكي (' + err.message + ')، فعرضت القالب المحلي بدلًا منه.';
    } finally { btn.disabled = false; selectTool(toolId, false); }
  });
  $('#copyBtn').onclick = async () => { try { await navigator.clipboard.writeText(lastResult); $('#genStatus').textContent = 'نُسخت النتيجة.'; } catch (_) { $('#genStatus').textContent = 'تعذر النسخ التلقائي، حدد النص وانسخه يدويًا.'; } };
  $('#dlBtn').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lastResult], { type: 'text/markdown;charset=utf-8' }));
    a.download = (lastTitle || 'نتيجة') + '.md'; a.click(); URL.revokeObjectURL(a.href);
  };
  const dlg = $('#keyDialog');
  $('#keyBtn').onclick = () => { $('#aiKey').value = localStorage.getItem(AI_KEY) || ''; $('#aiModel').value = localStorage.getItem(AI_MODEL) || $('#aiModel').value; dlg.showModal(); };
  $('#saveKey').onclick = () => {
    const k = $('#aiKey').value.trim();
    if (k) localStorage.setItem(AI_KEY, k); else localStorage.removeItem(AI_KEY);
    localStorage.setItem(AI_MODEL, $('#aiModel').value.trim());
    $('#keyStatus').textContent = k ? 'حُفظ المفتاح في متصفحك فقط.' : 'لا مفتاح محفوظ — القوالب المحلية تعمل.';
  };
  $('#clearKey').onclick = () => { localStorage.removeItem(AI_KEY); $('#aiKey').value = ''; $('#keyStatus').textContent = 'حُذف المفتاح من المتصفح.'; };
})();

// ===== دفعة خطة Claude: تموضع 3 مهام + حاسبة + رسائل + ملف نشاط + قياس محلي =====
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const PROFILE = 'platform-profile', PRODUCTS = 'platform-products', EVENTS = 'platform-events';
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch (_) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  // قياس أحداث محلي فقط — عدادات في المتصفح، لا إرسال خارجي
  function track(name) {
    const ev = load(EVENTS, {});
    ev[name] = (ev[name] || 0) + 1; ev.lastAt = new Date().toISOString();
    save(EVENTS, ev); renderEvents();
  }
  function renderEvents() {
    const ev = load(EVENTS, {}), el = $('#eventsNote');
    if (!el) return;
    const labels = { calc_complete: 'حساب مكتمل', copy: 'نسخ', card_download: 'تنزيل بطاقة', whatsapp: 'فتح واتساب', pro_click: 'اهتمام Pro' };
    const parts = Object.keys(labels).filter(k => ev[k]).map(k => labels[k] + ': ' + ev[k]);
    el.textContent = parts.length ? 'عدادات استخدامك المحلية (لا تُرسل لأي مكان): ' + parts.join(' · ') : '';
  }
  renderEvents();

  // ملف النشاط
  let profile = load(PROFILE, {});
  const profileForm = $('#profileForm');
  for (const [k, v] of Object.entries(profile)) { const el = profileForm.elements[k]; if (el) el.value = v; }
  const currency = () => profile.currency || 'ج.م';
  function applyProfile() {
    const biz = document.querySelector('#bizForm [name="business"]');
    if (biz && profile.business && !biz.value) biz.value = profile.business;
    const msgProduct = document.querySelector('#msgForm [name="product"]');
    if (msgProduct && profile.product && !msgProduct.value) msgProduct.value = profile.product;
    const msgPhone = document.querySelector('#msgForm [name="phone"]');
    if (msgPhone && profile.phone && !msgPhone.value) msgPhone.value = profile.phone;
    renderCalc(false); renderMessage();
  }
  profileForm.addEventListener('submit', e => {
    e.preventDefault();
    profile = Object.fromEntries(new FormData(profileForm).entries());
    save(PROFILE, profile);
    $('#profileStatus').className = 'note ok'; $('#profileStatus').textContent = 'اتحفظ ملف نشاطك في متصفحك وهيعبّي الأدوات.';
    applyProfile();
  });

  // حاسبة التسعير
  const calcForm = $('#calcForm');
  const fmt = n => { const v = Math.round(n * 100) / 100; return (v === 0 ? 0 : v).toLocaleString('ar-EG-u-nu-latn') + ' ' + currency(); };
  function calcInputs() {
    const o = {};
    for (const [k, v] of new FormData(calcForm).entries()) o[k] = k === 'productName' ? v : Number(v) || 0;
    return o;
  }
  let lastCalc = null, lastInputs = null;
  // v87: خطأ التسعير يسمّي الحقل وسببه بدل رسالة عامة — المجرب يعرف
  // أي رقم يعدّله بالضبط، والحقل نفسه يُعلَّم aria-invalid حتى يتصحح.
  const CALC_LABELS = { productCost: 'تكلفة المنتج', packaging: 'التغليف', shipping: 'الشحن',
    adPerSale: 'إعلان لكل بيعة', sellPrice: 'سعر البيع', returnRatePercent: 'نسبة مرتجعات',
    feePercent: 'رسوم نسبة', feeFixed: 'رسوم ثابتة' };
  function calcProblems(inputs) {
    const problems = [];
    for (const k of Object.keys(CALC_LABELS))
      if (Number(inputs[k]) < 0) problems.push({ field: k, text: CALC_LABELS[k] + ' لا يقبل قيمة سالبة' });
    if (!(Number(inputs.sellPrice) > 0) && !problems.some(p => p.field === 'sellPrice'))
      problems.push({ field: 'sellPrice', text: 'سعر البيع لازم يكون أكبر من صفر' });
    const fixed = ['productCost', 'packaging', 'shipping', 'adPerSale', 'feeFixed']
      .reduce((a, k) => a + Math.max(0, Number(inputs[k]) || 0), 0);
    if (fixed <= 0) problems.push({ field: 'productCost', text: 'تكاليف كل بيعة كلها صفر — دخّل تكلفة واحدة على الأقل' });
    if ((Number(inputs.feePercent) || 0) + (Number(inputs.returnRatePercent) || 0) >= 100)
      problems.push({ field: 'feePercent', text: 'مجموع رسوم نسبة + نسبة مرتجعات لازم يكون أقل من 100%' });
    return problems;
  }
  function markCalcProblems(problems) {
    const bad = new Set(problems.map(p => p.field));
    for (const k of Object.keys(CALC_LABELS)) {
      const el = calcForm.elements[k]; if (!el) continue;
      if (bad.has(k)) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
    }
  }
  function renderCalc(countEvent) {
    const inputs = calcInputs();
    const c = PlatformCore.pricingCalc(inputs);
    lastCalc = c; lastInputs = inputs;
    const box = $('#calcResult');
    if (!c) { const problems = calcProblems(inputs); markCalcProblems(problems);
      const msg = 'راجع الأرقام: ' + problems.map(p => p.text).join(' · ') + '.';
      box.innerHTML = '<p class="loss-line">' + msg + '</p>';
      const st = $('#calcStatus'); if (st) { st.className = 'note'; st.textContent = msg; } return; }
    markCalcProblems([]);
    const stOk = $('#calcStatus'); if (stOk && stOk.textContent.startsWith('راجع الأرقام')) { stOk.className = 'note ok'; stOk.textContent = 'اتحسبت بالأرقام اللي دخلتها.'; }
    const rows = c.scenarios.map((sc, i) => `<tr${i === 1 ? ' class="current"' : ''}><td>${['سعر التعادل', 'سعرك الحالي', 'سعرك +15%'][i]}</td><td>${fmt(sc.price)}</td><td>${fmt(sc.profit)}</td><td>${sc.marginPercent}%</td></tr>`).join('');
    const meterPct = Math.max(0, Math.min(100, c.marginPercent));
    box.innerHTML =
      (c.losing
        ? `<p class="loss-line">تنبيه: تحت ${fmt(c.breakEven)} بتخسر. سعرك الحالي بيخسّرك ${fmt(Math.abs(c.profit))} في كل بيعة.</p>`
        : `<p class="ok-line">✓ سعرك فوق التعادل — تحت ${fmt(c.breakEven)} بس تبدأ تخسر.</p>`) +
      `<div class="kpi-grid">
         <div class="kpi kpi-hero"><small>سعر التعادل — خط الخسارة</small><b>${fmt(c.breakEven)}</b></div>
         <div class="kpi"><small>ربح كل بيعة</small><b class="${c.losing ? 'neg' : 'pos'}">${fmt(c.profit)}</b></div>
         <div class="kpi"><small>الهامش</small><b class="${c.losing ? 'neg' : 'pos'}">${c.marginPercent}%</b></div>
         <div class="kpi"><small>تكاليف ثابتة لكل بيعة</small><b>${fmt(c.fixedCosts)}</b></div>
         <div class="kpi"><small>سعرك الحالي</small><b>${fmt(inputs.sellPrice)}</b></div>
       </div>` +
      `<div class="meter-wrap"><div class="meter-head"><span>مؤشر الهامش</span><span>${c.marginPercent}%</span></div><div class="meter" role="img" aria-label="هامش الربح ${c.marginPercent} بالمئة"><div class="meter-fill${c.losing ? ' neg' : ''}" style="width:${meterPct}%"></div></div></div>` +
      `<table class="calc-table"><thead><tr><th>السيناريو</th><th>السعر</th><th>الربح</th><th>الهامش</th></tr></thead><tbody>${rows}</tbody></table>` +
      `<div class="reprice-box"><p>لو تكلفة المنتج اتغيرت ${c.reprice.costChangePercent}%: سعر التعادل الجديد <strong>${fmt(c.reprice.newBreakEven)}</strong>، وسعر يحافظ على نفس ربحك <strong>${fmt(c.reprice.priceForSameProfit)}</strong>${c.reprice.priceForSameMargin ? `، وسعر يحافظ على نفس هامشك <strong>${fmt(c.reprice.priceForSameMargin)}</strong>` : ''}.</p></div>`;
    if (countEvent) track('calc_complete');
  }
  calcForm.addEventListener('input', () => renderCalc(false));
  calcForm.addEventListener('submit', e => { e.preventDefault(); renderCalc(true); const ok = !!lastCalc;
    if (ok) { $('#calcStatus').className = 'note ok'; $('#calcStatus').textContent = 'اتحسبت بالأرقام اللي دخلتها.'; }
    else { const firstBad = calcForm.querySelector('[aria-invalid="true"]'); if (firstBad) firstBad.focus(); } });

  // حفظ منتجات محليًا حتى 20
  function renderProducts() {
    const list = load(PRODUCTS, []), ul = $('#productList');
    ul.innerHTML = list.length ? '' : '<li><small>لا منتجات محفوظة بعد</small></li>';
    list.forEach((p, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button'); b.type = 'button'; b.textContent = p.productName || ('منتج ' + (i + 1));
      b.onclick = () => { for (const [k, v] of Object.entries(p)) { const el = calcForm.elements[k]; if (el) el.value = v; } renderCalc(false); };
      const sm = document.createElement('small'); sm.textContent = fmt(Number(p.sellPrice) || 0);
      const del = document.createElement('button'); del.type = 'button'; del.textContent = 'حذف';
      del.onclick = () => { const l = load(PRODUCTS, []); l.splice(i, 1); save(PRODUCTS, l); renderProducts(); };
      li.append(b, sm, del); ul.appendChild(li);
    });
  }
  $('#saveProductBtn').onclick = () => {
    const inputs = calcInputs();
    if (!inputs.productName) { $('#calcStatus').textContent = 'اكتب اسم المنتج الأول عشان تحفظه.'; return; }
    const list = load(PRODUCTS, []).filter(p => p.productName !== inputs.productName);
    list.unshift(inputs);
    save(PRODUCTS, list.slice(0, 20)); renderProducts();
    $('#calcStatus').className = 'note ok'; $('#calcStatus').textContent = 'اتحفظ «' + inputs.productName + '» في متصفحك.';
  };
  renderProducts();

  // بطاقة نتيجة PNG
  $('#cardBtn').onclick = async () => {
    if (!lastCalc) { $('#calcStatus').textContent = 'احسب الأول.'; return; }
    const c = lastCalc, name = lastInputs.productName || profile.product || 'منتجي';
    const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1080;
    const g = cv.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 1080, 1080);
    grad.addColorStop(0, '#0a1230'); grad.addColorStop(1, '#3b1470');
    g.fillStyle = grad; g.fillRect(0, 0, 1080, 1080);
    g.fillStyle = '#22d3ee'; g.fillRect(0, 0, 1080, 14);
    g.textAlign = 'center'; g.fillStyle = '#eef2ff';
    g.font = 'bold 64px system-ui, Tahoma, sans-serif';
    g.fillText('حساب سعر: ' + name, 540, 180);
    g.font = '44px system-ui, Tahoma, sans-serif'; g.fillStyle = '#a7b3d1';
    g.fillText('سعر التعادل — تحت السعر ده بتخسر', 540, 300);
    g.font = 'bold 110px system-ui, Tahoma, sans-serif'; g.fillStyle = c.losing ? '#f87171' : '#34d399';
    g.fillText(fmt(c.breakEven), 540, 450);
    g.font = '48px system-ui, Tahoma, sans-serif'; g.fillStyle = '#eef2ff';
    g.fillText('سعري: ' + fmt(lastInputs.sellPrice) + ' · ربح البيعة: ' + fmt(c.profit), 540, 590);
    g.fillText('الهامش: ' + c.marginPercent + '%', 540, 680);
    g.font = '40px system-ui, Tahoma, sans-serif'; g.fillStyle = '#a7b3d1';
    g.fillText((profile.business || 'قراري') + ' — قراري', 540, 960);
    const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    const file = new File([blob], 'بطاقة-تسعير.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'بطاقة تسعير' }); track('card_download'); return; } catch (_) {}
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'بطاقة-تسعير.png'; a.click();
    URL.revokeObjectURL(a.href); track('card_download');
    $('#calcStatus').textContent = 'اتنزّلت بطاقة النتيجة PNG.';
  };

  // رسائل واتساب
  let msgId = PlatformCore.MESSAGE_TEMPLATES[0].id;
  const msgGrid = $('#msgGrid');
  PlatformCore.MESSAGE_TEMPLATES.forEach(t => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'msg-chip' + (t.id === msgId ? ' active' : ''); b.textContent = t.title; b.dataset.id = t.id;
    b.setAttribute('aria-pressed', t.id === msgId ? 'true' : 'false');
    b.onclick = () => { msgId = t.id; msgGrid.querySelectorAll('.msg-chip').forEach(el => { const on = el.dataset.id === msgId; el.classList.toggle('active', on); el.setAttribute('aria-pressed', on ? 'true' : 'false'); }); renderMessage(); };
    msgGrid.appendChild(b);
  });
  function msgVars() {
    const o = Object.fromEntries(new FormData($('#msgForm')).entries());
    return { ...o, business: profile.business || '', city: profile.city || '', product: o.product || profile.product || '' };
  }
  function renderMessage() {
    const text = PlatformCore.renderMessage(msgId, msgVars());
    $('#msgPreview').textContent = text;
    const phone = String(new FormData($('#msgForm')).get('phone') || profile.phone || '').replace(/\D/g, '');
    const wa = $('#msgWaBtn');
    wa.href = phone ? 'https://wa.me/' + phone + '?text=' + encodeURIComponent(text) : 'https://api.whatsapp.com/send?text=' + encodeURIComponent(text);
  }
  $('#msgForm').addEventListener('input', renderMessage);
  $('#msgCopyBtn').onclick = async () => {
    try { await navigator.clipboard.writeText($('#msgPreview').textContent); track('copy'); $('#msgStatus').className = 'note ok'; $('#msgStatus').className = 'note ok'; $('#msgStatus').textContent = 'اتنسخت الرسالة، الصقها في واتساب.'; }
    catch (_) { $('#msgStatus').textContent = 'تعذر النسخ التلقائي، حدد النص وانسخه يدويًا.'; }
  };
  $('#msgWaBtn').addEventListener('click', () => track('whatsapp'));

  // خطة الأسبوع
  let weekText = '';
  $('#weekBtn').onclick = () => {
    weekText = PlatformCore.weeklyPlan(profile, $('#weekFocus').value);
    const box = $('#weekResult'); box.classList.remove('empty');
    const lines = weekText.split('\n').filter(Boolean);
    const title = (lines[0] || '').replace(/^#+\s*/, '');
    const cards = lines.slice(1).map(line => {
      const m = line.match(/^-\s*\*\*(.+?):\*\*\s*(.*)$/);
      return m ? `<article class="day-card"><h4>${m[1]}</h4><p>${m[2]}</p></article>` : '';
    }).join('');
    box.innerHTML = `<h3 class="week-title">${title}</h3><div class="day-grid">${cards}</div>`;
    $('#weekCopyBtn').disabled = false;
  };
  $('#weekCopyBtn').onclick = async () => {
    try { await navigator.clipboard.writeText(weekText); track('copy'); } catch (_) {}
  };

  // زر Pro تجريبي — نسخ نص اهتمام، دون رقم مختلق
  $('#proBtn').onclick = async () => {
    track('pro_click');
    const text = PlatformCore.proInterestText(profile);
    try { await navigator.clipboard.writeText(text); $('#proStatus').className = 'note ok'; $('#proStatus').textContent = 'اتنسخ نص الاهتمام — ابعته لنا واتساب أو في أي قناة تواصل. ده اختبار اهتمام بسعر تجريبي، مش شراء.'; }
    catch (_) { $('#proStatus').textContent = text; }
  };

  const copyBtn2 = $('#copyBtn'); if (copyBtn2) copyBtn2.addEventListener('click', () => track('copy'));

  applyProfile();
})();

// ===== تقرير المشروع الكامل: معالج خطوات + محرك قرارات + تقرير =====
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const PROJECT = 'platform-project';
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch (_) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  const form = $('#reportForm');
  if (!form) return;
  // صفوف تقييم موردين مرشحين
  const criteria = [['price', 'سعر'], ['quality', 'جودة'], ['leadTime', 'مهلة'], ['reliability', 'موثوقية'], ['payment', 'دفع']];
  const rowsBox = $('#supplierRows');
  for (let i = 0; i < 3; i++) {
    const row = document.createElement('div'); row.className = 'supplier-row';
    row.innerHTML = `<label>مورد مرشح ${i + 1}<input name="sup${i}name" placeholder="اسم أو وصف" autocomplete="off"></label>` +
      criteria.map(([k, label]) => `<label>${label}<input name="sup${i}${k}" type="number" inputmode="numeric" min="0" max="5" step="1" placeholder="1–5"></label>`).join('');
    rowsBox.appendChild(row);
  }
  // منتجات حتى 30: بطاقات قابلة للطي/تكرار/حذف وبحث وفرز
  const productBox = $('#productRows');
  const MAX_PRODUCTS = 30;
  function productCard(prod) {
    const d = document.createElement('details'); d.className = 'product-card';
    const v = prod || {};
    d.innerHTML = `<summary><span class="product-card-title"></span><span class="note product-card-meta"></span></summary>
      <div class="product-row">
        <label>الاسم<input data-pfield="name" placeholder="اسم المنتج" autocomplete="off"></label>
        <label>سعر<input data-pfield="price" type="number" inputmode="decimal" min="0" step="any"></label>
        <label>تكلفة<input data-pfield="cost" type="number" inputmode="decimal" min="0" step="any"></label>
        <label>وحدات/شهر<input data-pfield="units" type="number" inputmode="decimal" min="0" step="any"></label>
        <label>مخزون<input data-pfield="stock" type="number" inputmode="decimal" min="0" step="any"></label>
      </div>
      <div class="actions">
        <button class="btn btn-ghost btn-small" type="button" data-paction="duplicate">تكرار</button>
        <button class="btn btn-ghost btn-small" type="button" data-paction="delete">حذف</button>
      </div>`;
    ['name','price','cost','units','stock'].forEach(k => { const el=d.querySelector(`[data-pfield="${k}"]`); if (v[k] != null && v[k] !== '') el.value=v[k]; });
    const refresh=()=>{ const name=d.querySelector('[data-pfield="name"]').value.trim();
      const idx=[...productBox.children].indexOf(d)+1;
      d.querySelector('.product-card-title').textContent=name||('منتج '+idx);
      const price=Number(d.querySelector('[data-pfield="price"]').value)||0, units=Number(d.querySelector('[data-pfield="units"]').value)||0;
      d.querySelector('.product-card-meta').textContent=price?('سعر '+price+' · '+units+' وحدة/شهر'):''; };
    d.addEventListener('input', refresh);
    d.querySelector('[data-paction="delete"]').onclick=()=>{ d.remove(); updateProductCount(); collect(); };
    d.querySelector('[data-paction="duplicate"]').onclick=()=>{ if(productBox.children.length>=MAX_PRODUCTS){updateProductCount('وصلت حد 30 منتجًا.');return;}
      const copy=readProductCard(d); copy.name=(copy.name||'منتج')+' (نسخة)'; const c=productCard(copy); d.after(c); updateProductCount(); collect(); };
    refresh();
    return d;
  }
  function readProductCard(d) {
    const get=k=>d.querySelector(`[data-pfield="${k}"]`).value;
    return { name:get('name')||'', price:Number(get('price'))||0, cost:Number(get('cost'))||0, units:Number(get('units'))||0, stock:Number(get('stock'))||0 };
  }
  function updateProductCount(msg) {
    const n=productBox?productBox.children.length:0;
    const el=$('#productCount'); if(el) el.textContent=msg||(n+' / 30 منتجًا');
    const add=$('#addProductBtn'); if(add) add.disabled=n>=MAX_PRODUCTS;
  }
  function setProducts(list) {
    if(!productBox) return;
    productBox.innerHTML='';
    (list||[]).slice(0,MAX_PRODUCTS).forEach(prod=>productBox.appendChild(productCard(prod)));
    if(!productBox.children.length) productBox.appendChild(productCard({}));
    updateProductCount();
  }
  setProducts([]);
  const addProductBtn=$('#addProductBtn');
  if(addProductBtn) addProductBtn.onclick=()=>{ if(productBox.children.length>=MAX_PRODUCTS){updateProductCount('وصلت حد 30 منتجًا.');return;}
    const c=productCard({}); c.open=true; productBox.appendChild(c); updateProductCount(); c.querySelector('[data-pfield="name"]').focus(); };
  const productSearch=$('#productSearch');
  if(productSearch) productSearch.addEventListener('input',()=>{ const q=productSearch.value.trim();
    [...productBox.children].forEach(d=>{ d.hidden=!!q && !readProductCard(d).name.includes(q); }); });
  const productSort=$('#productSort');
  if(productSort) productSort.addEventListener('change',()=>{ const mode=productSort.value; if(mode==='manual')return;
    const cards=[...productBox.children];
    cards.sort((a,b)=>{ const x=readProductCard(a),y=readProductCard(b);
      if(mode==='name') return x.name.localeCompare(y.name,'ar');
      if(mode==='units') return y.units-x.units;
      return (y.price-y.cost)*y.units-(x.price-x.cost)*x.units; });
    cards.forEach(c=>productBox.appendChild(c)); collect(); });
  // «مش عارف» لكل حقل رقمي أساسي — لا يمنع الإكمال
  const NUMERIC_FIELDS = ['capital','marketingBudget','sellPrice','productCost','packaging','shipping','adPerSale','fixedMonthly','feePercent','feeFixed','returnRatePercent','monthlyDemand','currentStock','capacity','leadTimeDays','orderCost','holdingRatePercent'];
  NUMERIC_FIELDS.forEach(name => {
    const el = form.elements[name]; if (!el || !el.parentElement) return;
    const lab = document.createElement('label'); lab.className = 'unknown-toggle';
    lab.innerHTML = `<input type="checkbox" name="unknown_${name}"> مش عارف`;
    el.parentElement.appendChild(lab);
  });
  // استئناف محفوظ + تعبئة من ملف النشاط
  const saved = load(PROJECT, {});
  const profile = load('platform-profile', {});
  const prefill = { business: profile.business, product: profile.product, city: profile.city, channels: profile.channel, currency: profile.currency };
  for (const [k, v] of Object.entries({ ...prefill, ...saved })) {
    const el = form.elements[k]; if (el && v != null && v !== '') el.value = v;
  }
  NUMERIC_FIELDS.forEach(name => { const c = form.elements['unknown_' + name]; if (c && Array.isArray(saved.unknownFields)) c.checked = saved.unknownFields.includes(name); });
  if (Array.isArray(saved.products) && saved.products.length) setProducts(saved.products);
  if (form.elements.hijriEnabled) form.elements.hijriEnabled.checked = saved.hijriEnabled === true || saved.hijriEnabled === 'on';
  // أعماق المعالج: الأعمق يظهر حقولًا إضافية فقط، والقيم المخفية تبقى محفوظة
  const DEPTH_RANK = { quick:0, standard:1, full:2 };
  function applyDepth() {
    const depth = (form.elements.depth && form.elements.depth.value) || 'standard';
    const rank = DEPTH_RANK[depth] ?? 1;
    form.querySelectorAll('[data-min-depth]').forEach(el => { el.hidden = (DEPTH_RANK[el.dataset.minDepth] ?? 0) > rank; });
    const plan = PlatformCore.wizardDepthPlan(depth);
    const note = $('#depthNote');
    if (note) note.textContent = plan.label + ' (' + plan.minutes + '): ' + plan.adds + '. الأعمق يضيف حقولًا فقط ولا يمسح بياناتك، والحفظ تلقائي.';
  }
  if (form.elements.depth) form.elements.depth.addEventListener('change', () => { applyDepth(); collect(); });
  applyDepth();
  window.TawwarSetReportProducts = list => setProducts(list);

  // v87: a fresh tester who typed only a name (or changed one number) used
  // to get the rest of the shipped example silently saved and reported as
  // "your data" (measured: name-only autosaved demand 300/month and
  // marketing 5,000, then a full saved report). Invalid core numbers were
  // just as silent: fees 150% produced a saved report, and an empty price
  // with negative demand made Create do nothing visible. Now: core numbers
  // are validated in plain English before any report/simulation is saved,
  // and a first-time user must change or explicitly confirm every core
  // example number still in the form. An already-saved project (the owner's
  // own numbers may equal the example) is never gated.
  const EXAMPLE_CORE = [
    ['sellPrice', 399, 'selling price 399'],
    ['productCost', 180, 'product cost 180'],
    ['monthlyDemand', 300, 'demand 300/month'],
    ['marketingBudget', 5000, 'marketing 5,000/month'],
  ];
  const hadSavedProject = (() => { try { return !!(localStorage.getItem(PROJECT) || localStorage.getItem('platform-report-versions')); } catch (_) { return false; } })();
  let exampleConfirmed = (() => { try { return sessionStorage.getItem('qarari-example-confirmed') === '1'; } catch (_) { return false; } })();
  function exampleLeftovers(data) {
    if (hadSavedProject || exampleConfirmed || !data) return [];
    return EXAMPLE_CORE.filter(([k, v]) => Number(data[k]) === v);
  }
  function coreProblems(data) {
    const n = k => Number(data && data[k]);
    const bad = [];
    if (!(n('sellPrice') > 0)) bad.push(['sellPrice', 'Selling price must be above zero — enter what one sale brings you.']);
    if (!(n('monthlyDemand') > 0)) bad.push(['monthlyDemand', 'Expected monthly demand must be above zero — enter how many you expect to sell each month.']);
    if (!(n('productCost') >= 0)) bad.push(['productCost', 'Product cost cannot be negative.']);
    if (!(n('marketingBudget') >= 0)) bad.push(['marketingBudget', 'Monthly marketing cannot be negative — enter 0 if you spend nothing.']);
    for (const [k, label] of [['packaging','Packaging'],['shipping','Shipping'],['adPerSale','Ad per sale'],['feeFixed','Fixed fee'],['fixedMonthly','Monthly fixed costs'],['currentStock','Current stock'],['leadTimeDays','Lead time']])
      if (!(n(k) >= 0)) bad.push([k, label + ' cannot be negative.']);
    if (!(n('feePercent') >= 0)) bad.push(['feePercent', 'Percentage fees cannot be negative.']);
    if (!(n('returnRatePercent') >= 0)) bad.push(['returnRatePercent', 'Returns rate cannot be negative.']);
    if (n('feePercent') >= 0 && n('returnRatePercent') >= 0 && n('feePercent') + n('returnRatePercent') >= 100)
      bad.push(['feePercent', 'Percentage fees plus returns reach ' + (n('feePercent') + n('returnRatePercent')) + '% — together they must stay below 100% of the price, or every sale loses money before costs.']);
    return bad;
  }
  function focusCoreField(name) {
    const el = form.elements[name]; if (!el) return;
    const stepEl = el.closest && el.closest('.wizard-step');
    if (stepEl && typeof showStep === 'function') showStep(Number(stepEl.dataset.step) || 1);
    el.focus(); if (el.select) el.select();
  }
  function showCoreProblems(box, bad) {
    box.innerHTML = '';
    const p = document.createElement('p'); p.className = 'loss-line';
    p.textContent = 'Fix these numbers first — nothing was saved: ' + bad.map(b => b[1]).join(' ');
    const row = document.createElement('div'); row.className = 'actions';
    const fix = document.createElement('button'); fix.type = 'button'; fix.className = 'btn btn-primary btn-small';
    fix.textContent = 'Fix the first field';
    fix.onclick = () => focusCoreField(bad[0][0]);
    row.append(fix); box.append(p, row);
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function showLeftoverGate(box, leftovers, onConfirm) {
    box.innerHTML = '';
    const p = document.createElement('p'); p.className = 'loss-line';
    p.textContent = 'Some numbers are still the example ones you have not changed yet: ' +
      leftovers.map(l => l[2]).join(', ') +
      '. They would be saved and used as if they were yours. Change them to your real numbers, or confirm they really are yours.';
    const row = document.createElement('div'); row.className = 'actions';
    const enter = document.createElement('button'); enter.type = 'button'; enter.className = 'btn btn-primary btn-small';
    enter.textContent = 'Enter my numbers';
    enter.onclick = () => focusCoreField(leftovers[0][0]);
    const mine = document.createElement('button'); mine.type = 'button'; mine.className = 'btn btn-ghost btn-small';
    mine.textContent = 'These numbers are mine — continue';
    mine.onclick = () => {
      exampleConfirmed = true;
      try { sessionStorage.setItem('qarari-example-confirmed', '1'); } catch (_) {}
      collect(); onConfirm();
    };
    row.append(enter, mine); box.append(p, row);
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  window.TawwarCoreProblems = coreProblems;
  window.TawwarExampleLeftovers = exampleLeftovers;
  function collect(saveIt) {
    const o = Object.fromEntries(new FormData(form).entries());
    o.supplierCandidates = [0, 1, 2].map(i => ({
      name: o[`sup${i}name`] || '',
      price: Number(o[`sup${i}price`]) || 0, quality: Number(o[`sup${i}quality`]) || 0,
      leadTime: Number(o[`sup${i}leadTime`]) || 0, reliability: Number(o[`sup${i}reliability`]) || 0,
      payment: Number(o[`sup${i}payment`]) || 0,
    })).filter(c => c.name.trim());
    o.products = productBox ? [...productBox.children].slice(0,30).map(readProductCard).filter(x => x.name.trim() || x.price > 0) : [];
    o.hijriEnabled = !!(form.elements.hijriEnabled && form.elements.hijriEnabled.checked);
    o.unknownFields = NUMERIC_FIELDS.filter(name => { const c = form.elements['unknown_' + name]; return c && c.checked; });
    // v87: never autosave invalid core numbers, nor a first-time user's
    // unconfirmed example leftovers, as their project (field drafts still
    // keep what they typed across a refresh).
    if (saveIt !== false && !coreProblems(o).length && !exampleLeftovers(o).length && (hadSavedProject || !(window.TawwarUntouchedExample && window.TawwarUntouchedExample(o)))) save(PROJECT, o);
    return o;
  }
  const importBtn = $('#importShopBtn');
  if (importBtn) importBtn.onclick = () => {
    const status = $('#importShopStatus');
    let state = null;
    try { state = JSON.parse(localStorage.getItem('shop-manager-v1') || 'null'); } catch (_) {}
    if (!state) { status.textContent = 'لا بيانات محل محلية في هذا المتصفح بعد.'; return; }
    const imp = PlatformCore.importShopData(state);
    if (imp.isDemo) { status.textContent = 'بيانات المحل الحالية تجريبية، فلم أستوردها. أدخل بيانات حقيقية في أداة المحل أولًا.'; return; }
    if (imp.business) form.elements.business.value = imp.business;
    if (imp.product) form.elements.product.value = imp.product;
    if (imp.sellPrice) form.elements.sellPrice.value = imp.sellPrice;
    if (imp.productCost) form.elements.productCost.value = imp.productCost;
    if (imp.currentStock) form.elements.currentStock.value = imp.currentStock;
    if (imp.suppliersText) form.elements.suppliers.value = imp.suppliersText;
    if (imp.products.length) setProducts(imp.products);
    collect();
    status.textContent = `استوردت محليًا ${imp.products.length} منتجًا ومخزونًا وموردين من أداة المحل — راجع وحدات/شهر لكل منتج.`;
  };
  form.addEventListener('input', collect);
  // تنقل الخطوات
  let step = 1; const total = 5;
  const steps = [...form.querySelectorAll('.wizard-step')];
  const indicators = [...document.querySelectorAll('#wizardSteps li')];
  function showStep(n) {
    step = Math.max(1, Math.min(total, n));
    steps.forEach(el => { el.hidden = Number(el.dataset.step) !== step; });
    indicators.forEach((li, i) => { li.classList.toggle('active', i + 1 === step); li.classList.toggle('done', i + 1 < step); });
    $('#wizardBar').style.width = (step / total * 100) + '%';
    $('#wizardPrev').disabled = step === 1;
    $('#wizardNext').hidden = step === total;
    $('#reportGenBtn').hidden = step !== total;
  }
  $('#wizardNext').onclick = () => { collect(); showStep(step + 1); };
  $('#wizardPrev').onclick = () => showStep(step - 1);
  indicators.forEach((li, i) => { li.style.cursor = 'pointer'; li.onclick = () => showStep(i + 1); });
  showStep(1);
  // توليد التقرير
  let lastReport = '';
  let reportSections = [], reportSecIdx = 0;
  function renderLinkedText(out, text) {
    out.textContent = '';
    text.split(/(\[[^\]]+\]\(https?:\/\/[^)]+\))/g).forEach(part => {
      const m = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
      if (m) { const a = document.createElement('a'); a.href = m[2]; a.target = '_blank'; a.rel = 'noopener'; a.textContent = m[1]; out.appendChild(a); }
      else out.appendChild(document.createTextNode(part));
    });
  }
  function showReportSection(i) {
    if (!reportSections.length) return;
    reportSecIdx = Math.max(0, Math.min(reportSections.length - 1, i));
    renderLinkedText($('#reportOut'), reportSections[reportSecIdx].body);
    document.querySelectorAll('#reportNav button').forEach((b, j) => { b.classList.toggle('active', j === reportSecIdx); b.setAttribute('aria-pressed', j === reportSecIdx ? 'true' : 'false'); });
    $('#reportSecPos').textContent = 'قسم ' + (reportSecIdx + 1) + ' من ' + reportSections.length + ': ' + reportSections[reportSecIdx].title;
    $('#reportPrevSec').disabled = reportSecIdx === 0;
    $('#reportNextSec').disabled = reportSecIdx === reportSections.length - 1;
  }
  function renderReportSections(text) {
    reportSections = PlatformCore.splitReportSections(text);
    const nav = $('#reportNav'); nav.innerHTML = '';
    reportSections.forEach((sec, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = sec.title;
      b.onclick = () => showReportSection(i); nav.appendChild(b);
    });
    showReportSection(0);
  }
  window.TawwarRenderReportSections = renderReportSections;

  // v87: shipped example numbers must never silently become the tester's own
  // saved project/report. Untouched = no business/product name, no products,
  // and every core number still exactly the shipped example value.
  const EXAMPLE_DEFAULTS = { marketingBudget: 5000, sellPrice: 399, productCost: 180, packaging: 15, shipping: 40, adPerSale: 25, feePercent: 2.5, feeFixed: 5, returnRatePercent: 10, monthlyDemand: 300, currentStock: 120, leadTimeDays: 7 };
  function untouchedExample(data) {
    if (!data || String(data.business || '').trim() || String(data.product || '').trim()) return false;
    if (Array.isArray(data.products) && data.products.length) return false;
    return Object.entries(EXAMPLE_DEFAULTS).every(([k, v]) => Number(data[k]) === v);
  }
  window.TawwarUntouchedExample = untouchedExample;
  function showExampleGate(box, onExample, exampleLabel) {
    box.innerHTML = '';
    const p = document.createElement('p'); p.className = 'loss-line';
    p.textContent = 'These are still the example numbers (price 399, cost 180, demand 300/month, marketing 5,000) — not yours yet. Enter your own price, cost, demand and marketing first, or view the example without saving it as your project.';
    const row = document.createElement('div'); row.className = 'actions';
    const enter = document.createElement('button'); enter.type = 'button'; enter.className = 'btn btn-primary btn-small';
    enter.textContent = 'Enter my numbers';
    enter.onclick = () => { showStep(2); const el = form.elements.sellPrice; if (el) { el.focus(); el.select(); } };
    const ex = document.createElement('button'); ex.type = 'button'; ex.className = 'btn btn-ghost btn-small';
    ex.textContent = exampleLabel;
    ex.onclick = onExample;
    row.append(enter, ex); box.append(p, row);
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function renderReport(opts) {
    const example = !!(opts && opts.example);
    const data = collect(false);
    if (!example) {
      const bad = coreProblems(data);
      if (bad.length) { showCoreProblems($('#reportStatus'), bad); return; }
      if (!hadSavedProject && untouchedExample(data)) { showExampleGate($('#reportStatus'), () => renderReport({ example: true }), 'View example report (not saved)'); return; }
      const leftovers = exampleLeftovers(data);
      if (leftovers.length) { showLeftoverGate($('#reportStatus'), leftovers, () => renderReport()); return; }
      collect();
    }
    const d = PlatformCore.decisionEngine(data);
    lastReport = PlatformCore.buildProjectReport(data);
    if (window.__simMarkdown) lastReport = injectSimMarkdown(lastReport, window.__simMarkdown);
    $('#reportPanel').hidden = false;
    const cur = d.project.currency;
    $('#reportSummary').innerHTML =
      `<div class="kpi-grid">
         <div class="kpi kpi-hero"><small>درجة الجاهزية — ${d.readinessLabel}</small><b>${d.readiness}/100</b></div>
         <div class="kpi"><small>خط التعادل</small><b>${d.pricing ? d.pricing.breakEven + ' ' + cur : '—'}</b></div>
         <div class="kpi"><small>الهامش الحالي</small><b class="${d.margin < 0 ? 'neg' : 'pos'}">${d.margin == null ? '—' : d.margin + '%'}</b></div>
         <div class="kpi"><small>صافي شهري أساسي</small><b class="${d.scenarios[1].netMonthly < 0 ? 'neg' : 'pos'}">${d.scenarios[1].netMonthly} ${cur}</b><span class="kpi-sub">أساسه: طلب ${d.project.monthlyDemand}/شهر · مرتجعات مطبقة ${d.project.returnRatePercent}% كما أدخلتها · تسويق ${d.project.marketingBudget} وثابت ${d.project.fixedMonthly}</span></div>
         <div class="kpi"><small>احتمال شهر خاسر (محاكاة)</small><b>${window.__lastSimSummary ? window.__lastSimSummary.lossProbability + '%' : 'شغّل المحاكاة'}</b></div>
         <div class="kpi"><small>احتمال نقد سالب (محاكاة)</small><b>${window.__lastSimSummary ? window.__lastSimSummary.cashNegativeProbability + '%' : 'شغّل المحاكاة'}</b></div>
         <div class="kpi"><small>نقطة إعادة الطلب</small><b>${d.reorderPoint == null ? '—' : d.reorderPoint + ' وحدة'}</b></div>
         <div class="kpi"><small>أولوية التسويق</small><b class="kpi-small">${d.channels[0] ? d.channels[0].name : '—'}</b></div>
       </div>`;
    // إصدارات تقارير محلية ومقارنة آخر إصدارين
    const VERSIONS = 'platform-report-versions';
    const versions = load(VERSIONS, []);
    const current = { at: new Date().toISOString(), readiness: d.readiness, breakEven: d.pricing ? d.pricing.breakEven : null, margin: d.margin, netMonthly: d.scenarios[1].netMonthly, report: lastReport };
    const prev = versions[0];
    if (!example) save(VERSIONS, [current, ...versions].slice(0, 5));
    const cmp = example ? null : PlatformCore.compareReportVersions(prev, current);
    $('#reportCompare').textContent = example
      ? 'Example report only — nothing was saved as your project or report version. Enter your numbers to make it yours.'
      : cmp
      ? `مقارنة بالإصدار السابق (${String(prev.at).slice(0,10)}): جاهزية ${cmp.readiness >= 0 ? '+' : ''}${cmp.readiness}، تعادل ${cmp.breakEven == null ? '—' : (cmp.breakEven >= 0 ? '+' : '') + cmp.breakEven} ${cur}، هامش ${cmp.margin == null ? '—' : (cmp.margin >= 0 ? '+' : '') + cmp.margin + '%'}، صافي شهري ${cmp.netMonthly == null ? '—' : (cmp.netMonthly >= 0 ? '+' : '') + cmp.netMonthly + ' ' + cur}. حُفظ إصدارك محليًا (آخر 5).`
      : 'حُفظ هذا الإصدار محليًا؛ التقرير القادم سيقارن به تلقائيًا.';
    renderReportSections(lastReport);
    if (!example) { try { localStorage.setItem('platform-last-decisions', JSON.stringify(d.decisions||[])); } catch(_){} }
    if (!example && window.TawwarGrowth) window.TawwarGrowth.onReport(d, lastReport);
    if (window.TawwarDashboard) window.TawwarDashboard.refresh();
    $('#reportStatus').className = 'note ok';
    $('#reportStatus').textContent = example ? 'Example report — not saved. Replace the example numbers with yours for a real decision.' : 'اتعمل تقريرك الكامل من بياناتك — انسخه أو نزّله أو اطبعه.';
    $('#reportPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  form.addEventListener('submit', e => { e.preventDefault(); renderReport(); });
  $('#reportCopyBtn').onclick = async () => {
    try { await navigator.clipboard.writeText(lastReport); $('#reportStatus').textContent = 'اتنسخ التقرير كاملًا.'; }
    catch (_) { $('#reportStatus').textContent = 'تعذر النسخ التلقائي، نزّل الملف بدلًا من ذلك.'; }
  };
  $('#reportDlBtn').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lastReport], { type: 'text/markdown;charset=utf-8' }));
    a.download = 'تقرير-المشروع-الكامل.md'; a.click(); URL.revokeObjectURL(a.href);
  };
  $('#reportPrevSec').onclick = () => showReportSection(reportSecIdx - 1);
  $('#reportNextSec').onclick = () => showReportSection(reportSecIdx + 1);
  $('#reportPrintBtn').onclick = () => {
    renderLinkedText($('#reportOut'), lastReport); // طباعة التقرير الكامل لا القسم الظاهر فقط
    document.body.classList.add('printing-report'); window.print();
    setTimeout(() => { document.body.classList.remove('printing-report'); showReportSection(reportSecIdx); }, 500);
  };
  $('#reportPolishBtn').onclick = async () => {
    const btn = $('#reportPolishBtn'); btn.disabled = true; btn.textContent = 'جارٍ تحسين الصياغة…';
    try {
      const req = PlatformCore.buildReportPolishRequest({ model: localStorage.getItem('shop-openrouter-model') || undefined, report: lastReport });
      const text = await window.TawwarCallAI(req.body);
      if (text == null) { $('#reportStatus').textContent = 'المسار الحالي قالب محلي — التقرير المحلي كامل كما هو. الافتراضي OpenRouter من وجهة «نموذجي» لتحسين الصياغة.'; return; }
      const check = PlatformCore.validatePolishedReport(lastReport, text);
      if (!check.ok) { $('#reportStatus').textContent = 'رفض المدقق نسخة الذكاء لأنها أضافت أرقامًا أو روابط جديدة — تقريرك المحلي سليم كما هو.'; return; }
      lastReport = text;
      renderReportSections(lastReport);
      $('#reportStatus').textContent = 'اتحسنت الصياغة واجتازت مدقق الأرقام والروابط — راجع قبل الاعتماد.';
    } catch (err) {
      $('#reportStatus').textContent = 'تعذر تحسين الصياغة (' + err.message + ') — تقريرك المحلي سليم كما هو.';
    } finally { btn.disabled = false; btn.textContent = 'تحسين صياغة بالذكاء'; }
  };

  // ===== محاكاة ملايين الاحتمالات وبحث أفضل خطة (Web Worker + بديل خيط رئيسي) =====
  function injectSimMarkdown(report, md) {
    if (!md || report.includes('محاكاة عميقة بملايين الاحتمالات')) return report;
    const marker = '\n## 20)';
    return report.includes(marker) ? report.replace(marker, '\n' + md + marker) : report + '\n' + md;
  }
  window.__injectSimMarkdown = injectSimMarkdown;
  (function simUI() {
    const levelSel = $('#simLevel'); if (!levelSel) return;
    let simReady = typeof SimEngine !== 'undefined', simLoading = null;
    function ensureSim() {
      if (simReady) return Promise.resolve(true);
      if (!simLoading) simLoading = new Promise(resolve => {
        const sc = document.createElement('script'); sc.src = 'sim-engine.js?v=v87';
        sc.onload = () => { simReady = typeof SimEngine !== 'undefined'; resolve(simReady); };
        sc.onerror = () => { simLoading = null; resolve(false); };
        document.head.appendChild(sc);
      });
      return simLoading;
    }
    const fmt = n => { if (n == null) return '—'; const v = Number(n); return (v === 0 ? 0 : v).toLocaleString('ar-EG-u-nu-latn'); };
    const cores = navigator.hardwareConcurrency || 0, mem = navigator.deviceMemory || 0;
    const weak = (cores && cores <= 4) || (mem && mem <= 4);
    levelSel.value = weak ? 'fast' : 'deep';
    $('#simDeviceNote').textContent = weak
      ? 'جهازك يبدو محدود القدرة، فالافتراضي «سريع». المستوى الأقصى (5 ملايين) قد يأخذ وقتًا طويلًا ويستهلك بطارية — تقدر توقف في أي لحظة وتأخذ نتيجة جزئية موسومة بعددها.'
      : 'الافتراضي «عميق» (مليون احتمال). على هاتف ضعيف اختر «سريع»؛ «أقصى» 5 ملايين وقد يأخذ دقائق على الهواتف.';
    let worker = null, mainJob = null, mainKind = null, mainCancelled = false, running = false, startedAt = 0;
    let lastSearch = null;
    function setRunning(on) {
      running = on;
      $('#simRunBtn').disabled = on; $('#simSearchBtn').disabled = on;
      $('#simCancelBtn').hidden = !on;
      $('#simProgressWrap').hidden = !on && !$('#simProgressText').textContent;
    }
    function progressText(done, total, extra) {
      const pct = total ? Math.min(100, done / total * 100) : 0;
      $('#simBar').style.width = pct.toFixed(1) + '%';
      const secs = ((Date.now() - startedAt) / 1000).toFixed(1);
      $('#simProgressText').textContent = `اتختبر ${fmt(done)} من ${fmt(total)} احتمال (${pct.toFixed(1)}%) في ${secs} ثانية${extra || ''}`;
    }
    function simMarkdownSim(r, cur, elapsedMs) {
      return `### محاكاة عميقة بملايين الاحتمالات — خطتك الحالية\n- اتختبر **${fmt(r.trials)} احتمال**${r.partial ? ' (جزئية — أُوقفت قبل الاكتمال)' : ''} ببذرة ${r.seed} في ${(elapsedMs / 1000).toFixed(1)} ثانية على جهازك.\n- صافي شهري: P10 ${fmt(r.netP10)}، وسيط P50 ${fmt(r.netP50)}، P90 ${fmt(r.netP90)} ${cur}؛ متوسط ${fmt(r.netMean)} ± خطأ معياري ${fmt(r.netSeMean)}.\n- احتمال شهر خاسر **${r.lossProbability}%** (فاصل ثقة 95%: ${r.lossCi95[0]}–${r.lossCi95[1]}%)، واحتمال نقد سالب خلال سنة **${r.cashNegativeProbability}%** (فاصل ${r.cashNegCi95[0]}–${r.cashNegCi95[1]}%).\n- نقد بعد 12 شهرًا: وسيط ${fmt(r.cashP50)} ${cur}. نسبة تلبية الطلب ${r.fillRate}%.\n- سيولة شهرية: معدل أشهر نقد سالب ${r.monthlyCashNegativeRate}% (متوقع ${r.expectedNegativeCashMonths} شهر/سنة)، وأدنى نقد وسيط ${fmt(r.minCashP50)} ${cur}.\n${r.hijriApplied ? '- موسمية هجرية مطبقة داخل المحاكاة بعوامل شهرية: ' + r.monthlyFactors.join('، ') + (r.hijriEvents.length ? ' — أحداث: ' + r.hijriEvents.map(e => e.event + ' شهر ' + e.month + ' ×' + e.factor).join('، ') : '') + '.\n' : ''}> ${r.assumptions} كثرة الاحتمالات تخفض خطأ المعاينة فقط ولا تصحح مدخلات أو افتراضات خاطئة — راجع قسم ثقة البيانات.`;
    }
    function simMarkdownSearch(r, cur, elapsedMs) {
      const line = (name, e) => e ? `- **${name}**: سعر ${fmt(e.derived.sellPrice)} ${cur}، تسويق ${fmt(e.derived.marketingBudget)} ${cur}/شهر، تغطية مخزون ${e.derived.coverDays} يوم (مستهدف ${fmt(e.derived.stockTarget)} وحدة)، وسيط صافي ${fmt(e.summary.netP50)} ${cur}/شهر، احتمال خسارة ${e.summary.lossProbability}%، نقد سالب ${e.summary.cashNegativeProbability}%.` : '';
      return `### محاكاة عميقة بملايين الاحتمالات — بحث أفضل خطة\n- اتختبر **${fmt(r.trialsTested)} احتمال** على **${fmt(r.plansTested)} خطة**${r.partial ? ' (جزئي — أُوقف قبل الاكتمال)' : ''} ببذرة ${r.seed} في ${(elapsedMs / 1000).toFixed(1)} ثانية: غربلة آلاف الخطط بمحاكاة مختصرة، تطوير الأفضل، ثم تقييم عميق للنهائيين.\n${line('أفضل خطة', r.best)}\n${line('بديل محافظ', r.conservative)}\n${line('بديل نمو', r.growth)}\n${line('خطتك الحالية للمقارنة', r.current)}\n- جبهة باريتو (ربح/مخاطرة، لا خطة تهيمن عليها أخرى): ${(r.pareto || []).map(e => e.plan.label + ' (وسيط ' + fmt(e.summary.netP50) + '، نقد سالب ' + e.summary.cashNegativeProbability + '%، أشهر سالبة ' + e.summary.monthlyCashNegativeRate + '%)').join('؛ ') || '—'}.\n- حساسية Morris لترتيب الروافع: ${r.sensitivity ? r.sensitivity.ranked.slice(0, 5).map(x => x.label + ' μ*=' + fmt(x.muStar)).join('، ') : '—'}. ${r.sensitivity ? r.sensitivity.method : ''}\n- دالة الهدف: ${r.objective}\n> ${r.assumptions} أفضل خطة هنا أفضل داخل افتراضاتك وقيودك المعلنة، لا وعد سوق؛ جرّب تغيير السعر تدريجيًا وقِس المرونة الفعلية قبل قفزة كبيرة، خصوصًا إن لم تدخل مرونة سعر من اختبار حقيقي.`;
    }
    function attachToReport(md) {
      window.__simMarkdown = md;
      if (lastReport) { lastReport = injectSimMarkdown(lastReport, md); renderReportSections(lastReport); }
    }
    function renderSimResult(r, cur, elapsedMs) {
      $('#simOut').innerHTML =
        `<div class="kpi-grid">
           <div class="kpi kpi-hero"><small>احتمالات مختبرة${r.partial ? ' (جزئية)' : ''} — بذرة ${r.seed}</small><b>${fmt(r.trials)}</b></div>
           <div class="kpi"><small>وسيط صافي شهري P50</small><b>${fmt(r.netP50)} ${cur}</b></div>
           <div class="kpi"><small>متوسط ± خطأ معياري</small><b class="kpi-small">${fmt(r.netMean)} ± ${fmt(r.netSeMean)} ${cur}</b></div>
           <div class="kpi"><small>احتمال شهر خاسر</small><b>${r.lossProbability}%</b></div>
           <div class="kpi"><small>احتمال نقد سالب خلال سنة</small><b>${r.cashNegativeProbability}%</b></div>
         </div>
         <div class="sim-table-wrap" role="region" aria-label="جدول نتائج المحاكاة — مرّر داخليًا عند الحاجة" tabindex="0"><table class="sim-table"><thead><tr><th>المقياس</th><th>P5</th><th>P10</th><th>P25</th><th>P50 وسيط</th><th>P75</th><th>P90</th><th>P95</th></tr></thead>
         <tbody>
           <tr><td>صافي شهري (${cur})</td><td>${fmt(r.netP5)}</td><td>${fmt(r.netP10)}</td><td>${fmt(r.netP25)}</td><td>${fmt(r.netP50)}</td><td>${fmt(r.netP75)}</td><td>${fmt(r.netP90)}</td><td>${fmt(r.netP95)}</td></tr>
           <tr><td>نقد بعد 12 شهرًا (${cur})</td><td>${fmt(r.cashP5)}</td><td>${fmt(r.cashP10)}</td><td>—</td><td>${fmt(r.cashP50)}</td><td>—</td><td>${fmt(r.cashP90)}</td><td>${fmt(r.cashP95)}</td></tr>
         </tbody></table></div>
         <p class="note">سيولة شهرية: أشهر نقد سالب ${r.monthlyCashNegativeRate}% من الأشهر (متوقع ${r.expectedNegativeCashMonths} شهر/سنة)، أدنى نقد خلال السنة وسيطه ${fmt(r.minCashP50)} ${cur} وP10 ${fmt(r.minCashP10)} ${cur}.${r.hijriApplied ? ' موسمية هجرية مطبقة بعوامل: ' + r.monthlyFactors.join('، ') + '.' : ''}</p>
         <p class="note">فاصل ثقة 95% لاحتمال الخسارة: ${r.lossCi95[0]}–${r.lossCi95[1]}%، وللنقد السالب: ${r.cashNegCi95[0]}–${r.cashNegCi95[1]}%. متوسط أسوأ 5% (CVaR) ${fmt(r.netCvar5)} ${cur}/شهر. تلبية طلب ${r.fillRate}%، مبيعات متوقعة ${fmt(r.expectedSalesMonthly)}/شهر. الزمن ${(elapsedMs / 1000).toFixed(1)} ثانية على جهازك.</p>
         ${r.monthly ? '<div class="sim-table-wrap" role="region" aria-label="تحليل شهرًا بشهر" tabindex="0"><table class="sim-table"><thead><tr><th>شهر</th><th>عامل موسم</th><th>مبيعات متوسطة</th><th>صافي متوسط</th><th>نقد متوسط</th><th>نفاد %</th><th>تحت حد النقد %</th></tr></thead><tbody>' + r.monthly.map(m => '<tr><td>' + m.month + '</td><td>×' + m.factor + '</td><td>' + fmt(m.avgSales) + '</td><td>' + fmt(m.avgNet) + '</td><td>' + fmt(m.avgCash) + '</td><td>' + m.stockoutRate + '%</td><td>' + m.belowCashFloorRate + '%</td></tr>').join('') + '</tbody></table></div>' : ''}
         ${r.convergence ? '<div class="pareto-note"><h4>تشخيص التقارب — عيّنات ' + r.convergence.sampler + '</h4><p class="note">' + r.convergence.verdict + ' وسيطا النصفين (' + r.convergence.halves + '): ' + fmt(r.convergence.medianFirstHalf) + ' و' + fmt(r.convergence.medianSecondHalf) + ' ' + cur + '، الفرق ' + fmt(r.convergence.medianHalfDiff) + ' مقابل عتبة استقرار ' + fmt(r.convergence.stabilityThreshold) + '. خطأ معياري للمتوسط ±' + fmt(r.convergence.seMean) + ' وفاصل ثقة 95% للمتوسط: ' + fmt(r.convergence.meanCi95[0]) + '–' + fmt(r.convergence.meanCi95[1]) + ' ' + cur + '. ' + r.convergence.note + '</p></div>' : ''}
         ${r.calibration ? '<div class="pareto-note"><h4>معايرة بايزية من تسجيلك الأسبوعي</h4><p class="note">' + r.calibration.note + (r.calibration.applied ? ' طلب شهري: ' + fmt(r.calibration.demand.priorMean) + ' ← ' + fmt(r.calibration.demand.postMean) + ' (' + r.calibration.demand.n + ' مشاهدة)، تكلفة وحدة: ' + fmt(r.calibration.cost.priorMean) + ' ← ' + fmt(r.calibration.cost.postMean) + ' (' + r.calibration.cost.n + ' مشاهدة)، مرتجعات: ' + r.calibration.returns.priorMean + '% ← ' + r.calibration.returns.postMean + '% (' + r.calibration.returns.n + ' مشاهدة).' : '') + '</p></div>' : ''}
         ${r.losingPatterns && r.losingPatterns.patterns.length ? '<div class="morris-note"><h4>أنماط السيناريوهات الخاسرة — السبب الغالب</h4><p class="note">' + r.losingPatterns.definition + ' خاسر ' + fmt(r.losingPatterns.losingCount) + ' من ' + fmt(r.trials) + ' (' + r.losingPatterns.losingSharePercent + '%).</p><ol class="morris-list">' + r.losingPatterns.patterns.slice(0, 6).map(x => '<li>' + x.label + ' — ' + x.shareOfLosingPercent + '% من الخاسرة (' + fmt(x.count) + ' سيناريو)</li>').join('') + '</ol></div>' : ''}
         <p class="note">${r.assumptions} كثرة الاحتمالات تخفض خطأ المعاينة فقط ولا تصحح مدخلات خاطئة.</p>`;
      attachToReport(simMarkdownSim(r, cur, elapsedMs));
    }
    function planCard(title, e, cur, key, why) {
      if (!e) return '';
      const d = e.derived, sm = e.summary;
      return `<div class="plan-card${key === 'best' ? ' best' : ''}"><h4>${title}</h4><ul>
        <li>سعر: <b>${fmt(d.sellPrice)} ${cur}</b> (هامش ${d.margin}%)</li>
        <li>تسويق: <b>${fmt(d.marketingBudget)} ${cur}/شهر</b></li>
        <li>مخزون: تغطية ${d.coverDays} يوم، مستهدف ${fmt(d.stockTarget)} وحدة، خدمة ${d.serviceLevel}%</li>
        <li>طلب متوقع: ${fmt(d.expectedDemand)}/شهر</li>
        <li>وسيط صافي: <b>${fmt(sm.netP50)} ${cur}/شهر</b> (P10 ${fmt(sm.netP10)} — P90 ${fmt(sm.netP90)})</li>
        <li>خسارة ${sm.lossProbability}% · نقد سالب ${sm.cashNegativeProbability}% · أشهر سالبة ${sm.monthlyCashNegativeRate}% · درجة ${fmt(e.score)}</li>
        </ul><p class="note">${why}</p>
        <button class="btn btn-small${key === 'best' ? ' btn-primary' : ' btn-ghost'}" type="button" data-apply-plan="${key}">طبّق هذه الخطة على التقرير</button></div>`;
    }
    function renderSearchResult(r, cur, elapsedMs) {
      lastSearch = r;
      const paretoSet = new Set(r.pareto || []);
      const rows = r.finalists.map(e => `<tr${r.best && e === r.best ? ' class="best-row"' : ''}><td>${e.plan.label}${paretoSet.has(e) ? ' <span class="badge badge-soft">باريتو</span>' : ''}</td><td>${fmt(e.derived.sellPrice)}</td><td>${fmt(e.derived.marketingBudget)}</td><td>${e.derived.coverDays} يوم / ${fmt(e.derived.stockTarget)}</td><td>${fmt(e.summary.netP50)}</td><td>${fmt(e.summary.netP10)} – ${fmt(e.summary.netP90)}</td><td>${e.summary.lossProbability}%</td><td>${e.summary.cashNegativeProbability}%</td><td>${e.summary.monthlyCashNegativeRate}%</td><td>${fmt(e.score)}</td></tr>`).join('');
      $('#simOut').innerHTML =
        `<div class="kpi-grid">
           <div class="kpi kpi-hero"><small>احتمالات مختبرة فعلًا${r.partial ? ' (بحث جزئي)' : ''} — بذرة ${r.seed}</small><b>${fmt(r.trialsTested)}</b></div>
           <div class="kpi"><small>خطط مختبرة</small><b>${fmt(r.plansTested)}</b></div>
           <div class="kpi"><small>الزمن على جهازك</small><b>${(elapsedMs / 1000).toFixed(1)} ث</b></div>
         </div>
         <div class="plan-cards">
           ${planCard('أفضل خطة', r.best, cur, 'best', 'أعلى درجة توازن ربحًا ومخاطرة داخل قيودك.')}
           ${planCard('بديل محافظ', r.conservative, cur, 'conservative', 'أقل احتمال نقد سالب بين النهائيين مع ربح مقبول.')}
           ${planCard('بديل نمو', r.growth, cur, 'growth', 'أعلى سقف متفائل P90 — مخاطرة أعلى عادة.')}
         </div>
         <div class="sim-table-wrap" role="region" aria-label="جدول نتائج المحاكاة — مرّر داخليًا عند الحاجة" tabindex="0"><table class="sim-table"><thead><tr><th>الخطة النهائية</th><th>سعر (${cur})</th><th>تسويق/شهر</th><th>مخزون</th><th>وسيط صافي/شهر</th><th>P10–P90</th><th>خسارة</th><th>نقد سالب</th><th>أشهر سالبة</th><th>درجة</th></tr></thead><tbody>${rows}</tbody></table></div>
         <div class="pareto-note"><h4>جبهة باريتو ثلاثية — ربح / مخاطرة / سيولة، اختر نقطتك</h4><p class="note">خطط لا تهيمن عليها أخرى في الربح واحتمال النقد السالب والسيولة (نقد P10) معًا. الأعلى ربحًا على الجبهة يقبل مخاطرة أعلى عادة.</p>
         <div class="actions">${(r.pareto || []).map((e, i) => '<button class="btn btn-ghost btn-small" type="button" data-apply-pareto="' + ((r.paretoIndices || [])[i] == null ? i : r.paretoIndices[i]) + '">' + e.plan.label + ' — وسيط ' + fmt(e.summary.netP50) + ' ' + cur + '، نقد سالب ' + e.summary.cashNegativeProbability + '%، سيولة P10 ' + fmt(e.summary.cashP10) + '</button>').join('') || '—'}</div></div>
         ${r.robust ? '<div class="pareto-note"><h4>خطة المتانة — أقل ندم أعظمي</h4><p class="note">المختارة: <b>' + r.robust.chosen.label + '</b> بأقل ندم أعظمي ' + fmt(r.robust.chosen.maxRegret) + ' ' + cur + '/شهر (أسوأ سيناريو لها: ' + r.robust.chosen.worstScenario + '، متوسط ندم ' + fmt(r.robust.chosen.avgRegret) + '). ' + r.robust.method + ' السيناريوهات: ' + r.robust.scenarios.join('؛ ') + '.</p>' + (r.robust.chosenIndex >= 0 ? '<div class="actions"><button class="btn btn-ghost btn-small" type="button" data-apply-pareto="' + r.robust.chosenIndex + '">طبّق خطة المتانة على التقرير</button></div>' : '') + '</div>' : ''}
         ${r.sensitivitySobol ? '<div class="morris-note"><h4>حساسية Sobol — حصة كل رافعة من تباين الصافي</h4><ol class="morris-list">' + r.sensitivitySobol.ranked.map(x => '<li>' + x.label + ' — ' + x.sharePercent + '%</li>').join('') + '</ol><p class="note">' + r.sensitivitySobol.method + '</p></div>' : ''}
         <div class="morris-note"><h4>ترتيب الروافع — حساسية Morris</h4><ol class="morris-list">${r.sensitivity ? r.sensitivity.ranked.map(x => '<li>' + x.label + ' — μ* ' + fmt(x.muStar) + '، σ ' + fmt(x.sigma) + '</li>').join('') : ''}</ol><p class="note">${r.sensitivity ? r.sensitivity.method : ''}</p></div>
         ${(() => { try { const ex = SimEngine.explainDecision(collect(), r.best, window.TawwarProjectModel ? window.TawwarProjectModel.load() : undefined, r.current); const cmp = SimEngine.comparePlansDetailed(r);
           return '<div class="pareto-note"><h4>شرح القرار — لماذا هذه الخطة؟</h4><p class="note">' + ex.why + '</p>'
           + (ex.binding.length ? '<p class="note">قيود رابطة/قريبة: ' + ex.binding.map(b => b.label + ' ' + fmt(b.value) + '/' + fmt(b.limit) + ' ' + b.unit).join('؛ ') + '.</p>' : '<p class="note">لا قيد رابط قريب من حده في الخطة الأفضل.</p>')
           + '<p class="note">أسعار ظل تقريبية: ' + ex.shadowPrices.map(x => x.label + ' = ' + fmt(x.valuePer1Percent) + ' ' + cur + '/شهر').join('؛ ') + '.</p>'
           + '<p class="note">ما يقلب القرار: ' + ex.flip.map(f => f.input + (f.changePercentToZeroProfit != null ? ' بتغير ' + f.changePercentToZeroProfit + '% يصفّر ربح الوحدة' : ' فجوة وسيط ' + fmt(f.gap))).join('؛ ') + '.</p>'
           + '<details><summary>مسار التدقيق من المدخل للنتيجة</summary><ol>' + ex.audit.map(a => '<li>' + a + '</li>').join('') + '</ol></details></div>'
           + (cmp && cmp.best ? '<div class="pareto-note"><h4>خطتك الحالية مقابل الأفضل وخطة التنفيذ</h4><p class="note">فرق سعر ' + fmt(cmp.best.priceDiff) + '، تسويق ' + fmt(cmp.best.marketingDiff) + '/شهر، تغطية ' + cmp.best.coverDaysDiff + ' يوم، وسيط صافي ' + fmt(cmp.best.medianDiff) + '/شهر، نقد سالب ' + cmp.best.cashNegDiff + ' نقطة.</p>'
             + cmp.execution.map(e => '<p class="note"><b>' + e.horizon + ':</b> ' + e.actions.join(' ') + '</p>').join('') + '</div>' : '');
         } catch (_) { return ''; } })()}
         <p class="note">دالة الهدف: ${r.objective}</p>
         <p class="note">${r.assumptions}</p>
         <p class="note">تنبيه: أفضل خطة أفضل داخل افتراضاتك فقط. إن لم تدخل مرونة سعر من اختبار فعلي فهي افتراضية (−1.2): غيّر السعر تدريجيًا وقِس قبل أي قفزة كبيرة، وحدّث بياناتك ثم أعد البحث.</p>`;
      document.querySelectorAll('[data-apply-plan]').forEach(btn => {
        btn.onclick = () => {
          const e = lastSearch && lastSearch[btn.dataset.applyPlan];
          if (!e) return;
          const fields = SimEngine.planToFields(collect(), e.derived);
          for (const [k, v] of Object.entries(fields)) { const el = form.elements[k]; if (el) el.value = v; }
          collect();
          $('#simProgressText').textContent = 'اتطبقت الخطة على مدخلات التقرير (سعر وتسويق ومخزون ومستوى خدمة) — أعد توليد التقرير لتراه محدثًا.';
          renderReport();
        };
      });
      document.querySelectorAll('[data-apply-pareto]').forEach(btn => {
        btn.onclick = () => {
          const e = lastSearch && lastSearch.finalists[Number(btn.dataset.applyPareto)];
          if (!e) return;
          const fields = SimEngine.planToFields(collect(), e.derived);
          for (const [k, v] of Object.entries(fields)) { const el = form.elements[k]; if (el) el.value = v; }
          collect();
          $('#simProgressText').textContent = 'اتطبقت خطة «' + e.plan.label + '» على مدخلات التقرير — أعد توليد التقرير لتراه محدثًا.';
          renderReport();
        };
      });
      attachToReport(simMarkdownSearch(r, cur, elapsedMs));
    }
    function finish(kind, result, elapsedMs, cur) {
      setRunning(false);
      const summary = kind === 'simulate' ? result : (result.best && result.best.summary) || (result.current && result.current.summary);
      if (summary && summary.lossProbability != null) {
        window.__lastSimSummary = { lossProbability: summary.lossProbability, cashNegativeProbability: summary.cashNegativeProbability, trials: summary.trials || result.trialsTested };
        const cards = document.querySelectorAll('#reportSummary .kpi b');
        // تحديث بطاقتي الحكم إن كان التقرير مولّدًا قبل المحاكاة
        document.querySelectorAll('#reportSummary .kpi').forEach(kpi => {
          const label = kpi.querySelector('small') ? kpi.querySelector('small').textContent : '';
          const b = kpi.querySelector('b'); if (!b) return;
          if (label.includes('شهر خاسر')) b.textContent = summary.lossProbability + '%';
          if (label.includes('نقد سالب')) b.textContent = summary.cashNegativeProbability + '%';
        });
      }
      $('#simProgressWrap').hidden = false;
      if (kind === 'simulate') { progressText(result.trials, result.trials); renderSimResult(result, cur, elapsedMs); }
      else { progressText(result.trialsTested, result.totalTrialsPlanned); renderSearchResult(result, cur, elapsedMs); }
      if (window.__exampleSim) { const b = document.createElement('p'); b.className = 'loss-line'; b.textContent = 'Example simulation only — these are the shipped example numbers, not yours, and nothing was saved as your project.'; $('#simOut').prepend(b); }
      if (!window.__exampleSim && window.TawwarGrowth) window.TawwarGrowth.onSim(kind, result, cur);
    }
    function run(kind, exampleOk) {
      const data = collect(false);
      if (!exampleOk) {
        const bad = coreProblems(data);
        if (bad.length) { showCoreProblems($('#simOut'), bad); return; }
        if (!hadSavedProject && untouchedExample(data)) { showExampleGate($('#simOut'), () => run(kind, true), 'Run example simulation (not saved)'); return; }
        const leftovers = exampleLeftovers(data);
        if (leftovers.length) { showLeftoverGate($('#simOut'), leftovers, () => run(kind)); return; }
        collect();
      }
      window.__exampleSim = !!exampleOk;
      const p = PlatformCore.normalizeProject(data);
      if (!(p.monthlyDemand > 0) || !(p.sellPrice > 0) || !PlatformCore.pricingCalc(p)) {
        $('#simOut').innerHTML = '<p class="loss-line">أدخل سعر بيع وتكلفة وطلبًا شهريًا متوقعًا أولًا في معالج التقرير، ثم شغّل المحاكاة.</p>';
        return;
      }
      const level = SimEngine.levelById(levelSel.value);
      if (level.id === 'max' && weak && !confirm('المستوى الأقصى 5 ملايين احتمال وقد يأخذ وقتًا طويلًا على جهازك. تكمل؟ تقدر توقف وتأخذ نتيجة جزئية.')) return;
      let weeklyEntries = []; try { weeklyEntries = JSON.parse(localStorage.getItem('platform-weekly-log') || '[]'); } catch (_) {}
      const samplerSel = $('#simSampler');
      const opts = { level: level.id, trials: level.trials, seed: Number($('#simSeed').value) || 42, correlationStrength: Number($('#simCorr').value), model: window.TawwarProjectModel ? window.TawwarProjectModel.load() : undefined, sampler: samplerSel && samplerSel.value ? samplerSel.value : undefined, weeklyEntries };
      const cur = p.currency;
      startedAt = Date.now(); setRunning(true);
      $('#simProgressWrap').hidden = false; $('#simOut').innerHTML = '';
      progressText(0, kind === 'simulate' ? level.trials : 1, ' — جارٍ البدء…');
      const onProgress = msg => {
        if (msg.kind === 'simulate') progressText(msg.done, msg.total);
        else {
          const phaseName = { screen: 'غربلة خطط', evolve: 'تطوير الأفضل', final: 'تقييم عميق للنهائيين' }[msg.phase] || msg.phase;
          progressText(msg.done, msg.total, ` — ${phaseName}، خطط مختبرة ${fmt(msg.plansTested)}${msg.bestSoFar ? '، أفضل حتى الآن درجة ' + fmt(msg.bestSoFar.score) : ''}`);
        }
      };
      try {
        if (!worker) worker = new Worker('sim-worker.js?v=v87');
        worker.onmessage = e => {
          const msg = e.data || {};
          if (msg.type === 'progress') onProgress(msg);
          else if (msg.type === 'result') finish(msg.kind, msg.result, msg.elapsedMs, cur);
          else if (msg.type === 'error') { setRunning(false); $('#simOut').innerHTML = '<p class="loss-line">تعذرت المحاكاة: ' + msg.message + '</p>'; }
        };
        worker.onerror = () => { worker = null; runMainThread(kind, data, p, opts, cur, onProgress); };
        worker.postMessage({ type: kind, project: data, plan: SimEngine.currentPlan(p), opts });
      } catch (_) { runMainThread(kind, data, p, opts, cur, onProgress); }
    }
    function runMainThread(kind, data, p, opts, cur, onProgress) {
      mainKind = kind; mainCancelled = false;
      mainJob = kind === 'simulate' ? SimEngine.createSimJob(data, SimEngine.currentPlan(p), opts) : SimEngine.createSearchJob(data, opts);
      const slice = () => {
        if (!mainJob) return;
        if (mainCancelled) {
          mainJob.cancel();
          const result = kind === 'simulate' ? mainJob.summary() : mainJob.result();
          mainJob = null; finish(kind, result, Date.now() - startedAt, cur); return;
        }
        const t0 = Date.now();
        while (!mainJob.finished && Date.now() - t0 < 60) mainJob.step(40000);
        if (kind === 'simulate') onProgress({ kind, done: mainJob.done, total: mainJob.total });
        else { const b = mainJob.bestSoFar(); onProgress({ kind, done: mainJob.doneTrials, total: mainJob.totalTrials, phase: mainJob.phase, plansTested: mainJob.plansTested, bestSoFar: b ? { score: b.score } : null }); }
        if (mainJob.finished) {
          const result = kind === 'simulate' ? mainJob.summary() : mainJob.result();
          mainJob = null; finish(kind, result, Date.now() - startedAt, cur); return;
        }
        setTimeout(slice, 0);
      };
      slice();
    }
    $('#simRunBtn').onclick = async () => { if (running) return; $('#simProgressText').textContent='جارٍ تحميل محرك المحاكاة…'; if (await ensureSim()) run('simulate'); else $('#simOut').innerHTML='<p class="loss-line">تعذر تحميل محرك المحاكاة — تحقق من الاتصال وجرّب تاني.</p>'; };
    $('#simSearchBtn').onclick = async () => { if (running) return; $('#simProgressText').textContent='جارٍ تحميل محرك المحاكاة…'; if (await ensureSim()) run('search'); else $('#simOut').innerHTML='<p class="loss-line">تعذر تحميل محرك المحاكاة — تحقق من الاتصال وجرّب تاني.</p>'; };
    $('#simCancelBtn').onclick = () => {
      if (worker && running) worker.postMessage({ type: 'cancel' });
      mainCancelled = true;
      $('#simProgressText').textContent += ' — جارٍ الإيقاف وحفظ النتيجة الجزئية…';
    };
  })();
})();

// ===== التسجيل الأسبوعي: خطة مقابل فعلي محليًا =====
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const KEY = 'platform-weekly-log';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (_) { return []; } };
  const save = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (_) {} };
  const form = $('#weeklyForm'); if (!form) return;
  function plan() {
    let proj = {}; try { proj = JSON.parse(localStorage.getItem('platform-project') || '{}'); } catch (_) {}
    const monthly = Number(proj.monthlyDemand) || 0, price = Number(proj.sellPrice) || 0;
    const d = monthly && price ? PlatformCore.decisionEngine(proj) : null;
    return { weeklyOrders: monthly ? monthly / 4.33 : 0, weeklySales: monthly && price ? monthly * price / 4.33 : 0,
      profitUnit: d ? d.profitUnit : null, currency: proj.currency || 'ج.م' };
  }
  function render() {
    const entries = load(), ul = $('#weeklyList'); ul.innerHTML = '';
    if (!entries.length) ul.innerHTML = '<li><small>لا أسابيع مسجلة بعد</small></li>';
    entries.forEach((e, i) => {
      const li = document.createElement('li');
      const b = document.createElement('span'); b.textContent = (e.week || 'أسبوع') + ' — طلبات ' + (e.orders || 0) + '، مبيعات ' + (e.sales || 0);
      const del = document.createElement('button'); del.type = 'button'; del.textContent = 'حذف';
      del.onclick = () => { const l = load(); l.splice(i, 1); save(l); render(); };
      li.append(b, del); ul.appendChild(li);
    });
    const pl = plan(), a = PlatformCore.analyzeWeeklyLog(entries, pl), out = $('#weeklyOut');
    if (window.TawwarGrowth) window.TawwarGrowth.onWeekly(entries, pl, a);
    if (!a) { out.innerHTML = '<p class="note">لا أسابيع مسجلة بعد — سجّل أول أسبوع وسيظهر الانحراف والاتجاه وتكلفة الطلب الفعلية.</p>'; return; }
    const cur = pl.currency;
    out.innerHTML =
      '<div class="kpi-grid">' +
      '<div class="kpi kpi-hero"><small>متوسط طلبات/أسبوع</small><b>' + a.avgOrders + '</b></div>' +
      '<div class="kpi"><small>طلبات مقابل الخطة</small><b>' + (a.ordersVsPlanPercent == null ? 'لا خطة بعد' : a.ordersVsPlanPercent + '%') + '</b></div>' +
      '<div class="kpi"><small>مبيعات مقابل الخطة</small><b>' + (a.salesVsPlanPercent == null ? 'لا خطة بعد' : a.salesVsPlanPercent + '%') + '</b></div>' +
      '<div class="kpi"><small>متوسط قيمة طلب</small><b>' + (a.avgOrderValue == null ? '—' : a.avgOrderValue + ' ' + cur) + '</b></div>' +
      '<div class="kpi"><small>CAC فعلي</small><b>' + (a.cacActual == null ? '—' : a.cacActual + ' ' + cur) + '</b></div>' +
      '<div class="kpi"><small>اتجاه طلبات/أسبوع</small><b>' + (a.trendOrdersPerWeek == null ? 'يحتاج 3 أسابيع' : (a.trendOrdersPerWeek >= 0 ? '+' : '') + a.trendOrdersPerWeek) + '</b></div>' +
      '</div>' +
      (a.alerts.length ? a.alerts.map(x => '<p class="loss-line">تنبيه: ' + x + '</p>').join('') : '<p class="ok-line">✓ لا تنبيهات حادة من سجلك الحالي.</p>') +
      '<p class="note">الخطة من طلبك الشهري المتوقع في تقرير المشروع ÷ 4.33 أسبوعًا؛ إن لم تعمل تقريرًا بعد فالمقارنة غير متاحة والأرقام الفعلية وحدها تظهر.</p>';
  }
  // v87: رقم سالب كان يوقفه المتصفح بصمت (فقاعة أصلية، حالة فارغة)
  // وتسجيل نفس الأسبوع مرتين كان يضاعفه في المتوسط والمعايرة. الآن
  // الخطأ يسمّي الحقل ولا يُحفظ شيء، ونفس الأسبوع يُحدَّث لا يتكرر.
  const WEEK_LABELS = { sales: 'مبيعات الأسبوع', orders: 'طلبات الأسبوع', spend: 'إنفاق الأسبوع',
    productCost: 'تكلفة الوحدة الفعلية', returns: 'مرتجعات الأسبوع', price: 'سعر البيع الفعلي',
    feePercent: 'رسوم نسبة فعلية', feeFixed: 'رسوم ثابتة فعلية', shippingPerUnit: 'شحن للبيعة فعلي',
    packagingPerUnit: 'تغليف للبيعة فعلي', adPerSale: 'إعلان للبيعة فعلي', fixedWeekly: 'ثابت الأسبوع',
    marketingWeekly: 'تسويق الأسبوع', capitalActual: 'رأس مال فعلي', reserveActual: 'احتياطي فعلي',
    stockActual: 'مخزون فعلي', leadTimeActual: 'مهلة فعلية' };
  form.addEventListener('submit', e => {
    e.preventDefault();
    const o = Object.fromEntries(new FormData(form).entries());
    const bad = [];
    for (const k of Object.keys(WEEK_LABELS)) {
      const el = form.elements[k]; if (el) el.removeAttribute('aria-invalid');
      if (o[k] !== '' && o[k] != null && Number(o[k]) < 0)
        bad.push({ field: k, text: WEEK_LABELS[k] + ' لا يقبل قيمة سالبة' });
    }
    if (Number(o.feePercent) > 100)
      bad.push({ field: 'feePercent', text: 'رسوم نسبة فعلية لا تقبل أكثر من 100' });
    if (bad.length) {
      bad.forEach(b => { const el = form.elements[b.field]; if (el) el.setAttribute('aria-invalid', 'true'); });
      const st = $('#weeklyStatus'); st.className = 'note err';
      st.textContent = 'راجع الأرقام: ' + bad.map(b => b.text).join(' · ') +
        ' — لم يُحفظ شيء، عدّل الرقم ثم اضغط الزر مرة أخرى.';
      const first = form.elements[bad[0].field]; if (first) first.focus();
      return;
    }
    if (!(Number(o.orders) > 0) && !(Number(o.sales) > 0)) {
      const st = $('#weeklyStatus'); st.className = 'note err';
      st.textContent = 'دخّل طلبات أو مبيعات الأسبوع على الأقل.';
      if (form.elements.orders) form.elements.orders.focus();
      return;
    }
    const list = load();
    let weekLabel = String(o.week || '').trim();
    if (!weekLabel) { let n = list.length + 1;
      while (list.some(x => String(x.week || '').trim() === 'أسبوع ' + n)) n++;
      weekLabel = 'أسبوع ' + n; }
    const entry = { week: weekLabel, sales: Number(o.sales) || 0, orders: Number(o.orders) || 0, cash: Number(o.cash) || 0, spend: Number(o.spend) || 0, productCost: Number(o.productCost) || 0, returns: o.returns === '' || o.returns == null ? null : Number(o.returns) || 0, price: Number(o.price) > 0 ? Number(o.price) : null, feePercent: o.feePercent === '' || o.feePercent == null ? null : Number(o.feePercent) || 0, feeFixed: o.feeFixed === '' || o.feeFixed == null ? null : Number(o.feeFixed) || 0, shippingPerUnit: o.shippingPerUnit === '' || o.shippingPerUnit == null ? null : Number(o.shippingPerUnit) || 0, packagingPerUnit: o.packagingPerUnit === '' || o.packagingPerUnit == null ? null : Number(o.packagingPerUnit) || 0, adPerSale: o.adPerSale === '' || o.adPerSale == null ? null : Number(o.adPerSale) || 0, fixedWeekly: o.fixedWeekly === '' || o.fixedWeekly == null ? null : Number(o.fixedWeekly) || 0, marketingWeekly: o.marketingWeekly === '' || o.marketingWeekly == null ? null : Number(o.marketingWeekly) || 0, capitalActual: o.capitalActual === '' || o.capitalActual == null ? null : Number(o.capitalActual) || 0, reserveActual: o.reserveActual === '' || o.reserveActual == null ? null : Number(o.reserveActual) || 0, stockActual: o.stockActual === '' || o.stockActual == null ? null : Number(o.stockActual) || 0, leadTimeActual: o.leadTimeActual === '' || o.leadTimeActual == null ? null : Number(o.leadTimeActual) || 0, at: new Date().toISOString() };
    const dupAt = list.findIndex(x => String(x.week || '').trim() === weekLabel);
    if (dupAt >= 0) list[dupAt] = entry; else list.push(entry);
    save(list.slice(-52)); form.reset();
    $('#weeklyStatus').className = 'note ok';
    $('#weeklyStatus').textContent = dupAt >= 0
      ? 'الأسبوع ده كان مسجلًا من قبل — حدّثته بالأرقام الجديدة بدل تكراره، فعدد أسابيعك لم يتضاعف.'
      : 'اتسجل الأسبوع في متصفحك.';
    render();
  });
  $('#weeklyClearBtn').onclick = () => { if (confirm('مسح سجل الأسابيع كله من متصفحك؟')) { save([]); render(); } };
  window.TawwarRenderWeekly = render;
  render();
})();

// ===== توجيه الوجهات: كل أداة في وجهتها لوحدها برابط قابل للمشاركة والرجوع =====
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const TITLES = { home: 'الرئيسية', report: 'تقرير المشروع الكامل', 'project-model': 'نموذج المشروع', pricing: 'حاسبة التسعير', messages: 'رسائل واتساب', week: 'خطة الأسبوع', weekly: 'التسجيل الأسبوعي', tools: 'أدوات التطوير', tool: 'أداة تطوير', profile: 'ملف نشاطي', model: 'إعدادات النموذج', advanced: 'متقدم وPro', data: 'بياناتي — استيراد وتصدير', decisions: 'لوحة قراراتي', trial: 'تجربة 5 دقائق', intelligence: 'ذكاء القرار', admin: 'لوحة الأدمن' };
  const LEGACY = { '#pricing': '#/pricing', '#messages': '#/messages', '#week': '#/week', '#report': '#/report', '#otherTools': '#/tools', '#profile': '#/profile', '#advanced': '#/advanced', '#pro': '#/advanced' };
  function parseRoute() {
    let h = location.hash || '#/';
    if (LEGACY[h]) { history.replaceState(null, '', LEGACY[h]); h = LEGACY[h]; }
    const rm = h.match(/^#\/report\/(\d{1,2})$/);
    if (rm) return { view: 'report', tab: 'report', title: TITLES.report, reportSection: Math.max(0, Math.min(23, Number(rm[1]))) };
    const m = h.match(/^#\/tool\/([\w-]+)/);
    if (m && PlatformCore.TOOLS.some(t => t.id === m[1])) return { view: 'tools', tool: m[1], tab: 'tools', title: (PlatformCore.TOOLS.find(t => t.id === m[1]) || {}).title };
    const name = h.replace(/^#\/?/, '') || 'home';
    return TITLES[name] && name !== 'tool' ? { view: name, tab: name, title: TITLES[name] } : { view: 'home', tab: 'home', title: TITLES.home };
  }
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  const scrollPositions = {};
  let lastHash = location.hash || '#/';
  let popstateAt = 0, pendingRestoreHash = null, pendingNavKind = null;
  // السبب المثبت بمتصفح حقيقي (v17): نقرة رابط hash تُطلق popstate أيضًا، فكان التنقل
  // الجديد يُعامل كرجوع ويستعيد عمق الوجهة المحفوظ (1865) ويحرسه الحارس هناك.
  // الحل الجذري: مؤشر إدخال في history.state؛ إدخال جديد بلا مؤشر = تنقل جديد يبدأ من 0،
  // ومؤشر أصغر/أكبر من الحالي = رجوع/تقدم حقيقي فقط يستعيد موضعه.
  let currentEntryIdx = (history.state && typeof history.state.tawwarIdx === 'number')
    ? history.state.tawwarIdx : 0;
  try {
    if (!history.state || typeof history.state.tawwarIdx !== 'number')
      history.replaceState(Object.assign({}, history.state, { tawwarIdx: currentEntryIdx }), '');
  } catch (_) {}
  window.addEventListener('popstate', e => {
    const idx = (e.state && typeof e.state.tawwarIdx === 'number') ? e.state.tawwarIdx : null;
    if (idx === null) {
      currentEntryIdx += 1;
      try { history.replaceState({ tawwarIdx: currentEntryIdx }, ''); } catch (_) {}
      pendingNavKind = 'new';
    } else {
      pendingNavKind = idx < currentEntryIdx ? 'back' : idx > currentEntryIdx ? 'forward' : 'same';
      currentEntryIdx = idx;
    }
    popstateAt = Date.now(); pendingRestoreHash = location.hash || '#/';
  });
  function scrollTabFully(a) {
    const barEl = document.getElementById('tabbar'); if (!barEl || !a) return;
    const br = barEl.getBoundingClientRect(), tr = a.getBoundingClientRect(), pad = 14; // الأسهم في ممرات خارج الشريط (v28) فلا منطقة حجب داخلية
    if (tr.right > br.right - pad) barEl.scrollBy({ left: tr.right - (br.right - pad), behavior: 'smooth' });
    else if (tr.left < br.left + pad) barEl.scrollBy({ left: tr.left - (br.left + pad), behavior: 'smooth' });
  }
  window.TawwarScrollTabFully = scrollTabFully;
  function syncStickyOffset() {
    const top = document.querySelector('.topbar'), wrap = document.querySelector('.tabbar-wrap');
    const h = (top ? top.offsetHeight : 0) + (wrap ? wrap.offsetHeight : 0) + 52; // هامش أوسع: الشريط اللاصق كان يحجب سطرًا عند التمرير (جهاز v58/v61)
    document.documentElement.style.setProperty('--sticky-offset', h + 'px');
  }
  window.addEventListener('resize', syncStickyOffset);
  // [route-jump-start]
  // قفزة وجهة مضمونة حتى من 5000px. سبب بقاء العمق في v17 مزدوج ويفسّر العمق فقط:
  // (1) زخم عجلة/لمس متبقٍّ بعد النقر كان يلغي إعادة التأكيد فورًا ويحرّك الصفحة الجديدة نزولًا؛
  // (2) الحارس كان ينتهي بعد 450ms فيعود scroll-anchoring ويزيح الموضع مع رندر متأخر/تغيّر ارتفاع.
  // الحل: فترة سماح 700ms تُتجاهل فيها إشارات التمرير الزائفة، وحارس 1600ms يعيد التأكيد
  // بمؤقّتات وResizeObserver وتصحيح أي انحراف تمرير، وanchoring معطّل طوال الحارس.
  // تمرير المستخدم الحقيقي بعد فترة السماح يلغي الحارس فورًا فلا نقاتله.
  let jumpToken = 0, jumpTargetY = 0, jumpGraceUntil = 0, jumpGuardUntil = 0;
  function applyJumpY(targetY) {
    window.scrollTo({ top: targetY, left: 0, behavior: 'instant' });
    if (document.documentElement) document.documentElement.scrollTop = targetY;
    if (document.body) document.body.scrollTop = targetY;
  }
  function cancelRouteJump() {
    jumpToken++; jumpGuardUntil = 0; jumpGraceUntil = 0;
    document.documentElement.classList.remove('route-jump');
  }
  window.TawwarCancelRouteJump = cancelRouteJump;
  function jumpToY(targetY) {
    const token = ++jumpToken, now = Date.now();
    jumpTargetY = targetY; jumpGraceUntil = now + 700; jumpGuardUntil = now + 1600;
    document.documentElement.classList.add('route-jump');
    const go = () => { if (token === jumpToken) applyJumpY(targetY); };
    go();
    requestAnimationFrame(() => { go(); requestAnimationFrame(go); });
    [60, 180, 400, 800, 1200, 1550].forEach(ms => setTimeout(go, ms));
    if (window.ResizeObserver && document.body) {
      const ro = new ResizeObserver(() => { if (token === jumpToken) go(); });
      ro.observe(document.body);
      setTimeout(() => ro.disconnect(), 1650);
    }
    setTimeout(() => { if (token === jumpToken) document.documentElement.classList.remove('route-jump'); }, 1650);
    window.TawwarRouteJump = { targetY: targetY, guardUntil: jumpGuardUntil };
  }
  function cancelJumpByUser() {
    if (Date.now() < jumpGraceUntil) return; // زخم ما بعد النقر لا يسرق القفزة
    if (Date.now() <= jumpGuardUntil) cancelRouteJump();
  }
  ['wheel', 'touchmove'].forEach(ev =>
    window.addEventListener(ev, cancelJumpByUser, { passive: true }));
  window.addEventListener('keydown', e => {
    if (['PageDown', 'PageUp', 'End', 'Home', 'ArrowDown', 'ArrowUp', ' '].includes(e.key)) cancelJumpByUser();
  }, { passive: true });
  // انحراف تمرير أثناء الحارس = anchoring أو رندر متأخر أو زخم: صحّحه فورًا نحو الهدف
  window.addEventListener('scroll', () => {
    if (Date.now() <= jumpGuardUntil && Math.abs(window.scrollY - jumpTargetY) > 2) applyJumpY(jumpTargetY);
  }, { passive: true });
  // [route-jump-end]
  // شريط التبويبات اللاصق: ينكمش عند النزول فلا يغطي أزرارًا، ويظهر عند الصعود أو قرب الأعلى أو تركيز داخله
  (function autoHideTabbar() {
    const wrap = document.querySelector('.tabbar-wrap'); if (!wrap) return;
    let lastY = window.scrollY, ticking = false, downAccum = 0;
    const show = () => wrap.classList.remove('tabbar-hidden');
    wrap.addEventListener('focusin', show);
    window.addEventListener('hashchange', show);
    // من العمق: اقتراب المؤشر من أعلى الشاشة يُظهر الشريط فلا تبقى التبويبات غير قابلة للنقر
    window.addEventListener('mousemove', e => { if (e.clientY < 150) show(); }, { passive: true });
    window.addEventListener('scroll', () => {
      if (ticking) return; ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const y = window.scrollY, dy = y - lastY; lastY = y;
        downAccum = dy > 0 ? downAccum + dy : 0;
        if (y < 160 || dy < -6) { downAccum = 0; show(); }
        else if (y > 240 && downAccum > 24 && !wrap.contains(document.activeElement)) wrap.classList.add('tabbar-hidden');
      });
    }, { passive: true });
  })();
  function applyRoute(focus) {
    const r = parseRoute();
    // هدف التمرير يُحسم مرة واحدة: رجوع حقيقي مطابق يستعيد، وأي تنقل جديد يبدأ من 0
    const isBack = focus && (pendingNavKind === 'back' || pendingNavKind === 'forward')
      && pendingRestoreHash === (location.hash || '#/')
      && (Date.now() - popstateAt) < 600;
    const targetY = isBack ? (scrollPositions[location.hash || '#/'] || 0) : 0;
    if (focus) { pendingNavKind = null; pendingRestoreHash = null; }
    // اقفز قبل تبديل الوجهات أيضًا: إخفاء وجهة عميقة ينهار ارتفاعها فيثبّت anchoring موضعًا عميقًا
    if (focus && r.reportSection == null) jumpToY(targetY);
    if (focus && r.reportSection != null) cancelRouteJump();
    document.querySelectorAll('[data-view]').forEach(el => { el.hidden = el.dataset.view !== r.view; });
    // داخل وجهة الأدوات: الشبكة لوحدها، والأداة المختارة لوحدها
    const grid = $('#toolGrid'), ws = $('#workspace');
    if (grid && ws) { grid.hidden = !!r.tool; ws.hidden = !r.tool; }
    const det = $('#otherTools'); if (det) det.open = true;
    const adv = $('#advanced'); if (adv) adv.open = true;
    if (r.tool && window.TawwarSelectTool) window.TawwarSelectTool(r.tool);
    document.querySelectorAll('.mobile-bottom-nav a[data-bottom-tab]').forEach(a => {
      const on = a.dataset.bottomTab === r.tab;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.querySelectorAll('.tabbar a[data-tab]').forEach(a => {
      const on = a.dataset.tab === r.tab;
      a.classList.toggle('active', on);
      if (on) { a.setAttribute('aria-current', 'page'); requestAnimationFrame(() => { if (window.TawwarTabbarArrival) window.TawwarTabbarArrival(a); else scrollTabFully(a); setTimeout(() => window.TawwarScheduleTabbarAlign && window.TawwarScheduleTabbarAlign(), 550); }); }
      else a.removeAttribute('aria-current');
    });
    document.querySelectorAll('.main-nav a[data-nav]').forEach(a => {
      const on = a.dataset.nav === r.tab;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (window.TawwarTabbarScroll) window.TawwarTabbarScroll();
    const bar = $('#viewBar');
    if (bar) { bar.hidden = r.view === 'home'; $('#viewTitle').textContent = r.title || ''; }
    document.title = (r.view === 'home' ? 'قراري — كل أداة في وجهتها' : r.title + ' — قراري');
    if (r.reportSection != null) {
      setTimeout(() => {
        const btns = document.querySelectorAll('#reportNav button');
        if (btns[r.reportSection]) { btns[r.reportSection].click(); const panel = $('#reportPanel'); if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
        else { const st = $('#reportStatus'); if (st) st.textContent = 'اعمل تقريرك أولًا، ثم سيفتح البحث القسم المطلوب مباشرة.'; }
      }, 60);
    }
    syncStickyOffset();
    if (focus) {
      const sec = document.querySelector('[data-view="' + r.view + '"]:not([hidden]) h1, [data-view="' + r.view + '"]:not([hidden]) h2')
        || document.querySelector('main');
      if (sec) { sec.setAttribute('tabindex', '-1'); sec.focus({ preventScroll: true }); }
      if (r.reportSection == null) jumpToY(targetY);
    }
  }
  window.addEventListener('hashchange', () => {
    scrollPositions[lastHash] = window.scrollY;
    lastHash = location.hash || '#/';
    applyRoute(true);
  });
  applyRoute(false);
})();


// ===== شريط التبويبات: أزرار تمرير + سحب فأرة/لمس بزخم + إعادة ترتيب بالضغط المطول =====
(function () {
  'use strict';
  const bar = document.getElementById('tabbar');
  const prev = document.getElementById('tabbarPrev');
  const next = document.getElementById('tabbarNext');
  const resetBtn = document.getElementById('tabbarReset');
  const live = document.getElementById('tabbarLive');
  if (!bar || !prev || !next) return;
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ORDER_KEY = 'platform-tab-order';
  const DRAG_THRESHOLD = 6;      // بكسل قبل اعتبار الحركة سحبًا لا نقرة
  const LONG_PRESS_MS = 500;     // ضغط مطول لإعادة الترتيب
  const tabs = () => Array.from(bar.querySelectorAll('a[data-tab]'));
  const defaultOrder = tabs().map(a => a.dataset.tab);
  function announce(msg) { if (live) live.textContent = msg; }

  // ترتيب محفوظ محليًا: معروف فقط، والجديد يُلحق بترتيبه الافتراضي، والرئيسية مثبّتة أولًا
  function applyOrder(order) {
    const known = order.filter(id => defaultOrder.includes(id));
    const full = ['home'].concat(known.filter(id => id !== 'home'),
      defaultOrder.filter(id => id !== 'home' && !known.includes(id)));
    const byId = {}; tabs().forEach(a => { byId[a.dataset.tab] = a; });
    full.forEach(id => bar.appendChild(byId[id]));
    return full;
  }
  let customOrder = false;
  try {
    const saved = JSON.parse(localStorage.getItem(ORDER_KEY) || 'null');
    if (Array.isArray(saved) && saved.length) {
      const full = applyOrder(saved);
      customOrder = full.join() !== defaultOrder.join();
    }
  } catch (_) {}
  function syncReset() { if (resetBtn) resetBtn.hidden = !customOrder; }
  syncReset();
  if (resetBtn) resetBtn.addEventListener('click', () => {
    applyOrder(defaultOrder);
    customOrder = false;
    try { localStorage.removeItem(ORDER_KEY); } catch (_) {}
    syncReset(); update(); announce('رجع ترتيب التبويبات للافتراضي');
  });

  // نموذج تمرير RTL: Chrome/Firefox سالب، Safari موجب متناقص؛ نكشفه مرة واحدة
  let negativeModel = true;
  const isLtr = () => !!(document.documentElement && document.documentElement.dir === 'ltr'); // v87: واجهة إنجليزية LTR
  const posOf = max => isLtr() ? bar.scrollLeft : (negativeModel ? Math.abs(bar.scrollLeft) : max - bar.scrollLeft);
  if (!isLtr() && bar.scrollWidth > bar.clientWidth) {
    // إيقاف النعومة أثناء الكشف: مع smooth لا يستقر scrollLeft فورًا فيُقرأ 0
    // فيُظن النموذج موجبًا ويختفي زر «التالي» خطأً (مثبت بمتصفح حقيقي v20)
    if (bar.style) bar.style.scrollBehavior = 'auto';
    bar.scrollLeft = -1;
    negativeModel = bar.scrollLeft === -1;
    bar.scrollLeft = negativeModel ? 0 : bar.scrollWidth;
    if (bar.style) bar.style.scrollBehavior = '';
  }
  const wrap = bar.closest('.tabbar-wrap');
  // v46: شظية التبويب العابر للحافة عند الوصول لا تُقرأ مقصوصة منتصف الكلمة.
  // موضع بلا أي عابر مستحيل هندسيًا عند عروض مثل 1024 (مجموع الرئيسية..الأدوات
  // أعرض من الشريط)، فالحل مزدوج: إزاحة وصول صغيرة تقلّل الشظايا، وتدرّج وصول
  // بعرض الشظية نفسها يخفيها تمامًا خلفه حتى يلمس المستخدم الشريط بنفسه
  // (عندها يعود التدرّج الناعم 28px المعتاد أثناء تمريره/سحبه).
  function sliverCost(s) {
    if (s <= 0) return 0;
    if (s <= 16) return s * 0.6;                    // شظية صغيرة يخفيها التدرّج بسهولة
    if (s <= 64) return 10 + (s - 16) * 2.2;        // منتصف كلمة: الأسوأ بصريًا
    return Math.max(45, 115 - (s - 64) * 0.7);      // أغلب التبويب ظاهر ومقروء
  }
  function edgeSlivers(rects, L, R, shift) {
    let start = 0, end = 0; // start = حافة البداية (يمين RTL)، end = حافة النهاية (يسار)
    rects.forEach(x => {
      const l = x.r.left + shift, r = x.r.right + shift;
      if (r > L + 1 && l < R - 1) {
        if (l < L - 1) end = Math.max(end, r - L);
        if (r > R + 1) start = Math.max(start, R - l);
      }
    });
    return { start, end };
  }
  function update() {
    const max = bar.scrollWidth - bar.clientWidth;
    if (max <= 4) {
      prev.hidden = true; next.hidden = true;
      if (wrap) {
        wrap.classList.remove('can-scroll-start', 'can-scroll-end');
        wrap.style.setProperty('--tab-fade-start-w', '0px');
        wrap.style.setProperty('--tab-fade-end-w', '0px');
        wrap.dataset.tabFadeStart = '0'; wrap.dataset.tabFadeEnd = '0';
      }
      return;
    }
    const pos = posOf(max);
    prev.hidden = pos <= 4;
    next.hidden = pos >= max - 4;
    if (wrap) {
      const br = bar.getBoundingClientRect();
      const s = edgeSlivers(tabs().map(a => ({ a, r: a.getBoundingClientRect() })), br.left, br.right, 0);
      const setFade = (side, sliver) => {
        // العرض = الشظية + فجوة التبويبات: التدرّج يغطي الشظية وينتهي عند
        // التبويب الكامل المجاور فلا يبهت نصه، وسقفه 72px للشظايا الكبيرة
        // المقروءة أصلًا فيذوب طرفها بدل قصّ حاد.
        const w = sliver > 1 ? Math.min(sliver + 6, 72) : 0;
        wrap.style.setProperty('--tab-fade-' + side + '-w', w.toFixed(1) + 'px');
        wrap.style.setProperty('--tab-fade-' + side + '-stop', sliver > 64 ? '45%' : '85%');
        wrap.dataset[side === 'start' ? 'tabFadeStart' : 'tabFadeEnd'] = String(Math.round(sliver));
      };
      if (isLtr()) { setFade('start', s.end); setFade('end', s.start); } else { setFade('start', s.start); setFade('end', s.end); } // v87: بداية LTR يسار
      // تدرّج طرفي اتجاهي فقط: يظهر حيث يوجد تمرير أو تبويب عابر فعلًا
      wrap.classList.toggle('can-scroll-start', !prev.hidden || s.start > 1);
      wrap.classList.toggle('can-scroll-end', !next.hidden || s.end > 1);
    }
  }
  // لمس المستخدم للشريط بنفسه ينهي حالة الوصول: تدرّج ناعم معتاد أثناء تمريره
  if (wrap) ['pointerdown', 'wheel', 'touchstart', 'focusin'].forEach(ev =>
    wrap.addEventListener(ev, () => wrap.classList.remove('tabbar-arrival-fade'), { passive: true }));
  // محاذاة حدّ أقصى اليسار عند استقرار التمرير: لا شظية تبويب مقصوصة تحت الزر/التدرّج.
  // التبويب العابر لحدّ منطقة الزر يُدفع لأقرب حدّ كامل (يظهر كاملًا أو يختفي كاملًا)،
  // والنشط يظهر كاملًا دائمًا. عند موضع البداية لا محاذاة (الجزئي إشارة تمرير مقصودة
  // يحجبها التدرّج الاتجاهي) حتى لا نقاتل موضع البداية.
  let alignTimer = 0, aligning = false;
  // وصول وجهة (v32+v46): إن أمكن إظهار «الرئيسية» و«التسجيل» والنشط كاملة
  // معًا عند هذا العرض فالموضع داخل مداها حتمًا (v32)، وإلا فالنشط كاملًا.
  // داخل المدى الممكن نختار إزاحة قريبة من الطبيعية تقلّل شظايا الحافتين
  // (v46: بياناتي عند 1024 كانت تترك «التسعير» شظية 37px تُقرأ «عير» ملاصقة
  // للسهم)، وما بقي من شظية يخفيه تدرّج الوصول بعرضها. مهما كان مسار الوصول.
  // سبب v32 المثبت: الوصول للتسعير من «ملفي» يترك الشريط مزاحًا (موضع 291)
  // والتسعير ظاهر أصلًا فلا يتحرك scrollTabFully وتبقى الرئيسية خارجة يمينًا.
  function tabbarArrival(activeEl) {
    const max = bar.scrollWidth - bar.clientWidth;
    if (max <= 4 || !activeEl) {
      if (wrap) wrap.classList.remove('tabbar-arrival-fade');
      update(); return;
    }
    const pos = posOf(max);
    const br = bar.getBoundingClientRect();
    // v87: النشط بعيد عن حافتي التدرّج/الأسهم 48px حتى يُقرأ كاملًا بصريًا لا هندسيًا فقط
    let L = br.left + 48, R = br.right - 48;
    const rects = tabs().map(a => ({ a, r: a.getBoundingClientRect() }));
    const activeRect = rects.find(x => x.a === activeEl) || { r: activeEl.getBoundingClientRect() };
    const shiftMin = isLtr() ? -(max - pos) : -pos, shiftMax = isLtr() ? pos : max - pos;
    let lo = Math.max(shiftMin, L - activeRect.r.left);
    let hi = Math.min(shiftMax, R - activeRect.r.right);
    if (lo > hi) { L = br.left + 2; R = br.right - 2; lo = Math.max(shiftMin, L - activeRect.r.left); hi = Math.min(shiftMax, R - activeRect.r.right); }
    if (lo > hi) { // النشط أعرض من الشريط: كاملًا قدر الإمكان كالسابق
      if (wrap) wrap.classList.add('tabbar-arrival-fade');
      if (window.TawwarScrollTabFully) window.TawwarScrollTabFully(activeEl);
      update(); return;
    }
    let vlo = lo, vhi = hi, v32 = false;
    ['home', 'weekly'].forEach(id => {
      const x = rects.find(t => t.a.dataset.tab === id);
      if (x) { vlo = Math.max(vlo, L - x.r.left); vhi = Math.min(vhi, R - x.r.right); }
    });
    if (vlo <= vhi) { lo = vlo; hi = vhi; v32 = true; }
    const ar = activeRect.r;
    let natural = 0; // إزاحة scrollTabFully الطبيعية بهامش 14
    if (ar.left < L) natural = L - ar.left;
    else if (ar.right > R) natural = R - ar.right;
    natural = Math.min(hi, Math.max(lo, natural));
    // النشط كان ظاهرًا (نقرة تبويب): لا نبعد عنه؛ وإلا فالطبيعية هي المرجع
    // ووزن المسافة أخف لأن موضع الشريط قبل الوصول غير مرئي للمستخدم أصلًا
    const visible = ar.right > br.left && ar.left < br.right;
    const reference = visible ? 0 : natural;
    const distWeight = visible ? 0.8 : 0.25;
    const mid = (lo + hi) / 2;
    const from = Math.ceil(Math.max(lo, natural - 96));
    const to = Math.floor(Math.min(hi, natural + 96));
    let bestShift = natural, bestScore = Infinity;
    for (let shift = from; shift <= to; shift++) {
      const s = edgeSlivers(rects, br.left, br.right, shift);
      let score = sliverCost(s.start) + sliverCost(s.end) + Math.abs(shift - reference) * distWeight;
      if (v32) score += Math.abs(shift - mid) * 0.03; // هامش متوازن عند الحافتين
      if (score < bestScore) { bestScore = score; bestShift = shift; }
    }
    if (wrap) wrap.classList.add('tabbar-arrival-fade');
    const nextPos = Math.min(max, Math.max(0, pos + (isLtr() ? -bestShift : bestShift))); // v87: إزاحة المحتوى يمينًا تنقص scrollLeft في LTR وتزيد pos في RTL
    if (Math.abs(nextPos - pos) >= 1) {
      if (bar.style) bar.style.scrollBehavior = 'auto';
      bar.scrollLeft = isLtr() ? nextPos : (negativeModel ? -nextPos : max - nextPos);
      if (bar.style) bar.style.scrollBehavior = '';
    }
    update();
  }
  window.TawwarTabbarArrival = tabbarArrival;
  function alignTabbarEdge() {
    if (drag || momentumRaf || aligning) return;
    const max = bar.scrollWidth - bar.clientWidth;
    if (max <= 4) return;
    const pos = posOf(max);
    // v28: الطرفان معًا وبلا استثناء موضع البداية (كان «التسجيل» مقصوصًا عند
    // pos=0 في كل وصول). الأسهم في ممرات خارج الشريط فالحدّ هو حافة الشريط
    // نفسها. لا نتحرك إلا بإزاحة تُقلّل عدد التبويبات العابرة للحافتين فعلًا
    // وتبقي النشط كاملًا وداخل حدود التمرير، فلا قتال مع السحب ولا قفز عبثي
    // عند عروض يستحيل فيها إظهار الطرفين كاملين معًا (يبقى العابر مبهتًا
    // بالتدرّج إشارةَ تمرير، وغير مغطى بسهم أبدًا).
    const br = bar.getBoundingClientRect(), L = br.left + 2, R = br.right - 2;
    const rects = tabs().map(a => ({ a, r: a.getBoundingClientRect() }));
    // v46: الحكم بكلفة الشظايا لا بعدد العابرين فقط، ولا نتحرك إلا بتحسّن
    // واضح (>20) فلا تنقض المحاذاة موضع وصول محسوبًا ولا تقاتل سحب المستخدم.
    const nowSlivers = edgeSlivers(rects, br.left, br.right, 0);
    const nowScore = sliverCost(nowSlivers.start) + sliverCost(nowSlivers.end);
    if (nowScore <= 0) return;
    const candidates = new Set();
    rects.forEach(x => {
      // مرشحو الإزاحة من التبويب العابر للحافة فقط، لا من كل ظاهر،
      // حتى لا تقفز المحاذاة بالشريط بعيدًا عن موضع الوصول الطبيعي.
      const crossesEdge = x.r.right > L + 1 && x.r.left < R - 1 && (x.r.left < L - 1 || x.r.right > R + 1);
      if (!crossesEdge) return;
      candidates.add(Math.round(L - x.r.left));   // إظهار العابر أيسر كاملًا
      candidates.add(Math.round(x.r.right - L));  // إخفاؤه كاملًا نحو البداية
      candidates.add(Math.round(R - x.r.right));  // إظهار العابر أيمن كاملًا
      candidates.add(Math.round(x.r.left - R));   // إخفاؤه كاملًا نحو النهاية
    });
    const active = rects.find(x => x.a.classList.contains('active'));
    // لا تضحِّ بتبويب طرفي كامل حاليًا («الرئيسية»/«التسجيل») لتقليل العابرين:
    // إخفاؤه كاملًا يقلل العدّ لكنه يكسر اكتمال الطرفيين عند الوصول (v32).
    const protectedFull = rects.filter(x =>
      (x.a.dataset.tab === 'home' || x.a.dataset.tab === 'weekly') &&
      x.r.left >= L - 1 && x.r.right <= R + 1);
    let best = null;
    candidates.forEach(shift => {
      if (!shift) return;
      const nextPos = pos + (isLtr() ? -shift : shift); // إزاحة المحتوى يمينًا: LTR تنقص الموضع وRTL تزيده
      if (nextPos < -2 || nextPos > max + 2) return;
      if (active && (active.r.left + shift < L - 1 || active.r.right + shift > R + 1)) return;
      if (protectedFull.some(x => x.r.left + shift < L - 1 || x.r.right + shift > R + 1)) return;
      const s = edgeSlivers(rects, br.left, br.right, shift);
      const score = sliverCost(s.start) + sliverCost(s.end) + Math.abs(shift) * 0.6;
      if (!best || score < best.score) best = { shift, score };
    });
    if (!best || best.score >= nowScore - 20) return;
    aligning = true;
    bar.scrollBy({ left: -best.shift, behavior: reducedMotion ? 'auto' : 'smooth' });
    // إعادة جدولة بعد الاستقرار: المحاذاة القديمة كانت تُحسب أثناء حركة
    // ناعمة ثم لا تُعاد، فيبقى القصّ إن تغيّر الموضع النهائي عن المحسوب.
    setTimeout(() => { aligning = false; update(); scheduleAlign(); }, 420);
  }
  function scheduleAlign() {
    clearTimeout(alignTimer);
    alignTimer = setTimeout(alignTabbarEdge, 220);
  }
  window.TawwarAlignTabbarEdge = alignTabbarEdge;
  window.TawwarScheduleTabbarAlign = scheduleAlign;
  // نحو النهاية في RTL دائمًا دلتا سالبة في النموذجين
  prev.addEventListener('click', () => { stopMomentum(); bar.scrollBy({ left: isLtr() ? -260 : 260, behavior: 'smooth' }); });
  next.addEventListener('click', () => { stopMomentum(); bar.scrollBy({ left: isLtr() ? 260 : -260, behavior: 'smooth' }); });
  bar.addEventListener('scroll', () => { update(); if (!aligning) scheduleAlign(); }, { passive: true });
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    update();
    // تغيير العرض أثناء حالة الوصول: أعد حساب موضع الوصول للعرض الجديد
    if (wrap && wrap.classList.contains('tabbar-arrival-fade')) {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        const a = bar.querySelector('a.active');
        if (a) tabbarArrival(a);
      }, 150);
    }
  });
  window.TawwarTabbarScroll = update;
  update();
  const activeTab = bar.querySelector('a.active');
  if (activeTab) requestAnimationFrame(() => { tabbarArrival(activeTab); setTimeout(scheduleAlign, 500); });

  // ===== زخم بعد إفلات السحب =====
  let momentumRaf = 0;
  function stopMomentum() {
    if (momentumRaf) cancelAnimationFrame(momentumRaf);
    momentumRaf = 0;
    bar.classList.remove('momentum');
    scheduleAlign();
  }
  function startMomentum(velocity) { // بكسل/مللي ثانية في اتجاه scrollLeft
    stopMomentum();
    if (reducedMotion || Math.abs(velocity) < 0.05) return;
    bar.classList.add('momentum');
    let v = velocity, last = performance.now();
    const step = now => {
      const dt = Math.min(50, now - last); last = now;
      bar.scrollLeft += v * dt;
      v *= Math.pow(0.95, dt / 16.7); // احتكاك
      if (Math.abs(v) > 0.02) momentumRaf = requestAnimationFrame(step);
      else stopMomentum();
    };
    momentumRaf = requestAnimationFrame(step);
  }

  // ===== سحب بالفأرة واللمس + ضغط مطول لإعادة الترتيب =====
  let drag = null;         // حالة المؤشر الحالي
  let suppressClick = false;
  bar.addEventListener('dragstart', e => e.preventDefault());
  bar.addEventListener('contextmenu', e => { if (drag && drag.reordering) e.preventDefault(); });
  bar.addEventListener('click', e => {
    if (suppressClick) { e.preventDefault(); e.stopPropagation(); suppressClick = false; }
  }, true);

  bar.addEventListener('pointerdown', e => {
    if (e.button != null && e.button !== 0) return;
    stopMomentum();
    const tab = e.target.closest ? e.target.closest('a[data-tab]') : null;
    drag = {
      id: e.pointerId, startX: e.clientX, startY: e.clientY,
      startScroll: bar.scrollLeft, lastX: e.clientX, lastT: performance.now(),
      velocity: 0, moved: false, tab: tab, reordering: false, timer: 0
    };
    if (tab && tab.dataset.tab !== 'home') {
      drag.timer = setTimeout(() => {
        if (!drag || drag.moved) return;
        drag.reordering = true;
        bar.classList.add('reorder-mode');
        tab.classList.add('reorder-lift');
        try { bar.setPointerCapture(drag.id); } catch (_) {}
        if (navigator.vibrate) navigator.vibrate(15);
        announce('وضع إعادة الترتيب: اسحب التبويب لمكانه الجديد ثم أفلت');
      }, LONG_PRESS_MS);
    }
  });

  bar.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.startX;
    if (drag.reordering) {
      e.preventDefault();
      reorderMove(e.clientX);
      return;
    }
    if (!drag.moved && Math.abs(dx) > DRAG_THRESHOLD) {
      drag.moved = true;
      clearTimeout(drag.timer);
      if (drag.tab && document.activeElement === drag.tab) drag.tab.blur();
      bar.classList.add('dragging');
      try { bar.setPointerCapture(drag.id); } catch (_) {}
    }
    if (drag.moved) {
      e.preventDefault();
      bar.scrollLeft = drag.startScroll - dx; // صالحة لنموذجي RTL معًا
      const now = performance.now(), dt = now - drag.lastT;
      if (dt > 0) drag.velocity = -(e.clientX - drag.lastX) / dt;
      drag.lastX = e.clientX; drag.lastT = now;
    }
  });

  function reorderMove(clientX) {
    const el = drag.tab;
    // تمرير تلقائي قرب الطرفين أثناء إعادة الترتيب
    const rect = bar.getBoundingClientRect();
    if (clientX < rect.left + 48) bar.scrollLeft -= 8; // نحو النهاية يسارًا في RTL
    else if (clientX > rect.right - 48) bar.scrollLeft += 8;
    const siblings = tabs().filter(a => a !== el && a.dataset.tab !== 'home');
    let placed = false;
    for (const sib of siblings) {
      const r = sib.getBoundingClientRect();
      if (clientX > r.left + r.width / 2) { // بصريًا يمين منتصف الشقيق = قبله في RTL
        if (el.nextElementSibling !== sib) bar.insertBefore(el, sib);
        placed = true;
        break;
      }
    }
    if (!placed && bar.lastElementChild !== el) bar.appendChild(el);
  }

  function endDrag(e, cancelled) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    clearTimeout(drag.timer);
    const wasReordering = drag.reordering, wasMoved = drag.moved, tab = drag.tab;
    const velocity = (performance.now() - drag.lastT > 80) ? 0 : drag.velocity; // إمساك ساكن قبل الإفلات = لا زخم
    drag = null;
    bar.classList.remove('dragging', 'reorder-mode');
    if (tab) tab.classList.remove('reorder-lift');
    if (wasReordering) {
      suppressClick = true;
      const order = tabs().map(a => a.dataset.tab);
      customOrder = order.join() !== defaultOrder.join();
      try {
        if (customOrder) localStorage.setItem(ORDER_KEY, JSON.stringify(order));
        else localStorage.removeItem(ORDER_KEY);
      } catch (_) {}
      syncReset(); update();
      announce(customOrder ? 'اتحفظ ترتيب التبويبات الجديد على جهازك' : 'الترتيب كما هو الافتراضي');
    } else if (wasMoved) {
      suppressClick = true; // الإفلات بعد سحب لا يفعّل نقرة تبويب
      if (!cancelled) startMomentum(velocity);
    }
    setTimeout(() => { suppressClick = false; }, 350);
  }
  bar.addEventListener('pointerup', e => endDrag(e, false));
  bar.addEventListener('pointercancel', e => endDrag(e, true));

  // عجلة فأرة أفقية (أو Shift+عجلة) تمرّر الشريط، والرأسية تبقى للصفحة
  bar.addEventListener('wheel', e => {
    const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY);
    if (!horizontal && !e.shiftKey) return;
    if (bar.scrollWidth <= bar.clientWidth) return;
    e.preventDefault();
    stopMomentum();
    const delta = horizontal ? e.deltaX : e.deltaY;
    bar.scrollLeft += (isLtr() ? 1 : -1) * delta * (e.deltaMode === 1 ? 16 : 1);
  }, { passive: false });

  // أسهم لوحة المفاتيح بين التبويبات (RTL: اليسار = التالي بصريًا)
  bar.addEventListener('keydown', e => {
    const list = tabs();
    const current = document.activeElement;
    const i = list.indexOf(current);
    if (i < 0) return;
    let j = null;
    const fwd = (document.documentElement && document.documentElement.dir === 'ltr') ? 'ArrowRight' : 'ArrowLeft';
    if (e.key === fwd) j = Math.min(list.length - 1, i + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') j = Math.max(0, i - 1);
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = list.length - 1;
    if (j == null) return;
    e.preventDefault();
    list[j].focus();
    if (window.TawwarScrollTabFully) window.TawwarScrollTabFully(list[j]);
  });
})();


// ===== نسخ احتياطي مشفر + PWA آمن (هيكل فقط) =====
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const BACKUP_KEYS = ['platform-profile','platform-products','platform-events','platform-results','platform-form','platform-project','platform-report-versions','platform-weekly-log','shop-manager-v1','shop-openrouter-model','platform-model-settings','platform-ai-profiles','platform-tasks','platform-expenses','platform-trial','platform-last-decisions','platform-project-model','platform-tab-order','platform-decision-log','platform-provenance','platform-week-execution','platform-exec-messages','platform-goal-net-v1','platform-scenarios-v1','tawwar-access-v1','platform-theme','platform-drafts-v1'];
  function collectBackup() {
    const entries = {};
    BACKUP_KEYS.forEach(k => { const v = localStorage.getItem(k); if (v != null) entries[k] = v; });
    return { app:'tawwar-shoghlak', version:1, createdAt:new Date().toISOString(), entries };
  }
  function download(name, text) {
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([text],{type:'application/json;charset=utf-8'}));
    a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
  const status=$('#backupStatus');
  // v87: استيراد النسخة كان يستبدل البيانات بلا تراجع فعلي (فحص التراجع
  // العام بعد 450ms يسبق قراءة الملف والتأكيد، وإعادة التحميل تمسح اللقطة
  // من الذاكرة)، ونسخة بلا أي مفتاح معروف كانت تُعلن نجاحًا. الآن نسخة
  // أمان محلية دائمة قبل أي استبدال وزر تراجع يبقى بعد إعادة التحميل.
  const PREIMPORT_KEY='platform-preimport-snapshot-v1';
  const undoImportBtn=$('#backupUndoBtn');
  function refreshBackupUndo(){ if(undoImportBtn){ try{ undoImportBtn.hidden=!localStorage.getItem(PREIMPORT_KEY); }catch(_){ undoImportBtn.hidden=true; } } }
  refreshBackupUndo();
  if(undoImportBtn) undoImportBtn.onclick=()=>{
    let snap=null; try{ snap=JSON.parse(localStorage.getItem(PREIMPORT_KEY)||'null'); }catch(_){}
    if(!snap || !snap.entries){ refreshBackupUndo(); return; }
    if(!confirm('سيُستعاد ما كان على جهازك قبل آخر استيراد نسخة، وتُلغى بيانات ذلك الاستيراد. تكمل؟')) return;
    Object.keys(snap.entries).filter(k=>BACKUP_KEYS.includes(k)).forEach(k=>{ if(typeof snap.entries[k]==='string') localStorage.setItem(k,snap.entries[k]); });
    (snap.absent||[]).filter(k=>BACKUP_KEYS.includes(k)).forEach(k=>localStorage.removeItem(k));
    try{ localStorage.removeItem(PREIMPORT_KEY); }catch(_){}
    status.className='note ok'; status.textContent='✓ اتراجعت عن الاستيراد: بياناتك قبل الاستيراد عادت. جارٍ إعادة التحميل…';
    setTimeout(()=>location.reload(),1200);
  };
  try { const done = sessionStorage.getItem('tawwar-backup-imported');
    if (done && status) { sessionStorage.removeItem('tawwar-backup-imported');
      status.className='note ok'; status.textContent='✓ نجح استيراد النسخة الاحتياطية (' + done + ' مفتاح بيانات) وبياناتك المعروضة الآن منها.'; } } catch (_) {}
  const exportBtn=$('#backupExportBtn'), plainBtn=$('#backupPlainBtn'), importBtn=$('#backupImportBtn');
  if (exportBtn) exportBtn.onclick=async()=>{
    const pw=$('#backupPassword').value;
    try { const enc=await PlatformCore.encryptBackup(collectBackup(), pw);
      download('tawwar-backup-encrypted.json', JSON.stringify(enc,null,2));
      status.className='note ok'; status.textContent='اتصدّرت نسخة مشفرة. احفظ كلمة السر منفصلة؛ بدونها لا تُفتح.';
    } catch(e){ status.textContent=e.message; }
    $('#backupPassword').value='';
  };
  if (plainBtn) plainBtn.onclick=()=>{
    if(!confirm('النسخة غير المشفرة تحتوي بيانات نشاطك ومحلك مقروءة لأي من يملك الملف. تصديرها رغم ذلك؟')) return;
    download('tawwar-backup-PLAIN.json', JSON.stringify(collectBackup(),null,2));
    status.textContent='اتصدّرت نسخة غير مشفرة — خزّنها في مكان آمن فقط.';
  };
  if (importBtn) importBtn.onclick=async()=>{
    const file=$('#backupFile').files[0];
    if(!file){ status.textContent='اختر ملف النسخة أولًا.'; return; }
    try {
      // v87: ملف تالف/فارغ كان يعرض خطأ JSON الخام بالإنجليزية التقنية.
      let parsed;
      try { parsed=JSON.parse(await file.text()); }
      catch(_){ throw new Error('هذا الملف ليس نسخة احتياطية مقروءة من «قراري» — لم يتغير أي شيء. اختر ملف .json صدّرته من «بياناتي» هنا، أو صدّر نسخة جديدة من الجهاز القديم ثم استوردها.'); }
      let data;
      if(parsed && parsed.format===PlatformCore.BACKUP_FORMAT) data=await PlatformCore.decryptBackup(parsed,$('#backupPassword').value);
      else if(parsed && parsed.app==='tawwar-shoghlak' && parsed.entries) { if(!confirm('هذا ملف غير مشفر. استيراده؟')) return; data=parsed; }
      else throw new Error('هذا الملف لا يحتوي بيانات «قراري» — لم يتغير أي شيء. اختر ملف .json صدّرته من «بياناتي» هنا، أو صدّر نسخة جديدة من الجهاز القديم ثم استوردها.');
      if(!data || data.app!=='tawwar-shoghlak' || !data.entries || typeof data.entries!=='object') throw new Error('محتوى نسخة غير صالح — لم يتغير أي شيء');
      const keys=Object.keys(data.entries).filter(k=>BACKUP_KEYS.includes(k));
      const ignored=Object.keys(data.entries).length-keys.length;
      if(!keys.length) throw new Error('هذه النسخة لا تحتوي أي مفتاح بيانات معروف — لم يتغير أي شيء');
      if(!confirm('مفاتيح بيانات ستُستبدل محليًا من النسخة: '+keys.length+(ignored?'، وسيُتجاهل '+ignored+' مفتاح غير معروف':'')+'. قبل الاستبدال ستُحفظ نسخة أمان من بياناتك الحالية على هذا الجهاز وتقدر تتراجع بعدها. تكمل؟')) return;
      // تحقق كامل قبل أي كتابة حتى لا تفسد بيانات حالية
      keys.forEach(k=>{ if(typeof data.entries[k]!=='string') throw new Error('قيمة تالفة في النسخة — لم يتغير أي شيء'); });
      const safety={at:new Date().toISOString(),entries:{},absent:[]};
      BACKUP_KEYS.forEach(k=>{ const v=localStorage.getItem(k); if(v==null) safety.absent.push(k); else safety.entries[k]=v; });
      try{ localStorage.setItem(PREIMPORT_KEY,JSON.stringify(safety)); }
      catch(_){ throw new Error('تعذر حفظ نسخة أمان من بياناتك الحالية على هذا الجهاز، فلم يُستورد شيء — لم يتغير أي شيء'); }
      keys.forEach(k=>localStorage.setItem(k,data.entries[k]));
      status.className='note ok'; status.textContent='✓ نجح الاستيراد: اتستوردت النسخة (' + keys.length + ' مفتاح بيانات). جارٍ إعادة التحميل لتظهر بياناتك…';
      try { sessionStorage.setItem('tawwar-backup-imported', String(keys.length)); } catch (_) {}
      setTimeout(()=>location.reload(),1600);
    } catch(e){ status.textContent=(e && /[\u0600-\u06FF]/.test(e.message||'')) ? e.message : 'تعذر قراءة هذا الملف — لم يتغير أي شيء. اختر ملف نسخة احتياطية .json صدّرته من «قراري».'; }
    $('#backupPassword').value='';
  };
  // PWA: تسجيل عامل خدمة يخزن هيكل المنصة فقط
  let deferredInstall=null;
  window.addEventListener('beforeinstallprompt', e=>{ e.preventDefault(); deferredInstall=e;
    const b=$('#installBtn'); if(b) b.hidden=false; });
  const installBtn=$('#installBtn');
  if(installBtn) installBtn.onclick=async()=>{ if(!deferredInstall) return;
    deferredInstall.prompt(); const choice=await deferredInstall.userChoice.catch(()=>null);
    deferredInstall=null; installBtn.hidden=true;
    const n=$('#pwaNote'); if(n) n.textContent=choice&&choice.outcome==='accepted'?'اتثبتت المنصة على جهازك.':'لم يتم التثبيت؛ تقدر تثبتها لاحقًا من قائمة المتصفح.'; };
  if('serviceWorker' in navigator && location.protocol!=='file:') {
    // v87: تسجيل فوري (لا انتظار load) وبرابط ثابت بلا ?v= — رابط السكربت
    // المتغير كل نسخة جعل reg.update() يفحص رابط النسخة القديمة، والتسجيل
    // المتأخر ترك العامل الجديد منتظرًا على جهاز حقيقي رغم التحديثات.
    // updateViaCache:'none' يفرض فحص بايتات sw.js الحالية من الشبكة.
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange',()=>{
      // عامل جديد سيطر: إعادة تحميل واحدة فقط حتى لا يبقى كود قديم (بياناتك المحلية كما هي)
      if(!hadController || sessionStorage.getItem('tawwar-sw-reloaded-v87')) return;
      sessionStorage.setItem('tawwar-sw-reloaded-v87','1'); location.reload();
    });
    navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(reg=>{
      // v87: تبويب تجاوز العامل (hard refresh) وعامل نشط موجود: اطلب منه
      // المطالبة بالعملاء وإنشاء كاش النسخة الحالية بدل تركه غير متحكم به.
      if(reg.active && !navigator.serviceWorker.controller) {
        // v87: a hard-refresh (bypassed) tab was still uncontrolled on the
        // user's device after ENSURE_SHELL/claim, with only the current
        // cache present. One automatic normal reload is controlled by the
        // active worker; a session guard prevents any loop, and local
        // data/drafts are untouched.
        var claimReload=function(){ if(!navigator.serviceWorker.controller && !sessionStorage.getItem('tawwar-sw-claim-reload-v87')){ sessionStorage.setItem('tawwar-sw-claim-reload-v87','1'); location.reload(); } };
        try{ var ch=new MessageChannel(); ch.port1.onmessage=function(){ setTimeout(claimReload,300); };
          reg.active.postMessage({type:'ENSURE_SHELL'},[ch.port2]); setTimeout(claimReload,3000);
        }catch(_){ setTimeout(claimReload,3000); }
      }
      if(reg.waiting) reg.waiting.postMessage({type:'SKIP_WAITING'});
      reg.update().then(()=>{ if(reg.waiting) reg.waiting.postMessage({type:'SKIP_WAITING'}); }).catch(()=>{});
      reg.addEventListener('updatefound',()=>{ const sw=reg.installing; if(!sw) return;
        sw.addEventListener('statechange',()=>{ if(sw.state==='installed' && navigator.serviceWorker.controller){
          const n=$('#pwaNote'); if(n) n.textContent='فيه تحديث جديد للمنصة — هيتفعّل تلقائيًا، بياناتك المحلية كما هي.';
          sw.postMessage({type:'SKIP_WAITING'}); if(reg.waiting) reg.waiting.postMessage({type:'SKIP_WAITING'}); } }); });
    }).catch(()=>{});
  }
})();

// ===== وجهة إعدادات النموذج: خاص / Claude / OpenRouter عبر وسيط / محلي =====
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const form = $('#modelForm'); if (!form || !window.TawwarModelSettings) return;
  const status = $('#modelStatus'), badge = $('#modelStatusBadge');
  const labels = { local: 'قالب محلي', own: 'نموذجي الخاص', claude: 'Claude عبر الوسيط', openrouter: 'OpenRouter (الافتراضي)', profile: 'ملف ربط نموذج' };
  function fill(settings) {
    const s = PlatformCore.normalizeModelSettings(settings);
    form.querySelectorAll('input[name="modelProvider"]').forEach(r => { r.checked = r.value === s.provider; });
    $('#ownBaseUrl').value = s.ownBaseUrl; $('#ownModel').value = s.ownModel;
    $('#proxyUrl').value = s.proxyUrl; $('#claudeModel').value = s.claudeModel; $('#openrouterModel').value = s.openrouterModel;
    form.querySelectorAll('input[name="openrouterMode"]').forEach(r => { r.checked = r.value === s.openrouterMode; });
    $('#openrouterLocalKey').value = localStorage.getItem(window.TawwarModelSettings.AI_KEY) || '';
    $('#ownModelKey').value = localStorage.getItem(window.TawwarModelSettings.OWN_KEY) || '';
    if (badge) badge.textContent = s.provider === 'profile' ? window.TawwarModelSettings.activeLabel().replace('النموذج النشط: ', '') : labels[s.provider];
    window.TawwarModelSettings.refreshActiveLabels();
    return s;
  }
  function collect() {
    const provider = (form.querySelector('input[name="modelProvider"]:checked') || {}).value || 'local';
    const openrouterMode = (form.querySelector('input[name="openrouterMode"]:checked') || {}).value || 'auto';
    return PlatformCore.normalizeModelSettings({
      provider, openrouterMode, openrouterDefaultApplied: true, pathVersion: 35,
      ownBaseUrl: $('#ownBaseUrl').value, ownModel: $('#ownModel').value,
      proxyUrl: $('#proxyUrl').value, claudeModel: $('#claudeModel').value, openrouterModel: $('#openrouterModel').value,
    });
  }
  fill(window.TawwarModelSettings.load());
  // اختيار أي مسار ينعكس فورًا: يُحفظ provider (مصدر الحقيقة الواحد) وتتحدث كل المؤشرات
  form.querySelectorAll('input[name="modelProvider"]').forEach(r => r.addEventListener('change', () => {
    const saved = window.TawwarModelSettings.save(collect());
    fill(saved); renderProfiles();
    status.className = 'note ok';
    status.textContent = saved.provider === 'profile' && !PlatformCore.activeAiProfile(window.TawwarModelSettings.loadProfiles().store)
      ? 'مسار ملفات الربط مفعّل لكن لا ملف بعد — أضف ملفًا فوق وفعّله، والقالب المحلي بديل عند أي توليد.'
      : 'اتفعّل مسار «' + labels[saved.provider] + '» فورًا في كل الأدوات. عدّل الحقول ثم احفظ الإعدادات لتثبيت تعديلاتها.';
  }));
  const presets = {
    ollama: ['http://localhost:11434/v1', 'qwen2.5:3b'],
    lmstudio: ['http://localhost:1234/v1', 'qwen2.5:3b'],
    vllm: ['http://localhost:8000/v1', 'qwen2.5:3b'],
  };
  document.querySelectorAll('[data-own-preset]').forEach(btn => {
    btn.onclick = () => {
      const [url, model] = presets[btn.dataset.ownPreset] || presets.ollama;
      $('#ownBaseUrl').value = url; if (!$('#ownModel').value.trim()) $('#ownModel').value = model;
      status.textContent = 'اتعبّى مثال ' + btn.textContent.replace('مثال ', '') + ' — عدّل اسم النموذج لما عندك فعلًا، ثم اختر راديو «نموذجي الخاص» لتفعيل المسار فورًا أو احفظ الإعدادات.';
    };
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const saved = window.TawwarModelSettings.save(collect());
    const key = $('#ownModelKey').value.trim();
    if (key) localStorage.setItem(window.TawwarModelSettings.OWN_KEY, key);
    else localStorage.removeItem(window.TawwarModelSettings.OWN_KEY);
    const orKey = $('#openrouterLocalKey').value.trim();
    if (orKey) { localStorage.setItem(window.TawwarModelSettings.AI_KEY, orKey); localStorage.setItem('shop-openrouter-model', saved.openrouterModel); }
    else localStorage.removeItem(window.TawwarModelSettings.AI_KEY);
    fill(saved);
    status.className = 'note ok';
    status.textContent = 'اتحفظت إعدادات «' + labels[saved.provider] + '» على جهازك فقط. أي مفتاح خاص بقى في جهازك ولا يدخل النسخ الاحتياطي.';
  });
  let testController = null;
  $('#modelTestBtn').onclick = async () => {
    const btn = $('#modelTestBtn'), cancel = $('#modelCancelBtn');
    testController = new AbortController();
    btn.disabled = true; cancel.hidden = false;
    status.className = 'note'; status.textContent = 'جارٍ اختبار الاتصال دون أي بيانات نشاط…';
    try {
      const result = await window.TawwarModelSettings.test(collect(), testController.signal);
      status.className = 'note' + (result.ok ? ' ok' : '');
      status.textContent = result.message;
      if (result.models && result.models.length) {
        const dl = $('#ownModelList'); dl.innerHTML = '';
        result.models.forEach(m => { const o = document.createElement('option'); o.value = m; dl.appendChild(o); });
        $('#ownModelListNote').textContent = 'قائمة نماذج خادمك اتعبّت في حقل اسم النموذج (' + result.models.length + ' نموذجًا).';
      }
    } catch (e) {
      status.className = 'note';
      status.textContent = (e && e.name === 'AbortError') ? 'أُلغي اختبار الاتصال.' : (e.message || 'تعذر اختبار الاتصال.');
    } finally { btn.disabled = false; cancel.hidden = true; testController = null; }
  };
  const delOr = $('#openrouterDeleteKeyBtn');
  if (delOr) delOr.onclick = () => { localStorage.removeItem(window.TawwarModelSettings.AI_KEY); $('#openrouterLocalKey').value = ''; status.className = 'note ok'; status.textContent = 'حُذف مفتاح OpenRouter المحلي من جهازك بضغطة. مسار الوسيط والقالب المحلي كما هما.'; };
  $('#modelCancelBtn').onclick = () => { if (testController) testController.abort(); };

  // ===== ملفات ربط أي نموذج v34 =====
  const pStatus = $('#aiProfileStatus');
  let editingId = '';
  function draftProfile() {
    return PlatformCore.normalizeAiProfile({
      id: editingId || undefined,
      name: $('#profileName').value, provider: $('#profileProvider').value,
      baseUrl: $('#profileBaseUrl').value, model: $('#profileModel').value,
    });
  }
  function setDraft(p, key) {
    editingId = p ? p.id : '';
    $('#profileName').value = p ? p.name : '';
    $('#profileProvider').value = p ? p.provider : 'custom';
    $('#profileBaseUrl').value = p ? p.baseUrl : '';
    $('#profileModel').value = p ? p.model : '';
    $('#profileKey').value = key || '';
    providerNote();
  }
  function providerNote() {
    const preset = PlatformCore.aiProviderById($('#profileProvider').value);
    $('#profileProviderNote').textContent = preset.note || (preset.needsKey
      ? 'يحتاج مفتاحًا من حسابك عند ' + preset.label + ' — الصقه بنفسك في حقل المفتاح.'
      : 'محلي غالبًا بلا مفتاح.');
  }
  function renderProfiles() {
    const { store, keys } = window.TawwarModelSettings.loadProfiles();
    const list = $('#aiProfileList'); list.textContent = '';
    if (!store.profiles.length) { list.textContent = 'لا ملفات بعد — اختر مزودًا جاهزًا فوق واحفظ أول ملف.'; return; }
    const profilePathActive = window.TawwarModelSettings.load().provider === 'profile';
    store.profiles.forEach(p => {
      const isActive = profilePathActive && p.id === store.activeId;
      const item = document.createElement('div');
      item.className = 'ai-profile-item' + (isActive ? ' active' : '');
      const meta = document.createElement('div'); meta.className = 'ai-profile-meta';
      const title = document.createElement('strong');
      title.textContent = p.name + (isActive ? ' — المفعّل الآن'
        : (p.id === store.activeId ? ' — المختار عند تفعيل مسار الملفات' : ''));
      const sub = document.createElement('div'); sub.className = 'note';
      sub.textContent = PlatformCore.aiProviderById(p.provider).label + ' · ' + (p.model || 'بلا نموذج') + ' · ' + p.baseUrl + ' · ' + (keys[p.id] ? 'مفتاح محفوظ على الجهاز' : 'بلا مفتاح');
      meta.append(title, sub);
      const actions = document.createElement('div'); actions.className = 'ai-profile-actions';
      const mk = (label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-ghost btn-small'; b.textContent = label; b.onclick = fn; return b; };
      actions.append(
        mk('تفعيل', () => activateProfile(p.id)),
        mk('تعديل', () => { const cur = window.TawwarModelSettings.loadProfiles(); setDraft(p, cur.keys[p.id] || ''); pStatus.textContent = 'بتعدّل ملف «' + p.name + '» — احفظ لتثبيت التعديل.'; }),
        mk('حذف الملف', () => deleteProfile(p.id)),
      );
      item.append(meta, actions);
      list.appendChild(item);
    });
    window.TawwarModelSettings.refreshActiveLabels();
  }
  function activateProfile(id) {
    const { store, keys } = window.TawwarModelSettings.loadProfiles();
    store.activeId = id;
    window.TawwarModelSettings.saveProfiles(store, keys);
    const saved = window.TawwarModelSettings.save({ ...collect(), provider: 'profile', openrouterDefaultApplied: true });
    fill(saved); renderProfiles();
    const p = PlatformCore.activeAiProfile(store);
    pStatus.className = 'note ok';
    pStatus.textContent = 'اتفعّل ملف «' + (p ? p.name : '') + '» — الأدوات السبع وصياغة التقرير وأداة المحل هتستخدمه من دلوقتي.';
  }
  function deleteProfile(id) {
    const { store, keys } = window.TawwarModelSettings.loadProfiles();
    const gone = store.profiles.find(p => p.id === id);
    store.profiles = store.profiles.filter(p => p.id !== id);
    delete keys[id];
    if (store.activeId === id) store.activeId = store.profiles[0] ? store.profiles[0].id : '';
    window.TawwarModelSettings.saveProfiles(store, keys);
    if (editingId === id) setDraft(null, '');
    // لا ملفات وبقي مسار الملفات مفعّلًا: ارجع للقالب المحلي حتى لا يشير النشط لفراغ
    if (!store.profiles.length && window.TawwarModelSettings.load().provider === 'profile') {
      fill(window.TawwarModelSettings.save({ ...collect(), provider: 'local' }));
    }
    renderProfiles();
    pStatus.className = 'note ok';
    pStatus.textContent = 'اتحذف ملف «' + (gone ? gone.name : '') + '» ومفتاحه من جهازك.';
  }
  // أزرار المزودين الجاهزين + قائمة المزود
  const presetRow = $('#aiPresetRow'), providerSel = $('#profileProvider');
  PlatformCore.AI_PROVIDERS.forEach(preset => {
    const o = document.createElement('option'); o.value = preset.id; o.textContent = preset.label; providerSel.appendChild(o);
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn btn-ghost btn-small'; b.textContent = preset.label;
    b.dataset.aiPreset = preset.id;
    b.onclick = () => {
      editingId = '';
      $('#profileProvider').value = preset.id;
      $('#profileBaseUrl').value = preset.baseUrl;
      if (!$('#profileName').value.trim()) $('#profileName').value = preset.label + ' بتاعي';
      if (preset.modelHint && !$('#profileModel').value.trim()) $('#profileModel').value = preset.modelHint;
      providerNote();
      pStatus.className = 'note';
      pStatus.textContent = 'اتعبّى عنوان ' + preset.label + ' الرسمي — الصق مفتاحك بنفسك، اجلب النماذج أو اكتب اسم النموذج، اختبر الاتصال، ثم احفظ وفعّل.';
    };
    presetRow.appendChild(b);
  });
  providerSel.addEventListener('change', () => {
    const preset = PlatformCore.aiProviderById(providerSel.value);
    if (preset.baseUrl) $('#profileBaseUrl').value = preset.baseUrl;
    providerNote();
  });
  $('#profileNewBtn').onclick = () => { setDraft(null, ''); pStatus.textContent = 'ملف جديد — اختر مزودًا جاهزًا أو املأ العنوان المخصص.'; };
  $('#profileSaveBtn').onclick = () => {
    const p = draftProfile();
    const v = PlatformCore.validateAiBaseUrl(p.baseUrl);
    if (!v.ok) { pStatus.className = 'note'; pStatus.textContent = v.error; return; }
    if (!p.model) { pStatus.className = 'note'; pStatus.textContent = 'اكتب اسم النموذج أو اجلب قائمة النماذج واختر منها قبل الحفظ.'; return; }
    const { store, keys } = window.TawwarModelSettings.loadProfiles();
    const idx = store.profiles.findIndex(x => x.id === p.id);
    if (idx >= 0) store.profiles[idx] = p; else store.profiles.push(p);
    store.activeId = p.id;
    const key = $('#profileKey').value.trim();
    if (key) keys[p.id] = key; else delete keys[p.id];
    window.TawwarModelSettings.saveProfiles(store, keys);
    const saved = window.TawwarModelSettings.save({ ...collect(), provider: 'profile', openrouterDefaultApplied: true });
    editingId = p.id;
    fill(saved); renderProfiles();
    pStatus.className = 'note ok';
    pStatus.textContent = 'اتحفظ ملف «' + p.name + '» واتفعّل على جهازك فقط. المفتاح لا يدخل النسخ الاحتياطي أو التصدير.';
  };
  $('#profileDeleteKeyBtn').onclick = () => {
    $('#profileKey').value = '';
    if (editingId) {
      const { store, keys } = window.TawwarModelSettings.loadProfiles();
      delete keys[editingId];
      window.TawwarModelSettings.saveProfiles(store, keys);
      renderProfiles();
    }
    pStatus.className = 'note ok';
    pStatus.textContent = 'اتحذف مفتاح هذا الملف من جهازك. الملف نفسه باقٍ بلا مفتاح.';
  };
  $('#profileModelsBtn').onclick = async () => {
    const btn = $('#profileModelsBtn'); btn.disabled = true;
    pStatus.className = 'note'; pStatus.textContent = 'جارٍ جلب قائمة النماذج من المزود…';
    try {
      const models = await window.TawwarModelSettings.fetchModels(draftProfile(), $('#profileKey').value.trim());
      const dl = $('#profileModelList'); dl.innerHTML = '';
      models.forEach(m => { const o = document.createElement('option'); o.value = m; dl.appendChild(o); });
      pStatus.className = 'note ok';
      pStatus.textContent = models.length
        ? 'وصلت ' + models.length + ' نموذجًا من المزود — اختر من قائمة حقل اسم النموذج أو اكتبه يدويًا.'
        : 'المزود رد بلا قائمة نماذج مفهومة — اكتب اسم النموذج يدويًا كما في وثائقه.';
    } catch (e) { pStatus.className = 'note'; pStatus.textContent = e.message || 'تعذر جلب النماذج — اكتب اسم النموذج يدويًا.'; }
    finally { btn.disabled = false; }
  };
  $('#profileTestBtn').onclick = async () => {
    const btn = $('#profileTestBtn'); btn.disabled = true;
    pStatus.className = 'note'; pStatus.textContent = 'جارٍ اختبار اتصال حقيقي برسالة قصيرة بلا بيانات نشاط…';
    try {
      const result = await window.TawwarModelSettings.testProfile(draftProfile(), $('#profileKey').value.trim());
      pStatus.className = 'note ok'; pStatus.textContent = result.message;
    } catch (e) { pStatus.className = 'note'; pStatus.textContent = e.message || 'تعذر اختبار الاتصال.'; }
    finally { btn.disabled = false; }
  };
  // تهيئة: ترحيل الإعداد الحالي لملفات عند أول فتح، والمسودة فارغة حتى لا يستبدل حفظٌ ملفًا قائمًا دون قصد
  (function initProfiles() {
    window.TawwarModelSettings.loadProfiles();
    setDraft(null, '');
    renderProfiles();
  })();
})();

// ===== نمو: استيراد/تصدير + مهام قرارات + رسوم + تجربة موجهة =====
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const load = (k,d)=>{ try{return JSON.parse(localStorage.getItem(k)||'null')??d;}catch(_){return d;} };
  const save = (k,v)=>{ try{localStorage.setItem(k,JSON.stringify(v));}catch(_){} };
  const esc = v=>String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  function downloadCsv(name, rows){
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob(['\uFEFF'+PlatformCore.toCsv(rows)],{type:'text/csv;charset=utf-8'}));
    a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
  // --- رسوم ---
  let lastDecision=null, lastReportText='';
  function onReport(d, report){
    lastDecision=d; lastReportText=report||'';
    const cover=$('#reportPrintCover'), toc=$('#reportPrintToc');
    if(cover&&d){
      const when=new Date().toLocaleDateString('ar-EG-u-nu-latn',{year:'numeric',month:'long',day:'numeric'});
      cover.innerHTML='<div class="print-brand">قراري</div><h2>تقرير مشروع<br>'+esc(d.project.business||'نشاطي')+'</h2>'
        +'<p>'+esc([d.project.industry,d.project.city,d.project.country].filter(Boolean).join(' · '))+'</p>'
        +'<p>درجة الجاهزية '+esc(d.readiness)+'/100 — '+esc(d.readinessLabel)+'</p><p>'+esc(when)+'</p>'
        +'<p>أرقام محسوبة بالكود من بياناتك وافتراضات معلنة داخل التقرير.</p>';
    }
    if(toc&&report){
      const secs=PlatformCore.splitReportSections(report).slice(1);
      toc.innerHTML='<h2>فهرس التقرير</h2><ol>'+secs.map(s=>'<li>'+esc(s.title.replace(/^\d+\)\s*/,''))+'</li>').join('')+'</ol>';
    }
    const box=$('#reportCharts'); if(!box||!d) return;
    box.innerHTML =
      '<figure class="chart-card">'+PlatformCore.chartLineSvg((d.cashflow||[]).map(m=>({label:'شهر '+m.month,value:m.cash})),{title:'النقد التراكمي 12 شهرًا',unit:d.project.currency})+'</figure>'
      +'<figure class="chart-card">'+PlatformCore.chartBarsSvg((d.sensitivity||[]).map(x=>({label:x.label,value:x.delta})),{title:'حساسية الصافي ±10%',unit:d.project.currency})+'</figure>';
  }
  function onSim(kind,r,cur){
    const box=$('#simCharts'); if(!box||!r) return;
    if(kind==='simulate'){
      box.innerHTML='<figure class="chart-card">'+PlatformCore.chartBarsSvg([
        {label:'P5',value:r.netP5},{label:'P10',value:r.netP10},{label:'P25',value:r.netP25},{label:'وسيط',value:r.netP50},
        {label:'P75',value:r.netP75},{label:'P90',value:r.netP90},{label:'P95',value:r.netP95}],{title:'توزيع الصافي الشهري',unit:cur})+'</figure>';
    } else if(r.sensitivity){
      box.innerHTML='<figure class="chart-card">'+PlatformCore.chartBarsSvg(r.sensitivity.ranked.map(x=>({label:x.label,value:Math.round(x.muStar)})),{title:'روافع Morris μ*',unit:cur})+'</figure>';
    }
  }
  function onWeekly(entries,plan){
    const box=$('#weeklyChart');
    const hasPlan=plan&&Number(plan.weeklyOrders)>0;
    if(box) box.innerHTML = entries && entries.length
      ? '<figure class="chart-card">'+PlatformCore.chartBarsSvg(entries.slice(-8).flatMap(e=>hasPlan?[
          {label:(e.week||'أسبوع')+' فعلي',value:Number(e.orders)||0,color:'#22d3ee'},
          {label:(e.week||'أسبوع')+' خطة',value:Math.round(plan.weeklyOrders||0),color:'#f59e0b'}]
          :[{label:(e.week||'أسبوع')+' فعلي',value:Number(e.orders)||0,color:'#22d3ee'}]),
          {title:hasPlan?'طلبات: خطة مقابل فعلي':'طلبات فعلية أسبوعيًا',unit:'طلب',legend:hasPlan?[{label:'فعلي',color:'#22d3ee'},{label:'خطة',color:'#f59e0b'}]:[{label:'فعلي',color:'#22d3ee'}]})+'</figure>'
      : '';
    const sum=$('#weeklyTaskSummary');
    if(sum){ const a=PlatformCore.smartTaskAlerts(load('platform-tasks',[]));
      sum.textContent = a.total ? ('مهام القرارات: أنجزت '+a.done+' من '+a.total+' ('+a.completionPercent+'%)'+(a.overdue.length?' — متأخر '+a.overdue.length:'')+'.') : ''; }
  }
  window.TawwarGrowth={onReport,onSim,onWeekly};
  if(window.TawwarRenderWeekly)window.TawwarRenderWeekly(); // رسم أسبوعي عند الفتح لا بعد أول تعديل فقط

  // --- استيراد ---
  let pendingImport=null;
  const EXAMPLES={
    products:'المنتج,سعر البيع,التكلفة,وحدات شهرية,مخزون\nعباية كاجوال,399,180,120,80\nحجاب قطن,149,60,200,150',
    sales:'الأسبوع,مبيعات,طلبات,نقد,إنفاق تسويقي\nأسبوع 1,12000,30,25000,1500\nأسبوع 2,13500,34,27000,1500',
    expenses:'البند,المبلغ,التاريخ,التصنيف\nإيجار مخزن,2500,2026-12-01,ثابت\nإنترنت,400,2026-12-01,ثابت'
  };
  function renderImportPreview(manualMapping){
    const text=$('#importText').value;
    if(!manualMapping&&text.trim()){ const det=PlatformCore.detectImportKind(text);
      if(det.kind&&det.kind!==$('#importKind').value){ $('#importKind').value=det.kind;
        $('#importStatus').textContent='اكتُشف نوع البيانات تلقائيًا من العناوين — راجع المعاينة قبل التطبيق.'; }
      const savedMap=load('platform-import-mapping-'+$('#importKind').value,null);
      if(savedMap)manualMapping=savedMap; }
    const kind=$('#importKind').value;
    if(!text.trim()){ $('#importStatus').textContent='الصق جدولًا أو ارفع ملفًا أولًا.'; return; }
    pendingImport=PlatformCore.importTable(text,kind,manualMapping);
    const fields=PlatformCore.importFields(kind);
    const mappingControls='<div class="mapping-grid" aria-label="ربط أعمدة الاستيراد يدويًا">'+fields.map(f=>{
      const selected=pendingImport.mapping[f.field];
      const options='<option value="-1"'+(selected==null?' selected':'')+'>تجاهل هذا الحقل</option>'
        +pendingImport.headers.map((h,i)=>'<option value="'+i+'"'+(selected===i?' selected':'')+'>'+esc(h)+'</option>').join('');
      return '<label>'+esc(f.label)+(f.required?' *':'')+'<select data-import-map="'+esc(f.field)+'">'+options+'</select></label>';
    }).join('')+'</div><p class="note">غيّر أي قائمة لربط الحقل بعمود آخر أو تجاهله؛ تتحدث المعاينة فورًا ولا يُطبق شيء قبل زر التطبيق.</p>';
    const map=Object.entries(pendingImport.mapping).map(([f,i])=>f+' ← «'+esc(pendingImport.headers[i]||'')+'»').join(' · ')||'لا أعمدة مرتبطة';
    const rows=pendingImport.records.slice(0,8).map(r=>'<tr>'+Object.values(r).map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('');
    const heads=pendingImport.records[0]?Object.keys(pendingImport.records[0]).map(h=>'<th>'+esc(h)+'</th>').join(''):'';
    const existingForDedupe=kind==='products'?(load('platform-project',{}).products||[]):kind==='sales'?load('platform-weekly-log',[]):load('platform-expenses',[]);
    const ded=PlatformCore.dedupeImportRecords(pendingImport.records,kind,existingForDedupe);
    pendingImport.freshRecords=ded.fresh; pendingImport.duplicates=ded.duplicates;
    $('#importPreview').innerHTML='<p class="note">ربط الأعمدة الحالي: '+map+'</p>'+mappingControls
      +(ded.duplicates.length?'<p class="note">'+ded.duplicates.length+' صف مكرر ('+esc(ded.duplicates[0].reason)+') سيُستبعد عند التطبيق فلا يتضاعف حسابك.</p>':'')
      +'<p class="note">صفوف صالحة: <b>'+pendingImport.records.length+'</b> من '+pendingImport.totalRows+' — فاصل مكتشف: '+(pendingImport.delimiter==='\t'?'Tab (Excel)':esc(pendingImport.delimiter))+'</p>'
      +(pendingImport.warnings.length?'<ul class="warn-list">'+pendingImport.warnings.slice(0,12).map(w=>'<li>صف '+w.row+': '+esc(w.message)+'</li>').join('')+'</ul>':'<p class="note ok">لا تحذيرات.</p>')
      +(rows?'<div class="sim-table-wrap" role="region" aria-label="معاينة الصفوف المستوردة" tabindex="0"><table class="sim-table"><thead><tr>'+heads+'</tr></thead><tbody>'+rows+'</tbody></table></div>':'');
    $('#importApplyBtn').disabled=!pendingImport.records.length;
    $('#importStatus').textContent=pendingImport.records.length?'راجع المعاينة ثم طبّق — لن يتغير شيء قبل ضغط التطبيق.':'لا صفوف صالحة للتطبيق؛ صحح التحذيرات أو اربط الأعمدة يدويًا.';
    document.querySelectorAll('[data-import-map]').forEach(sel=>sel.onchange=()=>{
      const manual={};
      document.querySelectorAll('[data-import-map]').forEach(s=>{ manual[s.dataset.importMap]=Number(s.value); });
      save('platform-import-mapping-'+kind,manual);
      renderImportPreview(manual);
    });
  }
  // زر اختيار ملف عربي مخصص: الاسم يظهر بعد الاختيار، والاستيراد نفسه بلا تغيير
  document.querySelectorAll('.file-picker input[type="file"]').forEach(inp=>{
    inp.addEventListener('change',()=>{
      const nameEl=inp.closest('.file-picker')?.querySelector('[data-file-name]');
      if(!nameEl)return;
      const f=inp.files&&inp.files[0];
      nameEl.textContent=f?f.name:'لم يُختر ملف';
      nameEl.title=f?f.name:'';
      nameEl.classList.toggle('has-file',!!f);
    });
  });
  if($('#importPreviewBtn')){
    $('#importPreviewBtn').onclick=()=>renderImportPreview(); // لا تمرير حدث النقر كربط يدوي
    // v45 اختصار خطوة: لصق الجدول يعاين فورًا، والتطبيق يبقى بضغطة مراجعة
    let importPasteTimer=null;
    $('#importText').addEventListener('paste',()=>{ clearTimeout(importPasteTimer);
      importPasteTimer=setTimeout(()=>{ if($('#importText').value.trim())renderImportPreview(); },60); });
    $('#importExampleBtn').onclick=()=>{ $('#importText').value=EXAMPLES[$('#importKind').value]; renderImportPreview(); };
    $('#importKind').onchange=()=>{ pendingImport=null; $('#importApplyBtn').disabled=true; };
    $('#importFile').onchange=async e=>{ const f=e.target.files[0]; if(!f)return;
      if(f.size>2*1024*1024){ $('#importStatus').textContent='الملف أكبر من 2MB — قسّمه أو الصق الأعمدة المهمة فقط.'; return; }
      $('#importText').value=await f.text(); renderImportPreview(); };
    $('#importApplyBtn').onclick=()=>{
      if(!pendingImport||!pendingImport.records.length)return;
      const kind=pendingImport.kind, recs=pendingImport.freshRecords||pendingImport.records;
      const undo={kind,at:new Date().toISOString()};
      if(kind==='products'){
        undo.project=localStorage.getItem('platform-project');
        const proj=load('platform-project',{}); proj.products=recs.slice(0,30);
        if(recs[0]){ proj.product=recs[0].name; proj.sellPrice=recs[0].price; proj.productCost=recs[0].cost; }
        proj.currentStock=recs.reduce((a,r)=>a+(Number(r.stock)||0),0);
        save('platform-project',proj);
        if(window.TawwarSetReportProducts)window.TawwarSetReportProducts(proj.products);
        $('#importStatus').textContent='اتطبقت '+proj.products.length+' منتجًا على معالج التقرير (حد 30). افتح التقرير وراجع قبل التوليد.';
      } else if(kind==='sales'){
        undo.weekly=localStorage.getItem('platform-weekly-log');
        const entries=[...load('platform-weekly-log',[]),...recs].slice(-52);
        save('platform-weekly-log',entries);
        $('#importStatus').textContent='أُضيفت '+recs.length+' أسابيع للتسجيل الأسبوعي. حدّث الصفحة أو افتح وجهة التسجيل لرؤية خطة/فعلي.';
      } else {
        undo.expenses=localStorage.getItem('platform-expenses');
        const all=[...load('platform-expenses',[]),...recs]; save('platform-expenses',all);
        const total=all.reduce((a,r)=>a+(Number(r.amount)||0),0);
        $('#importStatus').textContent='اتسجلت '+recs.length+' مصروفات؛ إجمالي مصروفاتك المسجلة '+total.toLocaleString('ar-EG-u-nu-latn')+'. راجعها قبل اعتمادها ثابتًا شهريًا في التقرير.';
      }
      save('platform-import-undo',undo);
      $('#importUndoBtn').disabled=false; $('#importApplyBtn').disabled=true;
    };
    $('#importUndoBtn').onclick=()=>{
      const undo=load('platform-import-undo',null); if(!undo)return;
      const restore=(k,v)=>{ if(v==null)localStorage.removeItem(k); else localStorage.setItem(k,v); };
      if(undo.kind==='products')restore('platform-project',undo.project);
      if(undo.kind==='sales')restore('platform-weekly-log',undo.weekly);
      if(undo.kind==='expenses')restore('platform-expenses',undo.expenses);
      localStorage.removeItem('platform-import-undo');
      $('#importUndoBtn').disabled=true;
      $('#importStatus').textContent='تم التراجع عن آخر استيراد ورجعت البيانات السابقة. حدّث الصفحة لرؤية الأثر في كل الوجهات.';
    };
    if(load('platform-import-undo',null))$('#importUndoBtn').disabled=false;
    $('#exportProductsBtn').onclick=()=>{ const proj=load('platform-project',{}); downloadCsv('products.csv',PlatformCore.productsCsvRows(proj.products||[])); };
    $('#exportWeeklyBtn2').onclick=()=>downloadCsv('weekly-log.csv',PlatformCore.weeklyCsvRows(load('platform-weekly-log',[])));
    $('#exportExpensesBtn').onclick=()=>downloadCsv('expenses.csv',[['label','amount','date','category'],...load('platform-expenses',[]).map(r=>[r.label,r.amount,r.date,r.category])]);
  }

  // v39: مكتبات قراءة كسولة عند الطلب فقط (لا تُحمّل مع فتح المنصة)
  const lazyLibs={};
  function loadScriptOnce(src){ if(!lazyLibs[src])lazyLibs[src]=new Promise((res,rej)=>{
    const sc=document.createElement('script'); sc.src=src; sc.onload=()=>res(true); sc.onerror=()=>rej(new Error('تعذر تحميل مكتبة القراءة — تحتاج اتصالًا أول مرة فقط، أو الصق النص/CSV بدلًا من ذلك')); document.head.appendChild(sc); }); return lazyLibs[src]; }
  async function xlsxToCsvText(file){
    await loadScriptOnce('vendor/xlsx.full.min.js?v=v87');
    const wb=XLSX.read(await file.arrayBuffer(),{type:'array'});
    const ws=wb.Sheets[wb.SheetNames[0]];
    return XLSX.utils.sheet_to_csv(ws);
  }
  async function pdfToText(file){
    await loadScriptOnce('vendor/pdf.min.js?v=v87');
    pdfjsLib.GlobalWorkerOptions.workerSrc='vendor/pdf.worker.min.js?v=v87';
    const doc=await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise;
    let out='';
    for(let i=1;i<=Math.min(doc.numPages,10);i++){ const page=await doc.getPage(i);
      const tc=await page.getTextContent();
      let lineY=null;
      for(const it of tc.items){ const y=it.transform?Math.round(it.transform[5]):null;
        if(lineY!==null&&y!==null&&Math.abs(y-lineY)>2)out+='\n';
        else if(out&&!out.endsWith('\n')&&!out.endsWith(' '))out+=' ';
        out+=it.str; if(it.hasEOL)out+='\n'; lineY=y; }
      out+='\n'; }
    return out;
  }
  async function imageOcrText(file,onProgress){
    await loadScriptOnce('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js');
    const r=await Tesseract.recognize(file,'ara+eng',{logger:m=>{ if(onProgress&&m.status==='recognizing text')onProgress(Math.round((m.progress||0)*100)); }});
    return r.data.text||'';
  }
  // ملف حسابات XLSX يدخل نفس معاينة الربط
  const importFileEl=$('#importFile');
  if(importFileEl){ const prevOnChange=importFileEl.onchange;
    importFileEl.onchange=async e=>{ const f=e.target.files[0]; if(!f)return;
      if(/\.(xlsx|xls)$/i.test(f.name)){
        if(f.size>5*1024*1024){ $('#importStatus').textContent='الملف أكبر من 5MB — قسّمه أو صدّر الورقة المهمة CSV.'; return; }
        $('#importStatus').textContent='جارٍ قراءة ملف Excel على جهازك…';
        try{ $('#importText').value=await xlsxToCsvText(f); renderImportPreview(); }
        catch(err){ $('#importStatus').textContent=err.message; }
        return; }
      if(prevOnChange)prevOnChange(e); }; }
  // تكرار آخر مصروف ثابت بضغطة، بمراجعة في حالة الاستيراد قبل الحفظ الفعلي
  const recBtn=$('#recurringExpenseBtn');
  if(recBtn)recBtn.onclick=()=>{
    const rec=PlatformCore.recurringExpenseFrom(load('platform-expenses',[]));
    if(!rec){ $('#importStatus').textContent='لا مصروفات مسجلة بعد لتكرارها — استورد أو احفظ فاتورة أولًا.'; return; }
    const all=[...load('platform-expenses',[]),rec]; save('platform-expenses',all);
    $('#importStatus').textContent='اتكرر «'+rec.label+'» بمبلغ '+rec.amount.toLocaleString('ar-EG-u-nu-latn')+' بتاريخ اليوم. عدّله من تصدير المصروفات إن تغير.';
  };
  // فاتورة: استخراج لمراجعة بشرية، والحفظ كمصروف بعد تأكيد المستخدم فقط
  function showInvoiceReview(parsed){
    $('#invSupplier').value=parsed.supplier||''; $('#invDate').value=PlatformCore.invoiceDateDisplay(parsed.date);
    $('#invTotal').value=parsed.total==null?'':parsed.total; $('#invTax').value=parsed.tax==null?'':parsed.tax;
    $('#invoiceConfidence').textContent='ثقة الاستخراج '+Math.round(parsed.confidence*100)+'% — راجع قبل الحفظ';
    $('#invoiceItems').innerHTML=(parsed.items.length?'<ul class="warn-list">'+parsed.items.map(i=>'<li>'+esc(i.label)+': '+i.amount.toLocaleString('ar-EG-u-nu-latn')+'</li>').join('')+'</ul>':'<p class="note">لا بنود مفصلة مستخرجة.</p>')
      +(parsed.warnings.length?'<ul class="warn-list">'+parsed.warnings.map(w=>'<li>'+esc(w)+'</li>').join('')+'</ul>':'<p class="note ok">لا تحذيرات — راجع الأرقام بعينك قبل الحفظ.</p>');
    $('#invoiceSaveBtn').disabled=false;
  }
  const invExtract=$('#invoiceExtractBtn');
  if(invExtract)invExtract.onclick=async()=>{
    const f=$('#invoiceFile').files[0]; const status=$('#invoiceStatus');
    try{
      let text=$('#invoiceText').value.trim();
      if(f){
        if(f.size>10*1024*1024){ status.textContent='الملف أكبر من 10MB — صغّر الصورة أو الصق النص.'; return; }
        if(/\.pdf$/i.test(f.name)||f.type==='application/pdf'){ status.textContent='جارٍ استخراج نص PDF على جهازك…'; text=await pdfToText(f); }
        else { status.textContent='جارٍ قراءة الصورة OCR على جهازك… 0%';
          text=await imageOcrText(f,pct=>{ status.textContent='جارٍ قراءة الصورة OCR على جهازك… '+pct+'%'; }); }
        $('#invoiceText').value=text;
      }
      if(!text.trim()){ status.textContent='اختر صورة/PDF أو الصق نص الفاتورة أولًا.'; return; }
      const parsed=PlatformCore.parseInvoiceText(text);
      showInvoiceReview(parsed);
      status.textContent='استُخرجت الحقول كمسودة — راجعها وعدّلها ثم احفظ. لم يُحفظ شيء بعد.';
    }catch(err){ status.textContent=err.message||'تعذر الاستخراج — الصق نص الفاتورة يدويًا وسيعمل الاستخراج نفسه.'; }
  };
  const invExample=$('#invoiceExampleBtn');
  // v45 اختصار خطوة: اختيار ملف الفاتورة أو لصق نصها يستخرج فورًا للمراجعة، والحفظ يبقى بضغطة تأكيد
  const invFileEl=$('#invoiceFile');
  if(invFileEl)invFileEl.addEventListener('change',()=>{ if(invFileEl.files[0]&&invExtract)invExtract.click(); });
  const invTextEl=$('#invoiceText');
  if(invTextEl)invTextEl.addEventListener('paste',()=>{ setTimeout(()=>{
    if(invTextEl.value.trim()&&!($('#invoiceFile').files||[])[0]&&invExtract)invExtract.click(); },60); });
  if(invExample)invExample.onclick=()=>{ $('#invoiceText').value='المورد: شركة النور للخامات\nالتاريخ: 2026-12-01\nقماش قطن 1200\nخيوط وأزرار 300\nضريبة: 210\nالإجمالي: 1710'; invExtract.click(); };
  const invSave=$('#invoiceSaveBtn');
  if(invSave)invSave.onclick=()=>{
    const label=$('#invSupplier').value.trim(), amount=Number($('#invTotal').value);
    if(!label||!(amount>0)){ $('#invoiceStatus').textContent='أدخل البند والإجمالي الصحيحين قبل الحفظ.'; return; }
    const isoDate=PlatformCore.parseInvoiceDateInput($('#invDate').value);
    if(isoDate===null){ $('#invoiceStatus').textContent='التاريخ غير صحيح — اكتبه بصيغة يوم/شهر/سنة مثل 01/12/2026.'; return; }
    const rec={label,amount,date:isoDate||new Date().toISOString().slice(0,10),category:$('#invCategory').value.trim()||'مشتريات'};
    const ded=PlatformCore.dedupeImportRecords([rec],'expenses',load('platform-expenses',[]));
    if(ded.duplicates.length){ $('#invoiceStatus').textContent='هذه الفاتورة مسجلة أصلًا بنفس البند والمبلغ والتاريخ — لم تُحفظ مرة ثانية.'; return; }
    save('platform-expenses',[...load('platform-expenses',[]),rec]);
    $('#invoiceStatus').textContent='اتحفظت الفاتورة كمصروف «'+label+'» بمبلغ '+amount.toLocaleString('ar-EG-u-nu-latn')+'.';
    invSave.disabled=true;
  };
  const weeklyCsv=$('#weeklyCsvBtn'); if(weeklyCsv)weeklyCsv.onclick=()=>downloadCsv('weekly-log.csv',PlatformCore.weeklyCsvRows(load('platform-weekly-log',[])));
  const reportCsv=$('#reportCsvBtn'); if(reportCsv)reportCsv.onclick=()=>{
    const versions=load('platform-report-versions',[]);
    downloadCsv('project-report.csv',PlatformCore.reportCsvRows(lastReportText||(versions[0]&&versions[0].report)||''));
  };

  // --- مهام القرارات ---
  function getTasks(){ return load('platform-tasks',[]); }
  function renderTasks(){
    const tasks=getTasks(), a=PlatformCore.smartTaskAlerts(tasks);
    const alertHtml=a.message
      ? esc(a.message)+' <a href="#/decisions">افتح لوحة قراراتي</a>.' : '';
    ['#taskAlerts','#taskAlerts2'].forEach(sel=>{ const el=$(sel); if(el){ el.innerHTML=alertHtml; el.hidden=!alertHtml; } });
    const badge=$('#taskBadge'); if(badge)badge.textContent=a.total?('أنجزت '+a.done+'/'+a.total):'محلي';
    const prog=$('#taskProgress'); if(prog)prog.textContent=a.completionPercent+'% منجز';
    const list=$('#taskList'); if(!list)return;
    if(!tasks.length){ list.innerHTML='<p class="note">لا مهام بعد — ولّدها من آخر تقرير أو أضف مهمة يدويًا.</p>'; return; }
    const order={'عالية':0,'متوسطة':1,'منخفضة':2};
    list.innerHTML=[...tasks].sort((x,y)=>(x.status==='done')-(y.status==='done')||(order[x.priority]??3)-(order[y.priority]??3)||String(x.due||'9999').localeCompare(String(y.due||'9999')))
      .map(t=>'<article class="task-item'+(t.status==='done'?' done':'')+'"><div><strong>'+esc(t.title)+'</strong>'
        +(t.why?'<p class="note">'+esc(t.why)+'</p>':'')
        +'<p class="note">أولوية '+esc(t.priority)+' · موعد '+esc(t.due||'—')+' · مسؤول '+esc(t.owner||'أنا')+'</p></div>'
        +'<label>الحالة<select data-task-status="'+esc(t.id)+'"><option value="todo"'+(t.status==='todo'?' selected':'')+'>لم تبدأ</option><option value="doing"'+(t.status==='doing'?' selected':'')+'>جارية</option><option value="done"'+(t.status==='done'?' selected':'')+'>منجزة</option></select></label>'
        +'<button class="btn btn-ghost btn-small" type="button" data-task-del="'+esc(t.id)+'">حذف</button></article>').join('');
    list.querySelectorAll('[data-task-status]').forEach(sel=>sel.onchange=()=>{
      const ts=getTasks().map(t=>t.id===sel.dataset.taskStatus?{...t,status:sel.value,doneAt:sel.value==='done'?new Date().toISOString():null}:t);
      save('platform-tasks',ts); renderTasks();
    });
    list.querySelectorAll('[data-task-del]').forEach(btn=>btn.onclick=()=>{
      save('platform-tasks',getTasks().filter(t=>t.id!==btn.dataset.taskDel)); renderTasks();
    });
  }
  function generateTasks(){
    const decisions=(lastDecision&&lastDecision.decisions)||load('platform-last-decisions',[]);
    if(!decisions.length){ const s=$('#taskStatus'); if(s)s.textContent='اعمل تقرير مشروعك أولًا ثم ولّد المهام من قراراته.'; return 0; }
    const fresh=PlatformCore.tasksFromDecisions(decisions);
    const existing=getTasks(), ids=new Set(existing.map(t=>t.id));
    const added=fresh.filter(t=>!ids.has(t.id));
    save('platform-tasks',[...added,...existing].slice(0,100));
    renderTasks();
    const s=$('#taskStatus'); if(s)s.textContent=added.length?('اتولدت '+added.length+' مهام من قرارات التقرير بمواعيد وأولويات.'):'مهام هذا التقرير موجودة أصلًا في اللوحة.';
    return added.length;
  }
  if($('#taskForm')){
    $('#taskForm').onsubmit=e=>{ e.preventDefault(); const f=new FormData(e.target);
      const title=String(f.get('title')||'').trim(); if(!title)return;
      const task={id:'task-manual-'+Date.now().toString(36),title,priority:String(f.get('priority')||'متوسطة'),
        due:String(f.get('due')||'')||PlatformCore.tasksFromDecisions([{title}])[0].due,
        owner:String(f.get('owner')||'أنا'),status:'todo',source:'manual',createdAt:new Date().toISOString().slice(0,10)};
      save('platform-tasks',[task,...getTasks()].slice(0,100)); e.target.reset();
      const owner=e.target.elements.owner; if(owner)owner.value='أنا';
      renderTasks(); };
    $('#tasksFromReportBtn').onclick=generateTasks;
  }
  const reportTasks=$('#reportTasksBtn');
  if(reportTasks)reportTasks.onclick=()=>{ generateTasks(); location.hash='#/decisions'; };
  renderTasks();

  // --- تجربة موجهة ---
  function trialState(){ return load('platform-trial',{events:[],done:[]}); }
  function renderTrial(){
    const box=$('#trialSteps'); if(!box)return;
    const st=trialState(), steps=PlatformCore.trialSteps();
    box.innerHTML=steps.map((s,i)=>'<li class="trial-step'+(st.done.includes(s.id)?' done':'')+'">'
      +'<div><strong>'+(i+1)+'. '+esc(s.title)+'</strong> <span class="note">('+s.minutes+' دقيقة)</span><p class="note">'+esc(s.hint)+'</p></div>'
      +'<div class="actions-inline"><a class="btn btn-small" href="'+s.route+'" data-trial-start="'+s.id+'">افتح الخطوة</a>'
      +'<button class="btn btn-ghost btn-small" type="button" data-trial-done="'+s.id+'">'+(st.done.includes(s.id)?'تمت ✓':'علّمها تمت')+'</button>'
      +'<button class="btn btn-ghost btn-small" type="button" data-trial-stuck="'+s.id+'">وقفت هنا</button></div></li>').join('');
    const push=(type,step)=>{ const cur=trialState(); cur.events=[...(cur.events||[]),{type,step,at:new Date().toISOString()}].slice(-100);
      if(type==='done'&&!cur.done.includes(step))cur.done.push(step); save('platform-trial',cur); renderTrial(); };
    box.querySelectorAll('[data-trial-start]').forEach(a=>a.onclick=()=>push('start',a.dataset.trialStart));
    box.querySelectorAll('[data-trial-done]').forEach(b=>b.onclick=()=>push('done',b.dataset.trialDone));
    box.querySelectorAll('[data-trial-stuck]').forEach(b=>b.onclick=()=>{ push('stuck',b.dataset.trialStuck);
      $('#trialStatus').textContent='اتسجل موضع الاحتكاك محليًا — اكتبه في الملاحظات وانسخها لمن يطوّر المنصة.'; });
    const sum=PlatformCore.frictionSummary(st.events||[]);
    const fr=$('#frictionOut');
    if(fr)fr.textContent='قياس محلي: أكملت '+st.done.length+' من '+steps.length+' خطوات ('+sum.completionPercent+'%)، أحداث مسجلة '+sum.total+' على جهازك فقط.';
    const ts=$('#trialStatus');
    if(ts&&st.done.length===steps.length)ts.textContent='خلصت التجربة كلها — املأ الملاحظات وانسخها، ثم استبدل المثال بأرقامك الحقيقية.';
  }
  if($('#trialSteps')){
    renderTrial();
    $('#trialExampleBtn').onclick=()=>{
      const ex=PlatformCore.trialExample(), proj=load('platform-project',{});
      save('platform-project',{...proj,...ex,products:[{name:ex.product,price:ex.sellPrice,cost:ex.productCost,units:ex.monthlyDemand,stock:ex.currentStock}]});
      if(window.TawwarSetReportProducts)window.TawwarSetReportProducts([{name:ex.product,price:ex.sellPrice,cost:ex.productCost,units:ex.monthlyDemand,stock:ex.currentStock}]);
      $('#trialStatus').textContent='اتحمّل المثال المصري التوضيحي في بيانات التقرير — افتح خطوة التقرير وولّده، ثم استبدله بأرقامك قبل أي قرار.';
    };
    $('#trialResetBtn').onclick=()=>{ localStorage.removeItem('platform-trial'); renderTrial(); };
    $('#feedbackCopyBtn').onclick=async()=>{
      const f=new FormData($('#feedbackForm')), st=trialState();
      const text=PlatformCore.feedbackText({stepsDone:st.done,rating:f.get('rating'),hardest:f.get('hardest'),notes:f.get('notes')});
      try{ await navigator.clipboard.writeText(text); $('#feedbackStatus').textContent='اتنسخت الملاحظات — الصقها أين تشاء؛ لم يُرسل شيء تلقائيًا.'; }
      catch(_){ $('#feedbackStatus').textContent=text; }
    };
  }
})();

// ===== شكل وتطوير: بحث فوري، وضع فاتح، حفظ مرئي، تراجع عام، بطاقة قرار =====
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const esc = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch (_) { return d; } };

  // --- الوضع الفاتح/الداكن ---
  function applyTheme(theme, saveIt) {
    const next = theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    const label = $('#themeToggleLabel');
    if (label) label.textContent = next === 'light' ? 'داكن' : 'فاتح';
    const btn = $('#themeToggleBtn');
    if (btn) btn.setAttribute('aria-pressed', next === 'light' ? 'true' : 'false');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', next === 'light' ? '#eef4ff' : '#070d1f');
    if (saveIt) { try { localStorage.setItem('platform-theme', next); } catch (_) {} }
  }
  // الشريط اللاصق تحت الهيدر بارتفاعه الفعلي حتى لا يغطي روابطه أبدًا
  const syncTopbarH = () => { const tb = document.querySelector('.topbar');
    if (tb) document.documentElement.style.setProperty('--topbar-h', tb.offsetHeight + 'px'); };
  syncTopbarH(); window.addEventListener('resize', syncTopbarH);
  let savedTheme = 'dark';
  try { savedTheme = localStorage.getItem('platform-theme') || document.documentElement.dataset.theme || 'dark'; } catch (_) {}
  applyTheme(savedTheme, false);
  const themeBtn = $('#themeToggleBtn');
  if (themeBtn) themeBtn.onclick = () => applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light', true);

  // --- حفظ تلقائي مرئي ---
  const saveState = $('#saveState');
  let saveTimer = null;
  function showSave(text, saving) {
    if (!saveState) return;
    saveState.hidden = false;
    saveState.textContent = text;
    saveState.classList.toggle('saving', !!saving);
    clearTimeout(saveTimer);
    if (!saving) saveTimer = setTimeout(() => { saveState.hidden = true; }, 2600);
  }
  document.addEventListener('input', e => {
    const el = e.target;
    if (!el || el.type === 'password' || el.type === 'range' || el.id === 'globalSearchInput') return;
    if (el.dataset && el.dataset.noSave != null) return; // منزلقات تقدير «ماذا لو» عرض فقط، لا حفظ
    if (el.matches && el.matches('input,textarea,select')) showSave('جارٍ الحفظ…', true);
  }, true);

  // --- مسودات الحقول: ما يكتبه المستخدم يبقى بعد التحديث، فمؤشر الحفظ صادق ---
  // قياس v52: تسعير 10/10 وأدوات 8/8 ورسائل 6/6 كانت تضيع عند التحديث رغم «جارٍ الحفظ…»
  const DRAFT_KEY = 'platform-drafts-v1';
  const draftKeyOf = el => {
    if (!el || !el.matches || !el.matches('input,textarea,select')) return null;
    if (['password', 'file', 'hidden', 'checkbox', 'radio', 'range', 'submit', 'button'].includes(el.type)) return null;
    if (el.id === 'globalSearchInput' || (el.dataset && (el.dataset.noSave != null || el.dataset.pm || el.dataset.pfield))) return null;
    const ident = (el.id || '') + ' ' + (el.name || '');
    if (/key|password|token|secret/i.test(ident)) return null; // لا مفاتيح ولا أسرار في المسودات أبدًا
    const form = el.closest ? el.closest('form') : null;
    const scope = form && form.id ? form.id : (el.closest && el.closest('[id]') ? el.closest('[id]').id : 'page');
    const field = el.name || el.id;
    return field ? scope + ':' + field : null;
  };
  const loadDrafts = () => { try { const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}'); return d && typeof d === 'object' ? d : {}; } catch (_) { return {}; } };
  const saveDraft = el => {
    const k = draftKeyOf(el); if (!k) return;
    const v = String(el.value == null ? '' : el.value);
    if (v.length > 50000) return;
    // حفظ فوري بلا مؤقّت: مؤقّت واحد كان يبتلع الحقول السابقة عند التنقل السريع بينها
    const d = loadDrafts(); d[k] = v;
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch (_) { showSave('تعذر الحفظ على الجهاز', true); }
  };
  document.addEventListener('input', e => saveDraft(e.target), true);
  document.addEventListener('change', e => saveDraft(e.target), true);
  // إرسال نموذج إضافة/تسجيل يفرّغ مسودته حتى لا تعود قيم أُضيفت فعلًا
  document.addEventListener('submit', e => {
    const form = e.target;
    if (!form || !['taskForm', 'weeklyForm', 'feedbackForm'].includes(form.id)) return;
    const d = loadDrafts(); let changed = false;
    Object.keys(d).forEach(k => { if (k.startsWith(form.id + ':')) { delete d[k]; changed = true; } });
    if (changed) { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch (_) {} }
  }, true);
  // استعادة المسودات عند الفتح (الحقول الثابتة في الصفحة)
  (() => {
    const d = loadDrafts();
    document.querySelectorAll('input,textarea,select').forEach(el => {
      const k = draftKeyOf(el);
      if (k && Object.prototype.hasOwnProperty.call(d, k)) el.value = d[k];
    });
    // التسعير يعيد الحساب بالأرقام المستعادة فورًا لا بالأمثلة
    const calc = document.querySelector('#calcForm');
    if (calc) calc.dispatchEvent(new Event('input', { bubbles: true }));
  })();
  try {
    const rawSet = localStorage.setItem.bind(localStorage);
    const rawRemove = localStorage.removeItem.bind(localStorage);
    localStorage.setItem = function (k, v) {
      try { rawSet(k, v); }
      catch (err) { showSave('تعذر الحفظ على الجهاز', true); throw err; }
      if (k !== 'platform-events') showSave('تم الحفظ على جهازك ✓', false);
    };
    localStorage.removeItem = function (k) {
      rawRemove(k);
      if (k !== 'platform-events') showSave('تم الحفظ على جهازك ✓', false);
    };
  } catch (_) { /* بعض المتصفحات تمنع إعادة تعريف التخزين؛ مؤشر الإدخال يبقى */ }

  // --- تراجع عام لآخر إجراء مدمر (دون مفاتيح سرية أبدًا) ---
  const UNDO_KEYS = ['platform-profile','platform-products','platform-results','platform-form','platform-project','platform-report-versions','platform-weekly-log','platform-model-settings','platform-tasks','platform-expenses','platform-trial','platform-last-decisions','shop-manager-v1','shop-openrouter-model','platform-decision-log','platform-provenance','platform-week-execution','platform-exec-messages'];
  let undoSnapshot = null, undoTimer = null;
  function snapshotStorage() {
    const snap = {};
    UNDO_KEYS.forEach(k => { try { snap[k] = localStorage.getItem(k); } catch (_) { snap[k] = null; } });
    return snap;
  }
  function sameSnapshot(a, b) { return UNDO_KEYS.every(k => a[k] === b[k]); }
  function hideUndo() { const toast = $('#undoToast'); if (toast) toast.hidden = true; }
  function offerUndo(before, label) {
    undoSnapshot = before;
    const toast = $('#undoToast'), text = $('#undoToastText');
    if (!toast || !text) return;
    text.textContent = 'تم: ' + label + '. تقدر تتراجع عن آخر إجراء.';
    toast.hidden = false;
    clearTimeout(undoTimer);
    undoTimer = setTimeout(hideUndo, 12000);
  }
  function doUndo() {
    if (!undoSnapshot) return;
    const snap = undoSnapshot; undoSnapshot = null;
    UNDO_KEYS.forEach(k => {
      try { if (snap[k] == null) localStorage.removeItem(k); else localStorage.setItem(k, snap[k]); } catch (_) {}
    });
    hideUndo();
    showSave('تم التراجع عن آخر إجراء ✓', false);
    setTimeout(() => location.reload(), 250);
  }
  const undoBtn = $('#undoToastBtn'); if (undoBtn) undoBtn.onclick = doUndo;
  const undoClose = $('#undoToastClose'); if (undoClose) undoClose.onclick = hideUndo;
  document.addEventListener('click', e => {
    const btn = e.target.closest && e.target.closest('button');
    if (!btn || btn.id === 'undoToastBtn') return;
    const destructive = btn.matches('[data-task-del],[data-paction="delete"],#weeklyClearBtn,#trialResetBtn,#backupImportBtn,#importApplyBtn')
      || (btn.textContent.trim() === 'حذف' && btn.closest('#history,#productList,.history'));
    if (!destructive) return;
    const before = snapshotStorage();
    const label = (btn.textContent || 'إجراء').trim().slice(0, 60);
    setTimeout(() => { if (!sameSnapshot(before, snapshotStorage())) offerUndo(before, label); }, 450);
  }, true);

  // --- بحث فوري ---
  const dialog = $('#globalSearchDialog'), input = $('#globalSearchInput'), resultsBox = $('#globalSearchResults');
  let searchResults = [], activeIdx = 0;
  function renderSearch() {
    if (!resultsBox || !input) return;
    searchResults = PlatformCore.searchPlatform(input.value, { tasks: load('platform-tasks', []) });
    activeIdx = Math.max(0, Math.min(activeIdx, searchResults.length - 1));
    resultsBox.innerHTML = searchResults.length
      ? searchResults.map((r, i) => '<button type="button" role="option" aria-selected="' + (i === activeIdx) + '" class="search-result' + (i === activeIdx ? ' active' : '') + '" data-search-idx="' + i + '"><span class="search-result-type">' + esc(r.type) + '</span><span class="search-result-title">' + esc(r.title) + '</span><span class="search-result-arrow" aria-hidden="true">←</span></button>').join('')
      : '<div class="empty-state">لا نتيجة مطابقة — جرّب كلمة أقصر مثل «سعر» أو «مهمة» أو «مورد».</div>';
    resultsBox.querySelectorAll('[data-search-idx]').forEach(b => {
      b.onclick = () => openSearchResult(Number(b.dataset.searchIdx));
      b.onmouseenter = () => { activeIdx = Number(b.dataset.searchIdx); renderSearch(); };
    });
  }
  function openSearchResult(i) {
    const r = searchResults[i]; if (!r) return;
    if (dialog && dialog.open) dialog.close();
    if (/\.html$/.test(r.route)) { location.href = r.route; return; }
    if (r.route === '#a11y') { const b = $('#a11yBtn'); if (b) b.click(); return; }
    location.hash = r.route;
    if (r.taskId) {
      if (window.TawwarCancelRouteJump) window.TawwarCancelRouteJump();
      setTimeout(() => {
        document.querySelectorAll('.task-item.highlight').forEach(el => el.classList.remove('highlight'));
        const el = document.querySelector('[data-task-item="' + CSS.escape(r.taskId) + '"]');
        if (el) { el.classList.add('highlight'); el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
      }, 180);
    }
  }
  function openSearch() {
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    activeIdx = 0; renderSearch();
    setTimeout(() => { input.focus(); input.select(); }, 30);
  }
  const searchBtn = $('#globalSearchBtn'); if (searchBtn) searchBtn.onclick = openSearch;
  if (input) {
    input.addEventListener('input', () => { activeIdx = 0; renderSearch(); });
    input.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (dialog && dialog.open) dialog.close(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); activeIdx = Math.min(searchResults.length - 1, activeIdx + 1); renderSearch(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); activeIdx = Math.max(0, activeIdx - 1); renderSearch(); }
      else if (e.key === 'Enter') { e.preventDefault(); openSearchResult(activeIdx); }
    });
  }
  const shortcutList = $('#shortcutList');
  if (shortcutList) shortcutList.innerHTML = PlatformCore.keyboardShortcuts().map(s => '<li><span>' + esc(s.action) + '</span><kbd>' + esc(s.keys) + '</kbd></li>').join('');

  function isEditable(el) {
    return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || ''));
  }
  document.addEventListener('keydown', e => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && (e.key.toLowerCase() === 'k')) { e.preventDefault(); openSearch(); return; }
    if (mod && e.key.toLowerCase() === 'z' && !isEditable(e.target) && undoSnapshot) { e.preventDefault(); doUndo(); return; }
    if (e.key === '/' && !isEditable(e.target)) { e.preventDefault(); openSearch(); return; }
    if (e.altKey && !isEditable(e.target)) {
      const routes = { '1': '#/', '2': '#/report', '3': '#/pricing', '4': '#/messages', '5': '#/decisions' };
      if (routes[e.key]) { e.preventDefault(); location.hash = routes[e.key]; }
      else if (e.key.toLowerCase() === 't') { e.preventDefault(); applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light', true); }
    }
  });

  // --- بطاقة قرار PNG قابلة للمشاركة ---
  function wrapCanvasText(ctx, text, maxWidth) {
    const words = String(text || '').split(/\s+/).filter(Boolean), lines = [];
    let line = '';
    words.forEach(w => {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w; }
      else line = test;
    });
    if (line) lines.push(line);
    return lines.slice(0, 4);
  }
  async function decisionCardPng() {
    const status = $('#decisionCardStatus'), btn = $('#decisionCardBtn');
    const data = PlatformCore.decisionCardData(load('platform-tasks', []), load('platform-last-decisions', []));
    if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); }
    try {
      const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350;
      const ctx = cv.getContext('2d');
      const grad = ctx.createLinearGradient(0, 0, 1080, 1350);
      grad.addColorStop(0, '#071633'); grad.addColorStop(.55, '#14245c'); grad.addColorStop(1, '#3b1470');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, 1080, 1350);
      ctx.fillStyle = 'rgba(34,211,238,.16)'; ctx.beginPath(); ctx.arc(150, 150, 260, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(245,158,11,.14)'; ctx.beginPath(); ctx.arc(980, 1180, 300, 0, Math.PI * 2); ctx.fill();
      ctx.direction = 'rtl'; ctx.textAlign = 'right';
      ctx.fillStyle = '#67e8f9'; ctx.font = '800 38px "Segoe UI",Tahoma,sans-serif';
      ctx.fillText('قراري', 980, 110);
      ctx.fillStyle = '#ffffff'; ctx.font = '900 76px "Segoe UI",Tahoma,sans-serif';
      ctx.fillText(data.title, 980, 215);
      ctx.fillStyle = '#c7d2fe'; ctx.font = '600 34px "Segoe UI",Tahoma,sans-serif';
      ctx.fillText(data.subtitle, 980, 275);
      ctx.fillStyle = 'rgba(255,255,255,.1)';
      ctx.beginPath(); ctx.roundRect(90, 320, 900, 105, 28); ctx.fill();
      ctx.fillStyle = '#a7f3d0'; ctx.font = '800 38px "Segoe UI",Tahoma,sans-serif';
      ctx.fillText(data.progress, 940, 388);
      let y = 520;
      const items = data.items.length ? data.items : [{ title: 'اعمل تقرير مشروعك وحوّل أول قرار لمهمة', meta: 'ابدأ من وجهة التقرير' }];
      items.forEach((item, i) => {
        ctx.fillStyle = 'rgba(255,255,255,.09)';
        ctx.beginPath(); ctx.roundRect(90, y - 58, 900, 150, 26); ctx.fill();
        ctx.fillStyle = '#fbbf24'; ctx.font = '900 42px "Segoe UI",Tahoma,sans-serif';
        ctx.fillText(String(i + 1), 940, y + 5);
        ctx.fillStyle = '#ffffff'; ctx.font = '800 36px "Segoe UI",Tahoma,sans-serif';
        const lines = wrapCanvasText(ctx, item.title, 760);
        lines.slice(0, 2).forEach((line, j) => ctx.fillText(line, 875, y - 2 + j * 44));
        ctx.fillStyle = '#b3bedd'; ctx.font = '600 27px "Segoe UI",Tahoma,sans-serif';
        ctx.fillText(item.meta || '', 875, y + 72);
        y += 180;
      });
      if (data.alert) {
        ctx.fillStyle = '#fde68a'; ctx.font = '700 29px "Segoe UI",Tahoma,sans-serif';
        wrapCanvasText(ctx, data.alert, 880).slice(0, 2).forEach((line, j) => ctx.fillText(line, 980, y + 28 + j * 40));
      }
      ctx.fillStyle = '#94a3b8'; ctx.font = '600 27px "Segoe UI",Tahoma,sans-serif';
      ctx.fillText('خطة صغيرة واضحة خير من قرار كبير مؤجل', 980, 1285);
      const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
      if (!blob) throw new Error('تعذر إنشاء الصورة');
      const file = new File([blob], 'decision-card.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'قراراتي القادمة — قراري' });
        if (status) { status.className = 'note ok'; status.textContent = 'اتشاركت بطاقة القرار.'; }
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = 'decision-card.png'; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        if (status) { status.className = 'note ok'; status.textContent = 'اتنزّلت بطاقة القرار PNG — شاركها من جهازك.'; }
      }
    } catch (err) {
      if (status && err.name !== 'AbortError') { status.className = 'note err'; status.textContent = 'تعذر إنشاء البطاقة: ' + err.message; }
    } finally {
      if (btn) { btn.disabled = false; btn.removeAttribute('aria-busy'); }
    }
  }
  const cardBtn = $('#decisionCardBtn');
  if (cardBtn) cardBtn.onclick = decisionCardPng;
})();


// ===== لوحة مؤشرات + مقارنة سيناريوهات + تنبيه تعادل عند تغير تكلفة/سعر =====
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch (_) { return d; } };
  const esc = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const fmtVal = c => c.value == null ? '—' : ((Number(c.value) === 0 ? 0 : Number(c.value)).toLocaleString('ar-EG-u-nu-latn') + (c.unit ? ' ' + c.unit : ''));

  function renderDashboard() {
    const body = $('#homeDashboardBody'); if (!body) return;
    const d = PlatformCore.dashboardSummary({
      project: load('platform-project', {}), versions: load('platform-report-versions', []),
      tasks: load('platform-tasks', []), weekly: load('platform-weekly-log', [])
    });
    if (!d.hasAnyData) {
      body.innerHTML = '<div class="dash-empty"><p>لسه ما عندكش بيانات محلية هنا، فمش هنخترع أرقام. اعمل تقريرك أو جرّب المثال المصري في 5 دقائق، وستظهر مؤشراتك الحقيقية هنا.</p>'
        + '<div class="actions" style="justify-content:center"><a class="btn btn-primary btn-small" href="#/report">اعمل تقريري</a>'
        + '<a class="btn btn-ghost btn-small" href="#/trial">تجربة 5 دقائق</a></div></div>';
      return;
    }
    body.innerHTML =
      (d.example ? '<p class="note">تنبيه: المؤشرات دي من المثال المصري التوضيحي المحمّل — استبدله بأرقامك قبل أي قرار.</p>' : '')
      + '<div class="dash-grid">' + d.cards.map(c =>
          '<a class="dash-card state-' + c.state + '" href="' + c.route + '"><small>' + esc(c.label) + '</small>'
          + '<b>' + esc(fmtVal(c)) + '</b><span class="dash-sub">' + esc(c.sub) + '</span></a>').join('') + '</div>'
      + '<div class="dash-next"><strong>خطوتك الجاية: ' + esc(d.nextAction.title) + '</strong><p>' + esc(d.nextAction.why) + '</p>'
      + '<a class="btn btn-primary btn-small" href="' + d.nextAction.route + '">نفّذها الآن</a></div>';
  }

  // مقارنة سيناريوهات: اختيار حتى 4 إصدارات محفوظة
  let picked = null; // فهارس مختارة؛ null = أحدث 4
  function renderScenarios() {
    const box = $('#scenarioCompare'); if (!box) return;
    const versions = load('platform-report-versions', []);
    if (versions.length < 2) {
      box.innerHTML = '<p class="note">' + esc(PlatformCore.compareScenarios(versions).emptyMessage) + '</p>';
      return;
    }
    if (!picked || picked.some(i => i >= versions.length)) picked = versions.map((_, i) => i).slice(0, 4);
    const chosen = picked.map(i => versions[i]);
    const cmp = PlatformCore.compareScenarios(chosen, 4);
    const pickHtml = '<div class="scenario-pick" role="group" aria-label="اختر حتى 4 إصدارات للمقارنة">'
      + versions.map((v, i) => '<label><input type="checkbox" data-scenario-pick="' + i + '"' + (picked.includes(i) ? ' checked' : '')
        + '> ' + (i === 0 ? 'الأحدث' : 'إصدار ' + (i + 1)) + ' · ' + esc(String(v.at || '').slice(0, 10)) + '</label>').join('') + '</div>';
    const head = '<tr><th>المؤشر</th>' + cmp.columns.map(c => '<th>' + esc(c.label) + '<span class="delta">' + esc(c.date) + '</span></th>').join('') + '</tr>';
    const rows = cmp.rows.map(r => '<tr><th>' + esc(r.label) + '</th>' + r.values.map((v, i) =>
      '<td' + (r.bestIndex === i ? ' class="best" title="الأفضل في هذا الصف"' : '') + '>'
      + (v == null ? '—' : Number(v).toLocaleString('ar-EG-u-nu-latn') + (r.unit ? ' ' + esc(r.unit) : '') + (r.bestIndex === i ? ' ✓' : ''))
      + (r.deltas[i] != null ? '<span class="delta">مقابل العمود قبله: ' + (r.deltas[i] >= 0 ? '+' : '') + r.deltas[i] + '</span>' : '')
      + '</td>').join('') + '</tr>').join('');
    box.innerHTML = pickHtml
      + '<div class="scenario-table-wrap" role="region" aria-label="جدول مقارنة السيناريوهات" tabindex="0"><table class="scenario-table"><thead>' + head + '</thead><tbody>' + rows + '</tbody></table></div>'
      + (cmp.verdict ? '<p class="note ok">' + esc(cmp.verdict) + '</p>' : '');
    box.querySelectorAll('[data-scenario-pick]').forEach(cb => cb.onchange = () => {
      const idx = Number(cb.dataset.scenarioPick);
      if (cb.checked) {
        if (picked.length >= 4) { cb.checked = false; return; }
        picked = [...picked, idx].sort((a, b) => a - b);
      } else {
        if (picked.length <= 2) { cb.checked = true; return; }
        picked = picked.filter(i => i !== idx);
      }
      renderScenarios();
    });
  }

  // تنبيه تعادل: أساس عند فتح الصفحة، ويقارن أي تغير تكلفة/سعر به
  const PRICE_KEYS = ['productCost', 'packaging', 'shipping', 'adPerSale', 'feeFixed', 'feePercent', 'returnRatePercent', 'sellPrice'];
  function formPricing(form) {
    if (!form) return null;
    const o = { currency: load('platform-project', {}).currency || load('platform-profile', {}).currency || 'ج.م' };
    PRICE_KEYS.forEach(k => { const el = form.elements[k]; o[k] = el ? Number(el.value) || 0 : 0; });
    return o;
  }
  function wirePriceAlert(formSel, boxSel) {
    const form = $(formSel), box = $(boxSel);
    if (!form || !box) return;
    let baseline = formPricing(form);
    const show = () => {
      const alert = PlatformCore.breakEvenAlert(baseline, formPricing(form));
      if (!alert) { box.hidden = true; box.innerHTML = ''; return; }
      box.className = 'price-alert level-' + alert.level;
      box.innerHTML = '<b>مقارنة بأساسك عند فتح الصفحة:</b> ' + esc(alert.message) + ' <span class="note">الأرقام المطبقة في الحساب هي ما في الحقول الآن بالضبط.</span>'
        + ' <button class="btn btn-ghost btn-small" type="button" data-price-baseline>اعتمد الأرقام دي كأساس جديد</button>';
      box.hidden = false;
      const btn = box.querySelector('[data-price-baseline]');
      if (btn) btn.onclick = () => { baseline = formPricing(form); show(); };
    };
    form.addEventListener('input', show);
  }
  wirePriceAlert('#calcForm', '#calcPriceAlert');
  wirePriceAlert('#reportForm', '#reportPriceAlert');

  function refresh() { renderDashboard(); renderScenarios(); }
  window.TawwarDashboard = { refresh };
  window.addEventListener('hashchange', refresh);
  window.addEventListener('storage', refresh);
  refresh();
})();

// ===== نموذج المشروع الكامل: متغيرات وقيود وأهداف وصدمات + خط مترابط + قيمة معلومات =====
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const KEY = 'platform-project-model';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) { return null; } };
  window.TawwarProjectModel = { load };
  const host = $('#projectModelForm'); if (!host) return;
  const esc = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => { if (n == null) return '—'; const v = Number(n); return (v === 0 ? 0 : v).toLocaleString('ar-EG-u-nu-latn'); };
  let simReady = typeof SimEngine !== 'undefined';
  function ensureSim() {
    if (simReady) return Promise.resolve(true);
    return new Promise(resolve => {
      const sc = document.createElement('script'); sc.src = 'sim-engine.js?v=v87';
      sc.onload = () => { simReady = typeof SimEngine !== 'undefined'; resolve(simReady); };
      sc.onerror = () => resolve(false);
      document.head.appendChild(sc);
    });
  }
  function project() { try { return JSON.parse(localStorage.getItem('platform-project') || '{}'); } catch (_) { return {}; } }
  const CONS = [
    ['cashFloor', 'نقد لا يقل عن (قيد صلب)'], ['capacityUtilMaxPercent', 'طلب ≤ % من الطاقة (صلب)'],
    ['minMarginPercent', 'هامش أدنى % (صلب)'], ['minServiceLevel', 'مستوى خدمة أدنى % (صلب)'],
    ['marketingCapPercentCapital', 'سقف تسويق % من رأس المال'], ['stockCapPercentCapital', 'سقف مخزون % من رأس المال'],
    ['maxCashNegProb', 'احتمال نقد سالب مقبول ≤ %'], ['maxMonthlyCashNegRate', 'أشهر نقد سالب ≤ %'],
    ['softCashBufferPercent', 'احتياطي نقد مستهدف % (ناعم)'], ['softCapacityUtilPercent', 'استخدام طاقة مستهدف % (ناعم)'],
    ['fxExposurePercent', 'نسبة التكلفة المستوردة %'],
  ];
  const VARS = [
    ['priceFactor', 'معامل السعر (من–إلى)'], ['marketingMult', 'مضاعف التسويق'], ['coverDays', 'تغطية مخزون (يوم)'],
    ['serviceLevel', 'مستوى الخدمة %'], ['mixFocus', 'تركيز مزيج المنتجات 0–1'],
  ];
  function render() {
    if (!simReady) { host.innerHTML = '<p class="note">جارٍ تحميل محرك النموذج…</p>'; return; }
    const m = SimEngine.normalizeProjectModel(project(), load());
    const numIn = (name, val, step, label) => '<input type="number" inputmode="decimal" step="' + (step || 'any') + '" data-pm="' + name + '" value="' + esc(val) + '"' + (label ? ' aria-label="' + esc(label) + '"' : '') + '>';
    host.innerHTML =
      '<h3>متغيرات القرار وحدودها</h3><div class="row">' + VARS.map(([k, label]) =>
        '<label>' + label + '<span class="row">' + numIn('var.' + k + '.0', m.variables[k][0], null, 'الحد الأدنى — ' + label) + numIn('var.' + k + '.1', m.variables[k][1], null, 'الحد الأعلى — ' + label) + '</span></label>').join('') + '</div>'
      + '<label>قنواتك (تفاصيل المشروع)<input type="text" data-pm="var.channels" value="' + esc(m.variables.channels) + '" placeholder="واتساب، متجر، موزعون…"></label>'
      + '<h3>القيود الصلبة والناعمة</h3><div class="row">' + CONS.map(([k, label]) =>
        '<label>' + label + numIn('cons.' + k, m.constraints[k]) + '</label>').join('') + '</div>'
      + '<h3>أهدافك بأوزان</h3><div class="row">'
      + [['profit', 'ربح'], ['risk', 'مخاطرة أقل (ذيل)'], ['growth', 'نمو (سقف)'], ['liquidity', 'سيولة']].map(([k, label]) =>
        '<label>وزن ' + label + numIn('obj.' + k, m.objective[k], '1') + '</label>').join('') + '</div>'
      + '<h3>الصدمات وارتباطاتها — كلها قابلة للإيقاف والضبط</h3>'
      + '<div class="sim-table-wrap" role="region" aria-label="جدول الصدمات" tabindex="0"><table class="sim-table"><thead><tr><th>مفعلة</th><th>الصدمة</th><th>شدة ±</th><th>ارتباط بالسوق</th><th>افتراض معلن</th></tr></thead><tbody>'
      + SimEngine.SHOCK_CATALOG.map(sh => { const v = m.shocks[sh.id]; return '<tr><td><input type="checkbox" data-pm="shock.' + sh.id + '.enabled"' + (v.enabled ? ' checked' : '') + ' aria-label="تفعيل ' + sh.label + '"></td><td>' + sh.label + '</td><td>' + numIn('shock.' + sh.id + '.sigma', v.sigma, null, 'شدة صدمة ' + sh.label) + ' ' + sh.unit + '</td><td>' + numIn('shock.' + sh.id + '.correlation', v.correlation, '0.05', 'ارتباط صدمة ' + sh.label + ' بالسوق') + '</td><td>' + sh.note + '</td></tr>'; }).join('')
      + '</tbody></table></div>'
      + '<p class="note shock-note"><b>الصدمات لا تغيّر خريطة القرار الحتمية ولا خط الأنابيب</b> — هي توزيع حول المتوقع: تؤثر في المحاكاة واحتمالات الخسارة والنقد والذيل فقط، فتغيير شدتها يظهر في «حلّل قراري الآن» والمحاكاة لا في أرقام الخريطة الثابتة.</p>'
      + '<p class="note" id="shockImpact" aria-live="polite"></p>'
      + '<h3>احتمالات متقدمة — عيّنات وذيول ومعايرة وخيارات حقيقية</h3><div class="row">'
      + '<label>طريقة العيّنات الافتراضية<select data-pm="adv.sampler">'
      + [['random','عشوائية antithetic'],['sobol','Sobol شبه عشوائية'],['halton','Halton شبه عشوائية']].map(([v,l]) => '<option value="' + v + '"' + (m.advanced.sampler === v ? ' selected' : '') + '>' + l + '</option>').join('')
      + '</select></label>'
      + '<label>اعتماد ذيلي (الأسوأ معًا)<span class="row"><input type="checkbox" data-pm="adv.tail.enabled"' + (m.advanced.tail.enabled ? ' checked' : '') + ' aria-label="تفعيل الاعتماد الذيلي"></span></label>'
      + '<label>قوة الذيل 0–1.5' + numIn('adv.tail.strength', m.advanced.tail.strength, '0.1') + '</label>'
      + '<label>عتبة الذيل (انحرافات)' + numIn('adv.tail.threshold', m.advanced.tail.threshold, '0.1') + '</label>'
      + '<label>معايرة بايزية من التسجيل الأسبوعي<span class="row"><input type="checkbox" data-pm="adv.calibration.enabled"' + (m.advanced.calibration.enabled ? ' checked' : '') + ' aria-label="تفعيل المعايرة"></span></label>'
      + '<label>وزن الأولي (أسابيع)' + numIn('adv.calibration.priorStrengthWeeks', m.advanced.calibration.priorStrengthWeeks, '0.5') + '</label>'
      + '</div><div class="row">'
      + '<label>خيار انتظار (شهر)' + numIn('adv.realOptions.waitMonths', m.advanced.realOptions.waitMonths, '1') + '</label>'
      + '<label>عتبة توسع: صافي شهري فوق' + numIn('adv.realOptions.expandThreshold', m.advanced.realOptions.expandThreshold) + '</label>'
      + '<label>تكلفة التوسع' + numIn('adv.realOptions.expandCost', m.advanced.realOptions.expandCost) + '</label>'
      + '<label>مكسب التوسع % من الصافي' + numIn('adv.realOptions.expandGainPercent', m.advanced.realOptions.expandGainPercent) + '</label>'
      + '<label>عتبة إيقاف: صافي شهري تحت' + numIn('adv.realOptions.stopThreshold', m.advanced.realOptions.stopThreshold) + '</label>'
      + '<label>تكلفة الإيقاف' + numIn('adv.realOptions.stopCost', m.advanced.realOptions.stopCost) + '</label>'
      + '<label>خصم سنوي %' + numIn('adv.realOptions.discountRatePercent', m.advanced.realOptions.discountRatePercent) + '</label>'
      + '</div><p class="note">Sobol/Halton عيّنات شبه عشوائية بإزاحة بذرة: تقارب أسرع غالبًا لكن الحكم لتشخيص النصفين؛ Halton بأبعاد كثيرة أضعف من Sobol هنا. الذيل نظام مبسط معلن لا t-copula كاملة. المعايرة من سجلك الأسبوعي فقط.</p>'
      + '<h3>مصدر وثقة كل مدخل</h3><div class="row">'
      + Object.entries(m.inputsMeta).map(([k, v]) => '<label>' + k + ' — مصدر<input type="text" data-pm="meta.' + k + '.source" value="' + esc(v.source) + '"></label>'
        + '<label>ثقة<select data-pm="meta.' + k + '.confidence">' + ['عالية', 'متوسطة', 'منخفضة'].map(c => '<option' + (c === v.confidence ? ' selected' : '') + '>' + c + '</option>').join('') + '</select></label>').join('')
      + '</div><p class="note">' + m.note + '</p>';
  }
  function collectModel() {
    const m = { variables: {}, constraints: {}, objective: {}, shocks: {}, inputsMeta: {}, advanced: { tail: {}, calibration: {}, realOptions: {} } };
    host.querySelectorAll('[data-pm]').forEach(el => {
      const parts = el.dataset.pm.split('.');
      const val = el.type === 'checkbox' ? el.checked : (el.type === 'number' ? Number(el.value) : el.value);
      if (parts[0] === 'var') {
        if (parts[1] === 'channels') m.variables.channels = val;
        else { m.variables[parts[1]] = m.variables[parts[1]] || []; m.variables[parts[1]][Number(parts[2])] = val; }
      } else if (parts[0] === 'cons') m.constraints[parts[1]] = val;
      else if (parts[0] === 'obj') m.objective[parts[1]] = val;
      else if (parts[0] === 'shock') { m.shocks[parts[1]] = m.shocks[parts[1]] || {}; m.shocks[parts[1]][parts[2]] = val; }
      else if (parts[0] === 'meta') { m.inputsMeta[parts[1]] = m.inputsMeta[parts[1]] || {}; m.inputsMeta[parts[1]][parts[2]] = val; }
      else if (parts[0] === 'adv') {
        if (parts[1] === 'sampler') m.advanced.sampler = val;
        else { m.advanced[parts[1]] = m.advanced[parts[1]] || {}; m.advanced[parts[1]][parts[2]] = val; }
      }
    });
    return m;
  }
  function save() {
    const m = collectModel();
    try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (_) {}
    $('#pmStatus').textContent = 'اتحفظ نموذج المشروع على جهازك — المحاكاة وبحث أفضل خطة في التقرير يستخدمانه الآن.';
    return m;
  }
  function shockImpactText(m) {
    const p = project(); const on = SimEngine.SHOCK_CATALOG.filter(sh => m.shocks[sh.id] && m.shocks[sh.id].enabled);
    const d = m.shocks.demand, c = m.shocks.cost;
    const parts = ['صدمات مفعلة: ' + on.length + ' من ' + SimEngine.SHOCK_CATALOG.length + '.'];
    if (d && d.enabled && Number(p.monthlyDemand) > 0)
      parts.push('أثر متوقع: طلب ' + p.monthlyDemand + '/شهر يتذبذب غالبًا ±' + d.sigma + '% (نحو ' +
        Math.round(p.monthlyDemand * (1 - d.sigma / 100)) + '–' + Math.round(p.monthlyDemand * (1 + d.sigma / 100)) + ') في المحاكاة.');
    if (c && c.enabled && Number(p.productCost) > 0)
      parts.push('تكلفة وحدة ' + p.productCost + ' تتذبذب ±' + c.sigma + '% (نحو ' +
        Math.round(p.productCost * (1 - c.sigma / 100) * 100) / 100 + '–' + Math.round(p.productCost * (1 + c.sigma / 100) * 100) / 100 + ').');
    parts.push('حد النقد الصلب الحالي: ' + fmt(m.constraints.cashFloor) + ' — يُحفظ تلقائيًا ويظهر في خريطة القرارات كما أدخلته.');
    return parts.join(' ');
  }
  let pmAutosaveTimer = null;
  host.addEventListener('input', () => {
    clearTimeout(pmAutosaveTimer);
    pmAutosaveTimer = setTimeout(() => {
      if (!simReady) return;
      const m = save();
      $('#pmStatus').textContent = 'اتحفظ نموذج المشروع تلقائيًا على جهازك — المحاكاة وخريطة القرارات تستخدمان أحدث قيودك وصدماتك.';
      const imp = $('#shockImpact'); if (imp) imp.textContent = shockImpactText(SimEngine.normalizeProjectModel(project(), m));
      if (window.QarariDecisionOps (TawwarDecisionOps) && window.QarariDecisionOps (TawwarDecisionOps).refresh) window.QarariDecisionOps (TawwarDecisionOps).refresh();
    }, 450);
  });
  $('#pmSaveBtn').onclick = async () => { if (await ensureSim()) { save(); render(); } };
  $('#pmPipelineBtn').onclick = async () => {
    if (!(await ensureSim())) return;
    const m = save(); const proj = project();
    const r = SimEngine.pipeline(proj, null, m);
    const ex = SimEngine.explainDecision(proj, { plan: r.adjustedPlan, derived: r.derived }, m);
    const avgNet = r.monthly.length ? Math.round(r.monthly.reduce((a, x) => a + x.net, 0) / r.monthly.length * 100) / 100 : null;
    $('#pmOut').innerHTML =
      '<div class="kpi-grid"><div class="kpi kpi-hero"><small>خط الأنابيب</small><b>' + (r.converged ? 'استقر' : 'تعارض معلن') + ' في ' + r.iterations + ' تكرار</b></div>'
      + '<div class="kpi"><small>متوسط صافي شهري (خط الأنابيب)</small><b>' + fmt(avgNet) + '</b><span class="kpi-sub">أساسه: طلب متوقع ' + fmt(r.derived.expectedDemand) + '/شهر بعد السعر والتسويق · تسويق ' + fmt(r.derived.marketingBudget) + ' · ثابت ' + fmt(proj.fixedMonthly) + ' · يشمل تكلفة طلب وموسمية شهر بشهر، فلا يقارن مباشرة بصافي التقرير الأساسي عند طلب مختلف</span></div>'
      + '<div class="kpi"><small>سعر بعد الحل</small><b>' + fmt(r.derived.sellPrice) + '</b></div>'
      + '<div class="kpi"><small>طلب متوقع/شهر</small><b>' + fmt(r.derived.expectedDemand) + '</b></div>'
      + '<div class="kpi"><small>فجوة تمويل</small><b>' + fmt(r.fundingGap) + '</b></div></div>'
      + '<p class="note">' + r.order + '</p>'
      + r.trace.map(t => '<p class="note">تكرار ' + t.iteration + ': سعر ' + fmt(t.sellPrice) + '، طلب ' + fmt(t.expectedDemand) + '، مخزون مستهدف ' + fmt(t.stockTarget) + '، تسويق ' + fmt(t.marketingBudget) + '، أدنى نقد ' + fmt(t.minCash)
        + (t.hard.length ? ' — قيود صلبة مخالفة: ' + esc(t.hard.join('؛ ')) : ' — لا مخالفة صلبة')
        + (t.soft.length ? ' — تنبيهات ناعمة: ' + esc(t.soft.join('؛ ')) : '') + '</p>').join('')
      + r.conflicts.map(c => '<p class="loss-line">تعارض: ' + esc(c.hard.join('؛ ')) + ' — ' + esc(c.resolution) + '</p>').join('')
      + '<div class="sim-table-wrap" role="region" aria-label="خطة شهرًا بشهر" tabindex="0"><table class="sim-table"><thead><tr><th>شهر</th><th>عامل</th><th>طلب</th><th>مبيعات</th><th>مشتريات</th><th>مخزون آخر</th><th>صافي</th><th>نقد آخر</th></tr></thead><tbody>'
      + r.monthly.map(x => '<tr><td>' + x.month + '</td><td>×' + x.factor + '</td><td>' + fmt(x.demand) + '</td><td>' + fmt(x.sales) + '</td><td>' + fmt(x.purchaseQty) + '</td><td>' + fmt(x.stockEnd) + '</td><td>' + fmt(x.net) + '</td><td>' + fmt(x.cashEnd) + '</td></tr>').join('')
      + '</tbody></table></div>'
      + '<div class="pareto-note"><h4>شرح القرار</h4><p class="note">' + esc(ex.why) + '</p>'
      + '<p class="note">أسعار ظل تقريبية: ' + ex.shadowPrices.map(x => x.label + ' = ' + fmt(x.valuePer1Percent) + '/شهر').join('؛ ') + '.</p>'
      + '<details><summary>مسار التدقيق</summary><ol>' + ex.audit.map(a => '<li>' + esc(a) + '</li>').join('') + '</ol></details></div>';
  };
  $('#pmVoiBtn').onclick = async () => {
    if (!(await ensureSim())) return;
    const m = save();
    $('#pmStatus').textContent = 'جارٍ حساب قيمة المعلومات بمحاكاة مقترنة…';
    setTimeout(() => {
      const r = SimEngine.valueOfInformation(project(), null, m, { trials: 20000, seed: 42 });
      $('#pmStatus').textContent = '';
      $('#pmOut').innerHTML = '<h4>قيمة المعلومات — اعرف هذا أولًا</h4><p class="note">' + r.method + ' (' + fmt(r.trials) + ' احتمالًا لكل مدخل، بذرة ' + r.seed + ')</p>'
        + '<ol class="morris-list">' + r.ranked.map(x => '<li>' + x.label + ' — قيمة ' + fmt(x.value) + ' (ذيل +' + fmt(x.cvarGain) + '، خسارة −' + x.lossProbDrop + ' نقطة، نقد سالب −' + x.cashNegDrop + ' نقطة)</li>').join('') + '</ol>';
    }, 30);
  };

  const advBtn = $('#pmAdvancedBtn');
  if (advBtn) advBtn.onclick = async () => {
    if (!(await ensureSim())) return;
    const m = save(); const proj = project();
    let weeklyEntries = []; try { weeklyEntries = JSON.parse(localStorage.getItem('platform-weekly-log') || '[]'); } catch (_) {}
    $('#pmStatus').textContent = 'جارٍ تحليل الاحتمالات المتقدم (100 ألف احتمال + ذيول + Sobol)…';
    setTimeout(() => {
      try {
        const r = SimEngine.advancedProbability(proj, null, m, { trials: 100000, seed: 42, weeklyEntries });
        const cur = proj.currency || 'ج.م';
        $('#pmStatus').textContent = '';
        $('#pmOut').innerHTML =
          '<h4>تحليل احتمالات متقدم — ' + fmt(r.trials) + ' احتمالًا، عيّنات ' + r.sampler + '</h4>'
          + '<div class="kpi-grid"><div class="kpi kpi-hero"><small>وسيط صافي شهري</small><b>' + fmt(r.summary.netP50) + ' ' + cur + '</b></div>'
          + '<div class="kpi"><small>P5 / ذيل CVaR</small><b>' + fmt(r.summary.netP5) + ' / ' + fmt(r.summary.netCvar5) + '</b></div>'
          + '<div class="kpi"><small>خسارة / نقد سالب</small><b>' + r.summary.lossProbability + '% / ' + r.summary.cashNegativeProbability + '%</b></div></div>'
          + '<div class="pareto-note"><h4>تشخيص التقارب</h4><p class="note">' + r.convergence.verdict + ' وسيطا النصفين: ' + fmt(r.convergence.medianFirstHalf) + ' و' + fmt(r.convergence.medianSecondHalf) + '، فرق ' + fmt(r.convergence.medianHalfDiff) + ' مقابل عتبة ' + fmt(r.convergence.stabilityThreshold) + '. خطأ معياري ±' + fmt(r.convergence.seMean) + '، فاصل ثقة المتوسط ' + fmt(r.convergence.meanCi95[0]) + '–' + fmt(r.convergence.meanCi95[1]) + '. ' + r.convergence.note + '</p></div>'
          + '<div class="pareto-note"><h4>معايرة بايزية من فعليّك الأسبوعي</h4><p class="note">' + r.calibration.note
          + (r.calibration.applied ? ' طلب: ' + fmt(r.calibration.demand.priorMean) + ' ← ' + fmt(r.calibration.demand.postMean) + '/شهر (' + r.calibration.demand.n + ' مشاهدة)، تكلفة: ' + fmt(r.calibration.cost.priorMean) + ' ← ' + fmt(r.calibration.cost.postMean) + ' (' + r.calibration.cost.n + ')، مرتجعات: ' + r.calibration.returns.priorMean + '% ← ' + r.calibration.returns.postMean + '% (' + r.calibration.returns.n + ').' : '')
          + '</p></div>'
          + '<div class="pareto-note"><h4>ذيول مترابطة — الأسوأ معًا مقابل العادي</h4><p class="note">P5: ' + fmt(r.tail.withoutTail.netP5) + ' ← ' + fmt(r.tail.withTail.netP5) + ' (فرق ' + fmt(r.tail.delta.netP5) + ')، CVaR: ' + fmt(r.tail.withoutTail.netCvar5) + ' ← ' + fmt(r.tail.withTail.netCvar5) + ' (فرق ' + fmt(r.tail.delta.netCvar5) + ')، نقد سالب: ' + r.tail.withoutTail.cashNegativeProbability + '% ← ' + r.tail.withTail.cashNegativeProbability + '%. ' + r.tail.method + '</p></div>'
          + '<div class="pareto-note"><h4>خيارات حقيقية — انتظار / توسع / إيقاف</h4><p class="note">احتمال تجاوز عتبة التوسع ' + r.realOptions.expand.probabilityAboveThreshold + '% وقيمة خيار التوسع ' + fmt(r.realOptions.expand.optionValue) + ' ' + cur + ' (NPV فوري ' + fmt(r.realOptions.expand.immediateNpv) + '). ' + r.realOptions.wait.verdict + ' قيمة خيار الإيقاف ' + fmt(r.realOptions.stop.optionValue) + ' ' + cur + ' عند احتمال هبوط تحت العتبة ' + r.realOptions.stop.probabilityBelowThreshold + '%. ' + r.realOptions.method + '</p></div>'
          + (r.losingPatterns.patterns.length ? '<div class="morris-note"><h4>أنماط الخسارة — السبب الغالب</h4><ol class="morris-list">' + r.losingPatterns.patterns.slice(0, 6).map(x => '<li>' + x.label + ' — ' + x.shareOfLosingPercent + '% من السيناريوهات الخاسرة</li>').join('') + '</ol><p class="note">' + r.losingPatterns.definition + '</p></div>' : '<p class="note">لا سيناريوهات خاسرة في هذه العينة بالتعريف المعلن.</p>')
          + '<div class="morris-note"><h4>حساسية Sobol — حصة التباين</h4><ol class="morris-list">' + r.sobol.ranked.map(x => '<li>' + x.label + ' — ' + x.sharePercent + '%</li>').join('') + '</ol><p class="note">' + r.sobol.method + '</p></div>';
      } catch (err) {
        $('#pmStatus').textContent = 'تعذر التحليل المتقدم: ' + (err && err.message || err) + ' — تأكد من أرقام تقريرك أولًا.';
      }
    }, 30);
  };
  // v39 سرعة: محرك المحاكاة (93KB) لا يُحمّل مع فتح المنصة، بل عند دخول نموذج المشروع فقط
  let pmRendered=false;
  function renderProjectModelOnce(){ if(pmRendered)return; pmRendered=true;
    ensureSim().then(() => { render();
      const imp = $('#shockImpact');
      if (imp && simReady) imp.textContent = shockImpactText(SimEngine.normalizeProjectModel(project(), load()));
    }); }
  if(location.hash.startsWith('#/project-model'))renderProjectModelOnce();
  window.addEventListener('hashchange',()=>{ if(location.hash.startsWith('#/project-model'))renderProjectModelOnce(); });
})();

// ===== مسار القرار: حزم قطاعية كأسئلة، مراحل خمس، وملخص افتراضات ظاهر =====
(function () {
  'use strict';
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch (_) { return d; } };
  // بطاقة قطاع: تثبّت الحزمة في معالج التقرير (افتراضات موسومة) وتفتحه
  document.querySelectorAll('[data-sector]').forEach(card => {
    card.addEventListener('click', () => {
      const pack = card.dataset.sector;
      const project = load('platform-project', {});
      project.sectorPack = pack;
      try { localStorage.setItem('platform-project', JSON.stringify(project)); } catch (_) {}
      const sel = document.querySelector('#reportForm select[name="sectorPack"]');
      if (sel) { sel.value = pack; sel.dispatchEvent(new Event('input', { bubbles: true })); }
      location.hash = '#/report';
    });
  });
  function assumptionsText() {
    const p = load('platform-project', {});
    const model = load('platform-project-model', null);
    const parts = [];
    const pack = window.PlatformCore && p.sectorPack && PlatformCore.SECTOR_PACKS[p.sectorPack];
    parts.push('حزمة القطاع: ' + (pack ? pack.label + ' (افتراضات إرشادية منخفضة الثقة)' : 'تلقائية من القطاع/المنتج'));
    if (Array.isArray(p.unknownFields) && p.unknownFields.length) parts.push('«مش عارف» في ' + p.unknownFields.length + ' حقلًا — تُستبدل بافتراضات موسومة في التقرير');
    else parts.push('لا حقول «مش عارف» معلنة');
    parts.push(model ? 'نموذج مشروع محفوظ بقيود وأهداف وصدمات تضبطها انت' : 'نموذج المشروع لم يُحفظ بعد — الافتراضات الافتراضية معلنة داخله');
    parts.push('بياناتك على جهازك، وكثرة الاحتمالات تخفض خطأ المعاينة فقط');
    return 'افتراضاتك الظاهرة: ' + parts.join(' · ') + '.';
  }
  function refreshAssumptions() {
    document.querySelectorAll('[data-assumptions]').forEach(el => { el.textContent = assumptionsText(); });
  }
  function markStages() {
    const route = (location.hash || '#/').replace('#/', '') || 'home';
    const activeByRoute = { report: 1, 'project-model': 3, decisions: 5, weekly: 5 };
    document.querySelectorAll('[data-stage-rail]').forEach(rail => {
      [...rail.children].forEach((li, i) => {
        const stage = i + 1;
        li.classList.toggle('active', activeByRoute[route] === stage);
        li.classList.toggle('done', !!activeByRoute[route] && stage < activeByRoute[route]);
      });
    });
    refreshAssumptions();
  }
  window.addEventListener('hashchange', markStages);
  document.addEventListener('input', e => { if (e.target && e.target.closest && e.target.closest('#reportForm,#projectModel')) refreshAssumptions(); });
  markStages();
})();

// v45 سرعة: ذكاء القرار (36KB) لا يُحمّل مع فتح المنصة، بل عند دخول وجهته فقط
(function () {
  'use strict';
  let loaded = false;
  function loadIntel() {
    if (loaded || location.hash !== '#/intelligence') return;
    loaded = true;
    const sc = document.createElement('script');
    sc.src = 'intelligence.js?v=v87';
    sc.onerror = () => { loaded = false; const st = document.querySelector('#intelStatus');
      if (st) st.textContent = 'تعذّر تحميل ذكاء القرار — حدّث الصفحة وحاول مجددًا.'; };
    document.head.appendChild(sc);
  }
  window.addEventListener('hashchange', loadIntel);
  loadIntel();
})();

// v87 beginner example toggle: example only, never writes saved data
(function () {
  'use strict';
  var btn = document.querySelector('#beginnerExampleBtn');
  var box = document.querySelector('#beginnerExample');
  if (!btn || !box) return;
  btn.addEventListener('click', function () {
    var open = box.hidden;
    box.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    btn.textContent = open ? 'Hide example numbers' : 'Show example numbers (nothing is saved)';
  });
})();

// v87 admin/owner view: real local details only; never shows secret values, never writes data
(function () {
  'use strict';
  var body = document.querySelector('#adminBody');
  if (!body) return;
  var SECRET = /key|token|secret|password/i;
  var BACKUP_KEYS = ['platform-profile','platform-products','platform-events','platform-results','platform-form','platform-project','platform-report-versions','platform-weekly-log','shop-manager-v1','shop-openrouter-model','platform-model-settings','platform-ai-profiles','platform-tasks','platform-expenses','platform-trial','platform-last-decisions','platform-project-model','platform-tab-order','platform-decision-log','platform-provenance','platform-week-execution','platform-exec-messages','platform-goal-net-v1','platform-scenarios-v1','tawwar-access-v1','platform-theme','platform-drafts-v1'];
  function esc(x){return String(x==null?'':x).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function raw(k){try{return localStorage.getItem(k);}catch(_){return null;}}
  function parsed(k){try{return JSON.parse(raw(k)||'null');}catch(_){return null;}}
  function countOf(v){if(Array.isArray(v))return v.length;if(v&&typeof v==='object')return Object.keys(v).length;return null;}
  function lastStamp(v){var m=String(v||'').match(/20\d\d-\d\d-\d\dT\d\d:\d\d(?::\d\d)?/g);return m?m.sort().pop().replace('T',' '):'not recorded';}
  function bytes(n){n=Number(n)||0;var u=['B','KB','MB','GB','TB'],i=0;while(n>=1024&&i<u.length-1){n/=1024;i++;}var v=i===0?String(Math.round(n)):n.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1});return v+' '+u[i];}
  async function render(){
    var keys=[];try{for(var i=0;i<localStorage.length;i++)keys.push(localStorage.key(i));}catch(_){}
    keys.sort();
    var total=0,rows=keys.map(function(k){var v=raw(k)||'';var b=new Blob([v]).size;total+=b;var c=SECRET.test(k)?null:countOf(parsed(k));
      return '<tr><td>'+esc(k)+(SECRET.test(k)?' <b>(secret — value never shown)</b>':'')+'</td><td>'+bytes(b)+'</td><td>'+(c==null?'—':c)+'</td><td>'+(SECRET.test(k)?'hidden':esc(lastStamp(v)))+'</td></tr>';}).join('');
    var weeks=parsed('platform-weekly-log'),scen=parsed('platform-scenarios-v1'),alt=parsed('platform-alternatives-v1'),comp=parsed('platform-competitor-prices-v1');
    var n=function(v){return Array.isArray(v)?v.length:(v&&Array.isArray(v.items)?v.items.length:0);};
    var settings=parsed('platform-model-settings')||{},profiles=parsed('platform-ai-profiles');
    var profileList=profiles&&Array.isArray(profiles.profiles)?profiles.profiles:[];
    var keyPresent=!!(raw('platform-own-model-key')||raw('shop-openrouter-key')||(raw('platform-ai-profile-keys')||'').replace(/[{}\s"]/g,''));
    var backupPresent=BACKUP_KEYS.filter(function(k){return raw(k)!=null;}).length;
    var notInBackup=keys.filter(function(k){return BACKUP_KEYS.indexOf(k)<0;}).length;
    var nav=performance.getEntriesByType&&performance.getEntriesByType('navigation')[0];
    var loadMs=null,loadLabel='HTML ready, this visit';
    if(nav){var cand=[nav.domContentLoadedEventEnd,nav.loadEventEnd,nav.responseEnd,nav.duration].filter(function(x){return x&&x>0;});if(cand.length)loadMs=Math.round(cand[0]);}
    if(loadMs!=null&&loadMs<1)loadMs=null;
    var sw='checking…',cachesList='checking…',estimate='checking…';
    var tabs=[].map.call(document.querySelectorAll('.tabbar a[data-tab]'),function(a){return a.textContent.trim();});
    var tools=(window.PlatformCore&&PlatformCore.TOOLS)?PlatformCore.TOOLS:[];

    // v87: على جهاز المستخدم كان العامل نشطًا والتبويب غير متحكم به (hard
    // refresh يتجاوز العامل لهذا التحميل وحده) وكاش النسخة الحالية غير منشأ
    // لأن القديم حُذف قبل اكتمال تفعيل الجديد، فبدت العبارة متناقضة.
    // الآن: قُد التفعيل، ثم اطلب من العامل النشط ENSURE_SHELL (مطالبة
    // بالعملاء + إنشاء كاش النسخة الحالية وتخزين الهيكل + حذف القديم)
    // وانتظر رده، ولا تحذف القديم من الصفحة إلا بعد وجود الحالي، واذكر
    // اسم الكاش الحالي وحالته بجمل كاملة متسقة.
    var CURRENT_CACHE='qarari-shell-v87';
    // v87: local details paint immediately; the service-worker/cache check
    // below can take seconds and used to leave only 'Loading local details…'.
    paint('checking…','checking…','checking…');
    try{if(!('serviceWorker' in navigator))sw='not supported in this browser.';
    else{
      var reg=await navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(function(){return null;});
      if(!reg)reg=await navigator.serviceWorker.getRegistration();
      if(reg){try{await reg.update();}catch(_){}
        var pending=reg.waiting||reg.installing;
        if(pending){try{pending.postMessage({type:'SKIP_WAITING'});}catch(_){}
          await new Promise(function(res){var done=false;var finish=function(){if(!done){done=true;res();}};
            var t=setTimeout(finish,8000);
            navigator.serviceWorker.addEventListener('controllerchange',function h(){clearTimeout(t);navigator.serviceWorker.removeEventListener('controllerchange',h);finish();});
            pending.addEventListener('statechange',function(){if(pending.state==='activated'||pending.state==='redundant'){clearTimeout(t);finish();}});});
          reg=await navigator.serviceWorker.getRegistration();}
        if(reg&&reg.active){
          await new Promise(function(res){var done=false;var finish=function(){if(!done){done=true;res();}};
            var t=setTimeout(finish,8000);
            try{var ch=new MessageChannel();ch.port1.onmessage=function(){clearTimeout(t);finish();};
              reg.active.postMessage({type:'ENSURE_SHELL'},[ch.port2]);}catch(_){clearTimeout(t);finish();}});
          reg=await navigator.serviceWorker.getRegistration();}}
      var ctrl=navigator.serviceWorker.controller;
      if(!reg)sw='not registered — registration failed in this browser.';
      else if(ctrl)sw='registered and controlling this page.';
      else if(reg.active)sw='an active worker is present, but this tab is not controlled yet. Qarari reloads the page normally once by itself so the worker takes control; if you still see this, press F5 once (not a hard refresh) — closing the tab is not needed.';
      else if(reg.waiting||reg.installing)sw='an update is '+(reg.waiting?'waiting':'installing')+' and activation was requested. Reopen Admin in a few seconds to re-check.';
      else sw='registered, with no active worker yet. Reopen Admin in a few seconds to re-check.';}}catch(_){sw='the service worker check failed in this browser.';}
    try{if(!window.caches)cachesList='not available in this browser.';
    else{var ck=await caches.keys();
      // لا حذف للقديم قبل وجود الحالي، حتى لا تبقى حالة بلا أي كاش.
      if(ck.indexOf(CURRENT_CACHE)>=0){var stale=ck.filter(function(k){return k.indexOf('qarari-shell-')===0&&k!==CURRENT_CACHE;});
        if(stale.length){await Promise.all(stale.map(function(k){return caches.delete(k);}));ck=await caches.keys();}}
      var hasCur=ck.indexOf(CURRENT_CACHE)>=0;
      var old=ck.filter(function(k){return k!==CURRENT_CACHE;});
      var stored=0;
      if(hasCur){try{stored=(await (await caches.open(CURRENT_CACHE)).keys()).length;}catch(_){}}
      cachesList=CURRENT_CACHE+' (current) '+(hasCur?'is present with '+stored+' stored shell file(s)':'is not created yet, so the offline shell is not stored')
        +(old.length?'; other cache(s) still present: '+old.join(', ')+'.':(hasCur?'; no older Qarari caches remain.':'; no older Qarari caches remain either.'));}}catch(_){cachesList='the cache check failed in this browser.';}
    try{if(navigator.storage&&navigator.storage.estimate){var e=await navigator.storage.estimate();estimate=bytes(e.usage||0)+' used of about '+bytes(e.quota||0)+' quota';}else estimate='not reported by this browser';}catch(_){estimate='not reported by this browser';}
    function paint(swText,cachesText,estimateText){
    body.innerHTML=
    '<div class="admin-kpis">'
    +'<div class="admin-kpi"><b>v87</b><span>platform version</span></div>'
    +'<div class="admin-kpi"><b>'+keys.length+'</b><span>saved data keys</span></div>'
    +'<div class="admin-kpi"><b>'+bytes(total)+'</b><span>total local data size</span></div>'
    +'<div class="admin-kpi"><b>'+n(weeks)+'</b><span>recorded weeks</span></div>'
    +'<div class="admin-kpi"><b>'+n(scen)+'</b><span>saved scenarios</span></div>'
    +'<div class="admin-kpi"><b>'+(loadMs==null?'not reported':loadMs+' ms')+'</b><span>'+(loadMs==null?'load timing not reported':loadLabel)+'</span></div></div>'
    +'<div class="admin-grid">'
    +'<article class="admin-card"><h3>Screens and tools</h3><ul><li>Screens ('+tabs.length+'): '+esc(tabs.join(', '))+'</li><li>Development tools: '+tools.length+' ('+esc(tools.map(function(t){return t.id;}).join(', '))+')</li><li>Decision panels and report sections run locally in your browser.</li></ul></article>'
    +'<article class="admin-card"><h3>Recorded business data</h3><ul><li>Recorded weeks: '+n(weeks)+'</li><li>Saved scenarios: '+n(scen)+'</li><li>Supplier/channel alternatives: '+n(alt)+'</li><li>Competitor prices entered: '+n(comp)+'</li><li>Project inputs saved: '+(raw('platform-project')?'yes':'no')+'</li></ul></article>'
    +'<article class="admin-card"><h3>Backup</h3><ul><li>Saved keys on this device: '+keys.length+'. The backup format knows '+BACKUP_KEYS.length+' data keys; '+backupPresent+' of those are present here and would be included in an export.</li><li>The other '+notInBackup+' saved key(s) are settings or secrets the backup leaves out on purpose, so the two numbers differ by design — nothing is missing.</li><li>Last export time: not recorded by the platform — export from Data and keep the file safe.</li><li>API keys are excluded from backups by design.</li></ul></article>'
    +'<article class="admin-card"><h3>Connected model (no keys shown)</h3><ul><li>Provider path: '+esc(settings.provider||'not set')+'</li><li>Model: '+esc(settings.openrouterModel||settings.ownModel||settings.claudeModel||'not set')+'</li><li>Saved model profiles: '+profileList.length+(profileList.length?' ('+esc(profileList.map(function(p){return p.name+' / '+(p.model||'no model name');}).join('; '))+')':'')+'</li><li>A key is saved on this device: '+(keyPresent?'yes (value never shown)':'no')+'</li></ul></article>'
    +'<article class="admin-card"><h3>Storage and offline health</h3><ul><li>Browser storage: '+esc(estimate)+'</li><li>Service worker: '+esc(sw)+'</li><li>Caches: '+esc(cachesList)+'</li><li>Online now: '+(navigator.onLine?'yes':'no')+'</li></ul></article>'
    +'<article class="admin-card"><h3>What Qarari cannot know</h3><ul><li>Other visitors, page views, sign-ups and payments: not measured — there is no server or analytics collecting them.</li><li>Whether a backup file still exists outside this device.</li><li>Real market demand or competitor prices you did not enter.</li><li>Anything from another device or browser.</li></ul></article>'
    +'</div>'
    +'<article class="admin-card" style="margin-top:14px"><h3>Saved local data — every key, size and last recorded update</h3>'
    +(keys.length?'<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Data key</th><th>Size</th><th>Records</th><th>Last recorded update</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<p>No local data saved yet.</p>')
    +'</article>';
    }
    paint(sw,cachesList,estimate);
  }
  var btn=document.querySelector('#adminRefreshBtn');
  if(btn)btn.addEventListener('click',render);
  window.addEventListener('hashchange',function(){if(location.hash==='#/admin')render();});
  if(location.hash==='#/admin')render();
})();
