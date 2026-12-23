// ===== إتاحة وسهولة استخدام «طوّر شغلك» v26 =====
// إعدادات وصول محفوظة محليًا + وضع سهل للمبتدئين + جولة تعريفية + مساعدة سياقية
// + رسائل خطأ سهلة + إعلان قارئ شاشة + حالة اتصال. لا حسابات هنا ولا تغيير بيانات.
(function () {
  'use strict';
  var KEY = 'tawwar-access-v1';
  var TOUR_KEY = 'tawwar-tour-v1';
  var DEFAULTS = { font: 100, contrast: false, motion: false, easy: false, touch: false };
  var settings = Object.assign({}, DEFAULTS);
  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && typeof saved === 'object') {
      if ([90, 100, 112, 125, 150].indexOf(saved.font) >= 0) settings.font = saved.font;
      ['contrast', 'motion', 'easy', 'touch'].forEach(function (k) { settings[k] = !!saved[k]; });
    }
  } catch (_) {}
  // احترام تفضيل النظام لتقليل الحركة عند أول زيارة فقط (بلا حفظ قسري)
  if (!localStorage.getItem(KEY) && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    settings.motion = true;

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function announce(msg, alert) {
    var el = $(alert ? '#a11yAlert' : '#a11yLive');
    if (!el) return;
    el.textContent = '';
    setTimeout(function () { el.textContent = msg; }, 40);
  }
  window.TawwarAnnounce = announce;

  function apply(save) {
    var h = document.documentElement;
    h.dataset.a11yFont = String(settings.font);
    h.dataset.a11yContrast = settings.contrast ? 'high' : 'normal';
    h.dataset.a11yMotion = settings.motion ? 'reduced' : 'full';
    h.dataset.a11yEasy = settings.easy ? 'on' : 'off';
    h.dataset.a11yTouch = settings.touch ? 'large' : 'normal';
    if (save !== false) { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (_) {} }
    // مزامنة عناصر اللوحة
    $$('input[name="a11yFont"]').forEach(function (r) { r.checked = Number(r.value) === settings.font; });
    var map = { a11yContrast: 'contrast', a11yMotion: 'motion', a11yEasy: 'easy', a11yTouch: 'touch' };
    Object.keys(map).forEach(function (id) { var el = document.getElementById(id); if (el) el.checked = !!settings[map[id]]; });
    foldAdvanced();
  }

  // الوضع السهل: طيّ التفاصيل المتقدمة افتراضيًا (زر الإظهار هو عنوان القسم نفسه)
  function foldAdvanced() {
    if (!settings.easy) return;
    ['advanced', 'otherTools'].forEach(function (id) {
      var d = document.getElementById(id); if (d) d.open = false;
    });
  }
  // applyRoute في platform.js يفتح التفاصيل عند كل تنقل؛ نعيد الطي بعده في الوضع السهل
  window.addEventListener('hashchange', function () { setTimeout(foldAdvanced, 30); });

  // ===== شرح مبسط تحت العناوين المعقدة (يظهر في الوضع السهل) =====
  var EASY_NOTES = {
    projectModelTitle: 'ببساطة: اكتب أرقام مشروعك (سعر البيع والتكلفة وعدد الزبائن المتوقع) والمنصة تقولك هل المشروع يكسب ولا يخسر، وإيه أخطر نقطة فيه.',
    decisionOpsTitle: 'ببساطة: دي خريطة بتوصل قراراتك ببعضها — السعر يؤثر في الطلب، والطلب يؤثر في المخزون والفلوس. مش لازم تفهمها كلها؛ ابدأ بالتسعير.',
    pricingTitle: 'ببساطة: اكتب تكلفة المنتج عليك وسعر بيعه، وهنحسب لك بتكسب كام في كل بيعة ولازم تبيع كام قطعة عشان تغطي مصاريفك.',
    reportTitle: 'ببساطة: تقرير كامل عن مشروعك من أرقامك أنت. املأ البيانات مرة واحدة واقرأ الخلاصة في الأول، والتفاصيل بعدها اختيارية.',
    messagesTitle: 'ببساطة: رسائل واتساب جاهزة لزبائنك ومورديك. اختر الرسالة، عدّل الاسم والسعر، وانسخها.',
    weekTitle: 'ببساطة: خطة أسبوع واحد بخطوات صغيرة واضحة. اختر هدفك وهنقسمه على الأيام.',
    weeklyTitle: 'ببساطة: سجّل أرقام كل أسبوع (بعت بكام وصرفت كام) عشان تشوف مشروعك بيتحسن ولا لأ.',
    otherToolsTitle: 'ببساطة: أدوات إضافية جاهزة — خطة عمل، تحليل فكرة، تسويق، ومنافسين. اختر واحدة وجرّبها.',
    dataTitle: 'ببساطة: هنا تستورد بياناتك من ملف أو تحفظ نسخة احتياطية على جهازك. بياناتك لا تخرج من متصفحك.',
    decisionsTitle: 'ببساطة: قراراتك ومهامك في مكان واحد، عشان ما تنساش اللي قررته.',
    trialTitle: 'ببساطة: جرّب المنصة بمثال جاهز في 5 دقائق من غير ما تكتب أي بيانات.',
    profileTitle: 'ببساطة: اكتب اسم نشاطك ومنتجك مرة واحدة، والمنصة تستخدمهما في الرسائل والتقارير تلقائيًا.',
    modelTitle: 'ببساطة: إعدادات المساعد الذكي اللي بيصيغ الكلام. الأرقام نفسها تتحسب دائمًا بالكود، لا بالذكاء الاصطناعي.',
    advancedTitle: 'ببساطة: إعدادات متقدمة اختيارية. لو أول مرة تستخدم المنصة، سيبها مقفولة وكمل عادي.',
    homeTitle: 'ببساطة: المنصة تساعدك تحسب سعر منتجك صح وتعرف هتكسب ولا لأ، قبل ما تصرف فلوسك.'
  };
  Object.keys(EASY_NOTES).forEach(function (id) {
    var head = document.getElementById(id); if (!head) return;
    var p = document.createElement('p');
    p.className = 'easy-note'; p.textContent = EASY_NOTES[id];
    head.insertAdjacentElement('afterend', p);
  });

  // ===== مساعدة سياقية «؟» بشرح ومثال =====
  var HELP = {
    pricingTitle: ['حاسبة التسعير', 'اكتب تكلفة المنتج والتغليف والشحن والإعلان، وسعر البيع اللي بتفكر فيه. النتيجة تقولك ربحك في كل بيعة وعدد القطع اللازم لتغطية مصاريفك.', 'مثال: منتج تكلفته 180 وسعره 399 — الحاسبة تقولك صافي ربح البيعة بعد المرتجعات والرسوم.'],
    reportTitle: ['تقرير المشروع', 'املأ بيانات مشروعك مرة واحدة واضغط إنشاء التقرير. اقرأ «الخلاصة والحكم» أولًا؛ باقي الأقسام تفاصيل لمن يريد التعمق.', 'مثال: لو الحكم «حذر»، شوف قسم المخاطر لتعرف السبب بالضبط.'],
    projectModelTitle: ['نموذج المشروع', 'نموذج حي: غيّر أي رقم (السعر أو التكلفة أو الطلب) وشوف الأثر فورًا على الربح والسيولة. جرّب الصدمات لتعرف مشروعك يتحمل إيه.', 'مثال: فعّل صدمة «ارتفاع التكلفة 15%» وشوف هل ما زال المشروع يكسب.'],
    messagesTitle: ['رسائل واتساب', 'اختر قالبًا (تأكيد طلب، متابعة، عرض) واملأ الاسم والسعر، ثم انسخ الرسالة والصقها في واتساب.', 'مثال: قالب «تأكيد الطلب» يجهز رسالة فيها المنتج والسعر وموعد التوصيل.'],
    weekTitle: ['خطة الأسبوع', 'اكتب هدفًا واحدًا لهذا الأسبوع وستقسمه المنصة لخطوات يومية صغيرة قابلة للتنفيذ.', 'مثال: هدف «أبيع 20 قطعة» يتحول لمهام يومية: تصوير، نشر، متابعة.'],
    weeklyTitle: ['التسجيل الأسبوعي', 'كل أسبوع سجّل: بعت كام طلب، ودخل كام، وصرفت كام. بعد أسابيع سترى الاتجاه الحقيقي لمشروعك.', 'مثال: لو الطلبات بتقل 3 أسابيع ورا بعض، ده إنذار مبكر قبل ما الخسارة تكبر.'],
    dataTitle: ['بياناتي', 'استورد منتجاتك من ملف CSV/Excel، أو احفظ نسخة احتياطية مشفرة بكلمة سر على جهازك. لا شيء يُرفع لأي خادم.', 'مثال: قبل تغيير هاتفك، صدّر نسخة احتياطية ثم استوردها على الجهاز الجديد.'],
    decisionsTitle: ['قراراتي', 'سجّل قراراتك ومهامك وتابع تنفيذها. القرار المكتوب لا يُنسى ويمكن مراجعة نتيجته.', 'مثال: «رفع السعر 10% من أول الشهر» — سجّله وراجع أثره بعد أسبوعين.']
  };
  var helpDialog = $('#helpDialog');
  Object.keys(HELP).forEach(function (id) {
    var head = document.getElementById(id); if (!head || !helpDialog) return;
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'help-btn';
    btn.textContent = '؟';
    btn.setAttribute('aria-label', 'مساعدة: شرح ' + HELP[id][0]);
    btn.addEventListener('click', function () {
      $('#helpTitle').textContent = HELP[id][0];
      $('#helpBody').textContent = HELP[id][1];
      $('#helpExample').textContent = HELP[id][2];
      openDialog(helpDialog, btn);
    });
    head.appendChild(document.createTextNode(' '));
    head.appendChild(btn);
  });

  // ===== إدارة حوارات: تركيز أول، Escape، إعادة التركيز =====
  var lastOpener = null;
  function openDialog(dlg, opener) {
    if (!dlg) return;
    lastOpener = opener || document.activeElement;
    if (typeof dlg.showModal === 'function') { if (!dlg.open) dlg.showModal(); }
    else dlg.setAttribute('open', '');
    var first = dlg.querySelector('input,button:not([value="close"]),[tabindex]') || dlg.querySelector('button');
    if (first) setTimeout(function () { first.focus(); }, 30);
  }
  function closeDialog(dlg) {
    if (!dlg) return;
    if (dlg.open) dlg.close(); else dlg.removeAttribute('open');
    if (lastOpener && document.contains(lastOpener)) lastOpener.focus();
  }
  $$('dialog').forEach(function (dlg) {
    dlg.addEventListener('close', function () {
      if (lastOpener && document.contains(lastOpener) && document.activeElement === document.body) lastOpener.focus();
    });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) closeDialog(dlg); });
  });
  window.TawwarOpenDialog = openDialog;

  // ===== لوحة إعدادات الوصول =====
  var a11yDialog = $('#a11yDialog');
  function bindOpen(id, dlg) {
    var el = document.getElementById(id);
    if (el) el.addEventListener('click', function () { openDialog(dlg, el); });
  }
  bindOpen('a11yBtn', a11yDialog);
  bindOpen('footerA11yBtn', a11yDialog);
  $$('input[name="a11yFont"]').forEach(function (r) {
    r.addEventListener('change', function () {
      settings.font = Number(r.value); apply();
      announce('حجم الخط الآن ' + settings.font + ' بالمئة');
    });
  });
  [['a11yContrast', 'contrast', 'التباين العالي'], ['a11yMotion', 'motion', 'تقليل الحركة'],
   ['a11yEasy', 'easy', 'الوضع السهل للمبتدئين'], ['a11yTouch', 'touch', 'أهداف لمس أكبر']
  ].forEach(function (t) {
    var el = document.getElementById(t[0]); if (!el) return;
    el.addEventListener('change', function () {
      settings[t[1]] = el.checked; apply();
      announce(t[2] + (el.checked ? ' مفعّل' : ' متوقف'));
    });
  });
  var resetBtn = $('#a11yResetBtn');
  if (resetBtn) resetBtn.addEventListener('click', function () {
    settings = Object.assign({}, DEFAULTS); apply();
    announce('رجعت إعدادات سهولة الاستخدام للوضع الافتراضي');
  });
  var closeBtn = $('#a11yCloseBtn');
  if (closeBtn) closeBtn.addEventListener('click', function () { closeDialog(a11yDialog); });
  var helpClose = $('#helpCloseBtn');
  if (helpClose) helpClose.addEventListener('click', function () { closeDialog(helpDialog); });

  // ===== رابط تخطٍّ للمحتوى (لا يغيّر مسار hash) =====
  $$('[data-skip-main]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      var main = $('#mainContent');
      if (main) { main.focus(); main.scrollIntoView(); }
    });
  });

  // ===== جولة تعريفية قصيرة =====
  var tourDialog = $('#tourDialog');
  var STEPS = [
    ['أهلًا بيك في «طوّر شغلك»', 'المنصة تساعدك تقرر بالأرقام: تحسب سعرك، تعرف هتكسب ولا لأ، وتبعت رسائل جاهزة لزبائنك. بياناتك على جهازك فقط، من غير حساب ولا تسجيل.'],
    ['ابدأ بالتسعير', 'من تبويب «التسعير» اكتب تكلفة منتجك وسعر بيعه، وستعرف ربحك في كل بيعة وعدد القطع اللازم لتغطية مصاريفك.'],
    ['التقرير ونموذج المشروع', '«التقرير» يعطيك صورة كاملة عن مشروعك، و«نموذج المشروع» يجرّب تغيير الأرقام والصدمات قبل ما تنفذها بفلوس حقيقية.'],
    ['رسائل وأسبوع', '«الرسائل» فيها قوالب واتساب جاهزة، و«الأسبوع» يقسم هدفك لخطوات يومية صغيرة.'],
    ['سهولة الاستخدام', 'زر «سهولة الاستخدام» في الأعلى يكبّر الخط، ويرفع التباين، ويقلل الحركة، ويشغّل وضعًا سهلًا بشرح مبسط. تقدر ترجع للجولة دي أي وقت من زر المساعدة.']
  ];
  var step = 0;
  function renderStep() {
    $('#tourStepTitle').textContent = STEPS[step][0];
    $('#tourStepBody').textContent = STEPS[step][1];
    $('#tourProgress').textContent = 'خطوة ' + (step + 1) + ' من ' + STEPS.length;
    $('#tourPrevBtn').disabled = step === 0;
    $('#tourNextBtn').textContent = step === STEPS.length - 1 ? 'إنهاء' : 'التالي';
    announce('الجولة التعريفية: ' + STEPS[step][0] + '، خطوة ' + (step + 1) + ' من ' + STEPS.length);
  }
  function endTour(done) {
    try { localStorage.setItem(TOUR_KEY, done ? 'done' : 'skipped'); } catch (_) {}
    hideTourBanner();
    closeDialog(tourDialog);
    announce(done ? 'انتهت الجولة التعريفية. بالتوفيق!' : 'تم تخطي الجولة. تقدر ترجع لها من زر المساعدة.');
  }
  function startTour(opener) { step = 0; renderStep(); openDialog(tourDialog, opener); }
  var nextBtn = $('#tourNextBtn'), prevBtn = $('#tourPrevBtn'), skipBtn = $('#tourSkipBtn');
  if (nextBtn) nextBtn.addEventListener('click', function () {
    if (step === STEPS.length - 1) endTour(true); else { step++; renderStep(); }
  });
  if (prevBtn) prevBtn.addEventListener('click', function () { if (step > 0) { step--; renderStep(); } });
  if (skipBtn) skipBtn.addEventListener('click', function () { endTour(false); });
  if (tourDialog) tourDialog.addEventListener('cancel', function () {
    try { localStorage.setItem(TOUR_KEY, 'skipped'); } catch (_) {} hideTourBanner();
  });
  ['helpBtn', 'footerTourBtn', 'a11yTourBtn'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.addEventListener('click', function () {
      if (a11yDialog && a11yDialog.open) a11yDialog.close();
      startTour(el);
    });
  });
  // دعوة اختيارية أول مرة فقط (لا حوار قسري)
  var banner = $('#tourBanner');
  function hideTourBanner() { if (banner) banner.hidden = true; }
  var tourSeen = null;
  try { tourSeen = localStorage.getItem(TOUR_KEY); } catch (_) {}
  if (banner && !tourSeen) {
    banner.hidden = false;
    var startBtn = $('#tourStartBtn'), dismissBtn = $('#tourDismissBtn');
    if (startBtn) startBtn.addEventListener('click', function () { hideTourBanner(); startTour(startBtn); });
    if (dismissBtn) dismissBtn.addEventListener('click', function () {
      try { localStorage.setItem(TOUR_KEY, 'skipped'); } catch (_) {}
      hideTourBanner(); announce('تم إخفاء دعوة الجولة. تقدر تبدأها من زر المساعدة في الأعلى.');
    });
  }

  // ===== رسائل خطأ سهلة: ما الخطأ + كيف يصلحه + مكان الحقل =====
  function fieldLabel(input) {
    var lab = input.closest('label');
    if (lab) {
      var t = lab.childNodes[0] && lab.childNodes[0].textContent.trim();
      if (t) return t.replace(/\s+/g, ' ').slice(0, 60);
    }
    return input.getAttribute('aria-label') || input.name || 'هذا الحقل';
  }
  function showFieldError(input, msg) {
    clearFieldError(input);
    var err = document.createElement('span');
    err.className = 'field-error'; err.id = 'err-' + (input.id || input.name || Math.random().toString(36).slice(2));
    err.textContent = '⚠ ' + msg;
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', err.id);
    (input.closest('label') || input.parentNode).appendChild(err);
    announce(msg, true);
  }
  function clearFieldError(input) {
    input.removeAttribute('aria-invalid');
    var d = input.getAttribute('aria-describedby');
    if (d && d.indexOf('err-') === 0) { var e = document.getElementById(d); if (e) e.remove(); input.removeAttribute('aria-describedby'); }
  }
  document.addEventListener('focusout', function (e) {
    var input = e.target;
    if (!input || input.tagName !== 'INPUT') return;
    var label = fieldLabel(input);
    // المتصفح قد يفرّغ الرقم غير الصالح قبل الخروج؛ validity يكشفه رغم الفراغ
    if (input.validity && input.validity.rangeUnderflow) {
      showFieldError(input, 'حقل «' + label + '» لا يقبل أقل من ' + input.min + '. عدّل الرقم ثم أكمل — باقي بياناتك محفوظة كما هي.');
      return;
    }
    if (input.validity && input.validity.badInput) {
      showFieldError(input, 'حقل «' + label + '» لازم يكون رقمًا. اكتب أرقامًا فقط، مثال: 250');
      return;
    }
    if (input.type === 'number' && input.value !== '' && isNaN(Number(input.value))) {
      showFieldError(input, 'حقل «' + label + '» لازم يكون رقمًا. اكتب أرقامًا فقط، مثال: 250');
      return;
    }
    if (input.type === 'number' && input.min !== '' && input.value !== '' && Number(input.value) < Number(input.min)) {
      showFieldError(input, 'حقل «' + label + '» لا يقبل أقل من ' + input.min + '. عدّل الرقم ثم أكمل — باقي بياناتك محفوظة كما هي.');
      return;
    }
    if (input.type === 'email' && input.value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.value)) {
      showFieldError(input, 'البريد في حقل «' + label + '» شكله غير مكتمل. اكتبه بصيغة name@example.com');
      return;
    }
    clearFieldError(input);
  });
  document.addEventListener('input', function (e) {
    if (e.target && e.target.tagName === 'INPUT' && e.target.getAttribute('aria-invalid')) clearFieldError(e.target);
  });

  // ===== حالة الاتصال: رسالة صادقة، والحساب المحلي يكمل =====
  var offlineBar = $('#offlineBanner');
  function syncOnline() {
    var off = !navigator.onLine;
    if (offlineBar) offlineBar.hidden = !off;
    if (off) announce('انقطع الاتصال. المنصة تعمل من جهازك: الحساب والتقارير المحلية تكمل عادي، والمساعد الذكي وحده يحتاج إنترنت.');
  }
  window.addEventListener('offline', syncOnline);
  window.addEventListener('online', function () {
    if (offlineBar) offlineBar.hidden = true;
    announce('رجع الاتصال بالإنترنت.');
  });
  syncOnline();

  apply(false);
  window.TawwarAccess = { get: function () { return Object.assign({}, settings); }, apply: apply };
})();
