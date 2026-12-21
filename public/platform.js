(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const AI_KEY = 'shop-openrouter-key', AI_MODEL = 'shop-openrouter-model', HIST = 'platform-results', FORM = 'platform-form';
  let toolId = 'plan', lastResult = '', lastTitle = '';
  const grid = $('#toolGrid');
  PlatformCore.TOOLS.forEach(t => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tool' + (t.id === toolId ? ' active' : ''); b.dataset.id = t.id;
    b.innerHTML = `<span class="ic">${t.icon}</span><h3>${t.title}</h3><p>${t.desc}</p>`;
    b.onclick = () => selectTool(t.id, true);
    grid.appendChild(b);
  });
  function selectTool(id, scroll) {
    toolId = id;
    document.querySelectorAll('.tool').forEach(el => el.classList.toggle('active', el.dataset.id === id));
    const t = PlatformCore.TOOLS.find(x => x.id === id);
    $('#formTitle').textContent = t.icon + ' ' + t.title;
    $('#formDesc').textContent = t.desc;
    $('#genBtn').textContent = t.cta + ' بالذكاء الاصطناعي';
    $('#priceRow').hidden = id !== 'pricing';
    if (scroll) $('#workspace').scrollIntoView({ behavior: 'smooth' });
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
    const r = $('#result'); r.textContent = text; r.classList.remove('empty');
    $('#copyBtn').disabled = $('#dlBtn').disabled = false;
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
      b.onclick = () => { lastResult = h.text; lastTitle = h.title; const r = $('#result'); r.textContent = h.text; r.classList.remove('empty'); $('#copyBtn').disabled = $('#dlBtn').disabled = false; };
      const sm = document.createElement('small'); sm.textContent = new Date(h.at).toLocaleDateString('ar-EG');
      const del = document.createElement('button'); del.type = 'button'; del.textContent = 'حذف'; del.setAttribute('aria-label', 'حذف النتيجة');
      del.onclick = () => { const l = history(); l.splice(i, 1); try { localStorage.setItem(HIST, JSON.stringify(l)); } catch (_) {} renderHistory(); };
      li.append(b, sm, del); ul.appendChild(li);
    });
  }
  renderHistory(); selectTool('plan', false);
  $('#templateBtn').onclick = () => {
    const t = PlatformCore.TOOLS.find(x => x.id === toolId);
    show(PlatformCore.templateResult(toolId, fields()), t.title);
    $('#genStatus').textContent = 'تم إنشاء قالب محلي فوري. أدخل مفتاح OpenRouter لنسخة مخصصة أعمق.';
  };
  $('#bizForm').addEventListener('submit', async e => {
    e.preventDefault();
    const key = localStorage.getItem(AI_KEY) || '';
    const t = PlatformCore.TOOLS.find(x => x.id === toolId);
    if (!key) {
      show(PlatformCore.templateResult(toolId, fields()), t.title);
      $('#genStatus').textContent = 'لا مفتاح محفوظ بعد، فأنشأت لك قالبًا محليًا فوريًا. اضغط «مفتاح OpenRouter» بالأعلى لتفعيل التوليد الذكي.';
      return;
    }
    const btn = $('#genBtn'); btn.disabled = true; btn.textContent = 'جارٍ التوليد…';
    $('#genStatus').textContent = 'يتصل بـ OpenRouter بمفتاحك المحلي…';
    try {
      const req = PlatformCore.buildOpenRouterRequest({ model: localStorage.getItem(AI_MODEL) || undefined, toolId, fields: fields() });
      const resp = await fetch(req.url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key }, body: JSON.stringify(req.body) });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      show(PlatformCore.parseOpenRouterResponse(await resp.json()), t.title);
      $('#genStatus').textContent = 'تم التوليد وحُفظت النتيجة في متصفحك.';
    } catch (err) {
      $('#genStatus').textContent = 'تعذر التوليد (' + err.message + '). تحقق من المفتاح والنموذج، أو استخدم القالب الفوري.';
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
