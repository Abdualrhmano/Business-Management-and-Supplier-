// طبقة قرارات تشغيلية فوق بياناتك القائمة — لا تستبدل أدواتك ولا ترسل شيئًا خارج جهازك.
// أنماط عامة مستلهمة من أنظمة ذكاء القرارات (نمذجة/قيود/حساب/تنفيذ باعتماد/مراقبة)
// بهوية «قراري» العربية الخاصة. الأرقام بالكود من مدخلاتك، والافتراضات موسومة.
(function (root) {
  'use strict';
  const Core = root.PlatformCore || (typeof require !== 'undefined' ? require('./platform-core.js') : null);
  const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const r2 = n => Math.round(num(n) * 100) / 100;
  // مصدر تنسيق واحد للبطاقات وعقد SVG: يحوّل النصوص الرقمية أيضًا حتى لا تظهر 17307.5 بلا فواصل
  const fmtNum = n => {
    const v = typeof n === 'string' && n.trim() !== '' ? Number(n) : n;
    return typeof v === 'number' && Number.isFinite(v)
      ? (v === 0 ? 0 : v).toLocaleString('ar-EG-u-nu-latn', { maximumFractionDigits: 2 }) : n;
  };
  const esc = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ===== حزم قطاعية: تهيئات فوق محرك واحد، مصاغة كأسئلة قرار وقدرات =====
  const SUITE_QUESTIONS = {
    online: { questions: ['أي سعر يصمد بعد الشحن والمرتجعات والإعلان؟', 'كم مخزونًا أشتري قبل أن يختنق النقد؟', 'أي قناة تستحق ميزانية الأسبوع القادم؟'],
      capabilities: ['تعادل شامل شحن ومرتجعات ورسوم', 'توزيع تسويق بقيود وعائد حدي', 'محاكاة صدمات إعلان ومرتجعات'] },
    food: { questions: ['كم أطلب قبل أن تأكل الصلاحية ربحي؟', 'أي منتج يتلف أكثر مما يربح؟', 'هل طلبات الشركات تستحق خصمًا؟'],
      capabilities: ['تغطية مخزون قصيرة بمهلة توريد', 'نقطة إعادة طلب بمستوى خدمة', 'حساسية خامات وتلف'] },
    beauty: { questions: ['أي منتج يستحق مخزونًا وأيهم يركن النقد؟', 'كم أخصم دون كسر الهامش؟', 'أي قناة تجلب عميلة متكررة؟'],
      capabilities: ['مزيج منتجات بمساهمة ربح', 'تسعير بمرونة معلنة', 'قيمة عميلة متكررة'] },
    clothing: { questions: ['كم مقاسًا ولونًا أشتري قبل الموسم دون راكد؟', 'متى أخفّض لتصريف الراكد؟', 'أي موديل أعيد طلبه؟'],
      capabilities: ['موسمية شهرية وهجرية', 'مخزون مستهدف بتغطية أيام', 'سيناريوهات مرتجعات قياس'] },
    craft: { questions: ['أصنع أم أشتري؟', 'طاقتي اليدوية تكفي كم طلبًا؟', 'بكم أبيع الطلب المخصص؟'],
      capabilities: ['صنع أم شراء بجودة ومخاطرة', 'قيد طاقة صلب في البحث', 'تسعير وقت وتسليم'] },
    services: { questions: ['بكم أبيع وقتي حتى يغطي التسليم والتحصيل؟', 'كم عميلًا أتحمل دون تأخر؟', 'متى أرفع السعر أو أوقف خدمة؟'],
      capabilities: ['اقتصاديات وحدة للخدمة', 'قيد طاقة/فريق', 'خيارات توسع وإيقاف'] },
  };
  function sectorSuites() {
    return Object.values(Core.SECTOR_PACKS).map((pack, i) => ({
      id: pack.id, num: String(i + 1).padStart(2, '0'), label: pack.label,
      questions: (SUITE_QUESTIONS[pack.id] || {}).questions || [],
      capabilities: (SUITE_QUESTIONS[pack.id] || {}).capabilities || [],
      assumptions: pack.assumptions, risks: pack.risks, seasons: pack.seasons,
      note: 'تهيئة فوق نفس محرك القرارات: افتراضات إرشادية منخفضة الثقة تُستبدل بأرقامك، لا حقائق سوق.',
    }));
  }

  // ===== خريطة تركيب قرارات: مخرج كل عقدة مدخل للتالية =====
  function decisionChain(project, pipeline, model) {
    const p = Core.normalizeProject(project || {});
    const d = Core.decisionEngine(p);
    const derived = pipeline && pipeline.derived ? pipeline.derived : null;
    const monthly = pipeline && pipeline.monthly ? pipeline.monthly : [];
    const minCash = monthly.length ? Math.min(...monthly.map(m => num(m.cashEnd))) : null;
    const cons = (model && model.constraints) || {};
    const price = derived ? derived.sellPrice : p.sellPrice;
    const demand = derived ? derived.expectedDemand : p.monthlyDemand;
    const stockTarget = derived ? derived.stockTarget : Math.round((p.monthlyDemand / 30) * 30);
    const purchaseQty = monthly.length ? monthly[0].purchaseQty : Math.max(0, stockTarget - p.currentStock);
    const marketing = derived ? derived.marketingBudget : p.marketingBudget;
    const margin = derived ? derived.margin : d.margin;
    const capUse = p.capacity > 0 ? r2(demand / p.capacity * 100) : null;
    const status = (bad, warn) => bad ? 'blocked' : warn ? 'warn' : 'ok';
    const nodes = [
      { id: 'pricing', label: 'تسعير', route: '#/pricing', value: num(price), unit: p.currency,
        constraint: 'فوق التعادل ' + (d.pricing ? fmtNum(d.pricing.breakEven) : '—') + ' وهامش ≥ ' + (cons.minMarginPercent != null ? cons.minMarginPercent : '—') + '%',
        status: status(d.pricing && price <= d.pricing.breakEven, margin != null && cons.minMarginPercent != null && margin < cons.minMarginPercent + 2),
        effect: 'السعر يحرّك الطلب بالمرونة المعلنة، وربح الوحدة يموّل كل ما بعده.' },
      { id: 'demand', label: 'طلب', route: '#/report', value: Math.round(demand), unit: 'وحدة/شهر',
        constraint: p.capacity > 0 ? 'داخل طاقة ' + fmtNum(p.capacity) + ' وحدة/شهر' : 'الطاقة غير مضبوطة — أدخل الطاقة الشهرية في التقرير',
        status: status(capUse != null && capUse > (cons.capacityUtilMaxPercent || 120), capUse != null && capUse > 90),
        effect: 'الطلب يحدد حجم الطاقة والمخزون والمشتريات.' },
      { id: 'capacity', label: 'طاقة', route: '#/project-model',
        value: capUse == null ? 'غير مضبوطة' : capUse,
        unit: capUse == null ? 'أدخل الطاقة الشهرية' : '% من ' + fmtNum(p.capacity) + ' وحدة',
        constraint: capUse == null ? 'بلا طاقة معلنة لا يُحسب الاستخدام ولا قيد الطاقة'
          : '≤ ' + (cons.capacityUtilMaxPercent != null ? cons.capacityUtilMaxPercent : 120) + '% من الطاقة',
        status: status(capUse != null && capUse > (cons.capacityUtilMaxPercent || 120), capUse == null || capUse > (cons.softCapacityUtilPercent || 90)),
        effect: capUse == null ? 'أدخل الطاقة الشهرية في معالج التقرير ليظهر الاستخدام الحقيقي وقيد الطاقة.'
          : 'تجاوز الطاقة يعني طلبات لا تُسلَّم أو جودة تنهار.' },
      { id: 'stock', label: 'مخزون', route: '#/report', value: num(stockTarget), unit: 'وحدة مستهدفة',
        constraint: 'سقف مخزون ' + (cons.stockCapPercentCapital != null ? cons.stockCapPercentCapital + '% من رأس المال' : 'غير مضبوط'),
        status: status(derived && derived.violations && derived.violations.some(v => /مخزون/.test(v)), p.currentStock < (derived ? derived.reorderPoint : 0)),
        effect: 'المخزون المستهدف يولّد أمر الشراء ويحجز نقدًا.' },
      { id: 'purchasing', label: 'مشتريات', route: '#/decisions', value: num(purchaseQty), unit: 'وحدة أول شهر',
        constraint: 'مهلة توريد ' + p.leadTimeDays + ' يوم',
        status: status(false, purchaseQty > 0 && p.currentStock <= 0),
        effect: 'توقيت الشراء وحجمه يضغطان النقد قبل أول بيعة.' },
      { id: 'cash', label: 'نقد', route: '#/weekly', value: minCash == null ? null : num(minCash), unit: p.currency + ' أدنى متوقع',
        constraint: 'لا يقل عن ' + fmtNum(cons.cashFloor != null ? cons.cashFloor : 0),
        status: status(minCash != null && minCash < (cons.cashFloor || 0), minCash != null && p.capital > 0 && minCash < p.capital * 0.1),
        effect: 'النقد المتاح يحدد سقف التسويق والمخزون التالي.' },
      { id: 'marketing', label: 'تسويق', route: '#/week', value: num(marketing), unit: p.currency + '/شهر',
        constraint: 'سقف ' + (cons.marketingCapPercentCapital != null ? cons.marketingCapPercentCapital + '% من رأس المال' : 'غير مضبوط'),
        status: status(derived && derived.violations && derived.violations.some(v => /تسويق/.test(v)), false),
        effect: 'التسويق يرفع الطلب فيعود لبداية السلسلة — حلقة لا خط.' },
      { id: 'execution', label: 'تنفيذ ومراقبة', route: '#/decisions', value: pipeline ? (pipeline.converged ? 'مستقر' : 'تعارض') : 'لم يُحسب',
        unit: pipeline ? pipeline.iterations + ' تكرار' : '',
        constraint: 'اعتماد بشري قبل أي كتابة',
        status: status(pipeline && !pipeline.converged, !pipeline),
        effect: 'التنفيذ المعتمد يكتب مهام وخطة ورسائل محليًا، والفعلي الأسبوعي يعاير النموذج.' },
    ];
    return { nodes, note: 'كل عقدة مخرجها مدخل للتالية؛ تغيير السعر أو التسويق يعيد حساب السلسلة كلها في خط الأنابيب.' };
  }
  function chainSvg(chain) {
    const nodes = chain.nodes, w = 960, h = 150, bw = 104, gap = (w - bw * nodes.length) / (nodes.length - 1);
    const colors = { ok: '#38bdf8', warn: '#e8c476', blocked: '#f87171' };
    let out = '<svg class="chain-svg" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="خريطة تركيب القرارات من التسعير إلى التنفيذ">';
    nodes.forEach((n, i) => {
      const x = w - bw - i * (bw + gap); // RTL: يبدأ من اليمين
      if (i < nodes.length - 1) {
        const nx = w - bw - (i + 1) * (bw + gap);
        out += '<line x1="' + x + '" y1="62" x2="' + (nx + bw) + '" y2="62" stroke="' + colors[n.status] + '" stroke-width="2" stroke-dasharray="5 4"/>'
          + '<path d="M' + (nx + bw + 7) + ' 57 l-8 5 8 5" fill="none" stroke="' + colors[n.status] + '" stroke-width="2"/>';
      }
      out += '<a href="' + n.route + '" class="chain-node" data-chain-node="' + n.id + '">'
        + '<rect x="' + x + '" y="22" width="' + bw + '" height="80" rx="14" fill="rgba(56,189,248,.08)" stroke="' + colors[n.status] + '"/>'
        + '<text x="' + (x + bw / 2) + '" y="48" text-anchor="middle" class="chain-label">' + esc(n.label) + '</text>'
        + '<text x="' + (x + bw / 2) + '" y="70" text-anchor="middle" class="chain-value">' + esc(n.value == null ? '—' : fmtNum(n.value)) + '</text>'
        + '<text x="' + (x + bw / 2) + '" y="90" text-anchor="middle" class="chain-unit">' + esc(n.unit) + '</text></a>';
    });
    return out + '</svg>';
  }

  // ===== طبقة تكامل: معاينة واعتماد قبل الكتابة + سجل مصدر =====
  const INTEGRATION_FIELDS = [
    ['business', 'اسم النشاط'], ['product', 'المنتج'], ['sellPrice', 'سعر البيع'], ['productCost', 'تكلفة الوحدة'],
    ['currentStock', 'المخزون الحالي'], ['monthlyDemand', 'طلب شهري'], ['marketingBudget', 'ميزانية التسويق'], ['capital', 'رأس المال'],
  ];
  function integrationPreview(current, imported, sourceLabel) {
    const cur = current || {}, imp = imported || {};
    const diffs = [];
    INTEGRATION_FIELDS.forEach(([field, label]) => {
      if (imp[field] === undefined || imp[field] === '' || imp[field] === 0 && field !== 'currentStock') return;
      if (String(cur[field] == null ? '' : cur[field]) !== String(imp[field]))
        diffs.push({ field, label, from: cur[field] == null ? '—' : cur[field], to: imp[field], source: sourceLabel || 'مصدر محلي' });
    });
    if (Array.isArray(imp.products) && imp.products.length)
      diffs.push({ field: 'products', label: 'منتجات', from: (cur.products || []).length + ' منتج', to: imp.products.length + ' منتج', source: sourceLabel || 'مصدر محلي' });
    return { diffs, source: sourceLabel || 'مصدر محلي',
      note: diffs.length ? 'معاينة فقط — لن يتغير نموذجك قبل ضغط «اعتمد التكامل».' : 'لا فروق بين المصدر ونموذجك الحالي.' };
  }
  function applyIntegration(current, imported, sourceLabel, at) {
    const next = { ...(current || {}) };
    const preview = integrationPreview(current, imported, sourceLabel);
    preview.diffs.forEach(d => { next[d.field] = imported[d.field]; });
    const provenance = preview.diffs.map(d => ({ field: d.field, label: d.label, from: d.from, to: d.to,
      source: d.source, at: at || null, confidence: 'متوسطة — من بياناتك المحلية، راجعها' }));
    return { project: next, provenance };
  }

  // ===== حواجز أمان قبل التنفيذ + اختبار إجهاد سريع =====
  function guardrails(project, pipeline, model) {
    const p = Core.normalizeProject(project || {});
    const d = Core.decisionEngine(p);
    const derived = pipeline && pipeline.derived ? pipeline.derived : null;
    const cons = (model && model.constraints) || {};
    const monthly = pipeline && pipeline.monthly ? pipeline.monthly : [];
    const minCash = monthly.length ? Math.min(...monthly.map(m => num(m.cashEnd))) : null;
    const blocks = [], warnings = [];
    const price = derived ? derived.sellPrice : p.sellPrice;
    const margin = derived ? derived.margin : d.margin;
    if (d.pricing && price <= d.pricing.breakEven) blocks.push('السعر ' + price + ' عند أو تحت التعادل ' + d.pricing.breakEven + ' — كل بيعة تخسر.');
    if (margin != null && cons.minMarginPercent != null && margin < cons.minMarginPercent)
      blocks.push('الهامش ' + margin + '% تحت حدك الصلب ' + cons.minMarginPercent + '%.');
    if (minCash != null && minCash < (cons.cashFloor || 0))
      blocks.push('أدنى نقد متوقع ' + r2(minCash) + ' تحت حدك ' + (cons.cashFloor || 0) + ' — فجوة تمويل قبل التنفيذ.');
    if (derived && derived.violations) derived.violations.forEach(v => { if (!blocks.some(b => b.includes(v))) blocks.push('قيد صلب: ' + v); });
    if (pipeline && !pipeline.converged) blocks.push('خط الأنابيب لم يستقر — تعارض قيود معلن، عالجه قبل التنفيذ.');
    if (!pipeline) warnings.push('لم يُحسب خط الأنابيب بعد — شغّله أولًا لفحص النقد والقيود شهرًا بشهر.');
    // إجهاد سريع معلن: طلب −20% وتكلفة +15% ومرتجعات +5 نقاط
    const stressed = { ...p, sellPrice: price, monthlyDemand: Math.round((derived ? derived.expectedDemand : p.monthlyDemand) * 0.8),
      productCost: r2(p.productCost * 1.15), returnRatePercent: p.returnRatePercent + 5 };
    const sp = Core.pricingCalc(stressed);
    const stressNet = sp ? r2(sp.profit * stressed.monthlyDemand - p.fixedMonthly - (derived ? derived.marketingBudget : p.marketingBudget)) : null;
    if (stressNet != null && stressNet < 0) warnings.push('اختبار إجهاد (طلب −20%، تكلفة +15%، مرتجعات +5): صافي شهري تقريبي ' + stressNet + ' ' + p.currency + ' — خطة هشة أمام الصدمة.');
    return { allowed: blocks.length === 0, blocks, warnings,
      stress: { demandFactor: 0.8, costFactor: 1.15, returnsAdd: 5, netMonthly: stressNet,
        note: 'إجهاد حتمي معلن بثلاث صدمات معًا، لا توقع سوق.' } };
  }

  // ===== تنفيذ باعتماد بشري: معاينة فروق ثم كتابة محلية وتراجع =====
  function executionPlan(project, pipeline, decisions) {
    const p = Core.normalizeProject(project || {});
    const derived = pipeline && pipeline.derived ? pipeline.derived : null;
    const price = derived ? derived.sellPrice : p.sellPrice;
    const demand = derived ? derived.expectedDemand : p.monthlyDemand;
    const marketing = derived ? derived.marketingBudget : p.marketingBudget;
    const stockTarget = derived ? derived.stockTarget : p.currentStock;
    const reorder = derived ? derived.reorderPoint : 0;
    const planId = 'plan-' + [price, Math.round(demand), marketing, stockTarget].join('-');
    const tasks = [
      { title: 'ثبّت سعر ' + (p.product || 'المنتج') + ' عند ' + price + ' ' + p.currency + ' وراقب الطلب أسبوعًا', priority: 'عالية', owner: 'أنا' },
      { title: 'اطلب مخزونًا حتى ' + stockTarget + ' وحدة (إعادة طلب عند ' + reorder + ')', priority: 'عالية', owner: 'أنا' },
      { title: 'اصرف تسويقًا بحد أقصى ' + marketing + ' ' + p.currency + ' هذا الشهر وقِس تكلفة الطلب', priority: 'متوسطة', owner: 'أنا' },
      { title: 'سجّل أسبوعك الفعلي وقارنه بالخطة (طلب مستهدف ' + Math.round(demand / 4.33) + '/أسبوع)', priority: 'متوسطة', owner: 'أنا' },
    ];
    (decisions || []).slice(0, 4).forEach(x => {
      const t = typeof x === 'string' ? x : (x && x.title) || '';
      if (t) tasks.push({ title: t, priority: 'متوسطة', owner: 'أنا' });
    });
    const week = { focus: 'تنفيذ خطة معتمدة: سعر ' + price + '، طلب ' + Math.round(demand) + '/شهر، تسويق ≤ ' + marketing,
      days: ['ثبّت السعر وحدّث قنوات البيع', 'اطلب المخزون وراجع المورد', 'أطلق تسويقًا بحد الميزانية', 'تابع الرسائل والطلبات', 'راجع المخزون ونقطة إعادة الطلب', 'قارن تكلفة الطلب بربح الوحدة', 'سجّل الأسبوع الفعلي وعاير النموذج'] };
    const messages = [
      { kind: 'رفع سعر مهذب', text: 'أهلًا بيك، سعر ' + (p.product || 'المنتج') + ' بقى ' + price + ' ' + p.currency + ' من النهاردة عشان نحافظ على نفس الجودة. شكرًا لثقتك، ولو محتاج حاجة أنا موجود.' },
      { kind: 'طلب مخزون من مورد', text: 'أهلًا، محتاج أطلب ' + Math.max(0, stockTarget - p.currentStock) + ' وحدة من ' + (p.product || 'المنتج') + '. ممكن السعر النهائي وموعد التسليم؟ شكرًا.' },
    ];
    const shop = { targetPrice: price, targetStock: stockTarget, reorderPoint: reorder };
    const diffs = [
      tasks.length + ' مهمة قرارات جديدة في «قراراتي»',
      'خطة أسبوع بتركيز: ' + week.focus,
      messages.length + ' رسالة جاهزة للنسخ (لا إرسال تلقائي)',
      'إعدادات محل جانبي: سعر مستهدف ' + price + ' ومخزون مستهدف ' + stockTarget + ' (محلي فقط)',
    ];
    return { planId, tasks, week, messages, shop, diffs,
      note: 'معاينة فقط — لا كتابة قبل «نفّذ الخطة المعتمدة»، ولا إرسال خارجي أبدًا، والتراجع متاح بعد التنفيذ.' };
  }
  function applyExecution(state, plan, at) {
    const s = state || {};
    const existing = Array.isArray(s.tasks) ? s.tasks : [];
    const seen = new Set(existing.map(t => t.planId + '|' + t.title));
    const added = plan.tasks.filter(t => !seen.has(plan.planId + '|' + t.title))
      .map((t, i) => ({ id: plan.planId + '-' + i, title: t.title, priority: t.priority, owner: t.owner,
        due: '', done: false, planId: plan.planId, createdAt: at || null }));
    return {
      tasks: [...added, ...existing].slice(0, 100),
      week: plan.week, messages: plan.messages,
      shop: { ...(s.shop || {}), decisionTargets: plan.shop },
      logEntry: { planId: plan.planId, at: at || null, tasksAdded: added.length,
        summary: plan.diffs.join('؛ '), outcome: 'بانتظار فعلي أسبوعي' },
      addedCount: added.length,
    };
  }

  // ===== مراقبة حلقة مغلقة: انحراف وعتبات وإعادة حساب =====
  function monitor(weekly, project, thresholds) {
    const p = Core.normalizeProject(project || {});
    const th = { warnPercent: 15, alertPercent: 30, ...(thresholds || {}) };
    const plan = { weeklyOrders: p.monthlyDemand ? p.monthlyDemand / 4.33 : 0,
      weeklySales: p.monthlyDemand && p.sellPrice ? p.monthlyDemand * p.sellPrice / 4.33 : 0,
      profitUnit: Core.decisionEngine(p).profitUnit };
    const a = Core.analyzeWeeklyLog(weekly || [], plan);
    if (!a) return { status: 'no-data', alerts: ['لا أسابيع فعلية بعد — سجّل أول أسبوع لتبدأ الحلقة المغلقة.'],
      suggestion: 'سجّل الطلبات والمبيعات والنقد أسبوعيًا؛ بعدها تُعاير التوزيعات من فعليّك.', thresholds: th };
    const dev = a.ordersVsPlanPercent == null ? null : r2(a.ordersVsPlanPercent - 100);
    const abs = dev == null ? 0 : Math.abs(dev);
    const status = abs >= th.alertPercent ? 'alert' : abs >= th.warnPercent ? 'warn' : 'ok';
    const alerts = [...a.alerts];
    if (dev != null && abs >= th.warnPercent)
      alerts.push('انحراف الطلبات عن الخطة ' + dev + '% (عتبة تنبيه ' + th.warnPercent + '%، إنذار ' + th.alertPercent + '%).');
    const suggestion = status === 'ok'
      ? 'الفعلي داخل عتبة الخطة — استمر وراقب، والمعايرة البايزية تحدّث التوزيعات بهدوء.'
      : 'أعد حساب خط الأنابيب والمحاكاة بالفعلي الجديد قبل تغيير سعر أو إنفاق، وراجع قيمة المعلومات: أي مدخل تعرفه يقلل المخاطرة أكثر؟';
    return { status, deviationPercent: dev, analysis: a, alerts, suggestion, thresholds: th,
      calibration: 'المعايرة البايزية في تحليل الاحتمالات المتقدم تستخدم نفس الأسابيع المسجلة فقط.' };
  }

  // ===== قالب حالة قبل/بعد بمثال توضيحي من محركنا — لا عميل مختلق =====
  function illustrativeCase() {
    const base = Core.trialExample();
    const netOf = proj => {
      const d = Core.decisionEngine(proj);
      return d.profitUnit == null ? null : r2(d.profitUnit * proj.monthlyDemand - (proj.fixedMonthly || 0) - (proj.marketingBudget || 0));
    };
    const before = { ...base };
    let best = null;
    for (const pf of [0.95, 1, 1.05, 1.1, 1.15, 1.2]) {
      for (const mf of [0.7, 1, 1.3]) {
        const demand = Math.round(base.monthlyDemand * Math.pow(pf, -1.2) * (0.85 + 0.15 * mf));
        const cand = { ...base, sellPrice: r2(base.sellPrice * pf), monthlyDemand: demand,
          marketingBudget: Math.round((base.marketingBudget || 0) * mf) };
        const net = netOf(cand);
        if (net != null && (!best || net > best.net)) best = { proj: cand, net, pf, mf };
      }
    }
    const dB = Core.decisionEngine(before), dA = Core.decisionEngine(best.proj);
    return {
      label: 'مثال توضيحي محسوب بمحركنا من مثال التجربة المصري — ليس عميلًا حقيقيًا ولا وعد نتيجة',
      context: 'بائع صغير بسعر وتكلفة وطلب مدخلة في مثال التجربة، وقرارات سعر وتسويق ومخزون منفصلة.',
      challenge: 'هامش يبدو مقبولًا لكن الصافي الشهري بعد الثابت والتسويق أضعف مما يظهر، وأي رفع سعر يخيف من هبوط الطلب.',
      solution: 'نموذج مترابط يختبر معامل سعر × مضاعف تسويق بمرونة معلنة −1.2 ويختار الأعلى صافيًا داخل المثال.',
      before: { price: before.sellPrice, demand: before.monthlyDemand, margin: dB.margin, netMonthly: netOf(before), marketing: before.marketingBudget || 0 },
      after: { price: best.proj.sellPrice, demand: best.proj.monthlyDemand, margin: dA.margin, netMonthly: best.net, marketing: best.proj.marketingBudget },
      stack: ['تعادل وهامش بالكود', 'مرونة سعر معلنة للاختبار', 'بحث شبكي صغير سعر×تسويق', 'مراقبة أسبوعية للتحقق'],
      note: 'الأثر مفكك: سعر ×' + best.pf + ' وتسويق ×' + best.mf + ' وطلب متوقع ' + best.proj.monthlyDemand + ' — على افتراضات المثال فقط، عاير بفعليّك.',
    };
  }

  // ===== FAQ اعتراضات وخيارات تسليم صادقة =====
  function faq() {
    return [
      { q: 'ده بديل لدراسة جدوى أو محاسب؟', a: 'لا. نموذج قرار حي على أرقامك يساعدك تختبر سعرًا وخطة قبل الصرف، ولا يغني عن محاسب أو دراسة سوق ميدانية عند قرار كبير.' },
      { q: 'الأرقام دي مضمونة؟', a: 'لا وعد نتائج. كثرة الاحتمالات تخفض خطأ المعاينة فقط؛ الدقة على قد أرقامك وافتراضاتك المعلنة والموسومة بمصدرها.' },
      { q: 'بياناتي بتروح فين؟', a: 'على جهازك في متصفحك. لا حساب ولا إرسال تلقائي؛ التصدير والنسخ بيدك، والذكاء الاصطناعي اختياري للصياغة فقط.' },
      { q: 'لازم أدخل كل حاجة؟', a: 'لا. ابدأ سريعًا و«مش عارف» موسوم بافتراض ظاهر، وكلما سجلت فعليًا أسبوعيًا عاير النموذج نفسه.' },
      { q: 'هينفذ لوحده ويبعت رسائل؟', a: 'لا. التنفيذ باعتمادك بعد معاينة فروق وحواجز أمان، ويكتب محليًا فقط: مهام وخطة ورسائل جاهزة للنسخ، مع تراجع.' },
      { q: 'إيه الفرق عن جدول إكسل أو ذكاء توليدي؟', a: 'الجدول ثابت والذكاء التوليدي يصيغ؛ هنا محرك أمثلية واحتمالات بقيود صلبة وناعمة يحسب ويشرح القيد الرابط وما يقلب القرار.' },
    ];
  }
  function deliveryOptions() {
    return [
      { id: 'report', label: 'تقرير قابل للطباعة/PDF وMarkdown وCSV', status: 'متاح الآن من وجهة التقرير' },
      { id: 'json', label: 'تصدير نموذج وخطة JSON', status: 'متاح الآن — زر تصدير أسفل، ملف على جهازك' },
      { id: 'embed', label: 'بطاقة قرار قابلة للتضمين', status: 'متاح الآن — مقتطف HTML ثابت بلا تتبع، انسخه في صفحتك' },
      { id: 'api', label: 'API محلي داخل الصفحة', status: 'واجهة برمجية محلية window.QarariDecisionOps (TawwarDecisionOps) في متصفحك فقط — لا خادم API عام موجود، ولن ندّعي غير ذلك' },
      { id: 'hosting', label: 'استضافة', status: 'صفحة ثابتة على GitHub Pages وبياناتك محلية؛ لا حسابات ولا قاعدة بيانات خادمية' },
    ];
  }
  function exportBundle(state, at) {
    const s = state || {};
    return { format: 'tawwar-decision-bundle-v1', exportedAt: at || null,
      project: s.project || {}, model: s.model || null, tasks: s.tasks || [],
      weekly: s.weekly || [], decisionLog: s.decisionLog || [], provenance: s.provenance || [],
      note: 'ملف على جهازك من بياناتك المحلية؛ لا يحتوي مفاتيح نماذج.' };
  }
  function embedCardHtml(data) {
    const d = data || {};
    return '<div style="font-family:system-ui;direction:rtl;border:1px solid #38bdf8;border-radius:14px;padding:16px;max-width:420px">'
      + '<strong>قرار بالأرقام — قراري</strong>'
      + '<p>سعر: ' + esc(d.price == null ? '—' : d.price) + ' · طلب متوقع: ' + esc(d.demand == null ? '—' : d.demand)
      + '/شهر · هامش: ' + esc(d.margin == null ? '—' : d.margin) + '%</p>'
      + '<small>أرقام على مدخلات صاحب المشروع وافتراضاته المعلنة، لا وعد نتائج.</small></div>';
  }

  const api = { sectorSuites, decisionChain, chainSvg, fmtNum, integrationPreview, applyIntegration,
    guardrails, executionPlan, applyExecution, monitor, illustrativeCase, faq, deliveryOptions,
    exportBundle, embedCardHtml, SUITE_QUESTIONS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DecisionOps = api;

  // ================= واجهة =================
  if (typeof document === 'undefined') return;
  const $ = s => document.querySelector(s);
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch (_) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  const fmt = n => n == null ? '—' : fmtNum(n); // نفس مصدر تنسيق عقد SVG تمامًا
  let simReady = typeof root.SimEngine !== 'undefined';
  function ensureSim() {
    if (simReady) return Promise.resolve(true);
    return new Promise(resolve => {
      const sc = document.createElement('script'); sc.src = 'sim-engine.js?v=v81';
      sc.onload = () => { simReady = typeof root.SimEngine !== 'undefined'; resolve(simReady); };
      sc.onerror = () => resolve(false);
      document.head.appendChild(sc);
    });
  }
  function computePipeline() {
    const project = load('platform-project', {});
    const model = load('platform-project-model', null);
    if (!simReady) return { project, model, pipeline: null, normalizedModel: null };
    const normalizedModel = root.SimEngine.normalizeProjectModel(project, model);
    let pipeline = null;
    try { pipeline = root.SimEngine.pipeline(project, null, normalizedModel); } catch (_) {}
    return { project, model, pipeline, normalizedModel };
  }
  let pendingIntegration = null, pendingExecution = null;

  function renderOps() {
    const host = $('#decisionOps'); if (!host) return;
    const { project, pipeline, normalizedModel } = computePipeline();
    const chain = decisionChain(project, pipeline, normalizedModel);
    const guard = guardrails(project, pipeline, normalizedModel);
    const mon = monitor(load('platform-weekly-log', []), project);
    const log = load('platform-decision-log', []);
    const prov = load('platform-provenance', []);
    host.innerHTML =
      '<h3>خريطة تركيب القرارات — مخرج كل عقدة مدخل للتالية</h3>'
      + '<div class="chain-wrap">' + chainSvg(chain) + '</div>'
      + '<div class="chain-cards">' + chain.nodes.map(n =>
        '<a class="chain-card chain-' + n.status + '" href="' + n.route + '" data-chain-card="' + n.id + '"><b>' + esc(n.label) + '</b>'
        + '<span>' + fmt(typeof n.value === 'number' ? n.value : null) + (typeof n.value === 'number' ? '' : esc(n.value == null ? '—' : fmtNum(n.value))) + ' ' + esc(n.unit) + '</span>'
        + '<small>قيد: ' + esc(n.constraint) + '</small><small>' + esc(n.effect) + '</small></a>').join('') + '</div>'
      + '<p class="note">' + esc(chain.note) + ' انقر أي عقدة لفتح وجهتها.</p>'
      + '<h3>طبقة تكامل — فوق بياناتك القائمة، بمعاينة واعتماد</h3>'
      + '<p class="note">المنصة طبقة قرار فوق أداة المحل وجداولك، لا تستبدلها. استيراد CSV/Excel من «بياناتي» بمعاينة وربط أعمدة، وهنا تكامل المحل المحلي:</p>'
      + '<div class="actions"><button class="btn btn-ghost" id="opsImportShopBtn" type="button">عاين تكامل بيانات المحل</button>'
      + '<button class="btn btn-primary" id="opsApplyIntegrationBtn" type="button" disabled>اعتمد التكامل</button>'
      + '<a class="btn btn-ghost" href="#/data">استيراد CSV/Excel بمعاينة</a></div>'
      + '<div id="opsIntegrationOut" aria-live="polite"></div>'
      + (prov.length ? '<details><summary>سجل مصدر المدخلات (' + prov.length + ')</summary><ul>'
        + prov.slice(-12).map(x => '<li>' + esc(x.label) + ': ' + esc(x.from) + ' ← ' + esc(x.to) + ' — ' + esc(x.source) + ' (' + esc(x.confidence) + ')</li>').join('') + '</ul></details>' : '')
      + '<h3>حواجز أمان قبل التنفيذ</h3>'
      + (guard.blocks.length ? '<p class="loss-line">التنفيذ محظور: ' + guard.blocks.map(esc).join('؛ ') + '</p>'
        : '<p class="note ok">لا كسر صلب ظاهر على أرقامك الحالية.</p>')
      + guard.warnings.map(w => '<p class="note">تنبيه: ' + esc(w) + '</p>').join('')
      + '<p class="note">اختبار إجهاد: طلب −20% وتكلفة +15% ومرتجعات +5 نقاط ⇒ صافي تقريبي ' + fmt(guard.stress.netMonthly) + '. ' + esc(guard.stress.note) + '</p>'
      + '<h3>تنفيذ باعتمادك — كتابة محلية فقط</h3>'
      + '<div class="actions"><button class="btn btn-ghost" id="opsPreviewExecBtn" type="button">عاين فروق التنفيذ</button>'
      + '<button class="btn btn-primary" id="opsExecuteBtn" type="button" disabled>نفّذ الخطة المعتمدة</button>'
      + '<button class="btn btn-ghost" id="opsUndoExecBtn" type="button"' + (load('platform-exec-undo', null) ? '' : ' disabled') + '>تراجع عن آخر تنفيذ</button></div>'
      + '<div id="opsExecOut" aria-live="polite"></div>'
      + '<h3>مراقبة حلقة مغلقة — خطة مقابل فعلي</h3>'
      + '<p class="note">حالة الانحراف: <b>' + esc(mon.status) + '</b>'
      + (mon.deviationPercent != null ? ' (' + mon.deviationPercent + '% عن خطة الطلبات)' : '')
      + ' — عتبتا تنبيه/إنذار ' + mon.thresholds.warnPercent + '%/' + mon.thresholds.alertPercent + '%.</p>'
      + mon.alerts.map(a => '<p class="note">تنبيه: ' + esc(a) + '</p>').join('')
      + '<p class="note">' + esc(mon.suggestion) + ' ' + esc(mon.calibration || '') + '</p>'
      + '<div class="actions"><button class="btn btn-ghost" id="opsRecalcBtn" type="button">أعد حساب خط الأنابيب الآن</button>'
      + '<a class="btn btn-ghost" href="#/weekly">سجّل أسبوعًا فعليًا</a></div>'
      + (log.length ? '<details><summary>سجل قرارات منفذة ونتائجها (' + log.length + ')</summary><ul>'
        + log.slice(-10).map(x => '<li>' + esc(x.at || '') + ' — ' + esc(x.summary) + ' — النتيجة: ' + esc(x.outcome) + '</li>').join('') + '</ul></details>'
        : '<p class="note">لا قرارات منفذة بعد — سيظهر سجلها ونتائجها هنا بعد أول تنفيذ معتمد.</p>')
      + '<h3>تسليم وتصدير</h3><ul>' + deliveryOptions().map(o => '<li><b>' + esc(o.label) + ':</b> ' + esc(o.status) + '</li>').join('') + '</ul>'
      + '<div class="actions"><button class="btn btn-ghost" id="opsExportJsonBtn" type="button">صدّر نموذج وخطة JSON</button>'
      + '<button class="btn btn-ghost" id="opsEmbedBtn" type="button">انسخ بطاقة قرار للتضمين</button></div>'
      + '<p class="note" id="opsStatus" role="status"></p>';
    wireOps(guard);
  }
  function wireOps(guard) {
    const status = t => { const el = $('#opsStatus'); if (el) el.textContent = t; };
    const importBtn = $('#opsImportShopBtn');
    if (importBtn) importBtn.onclick = () => {
      const shop = load('shop-manager-v1', null);
      const out = $('#opsIntegrationOut');
      if (!shop) { out.innerHTML = '<p class="note">لا بيانات محل محلية بعد — افتح أداة المحل أو استورد جدولًا من «بياناتي».</p>'; return; }
      const imp = Core.importShopData(shop);
      pendingIntegration = imp;
      const prev = integrationPreview(load('platform-project', {}), imp, 'أداة المحل المحلية' + (imp.isDemo ? ' (بيانات تجريبية موسومة)' : ''));
      out.innerHTML = prev.diffs.length
        ? '<ul>' + prev.diffs.map(d => '<li>' + esc(d.label) + ': ' + esc(d.from) + ' ← <b>' + esc(d.to) + '</b> (' + esc(d.source) + ')</li>').join('') + '</ul><p class="note">' + esc(prev.note) + '</p>'
        : '<p class="note">' + esc(prev.note) + '</p>';
      $('#opsApplyIntegrationBtn').disabled = !prev.diffs.length;
    };
    const applyInt = $('#opsApplyIntegrationBtn');
    if (applyInt) applyInt.onclick = () => {
      if (!pendingIntegration) return;
      const res = applyIntegration(load('platform-project', {}), pendingIntegration, 'أداة المحل المحلية', new Date().toISOString());
      save('platform-project', res.project);
      save('platform-provenance', [...load('platform-provenance', []), ...res.provenance].slice(-100));
      pendingIntegration = null;
      renderOps(); status('اتعتمد التكامل وكُتب مصدر كل مدخل في السجل. راجع أرقامك في التقرير.');
    };
    const previewBtn = $('#opsPreviewExecBtn');
    if (previewBtn) previewBtn.onclick = () => {
      const { project, pipeline } = computePipeline();
      pendingExecution = executionPlan(project, pipeline, load('platform-last-decisions', []));
      $('#opsExecOut').innerHTML = '<ul>' + pendingExecution.diffs.map(d => '<li>' + esc(d) + '</li>').join('') + '</ul>'
        + '<p class="note">' + esc(pendingExecution.note) + '</p>'
        + (guard.allowed ? '' : '<p class="loss-line">حواجز الأمان تمنع التنفيذ الآن: ' + guard.blocks.map(esc).join('؛ ') + '</p>');
      $('#opsExecuteBtn').disabled = !guard.allowed;
    };
    const execBtn = $('#opsExecuteBtn');
    if (execBtn) execBtn.onclick = () => {
      if (!pendingExecution || !guard.allowed) return;
      const keys = ['platform-tasks', 'platform-week-execution', 'platform-exec-messages', 'shop-manager-v1', 'platform-decision-log'];
      const undo = {}; keys.forEach(k => { undo[k] = localStorage.getItem(k); });
      save('platform-exec-undo', undo);
      const res = applyExecution({ tasks: load('platform-tasks', []), shop: load('shop-manager-v1', {}) },
        pendingExecution, new Date().toISOString());
      save('platform-tasks', res.tasks);
      save('platform-week-execution', res.week);
      save('platform-exec-messages', res.messages);
      if (load('shop-manager-v1', null)) save('shop-manager-v1', res.shop);
      save('platform-decision-log', [...load('platform-decision-log', []), res.logEntry].slice(-50));
      pendingExecution = null;
      renderOps();
      status('اتنفذت الخطة محليًا: ' + res.addedCount + ' مهمة جديدة وخطة أسبوع ورسائل جاهزة للنسخ. لا إرسال خارجي، والتراجع متاح.');
    };
    const undoBtn = $('#opsUndoExecBtn');
    if (undoBtn) undoBtn.onclick = () => {
      const undo = load('platform-exec-undo', null); if (!undo) return;
      Object.entries(undo).forEach(([k, v]) => { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); });
      localStorage.removeItem('platform-exec-undo');
      renderOps(); status('اتلغى آخر تنفيذ ورجعت البيانات كما كانت.');
    };
    const recalc = $('#opsRecalcBtn');
    if (recalc) recalc.onclick = async () => { await ensureSim(); renderOps(); status('اتعاد حساب خط الأنابيب والخريطة والحواجز بأحدث أرقامك.'); };
    const exportBtn = $('#opsExportJsonBtn');
    if (exportBtn) exportBtn.onclick = () => {
      const bundle = exportBundle({ project: load('platform-project', {}), model: load('platform-project-model', null),
        tasks: load('platform-tasks', []), weekly: load('platform-weekly-log', []),
        decisionLog: load('platform-decision-log', []), provenance: load('platform-provenance', []) }, new Date().toISOString());
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' }));
      a.download = 'tawwar-decision-bundle.json'; a.click(); URL.revokeObjectURL(a.href);
      status('نزل ملف JSON على جهازك — بلا مفاتيح نماذج.');
    };
    const embedBtn = $('#opsEmbedBtn');
    if (embedBtn) embedBtn.onclick = async () => {
      const { project, pipeline, normalizedModel } = computePipeline();
      const chain = decisionChain(project, pipeline, normalizedModel);
      const get = id => (chain.nodes.find(n => n.id === id) || {}).value;
      const html = embedCardHtml({ price: get('pricing'), demand: get('demand'),
        margin: pipeline && pipeline.derived ? pipeline.derived.margin : Core.decisionEngine(project).margin });
      try { await navigator.clipboard.writeText(html); status('اتنسخ مقتطف بطاقة القرار — الصقه في صفحتك، بلا تتبع.'); }
      catch (_) { status(html); }
    };
  }
  function renderHome() {
    const suitesHost = $('#sectorSuites');
    if (suitesHost) {
      suitesHost.innerHTML = sectorSuites().map(s =>
        '<details class="suite-card"><summary><b>' + s.num + '</b> ' + esc(s.label) + ' — أسئلة قرار وقدرات</summary>'
        + '<p class="note">' + esc(s.note) + '</p><h4>أسئلة قرارها</h4><ul>' + s.questions.map(q => '<li>' + esc(q) + '</li>').join('') + '</ul>'
        + '<h4>قدراتها فوق المحرك الواحد</h4><ul>' + s.capabilities.map(c => '<li>' + esc(c) + '</li>').join('') + '</ul>'
        + '<p class="note">افتراضات موسومة: مرتجعات ' + s.assumptions.returnRatePercent + '%، رسوم ' + s.assumptions.feePercent
        + '%، مهلة ' + s.assumptions.leadTimeDays + ' يوم، مرونة ' + s.assumptions.elasticity + '. مخاطرها: ' + s.risks.map(esc).join('؛ ') + '.</p>'
        + '<button class="btn btn-ghost btn-small" type="button" data-suite-open="' + s.id + '">افتح النموذج مهيأً بهذه الحزمة</button></details>').join('');
      suitesHost.querySelectorAll('[data-suite-open]').forEach(btn => btn.onclick = () => {
        const project = load('platform-project', {}); project.sectorPack = btn.dataset.suiteOpen;
        save('platform-project', project);
        const sel = document.querySelector('#reportForm select[name="sectorPack"]');
        if (sel) { sel.value = btn.dataset.suiteOpen; sel.dispatchEvent(new Event('input', { bubbles: true })); }
        location.hash = '#/project-model';
      });
    }
    const caseHost = $('#illustrativeCase');
    if (caseHost) {
      const c = illustrativeCase();
      const row = (label, b, a) => '<tr><td>' + label + '</td><td>' + fmt(b) + '</td><td>' + fmt(a) + '</td></tr>';
      caseHost.innerHTML = '<p class="note"><b>' + esc(c.label) + '</b></p>'
        + '<p><b>01 السياق:</b> ' + esc(c.context) + '</p><p><b>02 التحدي:</b> ' + esc(c.challenge) + '</p>'
        + '<p><b>03 الحل:</b> ' + esc(c.solution) + '</p><p><b>04 الأثر قبل/بعد مفككًا:</b></p>'
        + '<div class="sim-table-wrap" role="region" aria-label="مثال توضيحي قبل وبعد" tabindex="0"><table class="sim-table case-table">'
        + '<thead><tr><th>مؤشر</th><th>قبل</th><th>بعد</th></tr></thead><tbody>'
        + row('سعر', c.before.price, c.after.price) + row('طلب/شهر', c.before.demand, c.after.demand)
        + row('هامش %', c.before.margin, c.after.margin) + row('تسويق/شهر', c.before.marketing, c.after.marketing)
        + row('صافي شهري تقريبي', c.before.netMonthly, c.after.netMonthly)
        + '</tbody></table></div><p class="note">' + esc(c.note) + '</p>'
        + '<p><b>05 المكدس:</b> ' + c.stack.map(esc).join(' · ') + '</p>';
    }
    const faqHost = $('#decisionFaq');
    if (faqHost) faqHost.innerHTML = faq().map(f =>
      '<details class="suite-card"><summary>' + esc(f.q) + '</summary><p class="note">' + esc(f.a) + '</p></details>').join('');
  }
  root.TawwarDecisionOps = { ...api, refresh: renderOps };
  root.QarariDecisionOps = root.TawwarDecisionOps;
  renderHome();
  // v39 سرعة: لا تحميل لمحرك المحاكاة إلا عند دخول نموذج المشروع
  if ((location.hash || '').includes('project-model')) ensureSim().then(renderOps);
  root.addEventListener('hashchange', () => { if ((location.hash || '').includes('project-model')) ensureSim().then(renderOps); });
})(typeof window !== 'undefined' ? window : globalThis);
