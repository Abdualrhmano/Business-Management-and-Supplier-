// محرك محاكاة ملايين الاحتمالات وبحث أفضل خطة — حتمي بالبذرة، يعمل في المتصفح وWeb Worker وNode للاختبار
// لا بيانات تغادر الجهاز: كل الحساب محلي. كثرة المحاكاة تخفض خطأ المعاينة فقط، ولا تصحح مدخلات خاطئة.
(function (root) {
  'use strict';
  const Core = (typeof module !== 'undefined' && module.exports) ? require('./platform-core.js') : root.PlatformCore;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const r2 = n => Math.round(n * 100) / 100;
  const r4 = n => Math.round(n * 10000) / 10000;

  const SIM_LEVELS = [
    { id: 'fast', label: 'سريع', trials: 50000, screenPlans: 1500, screenTrials: 200, evolvePlans: 400, finalists: 6, finalTrials: 50000 },
    { id: 'deep', label: 'عميق', trials: 1000000, screenPlans: 4000, screenTrials: 250, evolvePlans: 800, finalists: 8, finalTrials: 250000 },
    { id: 'max', label: 'أقصى', trials: 5000000, screenPlans: 6000, screenTrials: 300, evolvePlans: 1000, finalists: 10, finalTrials: 500000 },
  ];
  const levelById = id => SIM_LEVELS.find(l => l.id === id) || SIM_LEVELS[0];

  // ===== نموذج المشروع الكامل: متغيرات وقيود وأهداف وصدمات قابلة للضبط (روح نظام قرارات تشغيلي، لا نسخ علامة) =====
  const SHOCK_CATALOG = [
    { id:'demand', label:'الطلب', unit:'%', defSigma:20, defCorr:0.7, note:'طلب شهري ±20% افتراضيًا حول المتوقع' },
    { id:'cost', label:'تكلفة المنتج', unit:'%', defSigma:6, defCorr:0.5, note:'تكلفة ±6% افتراضيًا' },
    { id:'fx', label:'سعر الصرف', unit:'%', defSigma:4, defCorr:0.45, note:'يضرب الجزء المستورد من التكلفة (نسبة التعرض قابلة للضبط)' },
    { id:'season', label:'الموسم', unit:'%', defSigma:8, defCorr:0.2, note:'تذبذب موسمي إضافي فوق عوامل الشهر/الهجرية' },
    { id:'competitor', label:'المنافس', unit:'%', defSigma:6, defCorr:-0.25, note:'ضغط منافس يخفض الطلب والسعر المحقق' },
    { id:'outage', label:'عطل/توقف مورد', unit:'%', defSigma:25, defCorr:0.35, note:'عند صدمة شديدة ينقص المستلم حتى نسبة الشدة' },
    { id:'shipDelay', label:'تأخر الشحن', unit:'%', defSigma:10, defCorr:0.4, note:'يرفع تكلفة الشحن ويخفض الطلب قليلًا' },
    { id:'ad', label:'تكلفة الإعلان', unit:'%', defSigma:15, defCorr:0.45, note:'تكلفة إعلان ±15%' },
    { id:'returns', label:'المرتجعات', unit:'نقطة', defSigma:3, defCorr:-0.3, note:'مرتجعات ±3 نقاط مئوية' },
    { id:'delay', label:'تأخير مورد عادي', unit:'%', defSigma:12, defCorr:0.4, note:'ينقص المستلم عند التأخير' },
    { id:'price', label:'السعر المحقق', unit:'%', defSigma:3, defCorr:0.2, note:'خصومات/تحصيل فعلي ±3%' },
    { id:'liquidity', label:'التحصيل النقدي', unit:'%', defSigma:6, defCorr:0.25, note:'نسبة تحصيل فوري متذبذبة' },
  ];
  const INPUT_FIELDS = ['capital','sellPrice','productCost','monthlyDemand','capacity','marketingBudget','fixedMonthly','returnRatePercent','adPerSale','leadTimeDays','currentStock','elasticity'];
  function normalizeProjectModel(project, input) {
    const p = Core.normalizeProject(project || {});
    const m = (input && typeof input === 'object') ? input : {};
    const num = (v, d) => Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : d;
    const varsIn = m.variables || {}, consIn = m.constraints || {}, objIn = m.objective || {}, shocksIn = m.shocks || {};
    const range = (v, dLo, dHi) => { const a = Array.isArray(v) ? v : []; let lo = num(a[0], dLo), hi = num(a[1], dHi); if (hi < lo) { const t = lo; lo = hi; hi = t; } return [lo, hi]; };
    const shocks = {};
    for (const sh of SHOCK_CATALOG) {
      const si = shocksIn[sh.id] || {};
      shocks[sh.id] = {
        enabled: si.enabled !== false,
        sigma: clamp(num(si.sigma, sh.defSigma), 0, 80),
        correlation: clamp(num(si.correlation, sh.defCorr), -0.95, 0.95),
      };
    }
    const weightsRaw = { profit: Math.max(0, num(objIn.profit, 65)), risk: Math.max(0, num(objIn.risk, 35)), growth: Math.max(0, num(objIn.growth, 15)), liquidity: Math.max(0, num(objIn.liquidity, 50)) };
    const wSum = weightsRaw.profit + weightsRaw.risk + weightsRaw.growth + weightsRaw.liquidity || 1;
    const unknown = new Set(p.unknownFields || []);
    const metaIn = m.inputsMeta || {};
    const inputsMeta = {};
    for (const f of INPUT_FIELDS) {
      const mi = metaIn[f] || {};
      inputsMeta[f] = {
        source: String(mi.source || (unknown.has(f) ? 'غير معروف — افتراض معلن' : 'مدخلاتك في التقرير')).slice(0, 80),
        confidence: ['عالية','متوسطة','منخفضة'].includes(mi.confidence) ? mi.confidence : (unknown.has(f) ? 'منخفضة' : 'متوسطة'),
      };
    }
    return {
      version: 1,
      variables: {
        priceFactor: range(varsIn.priceFactor, 0.85, 1.35),
        marketingMult: range(varsIn.marketingMult, 0, 2.5),
        coverDays: range(varsIn.coverDays, 7, 90),
        serviceLevel: range(varsIn.serviceLevel, 80, 99),
        mixFocus: range(varsIn.mixFocus, 0, 1),
        channels: String(varsIn.channels || p.channels || '').slice(0, 200),
      },
      constraints: {
        cashFloor: num(consIn.cashFloor, 0),
        capacityUtilMaxPercent: clamp(num(consIn.capacityUtilMaxPercent, 120), 50, 300),
        minMarginPercent: clamp(num(consIn.minMarginPercent, 3), -50, 90),
        minServiceLevel: clamp(num(consIn.minServiceLevel, 80), 50, 99.5),
        marketingCapPercentCapital: clamp(num(consIn.marketingCapPercentCapital, 35), 0, 500),
        stockCapPercentCapital: clamp(num(consIn.stockCapPercentCapital, 120), 0, 1000),
        maxCashNegProb: clamp(num(consIn.maxCashNegProb, 25), 0, 100),
        maxMonthlyCashNegRate: clamp(num(consIn.maxMonthlyCashNegRate, 20), 0, 100),
        softCashBufferPercent: clamp(num(consIn.softCashBufferPercent, 10), 0, 200),
        softCapacityUtilPercent: clamp(num(consIn.softCapacityUtilPercent, 85), 10, 200),
        fxExposurePercent: clamp(num(consIn.fxExposurePercent, 50), 0, 100),
      },
      objective: { ...weightsRaw, normalized: { profit: r4(weightsRaw.profit / wSum), risk: r4(weightsRaw.risk / wSum), growth: r4(weightsRaw.growth / wSum), liquidity: r4(weightsRaw.liquidity / wSum) } },
      shocks, inputsMeta,
      note: 'كل صدمة وارتباط وقيود افتراضات قابلة للضبط والإيقاف؛ ليست قياسات سوق ولا أسماء أو أرقام خارجية مختلقة.',
    };
  }

  // ===== إحصاء متدفق: Welford + هيستوجرام ثابت العرض، بلا تخزين أي صفوف =====
  function createStreamingStats(lo, hi, bins) {
    const nb = bins || 1600, width = (hi - lo) / nb;
    return {
      lo, hi, width, bins: new Float64Array(nb), n: 0, mean: 0, m2: 0, min: Infinity, max: -Infinity, under: 0, over: 0,
      add(x) {
        this.n++; const d = x - this.mean; this.mean += d / this.n; this.m2 += d * (x - this.mean);
        if (x < this.min) this.min = x; if (x > this.max) this.max = x;
        let i = Math.floor((x - this.lo) / this.width);
        if (i < 0) { i = 0; this.under++; } else if (i >= nb) { i = nb - 1; this.over++; }
        this.bins[i]++;
      },
      sd() { return this.n > 1 ? Math.sqrt(this.m2 / (this.n - 1)) : 0; },
      percentile(q) {
        if (!this.n) return null;
        const target = q * this.n; let cum = 0;
        for (let i = 0; i < nb; i++) {
          const c = this.bins[i]; if (!c) continue;
          if (cum + c >= target) return r2(this.lo + (i + (target - cum) / c) * this.width);
          cum += c;
        }
        return r2(this.hi);
      },
      // متوسط أسوأ نسبة alpha من التوزيع، من مراكز خانات الهيستوجرام (تقريب معلن بدقة عرض الخانة)
      cvar(alpha) {
        if (!this.n) return null;
        let need = alpha * this.n, sum = 0, taken = 0;
        for (let i = 0; i < nb && need > 0; i++) {
          const c = this.bins[i]; if (!c) continue;
          const take = Math.min(c, need);
          sum += take * (this.lo + (i + 0.5) * this.width); taken += take; need -= take;
        }
        return taken ? r2(sum / taken) : null;
      },
    };
  }

  // طبيعي قياسي من منتظم واحد بعكس CDF تقريبي (Acklam) — سريع، والمقابل antithetic هو نفيه تمامًا
  const invNorm = Core.invNorm;
  function zFromU(u) { return invNorm(clamp(u, 1e-9, 1 - 1e-9)); }

  // ===== خطة مرشحة واشتقاقها من المشروع =====
  function planBounds(p, modelInput) {
    const model = normalizeProjectModel(p, modelInput);
    const pricing = Core.pricingCalc(p);
    const breakEven = pricing ? pricing.breakEven : p.sellPrice;
    const minPriceFactor = p.sellPrice > 0 ? clamp(breakEven * 1.02 / p.sellPrice, 0.8, 1.55) : 0.85;
    const maxPriceFactor = Math.max(1.35, minPriceFactor + 0.1);
    const marketingBase = p.marketingBudget > 0 ? p.marketingBudget : Math.max(500, p.capital * 0.02);
    const marketingCap = p.capital > 0 ? Math.max(marketingBase, p.capital * model.constraints.marketingCapPercentCapital / 100) : marketingBase * 2.5;
    const v = model.variables;
    return {
      priceFactor: [Math.max(v.priceFactor[0], Math.min(minPriceFactor, v.priceFactor[1])), Math.max(v.priceFactor[1], minPriceFactor + 0.05)],
      marketingMult: [v.marketingMult[0], Math.min(v.marketingMult[1], marketingCap / marketingBase)],
      // سقف تغطية يراعي سيولة المخزون: مستهدف لا يتجاوز تقريبًا 120% من رأس المال
      coverDays: [v.coverDays[0], Math.min(v.coverDays[1], (() => { const daily = p.monthlyDemand / 30, unit = p.productCost + p.packaging;
        return (daily > 0 && unit > 0 && p.capital > 0) ? clamp(Math.floor(p.capital * model.constraints.stockCapPercentCapital / 100 / (daily * unit)), 14, 120) : 90; })())],
      serviceLevel: [Math.max(v.serviceLevel[0], model.constraints.minServiceLevel), Math.max(v.serviceLevel[1], model.constraints.minServiceLevel)],
      mixFocus: v.mixFocus,
      marketingBase, marketingCap, breakEven,
    };
  }
  function currentPlan(p) {
    const daily = p.monthlyDemand > 0 ? p.monthlyDemand / 30 : 0;
    return {
      label: 'خطتك الحالية', priceFactor: 1, marketingMult: 1,
      coverDays: daily > 0 ? clamp(Math.round(p.currentStock / daily) || 30, 7, 90) : 30,
      serviceLevel: clamp(p.serviceLevelPercent || 95, 80, 99), mixFocus: 0,
    };
  }
  function mixDelta(p, mixFocus) {
    const prods = (p.products || []).filter(x => x.price > 0 && x.units > 0);
    if (prods.length < 2) return 0;
    const econ = Core.productEconomics(p, Core.pricingCalc(p)).filter(x => x.units > 0);
    if (econ.length < 2) return 0;
    const totalUnits = econ.reduce((a, x) => a + x.units, 0) || 1;
    const best = econ.reduce((a, x) => x.profit > a.profit ? x : a, econ[0]);
    const rest = econ.filter(x => x !== best);
    const restUnits = rest.reduce((a, x) => a + x.units, 0) || 1;
    const restProfit = rest.reduce((a, x) => a + x.profit * x.units, 0) / restUnits;
    const baseShare = best.units / totalUnits;
    const share = baseShare + clamp(mixFocus, 0, 1) * (0.8 - baseShare);
    const blended = share * best.profit + (1 - share) * restProfit;
    const baseBlended = baseShare * best.profit + (1 - baseShare) * restProfit;
    return blended - baseBlended;
  }
  function derivePlan(project, plan, modelInput) {
    const p = Core.normalizeProject(project);
    const model = normalizeProjectModel(p, modelInput);
    const b = planBounds(p, model);
    const priceFactor = clamp(Number(plan.priceFactor) || 1, 0.5, 2);
    const marketingMult = clamp(Number(plan.marketingMult) || 0, 0, 4);
    const coverDays = clamp(Number(plan.coverDays) || 30, 3, 120);
    const serviceLevel = clamp(Number(plan.serviceLevel) || 95, 50, 99.5);
    const mixFocus = clamp(Number(plan.mixFocus) || 0, 0, 1);
    const sellPrice = r2(p.sellPrice * priceFactor);
    const elasticity = p.elasticity < 0 ? p.elasticity : -1.2;
    const marketingBudget = r2(b.marketingBase * marketingMult);
    const mktFactor = marketingMult <= 0 ? 0.55 : Math.min(1.65, 0.55 + 0.45 * Math.pow(marketingMult, 0.35));
    const effElasticity = elasticity * (1 + 0.9 * Math.max(0, priceFactor - 1)); // استجابة سعر محدبة معلنة: رفع السعر أكثر يخسر طلبًا أسرع
    const expectedDemand = p.monthlyDemand * Math.pow(priceFactor, effElasticity) * mktFactor;
    const daily = expectedDemand / 30;
    const cv = 0.3;
    const safety = Math.ceil(Math.max(0, invNorm(serviceLevel / 100)) * daily * cv * Math.sqrt(p.leadTimeDays));
    const stockTarget = Math.max(0, Math.ceil(daily * coverDays + safety));
    const reorderPoint = Math.ceil(daily * p.leadTimeDays + safety);
    const pc = Core.pricingCalc({ ...p, sellPrice });
    const delta = mixDelta(p, mixFocus);
    const profitUnit = pc ? r2(pc.profit + delta) : null;
    const margin = profitUnit != null && sellPrice > 0 ? r2(profitUnit / sellPrice * 100) : null;
    const stockTargetCost = r2(stockTarget * (p.productCost + p.packaging));
    const violations = [];
    if (sellPrice < b.breakEven) violations.push('سعر تحت التعادل');
    if (profitUnit == null || profitUnit <= 0) violations.push('ربح وحدة غير موجب');
    if (margin != null && margin < model.constraints.minMarginPercent) violations.push('هامش أقل من الحد الأدنى ' + model.constraints.minMarginPercent + '%');
    if (p.capacity > 0 && expectedDemand > p.capacity * model.constraints.capacityUtilMaxPercent / 100) violations.push('طلب متوقع فوق ' + model.constraints.capacityUtilMaxPercent + '% من الطاقة');
    if (serviceLevel < model.constraints.minServiceLevel) violations.push('مستوى خدمة أقل من الحد الأدنى');
    if (marketingBudget > b.marketingCap + 0.01) violations.push('تسويق فوق سقف السيولة المعلن');
    if (p.capital > 0 && stockTargetCost > p.capital * model.constraints.stockCapPercentCapital / 100) violations.push('مخزون مستهدف فوق ' + model.constraints.stockCapPercentCapital + '% من رأس المال');
    return {
      label: plan.label || 'خطة مرشحة', priceFactor: r4(priceFactor), marketingMult: r4(marketingMult),
      coverDays: Math.round(coverDays), serviceLevel: r2(serviceLevel), mixFocus: r4(mixFocus),
      sellPrice, marketingBudget, expectedDemand: Math.round(expectedDemand), stockTarget, reorderPoint,
      safetyStock: safety, stockTargetCost, profitUnit, margin, mixDelta: r2(delta),
      feasible: violations.length === 0, violations,
    };
  }
  function planToFields(project, derived) {
    return {
      sellPrice: derived.sellPrice, marketingBudget: derived.marketingBudget,
      serviceLevelPercent: derived.serviceLevel, inventoryBudget: derived.stockTargetCost,
      currentStock: derived.stockTarget,
    };
  }

  // ===== سياق محاكاة سريع: ثوابت مسبقة، لا كائنات داخل الحلقة =====
  function simContext(project, plan, opts) {
    const p = Core.normalizeProject(project);
    const o = opts || {};
    const model = normalizeProjectModel(p, o.model);
    const d = derivePlan(p, plan, model);
    const corr = clamp(o.correlationStrength == null ? 1 : Number(o.correlationStrength), 0, 1.5);
    const shockScale = o.shockScale || {};
    const sig = id => { const sh = model.shocks[id]; return sh && sh.enabled ? sh.sigma * clamp(Number(shockScale[id]) || 1, 0, 2) : 0; };
    const loadOf = id => { const sh = model.shocks[id]; return sh && sh.enabled ? clamp(sh.correlation * corr, -0.95, 0.95) : 0; };
    const scale = Math.max(1000, d.expectedDemand * d.sellPrice + d.marketingBudget + p.fixedMonthly + p.capital / 12);
    // موسمية هجرية داخل المحاكاة نفسها: عوامل شهرية من نسب المستخدم (رمضان/عيدان) تدخل طلب كل شهر
    const hijriApplied = p.hijriEnabled || /هجرية|رمضانية/.test(p.seasonality || '');
    const hijri = hijriApplied ? Core.hijriSeasonality(p) : null;
    const monthlyFactors = Array.isArray(o.monthlyFactors) && o.monthlyFactors.length === 12
      ? o.monthlyFactors.map(x => clamp(Number(x) || 1, 0.05, 4))
      : (hijri ? hijri.rows.map(r => r.factor) : new Array(12).fill(1));
    return {
      p, d, corr, scale, monthlyFactors, hijriApplied: !!hijri || Array.isArray(o.monthlyFactors),
      hijriEvents: hijri ? hijri.rows.filter(r => r.event).map(r => ({ month: r.month, gregorian: r.gregorian, hijriName: r.hijriName, event: r.event, factor: r.factor })) : [],
      elasticity: p.elasticity < 0 ? p.elasticity : -1.2,
      feeRate: p.feePercent / 100,
      model, sig: { demand: sig('demand'), cost: sig('cost'), fx: sig('fx'), season: sig('season'), competitor: sig('competitor'), outage: sig('outage'), shipDelay: sig('shipDelay'), ad: sig('ad'), returns: sig('returns'), delay: sig('delay'), price: sig('price'), liquidity: sig('liquidity') },
      // أحمال عامل سوق مشترك من ارتباطات النموذج القابلة للضبط
      load: { demand: loadOf('demand'), cost: loadOf('cost'), fx: loadOf('fx'), season: loadOf('season'), competitor: loadOf('competitor'), outage: loadOf('outage'), shipDelay: loadOf('shipDelay'), ad: loadOf('ad'), returns: loadOf('returns'), delay: loadOf('delay'), price: loadOf('price'), liquidity: loadOf('liquidity') },
      comp: null, // يُملأ أسفل
    };
  }
  // مكملات جذرية مسبقة لكل حمل عامل
  function withComplements(ctx) {
    const c = {};
    for (const k of Object.keys(ctx.load)) c[k] = Math.sqrt(Math.max(0, 1 - ctx.load[k] * ctx.load[k]));
    ctx.comp = c; return ctx;
  }
  const SHOCK_ASSUMPTIONS = 'صدمات إضافية قابلة للإيقاف والضبط في نموذج المشروع: سعر صرف على الجزء المستورد، موسم، منافس، عطل مورد، تأخر شحن. موسمية هجرية (عند تفعيلها) بعوامل شهرية لرمضان/العيدين بنسب مدخلاتك تدخل طلب كل شهر في المحاكاة وبحث أفضل خطة. صدمات مترابطة بعامل سوق مشترك: طلب مستمر ±15% وشهري ±20%، سعر محقق ±3%، تكلفة ±6%، مرتجعات ±3 نقاط، تكلفة إعلان ±15%، تأخير مورد يخفض المستلم حتى 45% عند صدمة شديدة، وتحصيل نقدي مؤجل جزئيًا. ارتباطات معلنة: طلب/تكلفة +0.35، طلب/إعلان +0.32، طلب/مرتجعات −0.21، طلب/تأخير +0.28 (عند قوة ارتباط 1). طلب يستجيب للسعر بمرونة وللتسويق بعائد متناقص (55% عضوي عند صفر إعلان). أزواج antithetic (كل صدمة ونفيها) لتقليل التباين، وأرقام عشوائية مشتركة بين الخطط للمقارنة العادلة.';

  function createAggregator(ctx) {
    const scale = ctx.scale, cap = ctx.p.capital;
    return {
      n: 0, losses: 0, cashNeg: 0, cashNegMonths: 0, stockoutMonths: 0, months: 0, lostSales: 0, sales: 0, demand: 0,
      monthly: Array.from({ length: 12 }, () => ({ net: 0, cash: 0, sales: 0, demand: 0, stockouts: 0, cashNeg: 0, n: 0 })),
      net: createStreamingStats(-8 * scale, 8 * scale, 1600),
      cash: createStreamingStats(cap - 14 * scale, cap + 14 * scale, 1600),
      minCash: createStreamingStats(cap - 14 * scale, cap + 14 * scale, 1600),
    };
  }
  // تقييم سيناريو واحد (12 شهرًا) بإشارة صدمة sign=+1 أو −1 (antithetic)
  function evalScenario(ctx, z, sign, agg) {
    const p = ctx.p, d = ctx.d, L = ctx.load;
    const idio = i => sign * z[i];
    const zPersist = idio(0);
    const persistent = clamp(1 + 0.15 * zPersist, 0.3, 2);
    let stock = p.currentStock, cash = p.capital, minCash = cash, receivable = 0, netSum = 0;
    for (let m = 0; m < 12; m++) {
      const base = 1 + m * 13;
      const zM = idio(base);
      const zD = L.demand * zM + ctx.comp.demand * idio(base + 1);
      const zC = L.cost * zM + ctx.comp.cost * idio(base + 2);
      const zA = L.ad * zM + ctx.comp.ad * idio(base + 3);
      const zR = L.returns * zM + ctx.comp.returns * idio(base + 4);
      const zDelay = L.delay * zM + ctx.comp.delay * idio(base + 5);
      const zP = L.price * zM + ctx.comp.price * idio(base + 6);
      const zLiq = L.liquidity * zM + ctx.comp.liquidity * idio(base + 7);
      const zFx = L.fx * zM + ctx.comp.fx * idio(base + 8);
      const zSeason = L.season * zM + ctx.comp.season * idio(base + 9);
      const zComp = L.competitor * zM + ctx.comp.competitor * idio(base + 10);
      const zOut = L.outage * zM + ctx.comp.outage * idio(base + 11);
      const zShip = L.shipDelay * zM + ctx.comp.shipDelay * idio(base + 12);
      const S = ctx.sig;
      const monthFactor = ctx.monthlyFactors[m] || 1;
      const demand = Math.max(0, d.expectedDemand * monthFactor * persistent * clamp(1 + S.demand / 100 * zD, 0.15, 2.4) * clamp(1 + S.season / 100 * zSeason, 0.4, 1.8) * clamp(1 - S.competitor / 100 * Math.max(0, zComp), 0.4, 1.1) * clamp(1 - 0.03 * Math.max(0, zShip), 0.8, 1));
      const costMult = clamp((1 + S.cost / 100 * zC) * (1 + S.fx / 100 * (ctx.model.constraints.fxExposurePercent / 100) * zFx), 0.7, 1.6);
      const adMult = clamp(1 + S.ad / 100 * zA, 0.5, 2);
      const returnRate = clamp(p.returnRatePercent + S.returns * zR, 0, 60);
      const priceReal = d.sellPrice * clamp(1 + S.price / 100 * zP - 0.02 * Math.max(0, zComp) * (S.competitor > 0 ? 1 : 0), 0.8, 1.15);
      // طلب توريد عند نقطة إعادة الطلب، والمستلم ينقص مع صدمة تأخير المورد
      let purchaseCost = 0, orderFee = 0;
      if (stock <= d.reorderPoint + d.expectedDemand || m === 0) {
        // طلبات متكررة داخل الشهر: نرفع المتاح إلى طلب الشهر المتوقع + مخزون التغطية المستهدف
        const orderQty = Math.max(0, d.expectedDemand * monthFactor + d.stockTarget - stock);
        if (orderQty > 0) {
          const receivedFrac = clamp((1 - S.delay / 100 * Math.max(0, zDelay - 0.5)) * (1 - S.outage / 100 * Math.max(0, zOut - 1)), 0.3, 1);
          const received = orderQty * receivedFrac;
          purchaseCost = received * (p.productCost * costMult + p.packaging);
          orderFee = p.orderCost;
          stock += received;
        }
      }
      const capLimit = p.capacity > 0 ? p.capacity : Infinity;
      const sales = Math.min(demand, stock, capLimit);
      if (sales < demand - 0.5) agg.stockoutMonths++;
      agg.months++; agg.lostSales += demand - sales; agg.sales += sales; agg.demand += demand;
      stock -= sales;
      const keep = 1 - ctx.feeRate - returnRate / 100;
      const unitVar = p.shipping * clamp(1 + S.shipDelay / 100 * Math.max(0, zShip), 0.8, 2) + p.feeFixed + p.adPerSale * adMult;
      const marketingSpend = d.marketingBudget * adMult;
      const holding = stock * p.productCost * p.holdingRatePercent / 100 / 12;
      const accrualNet = sales * (priceReal * keep - (p.productCost * costMult + p.packaging + unitVar) + d.mixDelta)
        - marketingSpend - p.fixedMonthly - holding - orderFee;
      netSum += accrualNet;
      // نقد: تحصيل جزئي مؤجل + مشتريات وتسويق وثابت
      const collectRate = clamp(0.92 + S.liquidity / 100 * zLiq, 0.6, 1);
      const grossIn = sales * priceReal * keep;
      const cashIn = grossIn * collectRate + receivable;
      receivable = grossIn * (1 - collectRate);
      cash += cashIn - purchaseCost - orderFee - marketingSpend - p.fixedMonthly - sales * unitVar - holding;
      if (cash < minCash) minCash = cash;
      if (cash < 0) agg.cashNegMonths++; // قيد سيولة شهري: كل شهر نقد سالب يُحسب، لا نهاية السنة فقط
      const mm = agg.monthly[m]; mm.net += accrualNet; mm.cash += cash; mm.sales += sales; mm.demand += demand; mm.n++;
      if (sales < demand - 0.5) mm.stockouts++;
      if (cash < ctx.model.constraints.cashFloor) mm.cashNeg++;
    }
    const avgNet = netSum / 12;
    agg.n++; agg.net.add(avgNet); agg.cash.add(cash); agg.minCash.add(minCash);
    if (avgNet < 0) agg.losses++;
    if (minCash < ctx.model.constraints.cashFloor) agg.cashNeg++;
  }
  function summarize(ctx, agg, meta) {
    const n = agg.n;
    const pct = q => agg.net.percentile(q), cpct = q => agg.cash.percentile(q);
    const lossP = n ? agg.losses / n : 0, cashP = n ? agg.cashNeg / n : 0;
    const se = prob => n ? Math.sqrt(prob * (1 - prob) / n) * 100 : null;
    const ci = prob => { const e = 1.96 * (se(prob) || 0); return [r2(clamp(prob * 100 - e, 0, 100)), r2(clamp(prob * 100 + e, 0, 100))]; };
    const sd = agg.net.sd();
    return {
      trials: n, seed: meta.seed, partial: !!meta.partial, cancelled: !!meta.cancelled,
      plan: ctx.d,
      netMean: r2(agg.net.mean), netSd: r2(sd), netSeMean: n ? r2(sd / Math.sqrt(n)) : null,
      netP5: pct(0.05), netP10: pct(0.1), netP25: pct(0.25), netP50: pct(0.5), netP75: pct(0.75), netP90: pct(0.9), netP95: pct(0.95),
      netCvar5: agg.net.cvar(0.05),
      cashMean: r2(agg.cash.mean), cashP5: cpct(0.05), cashP10: cpct(0.1), cashP50: cpct(0.5), cashP90: cpct(0.9), cashP95: cpct(0.95),
      lossProbability: r2(lossP * 100), lossSe: r2(se(lossP) || 0), lossCi95: ci(lossP),
      cashNegativeProbability: r2(cashP * 100), cashNegSe: r2(se(cashP) || 0), cashNegCi95: ci(cashP),
      monthlyCashNegativeRate: agg.months ? r2(agg.cashNegMonths / agg.months * 100) : null,
      expectedNegativeCashMonths: n ? r2(agg.cashNegMonths / n) : null,
      minCashP10: agg.minCash.percentile(0.1), minCashP50: agg.minCash.percentile(0.5),
      monthlyFactors: ctx.monthlyFactors.map(x => r2(x)), hijriApplied: ctx.hijriApplied, hijriEvents: ctx.hijriEvents,
      stockoutMonthRate: agg.months ? r2(agg.stockoutMonths / agg.months * 100) : null,
      fillRate: agg.demand > 0 ? r2(agg.sales / agg.demand * 100) : null,
      expectedSalesMonthly: n ? Math.round(agg.sales / n / 12) : null,
      monthly: agg.monthly.map((mm, i) => ({ month: i + 1, factor: r2(ctx.monthlyFactors[i] || 1),
        avgNet: mm.n ? r2(mm.net / mm.n) : null, avgCash: mm.n ? r2(mm.cash / mm.n) : null,
        avgSales: mm.n ? Math.round(mm.sales / mm.n) : null, avgDemand: mm.n ? Math.round(mm.demand / mm.n) : null,
        stockoutRate: mm.n ? r2(mm.stockouts / mm.n * 100) : null,
        belowCashFloorRate: mm.n ? r2(mm.cashNeg / mm.n * 100) : null })),
      model: ctx.model,
      assumptions: SHOCK_ASSUMPTIONS,
    };
  }
  // دالة هدف معلنة: وسيط الربح وذيل الخسارة، وعقوبة احتمال نقد سالب
  function planScore(summary, capital, modelInput) {
    if (!summary || summary.netP50 == null) return -Infinity;
    const model = normalizeProjectModel({}, modelInput || summary.model);
    const w = model.objective.normalized;
    const penalty = (summary.cashNegativeProbability / 100) * Math.max(1000, (capital || 0) * 0.05)
      + ((summary.monthlyCashNegativeRate || 0) / 100) * Math.max(500, (capital || 0) * 0.025);
    const denom = (w.profit + w.risk + w.growth) || 1;
    return r2((w.profit * summary.netP50 + w.risk * (summary.netCvar5 == null ? summary.netP50 : summary.netCvar5)
      + w.growth * (summary.netP90 == null ? summary.netP50 : summary.netP90)) / denom
      - (0.5 + w.liquidity) * penalty);
  }

  // ===== حساسية عالمية Morris: ترتيب الروافع بآثار أولية على مسارات عشوائية ببذرة ثابتة =====
  function expectedMonthlyNet(project, plan) {
    const p = Core.normalizeProject(project); const d = derivePlan(p, plan || currentPlan(p));
    const hijriApplied = p.hijriEnabled || /هجرية|رمضانية/.test(p.seasonality || '');
    const avgFactor = hijriApplied ? Core.hijriSeasonality(p).rows.reduce((a, r) => a + r.factor, 0) / 12 : 1;
    const demand = d.expectedDemand * avgFactor;
    const sales = Math.min(demand, p.capacity > 0 ? p.capacity : demand);
    if (d.profitUnit == null) return -1e9;
    const holding = d.stockTarget * p.productCost * p.holdingRatePercent / 100 / 12;
    return r2(sales * d.profitUnit - d.marketingBudget - p.fixedMonthly - holding);
  }
  const MORRIS_FACTORS = [
    { id: 'demand', label: 'الطلب الشهري', apply: (p, x) => { p.monthlyDemand *= x; } },
    { id: 'productCost', label: 'تكلفة المنتج', apply: (p, x) => { p.productCost *= x; } },
    { id: 'sellPrice', label: 'سعر البيع', apply: (p, x) => { p.sellPrice *= x; } },
    { id: 'marketing', label: 'ميزانية التسويق', apply: (p, x) => { p.marketingBudget *= x; } },
    { id: 'adPerSale', label: 'تكلفة إعلان البيعة', apply: (p, x) => { p.adPerSale *= x; } },
    { id: 'returns', label: 'المرتجعات', apply: (p, x) => { p.returnRatePercent = clamp(p.returnRatePercent * x, 0, 90); } },
    { id: 'fixed', label: 'المصاريف الثابتة', apply: (p, x) => { p.fixedMonthly *= x; } },
    { id: 'elasticity', label: 'مرونة السعر', apply: (p, x) => { p.elasticity = (p.elasticity < 0 ? p.elasticity : -1.2) * x; } },
  ];
  function morrisSensitivity(project, plan, opts) {
    const o = opts || {}; const trajectories = clamp(Math.round(o.trajectories || 14), 4, 60);
    const rng = Core.seededRng(o.seed == null ? 42 : o.seed);
    const base = Core.normalizeProject(project); const usePlan = plan || currentPlan(base);
    // مستويات مضاعف 0.7..1.3 بخطوة 0.15؛ أثر أولي = تغير الصافي لكل خطوة نسبية
    const levels = [0.7, 0.85, 1, 1.15, 1.3];
    const effects = MORRIS_FACTORS.map(() => []);
    for (let t = 0; t < trajectories; t++) {
      const idx = MORRIS_FACTORS.map(() => Math.floor(rng() * (levels.length - 1)));
      const order = MORRIS_FACTORS.map((_, i) => i);
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const tmp = order[i]; order[i] = order[j]; order[j] = tmp; }
      const evalAt = () => {
        const p = { ...base };
        MORRIS_FACTORS.forEach((f, i) => f.apply(p, levels[idx[i]]));
        return expectedMonthlyNet(p, usePlan);
      };
      let y = evalAt();
      for (const fi of order) {
        const step = idx[fi] < levels.length - 1 && (idx[fi] === 0 || rng() < 0.5) ? 1 : -1;
        idx[fi] += step;
        const y2 = evalAt();
        effects[fi].push((y2 - y) / (levels[idx[fi]] - levels[idx[fi] - step]));
        y = y2;
      }
    }
    const ranked = MORRIS_FACTORS.map((f, i) => {
      const e = effects[i]; const mu = e.reduce((a, x) => a + x, 0) / e.length;
      const muStar = e.reduce((a, x) => a + Math.abs(x), 0) / e.length;
      const sigma = Math.sqrt(e.reduce((a, x) => a + (x - mu) ** 2, 0) / Math.max(1, e.length - 1));
      return { id: f.id, label: f.label, mu: r2(mu), muStar: r2(muStar), sigma: r2(sigma) };
    }).sort((a, b) => b.muStar - a.muStar);
    return { method: 'Morris (آثار أولية) على صافي شهري متوقع حتمي، مضاعفات 0.7–1.3 لكل رافعة، ' + trajectories + ' مسارًا ببذرة ثابتة؛ μ* الأكبر = رافعة أقوى، وσ الكبيرة = تفاعلات/لا خطية. ترتيب إرشادي داخل افتراضاتك لا قياس سوق.',
      trajectories, ranked };
  }
  // ===== جبهة باريتو: ربح مقابل مخاطرة، لا خطة تهيمن عليها أخرى في البعدين =====
  function paretoFront(entries) {
    const list = (entries || []).filter(e => e && e.summary);
    return list.filter(e => !list.some(o => o !== e
      && o.summary.netP50 >= e.summary.netP50
      && o.summary.cashNegativeProbability <= e.summary.cashNegativeProbability
      && (o.summary.monthlyCashNegativeRate || 0) <= (e.summary.monthlyCashNegativeRate || 0)
      && (o.summary.netP50 > e.summary.netP50 || o.summary.cashNegativeProbability < e.summary.cashNegativeProbability)));
  }

  // مهمة محاكاة قابلة للتقطيع: Worker أو خيط رئيسي أو اختبار
  function createSimJob(project, plan, opts) {
    const o = opts || {};
    const total = Math.max(2, Math.round((o.trials || 50000) / 2) * 2);
    const seed = o.seed == null ? 42 : o.seed;
    const ctx = withComplements(simContext(project, plan, o));
    const agg = createAggregator(ctx);
    const rng = Core.seededRng(seed);
    const z = new Float64Array(1 + 12 * 13);
    let done = 0, cancelled = false;
    return {
      total, seed, ctx,
      get done() { return done; },
      get finished() { return done >= total || cancelled; },
      cancel() { cancelled = true; },
      step(batchTrials) {
        const target = Math.min(total, done + Math.max(2, Math.round((batchTrials || 20000) / 2) * 2));
        while (done < target && !cancelled) {
          for (let i = 0; i < z.length; i++) z[i] = zFromU(rng());
          evalScenario(ctx, z, 1, agg);
          evalScenario(ctx, z, -1, agg);
          done += 2;
        }
        return { done, total, finished: this.finished };
      },
      summary() { return summarize(ctx, agg, { seed, partial: done < total, cancelled }); },
    };
  }
  function runSimulation(project, plan, opts) {
    const job = createSimJob(project, plan, opts);
    const o = opts || {};
    while (!job.finished) {
      job.step(o.batch || 100000);
      if (o.onProgress) o.onProgress(job.done, job.total);
      if (o.shouldCancel && o.shouldCancel()) { job.cancel(); break; }
    }
    return job.summary();
  }

  // ===== توليد خطط مرشحة: Latin hypercube على فضاء القرار =====
  const DIMS = ['priceFactor', 'marketingMult', 'coverDays', 'serviceLevel', 'mixFocus'];
  function lhsPlans(p, count, seed, model) {
    const b = planBounds(p, model), rng = Core.seededRng(seed);
    const perms = DIMS.map(() => {
      const arr = Array.from({ length: count }, (_, i) => i);
      for (let i = count - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
      return arr;
    });
    const plans = [];
    for (let i = 0; i < count; i++) {
      const plan = { label: 'مرشحة ' + (i + 1) };
      DIMS.forEach((dim, di) => {
        const [lo, hi] = b[dim];
        plan[dim] = lo + (perms[di][i] + rng()) / count * (hi - lo);
      });
      plans.push(plan);
    }
    return plans;
  }
  function seedPlans(p, model) {
    const cur = currentPlan(p), b = planBounds(p, model);
    return [
      cur,
      { label: 'بذرة محافظة', priceFactor: clamp(1.08, b.priceFactor[0], b.priceFactor[1]), marketingMult: 0.6, coverDays: 45, serviceLevel: 97, mixFocus: 0.7 },
      { label: 'بذرة نمو', priceFactor: clamp(0.97, b.priceFactor[0], b.priceFactor[1]), marketingMult: Math.min(1.8, b.marketingMult[1]), coverDays: 30, serviceLevel: 95, mixFocus: 0.8 },
    ];
  }
  function mutatePlans(p, parents, count, seed, model) {
    const b = planBounds(p, model), rng = Core.seededRng(seed);
    const plans = [];
    for (let i = 0; i < count; i++) {
      const parent = parents[i % parents.length].plan;
      const plan = { label: 'متطورة ' + (i + 1) };
      DIMS.forEach(dim => {
        const [lo, hi] = b[dim], span = hi - lo;
        plan[dim] = clamp(parent[dim] + zFromU(rng()) * span * 0.08, lo, hi);
      });
      plans.push(plan);
    }
    return plans;
  }

  // مهمة بحث أفضل خطة: غربلة آلاف → تطور → تقييم عميق للنهائيين
  function createSearchJob(project, opts) {
    const o = opts || {};
    const level = o.level ? levelById(o.level) : null;
    const cfg = {
      screenPlans: o.screenPlans || (level ? level.screenPlans : 1500),
      screenTrials: o.screenTrials || (level ? level.screenTrials : 200),
      evolvePlans: o.evolvePlans == null ? (level ? level.evolvePlans : 400) : o.evolvePlans,
      finalists: o.finalists || (level ? level.finalists : 6),
      finalTrials: o.finalTrials || (level ? level.finalTrials : 50000),
      seed: o.seed == null ? 42 : o.seed,
      correlationStrength: o.correlationStrength,
      maxCashNegProb: o.maxCashNegProb == null ? 25 : o.maxCashNegProb,
      maxMonthlyCashNegRate: o.maxMonthlyCashNegRate == null ? 20 : o.maxMonthlyCashNegRate,
      model: o.model,
    };
    const p = Core.normalizeProject(project);
    const totalTrials = (cfg.screenPlans + 3 + cfg.evolvePlans) * cfg.screenTrials + cfg.finalists * cfg.finalTrials;
    let phase = 'screen', queue = [...seedPlans(p, cfg.model), ...lhsPlans(p, cfg.screenPlans, cfg.seed + 1, cfg.model)];
    let queueIdx = 0, subJob = null, subPlan = null, doneTrials = 0, plansTested = 0, cancelled = false;
    const screened = [], finalResults = [];
    let finalQueue = null;
    function startSub(plan, trials) {
      subPlan = plan;
      subJob = createSimJob(p, plan, { trials, seed: cfg.seed, correlationStrength: cfg.correlationStrength, model: cfg.model });
    }
    function finishSub() {
      const summary = subJob.summary();
      const entry = { plan: subPlan, derived: summary.plan, summary, score: planScore(summary, p.capital, cfg.model) };
      if (phase === 'final') finalResults.push(entry); else screened.push(entry);
      plansTested++; subJob = null; subPlan = null;
    }
    function advancePhase() {
      if (phase === 'screen' && cfg.evolvePlans > 0) {
        phase = 'evolve';
        const parents = screened.filter(e => e.derived.feasible).sort((a, b) => b.score - a.score).slice(0, 40);
        queue = parents.length ? mutatePlans(p, parents, cfg.evolvePlans, cfg.seed + 2, cfg.model) : [];
        queueIdx = 0;
        if (!queue.length) advancePhase();
      } else if (phase !== 'final') {
        phase = 'final';
        const feasible = screened.filter(e => e.derived.feasible).sort((a, b) => b.score - a.score);
        const pool = feasible.length ? feasible : [...screened].sort((a, b) => b.score - a.score);
        const chosen = [], seen = new Set();
        // خطتك الحالية دائمًا في النهائيين للمقارنة العادلة
        const cur = pool.find(e => e.plan.label === 'خطتك الحالية') || screened.find(e => e.plan.label === 'خطتك الحالية');
        if (cur) { chosen.push(cur.plan); seen.add(cur.plan); }
        for (const e of pool) {
          if (chosen.length >= cfg.finalists) break;
          if (!seen.has(e.plan)) { chosen.push(e.plan); seen.add(e.plan); }
        }
        finalQueue = chosen; queue = chosen; queueIdx = 0;
      }
    }
    return {
      totalTrials, cfg,
      get doneTrials() { return doneTrials; },
      get plansTested() { return plansTested; },
      get phase() { return phase; },
      get finished() { return cancelled || (phase === 'final' && queueIdx >= queue.length && !subJob); },
      cancel() { cancelled = true; if (subJob) subJob.cancel(); },
      bestSoFar() {
        const pool = finalResults.length ? finalResults : screened.filter(e => e.derived.feasible);
        if (!pool.length) return null;
        return [...pool].sort((a, b) => b.score - a.score)[0];
      },
      step(budgetTrials) {
        let budget = budgetTrials || 100000;
        while (budget > 0 && !cancelled && !this.finished) {
          if (!subJob) {
            if (queueIdx >= queue.length) { advancePhase(); continue; }
            startSub(queue[queueIdx++], phase === 'final' ? cfg.finalTrials : cfg.screenTrials);
          }
          const before = subJob.done;
          subJob.step(Math.min(budget, subJob.total - subJob.done));
          const used = subJob.done - before;
          doneTrials += used; budget -= used;
          if (subJob.finished) finishSub();
          if (used === 0) break;
        }
        return { doneTrials, totalTrials, phase, plansTested, finished: this.finished };
      },
      result() {
        const ranked = [...finalResults].sort((a, b) => b.score - a.score);
        const withinRisk = ranked.filter(e => e.summary.cashNegativeProbability <= cfg.maxCashNegProb && (e.summary.monthlyCashNegativeRate || 0) <= cfg.maxMonthlyCashNegRate);
        const best = (withinRisk.length ? withinRisk : ranked)[0] || this.bestSoFar();
        let conservative = null, growth = null;
        if (ranked.length) {
          const byRisk = [...ranked].sort((a, b) => a.summary.cashNegativeProbability - b.summary.cashNegativeProbability || b.score - a.score);
          conservative = byRisk.find(e => e !== best && e.summary.netP50 >= 0.6 * (best ? best.summary.netP50 : 0)) || byRisk.find(e => e !== best) || best;
          const byUpside = [...ranked].sort((a, b) => b.summary.netP90 - a.summary.netP90);
          growth = byUpside.find(e => e !== best && e !== conservative) || byUpside.find(e => e !== best) || best;
        }
        const current = ranked.find(e => e.plan.label === 'خطتك الحالية') || null;
        return {
          partial: cancelled || phase !== 'final' || finalResults.length < cfg.finalists,
          cancelled, seed: cfg.seed, cfg,
          plansTested, trialsTested: doneTrials, totalTrialsPlanned: totalTrials,
          screenedCount: screened.length, finalists: ranked,
          pareto: paretoFront(ranked),
          sensitivity: morrisSensitivity(p, best ? { priceFactor: best.derived.priceFactor, marketingMult: best.derived.marketingMult, coverDays: best.derived.coverDays, serviceLevel: best.derived.serviceLevel, mixFocus: best.derived.mixFocus } : currentPlan(p), { seed: cfg.seed }),
          best, conservative, growth, current,
          objective: (() => { const mm = normalizeProjectModel(p, cfg.model); return 'تعظيم درجة بأوزانك: ربح ' + mm.objective.profit + '، مخاطرة/ذيل ' + mm.objective.risk + '، نمو ' + mm.objective.growth + '، سيولة ' + mm.objective.liquidity + ' (وسيط P50 وCVaR أسوأ 5% وسقف P90 وعقوبة نقد سالب)، مع تفضيل خطط احتمال نقدها السالب ≤ ' + cfg.maxCashNegProb + '% ومعدل أشهر نقد سالب ≤ ' + cfg.maxMonthlyCashNegRate + '% وقيد سيولة شهري لا سنوي فقط، وقيود نموذجك الصلبة: نقد لا يقل عن ' + mm.constraints.cashFloor + '، هامش ≥' + mm.constraints.minMarginPercent + '%، طلب ≤' + mm.constraints.capacityUtilMaxPercent + '% طاقة، خدمة ≥' + mm.constraints.minServiceLevel + '%، سقوف تسويق/مخزون من رأس المال.'; })(),
          assumptions: SHOCK_ASSUMPTIONS,
        };
      },
    };
  }
  function runSearch(project, opts) {
    const job = createSearchJob(project, opts);
    const o = opts || {};
    while (!job.finished) {
      job.step(o.batch || 200000);
      if (o.onProgress) o.onProgress(job.doneTrials, job.totalTrials, job.phase, job.plansTested);
      if (o.shouldCancel && o.shouldCancel()) { job.cancel(); break; }
    }
    return job.result();
  }


  // ===== خط أنابيب مترابط تكراري: اقتصاديات ← سعر ← طلب ← طاقة/مخزون ← مشتريات ← نقد ← تسويق =====
  function pipeline(project, planInput, modelInput) {
    const p = Core.normalizeProject(project);
    const model = normalizeProjectModel(p, modelInput);
    let plan = { ...(planInput || currentPlan(p)) };
    const trace = [], conflicts = [];
    let derived = derivePlan(p, plan, model), monthly = [], fundingGap = 0, converged = false;
    for (let iter = 1; iter <= 12; iter++) {
      derived = derivePlan(p, plan, model);
      // نقد متوقع شهرًا بشهر حتميًا (متوسطات) بنفس عوامل الموسم/الهجرية
      const ctx = simContext(p, plan, { model });
      let stock = p.currentStock, cash = p.capital, minCash = cash; monthly = [];
      for (let m = 0; m < 12; m++) {
        const factor = ctx.monthlyFactors[m] || 1;
        const demand = derived.expectedDemand * factor;
        const orderQty = Math.max(0, demand + derived.stockTarget - stock);
        const purchase = orderQty * (p.productCost + p.packaging);
        stock += orderQty;
        const sales = Math.min(demand, stock, p.capacity > 0 ? p.capacity : demand);
        stock -= sales;
        const keep = 1 - p.feePercent / 100 - p.returnRatePercent / 100;
        const unitVar = p.shipping + p.feeFixed + p.adPerSale;
        const net = sales * (derived.sellPrice * keep - (p.productCost + p.packaging + unitVar) + derived.mixDelta)
          - derived.marketingBudget - p.fixedMonthly - (orderQty > 0 ? p.orderCost : 0);
        cash += sales * derived.sellPrice * keep - purchase - sales * unitVar - derived.marketingBudget - p.fixedMonthly - (orderQty > 0 ? p.orderCost : 0);
        minCash = Math.min(minCash, cash);
        monthly.push({ month: m + 1, factor: r2(factor), demand: Math.round(demand), sales: Math.round(sales), purchaseQty: Math.round(orderQty), purchaseCost: r2(purchase), stockEnd: Math.round(stock), net: r2(net), cashEnd: r2(cash) });
      }
      fundingGap = Math.max(0, model.constraints.cashFloor - minCash);
      const hard = [...derived.violations];
      if (fundingGap > 0) hard.push('نقد متوقع تحت الحد الأدنى بفجوة ' + r2(fundingGap));
      const soft = [];
      if (p.capacity > 0 && derived.expectedDemand > p.capacity * model.constraints.softCapacityUtilPercent / 100) soft.push('استخدام طاقة فوق المستهدف الناعم ' + model.constraints.softCapacityUtilPercent + '%');
      if (p.capital > 0 && minCash < p.capital * model.constraints.softCashBufferPercent / 100) soft.push('احتياطي نقد تحت المستهدف الناعم ' + model.constraints.softCashBufferPercent + '% من رأس المال');
      trace.push({ iteration: iter, plan: { priceFactor: r4(plan.priceFactor), marketingMult: r4(plan.marketingMult), coverDays: Math.round(plan.coverDays), serviceLevel: r2(plan.serviceLevel), mixFocus: r4(plan.mixFocus) },
        sellPrice: derived.sellPrice, expectedDemand: derived.expectedDemand, stockTarget: derived.stockTarget,
        marketingBudget: derived.marketingBudget, minCash: r2(minCash), hard, soft });
      if (!hard.length) { converged = true; break; }
      // ترتيب حل التعارض المعلن: توقيت ← حجم ← سعر ← تسويق ← فجوة تمويل
      const before = JSON.stringify(plan);
      if (hard.some(h => /مخزون مستهدف/.test(h)) && plan.coverDays > model.variables.coverDays[0]) {
        plan.coverDays = Math.max(model.variables.coverDays[0], plan.coverDays * 0.8); // توقيت/تغطية
      } else if (hard.some(h => /طاقة/.test(h)) && plan.marketingMult > 0.1) {
        plan.marketingMult = Math.max(0, plan.marketingMult * 0.75); // حجم الطلب عبر التسويق
      } else if (hard.some(h => /هامش|تحت التعادل|غير موجب/.test(h)) && plan.priceFactor < model.variables.priceFactor[1]) {
        plan.priceFactor = Math.min(model.variables.priceFactor[1], plan.priceFactor * 1.05); // سعر
      } else if (fundingGap > 0 && plan.marketingMult > 0.05) {
        plan.marketingMult = Math.max(0, plan.marketingMult * 0.7); // تسويق
      } else if (fundingGap > 0 && plan.coverDays > model.variables.coverDays[0]) {
        plan.coverDays = Math.max(model.variables.coverDays[0], plan.coverDays * 0.75);
      }
      if (JSON.stringify(plan) === before) {
        conflicts.push({ hard, fundingGap: r2(fundingGap), resolution: 'لا حركة متبقية داخل حدود متغيراتك؛ الحل خارج النموذج: تمويل إضافي ' + r2(fundingGap) + ' أو تخفيف قيد صلب أو رفع حد متغير.' });
        break;
      }
      if (iter === 12) conflicts.push({ hard, fundingGap: r2(fundingGap), resolution: 'لم يستقر خلال 12 تكرارًا؛ راجع القيود المتعارضة أعلاه.' });
    }
    return { converged, iterations: trace.length, trace, conflicts, fundingGap: r2(fundingGap),
      adjustedPlan: plan, derived, monthly, model,
      order: 'ترتيب حل التعارض: 1 توقيت/تغطية مخزون، 2 حجم طلب، 3 سعر، 4 تسويق، 5 إعلان فجوة تمويل — لا كسر صامت لقيد صلب.' };
  }
  // ===== شرح قرار: لماذا، القيد الرابط وسعر ظله، ما يقلب القرار، مسار تدقيق =====
  function explainDecision(project, entry, modelInput, rival) {
    const p = Core.normalizeProject(project);
    const model = normalizeProjectModel(p, modelInput);
    const plan = entry && entry.plan ? entry.plan : (entry || currentPlan(p));
    const derived = entry && entry.derived ? entry.derived : derivePlan(p, plan, model);
    const summary = entry && entry.summary ? entry.summary : null;
    const baseNet = expectedMonthlyNet(p, plan);
    const binding = [];
    const near = (label, value, limit, unit) => { if (limit > 0 && value >= limit * 0.95) binding.push({ label, value: r2(value), limit: r2(limit), unit, slackPercent: r2((limit - value) / limit * 100) }); };
    near('طاقة شهرية', derived.expectedDemand, p.capacity * model.constraints.capacityUtilMaxPercent / 100, 'وحدة');
    near('سقف تسويق', derived.marketingBudget, p.capital * model.constraints.marketingCapPercentCapital / 100, p.currency);
    near('سقف مخزون', derived.stockTargetCost, p.capital * model.constraints.stockCapPercentCapital / 100, p.currency);
    if (derived.margin != null && derived.margin <= model.constraints.minMarginPercent + 2) binding.push({ label: 'هامش أدنى', value: derived.margin, limit: model.constraints.minMarginPercent, unit: '%', slackPercent: r2(derived.margin - model.constraints.minMarginPercent) });
    // أسعار ظل تقريبية بفروق منتهية: قيمة تخفيف القيد 1% على الصافي المتوقع
    const shadow = [];
    const relax = (label, mutate) => { const q = { ...p }; mutate(q); shadow.push({ label, valuePer1Percent: r2(expectedMonthlyNet(q, plan) - baseNet), note: 'تقريب فرق منتهٍ عند تخفيف 1%، لا سعر سوق.' }); };
    if (p.capacity > 0) relax('طاقة +1%', q => { q.capacity *= 1.01; });
    relax('رأس مال +1% (سيولة)', q => { q.capital *= 1.01; });
    relax('مهلة توريد −1%', q => { q.leadTimeDays *= 0.99; });
    // ما يقلب القرار: نسب تغير تصفّر ربح الوحدة أو تعادل المنافس
    const flip = [];
    if (derived.profitUnit != null && p.productCost > 0) flip.push({ input: 'تكلفة المنتج', changePercentToZeroProfit: r2(derived.profitUnit / p.productCost * 100) });
    if (derived.profitUnit != null && derived.sellPrice > 0) flip.push({ input: 'سعر البيع', changePercentToZeroProfit: r2(-derived.profitUnit / derived.sellPrice * 100) });
    if (rival && rival.summary && summary) flip.push({ input: 'وسيط صافي المنافس', rivalMedian: rival.summary.netP50, yourMedian: summary.netP50, gap: r2(summary.netP50 - rival.summary.netP50) });
    return {
      why: 'سعر ' + derived.sellPrice + ' ' + p.currency + ' بهامش ' + derived.margin + '%، تسويق ' + derived.marketingBudget + '/شهر، تغطية ' + derived.coverDays + ' يوم وخدمة ' + derived.serviceLevel + '%'
        + (summary ? '؛ وسيط صافي ' + summary.netP50 + ' واحتمال نقد سالب ' + summary.cashNegativeProbability + '% على ' + summary.trials + ' احتمالًا ببذرة ' + summary.seed : '؛ صافي متوقع حتمي ' + baseNet + '/شهر')
        + '. الدرجة بأوزانك: ربح ' + model.objective.profit + ' مخاطرة ' + model.objective.risk + ' نمو ' + model.objective.growth + ' سيولة ' + model.objective.liquidity + '.',
      binding, shadowPrices: shadow, flip, feasible: derived.feasible, violations: derived.violations,
      audit: [
        'مدخلات: سعر ' + p.sellPrice + '، تكلفة ' + p.productCost + '، طلب ' + p.monthlyDemand + '/شهر، طاقة ' + p.capacity + '، رأس مال ' + p.capital + ' (مصدر/ثقة لكل مدخل في نموذج المشروع).',
        'اشتقاق: طلب متوقع ' + derived.expectedDemand + '، مخزون مستهدف ' + derived.stockTarget + '، إعادة طلب ' + derived.reorderPoint + '، ربح وحدة ' + derived.profitUnit + '.',
        summary ? 'محاكاة: ' + summary.trials + ' احتمالًا، P10 ' + summary.netP10 + '، P50 ' + summary.netP50 + '، P90 ' + summary.netP90 + '، CVaR ' + summary.netCvar5 + '.' : 'بلا محاكاة مرفقة: أرقام حتمية متوقعة فقط.',
        'قيود صلبة: نقد ≥' + model.constraints.cashFloor + '، هامش ≥' + model.constraints.minMarginPercent + '%، طاقة ≤' + model.constraints.capacityUtilMaxPercent + '%، خدمة ≥' + model.constraints.minServiceLevel + '%.',
      ],
    };
  }
  // ===== قيمة المعلومات: أي مدخل لو عرفته بدقة (نصف التذبذب) يقلل المخاطرة أكثر — محاكاة مقترنة بنفس البذرة =====
  function valueOfInformation(project, planInput, modelInput, opts) {
    const p = Core.normalizeProject(project);
    const model = normalizeProjectModel(p, modelInput);
    const plan = planInput || currentPlan(p);
    const o = opts || {}; const trials = Math.max(2000, Math.round((o.trials || 20000) / 2) * 2);
    const seed = o.seed == null ? 42 : o.seed;
    const base = runSimulation(p, plan, { trials, seed, model });
    const candidates = [
      { id: 'demand', label: 'الطلب الشهري الحقيقي', scale: { demand: 0.5 } },
      { id: 'cost', label: 'تكلفة المنتج الفعلية', scale: { cost: 0.5 } },
      { id: 'fx', label: 'سعر الصرف/التعرض المستورد', scale: { fx: 0.5 } },
      { id: 'competitor', label: 'ضغط المنافسين', scale: { competitor: 0.5 } },
      { id: 'outage', label: 'اعتمادية المورد', scale: { outage: 0.5, delay: 0.5 } },
      { id: 'returns', label: 'نسبة المرتجعات الحقيقية', scale: { returns: 0.5 } },
      { id: 'ad', label: 'تكلفة الإعلان الحقيقية', scale: { ad: 0.5 } },
      { id: 'season', label: 'الموسمية الفعلية', scale: { season: 0.5 } },
    ].filter(c => Object.keys(c.scale).some(k => model.shocks[k] && model.shocks[k].enabled && model.shocks[k].sigma > 0));
    const ranked = candidates.map(c => {
      const r = runSimulation(p, plan, { trials, seed, model, shockScale: c.scale });
      const riskGain = r2((r.netCvar5 - base.netCvar5) + (base.lossProbability - r.lossProbability) * Math.max(100, Math.abs(base.netP50) * 0.01));
      return { id: c.id, label: c.label, cvarGain: r2(r.netCvar5 - base.netCvar5), lossProbDrop: r2(base.lossProbability - r.lossProbability),
        cashNegDrop: r2(base.cashNegativeProbability - r.cashNegativeProbability), medianChange: r2(r.netP50 - base.netP50), value: riskGain };
    }).sort((a, b) => b.value - a.value);
    return { trials, seed, base: { netP50: base.netP50, netCvar5: base.netCvar5, lossProbability: base.lossProbability, cashNegativeProbability: base.cashNegativeProbability },
      ranked, method: 'محاكاة مقترنة بنفس البذرة: خفض تذبذب كل مدخل للنصف على حدة؛ القيمة = تحسن ذيل أسوأ 5% + أثر احتمال الخسارة. ترتيب داخل افتراضاتك، لا وعد بأن المعرفة متاحة بهذا القدر.' };
  }
  // ===== مقارنة مفصلة + خطة تنفيذ من النموذج =====
  function comparePlansDetailed(search, modelInput) {
    if (!search) return null;
    const cur = search.current, best = search.best;
    const diff = e => (!e || !cur) ? null : {
      label: e.plan.label,
      priceDiff: r2(e.derived.sellPrice - cur.derived.sellPrice),
      marketingDiff: r2(e.derived.marketingBudget - cur.derived.marketingBudget),
      coverDaysDiff: e.derived.coverDays - cur.derived.coverDays,
      medianDiff: r2(e.summary.netP50 - cur.summary.netP50),
      lossProbDiff: r2(e.summary.lossProbability - cur.summary.lossProbability),
      cashNegDiff: r2(e.summary.cashNegativeProbability - cur.summary.cashNegativeProbability),
      scoreDiff: r2(e.score - cur.score),
    };
    const d = diff(best);
    const exec = !d ? [] : [
      { horizon: '7 أيام', actions: ['ثبّت قياس خط الأساس: سعر وتكلفة وطلب فعليين، وراجع مصدر/ثقة كل مدخل في نموذج المشروع.', d.priceDiff !== 0 ? 'ابدأ اختبار سعر تدريجيًا نحو ' + best.derived.sellPrice + ' (فرق ' + d.priceDiff + ') لا قفزة واحدة، وقِس المرونة.' : 'السعر الحالي قريب من الأفضل؛ ركّز على القياس لا تغيير السعر.'] },
      { horizon: '30 يومًا', actions: ['اضبط التسويق نحو ' + best.derived.marketingBudget + '/شهر (فرق ' + d.marketingDiff + ') وقارن CAC الفعلي أسبوعيًا.', 'اضبط تغطية المخزون نحو ' + best.derived.coverDays + ' يوم ومستوى خدمة ' + best.derived.serviceLevel + '% وراقب النفاد.'] },
      { horizon: '60 يومًا', actions: ['أعد تشغيل المحاكاة والبحث بأرقام فعلية محدثة؛ إن تغيرت المرونة أو التكلفة حدّث النموذج لا النتيجة يدويًا.', 'راجع القيد الرابط وسعر ظله: خفف القيد الأعلى قيمة أولًا.'] },
      { horizon: '90 يومًا', actions: ['قارن خطة/فعلي في التسجيل الأسبوعي بوسيط المحاكاة ' + best.summary.netP50 + '؛ انحراف مستمر يعني افتراضًا خاطئًا يجب تصحيحه.', 'قرر التوسع أو التثبيت بناء على احتمال النقد السالب ' + best.summary.cashNegativeProbability + '% وحدّك الصلب للنقد.'] },
    ];
    return { current: cur ? { label: cur.plan.label, median: cur.summary.netP50 } : null,
      best: diff(best), conservative: diff(search.conservative), growth: diff(search.growth), execution: exec };
  }

  const api = { SIM_LEVELS, levelById, createStreamingStats, planBounds, currentPlan, derivePlan, planToFields, simContext, createSimJob, runSimulation, lhsPlans, seedPlans, mutatePlans, createSearchJob, runSearch, planScore, morrisSensitivity, paretoFront, expectedMonthlyNet, SHOCK_ASSUMPTIONS, SHOCK_CATALOG, normalizeProjectModel, pipeline, explainDecision, valueOfInformation, comparePlansDetailed };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SimEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
