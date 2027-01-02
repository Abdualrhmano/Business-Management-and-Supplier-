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
    if (m.__normalized === true && m.shocks && m.objective && m.objective.normalized && m.advanced) return m;
    const varsIn = m.variables || {}, consIn = m.constraints || {}, objIn = m.objective || {}, shocksIn = m.shocks || {}, advIn = m.advanced || {};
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
      advanced: {
        sampler: ['random','halton','sobol'].includes(advIn.sampler) ? advIn.sampler : 'random',
        tail: { enabled: !!(advIn.tail && advIn.tail.enabled),
          strength: clamp(num(advIn.tail && advIn.tail.strength, 0.6), 0, 1.5),
          threshold: clamp(num(advIn.tail && advIn.tail.threshold, 1), 0.2, 3) },
        calibration: { enabled: !(advIn.calibration && advIn.calibration.enabled === false),
          priorStrengthWeeks: clamp(num(advIn.calibration && advIn.calibration.priorStrengthWeeks, 4), 0.5, 52) },
        realOptions: {
          waitMonths: clamp(Math.round(num(advIn.realOptions && advIn.realOptions.waitMonths, 3)), 0, 11),
          expandThreshold: num(advIn.realOptions && advIn.realOptions.expandThreshold, Math.max(0, p.capital * 0.05)),
          expandCost: Math.max(0, num(advIn.realOptions && advIn.realOptions.expandCost, Math.max(1000, p.capital * 0.2))),
          expandGainPercent: clamp(num(advIn.realOptions && advIn.realOptions.expandGainPercent, 30), 0, 300),
          stopThreshold: num(advIn.realOptions && advIn.realOptions.stopThreshold, 0),
          stopCost: Math.max(0, num(advIn.realOptions && advIn.realOptions.stopCost, 0)),
          discountRatePercent: clamp(num(advIn.realOptions && advIn.realOptions.discountRatePercent, 24), 0, 200),
        },
      },
      __normalized: true,
      note: 'كل صدمة وارتباط وقيود افتراضات قابلة للضبط والإيقاف؛ ليست قياسات سوق ولا أسماء أو أرقام خارجية مختلقة.',
    };
  }

  // ===== إحصاء متدفق: Welford + هيستوجرام ثابت العرض، بلا تخزين أي صفوف =====
  function createStreamingStats(lo, hi, bins) {
    const nb = bins || 1600, width = (hi - lo) / nb, invWidth = 1 / width;
    return {
      lo, hi, width, invWidth, bins: new Float64Array(nb), n: 0, sum: 0, sumsq: 0, min: Infinity, max: -Infinity, under: 0, over: 0,
      get mean() { return this.n ? this.sum / this.n : 0; },
      add(x) {
        this.n++; this.sum += x; this.sumsq += x * x;
        if (x < this.min) this.min = x; if (x > this.max) this.max = x;
        let i = Math.floor((x - this.lo) * invWidth);
        if (i < 0) { i = 0; this.under++; } else if (i >= nb) { i = nb - 1; this.over++; }
        this.bins[i]++;
      },
      sd() { if (this.n < 2) return 0; const mean = this.sum / this.n;
        const v = (this.sumsq - this.n * mean * mean) / (this.n - 1); return v > 0 ? Math.sqrt(v) : 0; },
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
    const o = opts || {};
    let p = Core.normalizeProject(project);
    let model = normalizeProjectModel(p, o.model);
    let calibration = null;
    if (Array.isArray(o.weeklyEntries) && model.advanced.calibration.enabled && o.calibration !== false) {
      calibration = calibrateFromWeekly(p, o.weeklyEntries, model);
      if (calibration.applied) { p = calibration.calibratedProject; model = calibration.calibratedModel; }
    }
    const d = derivePlan(p, plan, model);
    const corr = clamp(o.correlationStrength == null ? 1 : Number(o.correlationStrength), 0, 1.5);
    const shockScale = o.shockScale || {};
    const sig = id => { const sh = model.shocks[id]; const raw = shockScale[id]; return sh && sh.enabled ? sh.sigma * clamp(raw == null || raw === '' || !Number.isFinite(Number(raw)) ? 1 : Number(raw), 0, 2) : 0; };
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
      light: !!o.light,
      goalMonthlyNet: (o.goalMonthlyNet != null && o.goalMonthlyNet !== '' && Number.isFinite(Number(o.goalMonthlyNet)))
        ? clamp(Number(o.goalMonthlyNet), -1e9, 1e9) : null,
      sampler: ['random','halton','sobol'].includes(o.sampler) ? o.sampler : model.advanced.sampler,
      tail: o.tail ? { enabled: o.tail.enabled !== false, strength: clamp(Number(o.tail.strength == null ? model.advanced.tail.strength : o.tail.strength), 0, 1.5), threshold: clamp(Number(o.tail.threshold == null ? model.advanced.tail.threshold : o.tail.threshold), 0.2, 3) } : model.advanced.tail,
      calibration,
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
    ctx.comp = c;
    const p = ctx.p, d = ctx.d, S = ctx.sig;
    ctx.flat = {
      L: ctx.load, C: c, MF: ctx.monthlyFactors, sampler: ctx.sampler,
      tailOn: !!(ctx.tail && ctx.tail.enabled),
      tailStrength: ctx.tail && ctx.tail.enabled ? ctx.tail.strength : 0,
      tailThr: ctx.tail && ctx.tail.enabled ? ctx.tail.threshold : 0,
      expectedDemand: d.expectedDemand, sellPrice: d.sellPrice, reorderPoint: d.reorderPoint,
      stockTarget: d.stockTarget, marketingBudget: d.marketingBudget, mixDelta: d.mixDelta,
      productCost: p.productCost, packaging: p.packaging, shipping: p.shipping, feeFixed: p.feeFixed,
      adPerSale: p.adPerSale, fixedMonthly: p.fixedMonthly, orderCost: p.orderCost,
      returnBase: p.returnRatePercent, capacity: p.capacity > 0 ? p.capacity : Infinity,
      holdingRate: p.holdingRatePercent / 1200, fxExposure: ctx.model.constraints.fxExposurePercent / 100,
      cashFloor: ctx.model.constraints.cashFloor, feeRate: ctx.feeRate,
      currentStock: p.currentStock, capital: p.capital, competitorOn: S.competitor > 0,
      goalMonthlyNet: ctx.goalMonthlyNet,
      sDemand: S.demand / 100, sCost: S.cost / 100, sFx: S.fx / 100, sSeason: S.season / 100,
      sComp: S.competitor / 100, sOut: S.outage / 100, sShip: S.shipDelay / 100, sAd: S.ad / 100,
      sRet: S.returns, sDelay: S.delay / 100, sPrice: S.price / 100, sLiq: S.liquidity / 100,
    };
    return ctx;
  }
  const SHOCK_ASSUMPTIONS = 'صدمات إضافية قابلة للإيقاف والضبط في نموذج المشروع: سعر صرف على الجزء المستورد، موسم، منافس، عطل مورد، تأخر شحن. موسمية هجرية (عند تفعيلها) بعوامل شهرية لرمضان/العيدين بنسب مدخلاتك تدخل طلب كل شهر في المحاكاة وبحث أفضل خطة. صدمات مترابطة بعامل سوق مشترك: طلب مستمر ±15% وشهري ±20%، سعر محقق ±3%، تكلفة ±6%، مرتجعات ±3 نقاط، تكلفة إعلان ±15%، تأخير مورد يخفض المستلم حتى 45% عند صدمة شديدة، وتحصيل نقدي مؤجل جزئيًا. ارتباطات معلنة: طلب/تكلفة +0.35، طلب/إعلان +0.32، طلب/مرتجعات −0.21، طلب/تأخير +0.28 (عند قوة ارتباط 1). طلب يستجيب للسعر بمرونة وللتسويق بعائد متناقص (55% عضوي عند صفر إعلان). أزواج antithetic (كل صدمة ونفيها) لتقليل التباين، وأرقام عشوائية مشتركة بين الخطط للمقارنة العادلة.';

  const CAUSE_DEFS = [
    ['demandDrop','هبوط الطلب'],['costUp','ارتفاع التكلفة'],['fxUp','سعر الصرف'],['competitor','ضغط المنافس'],
    ['supply','تعطل/تأخر التوريد'],['returnsUp','ارتفاع المرتجعات'],['adUp','غلاء الإعلان'],['priceDrop','انخفاض السعر المحقق'],
    ['liquidity','تأخر التحصيل'],['stockout','نفاد مخزون/طاقة'],['seasonDrop','موسم ضعيف'],
  ];
  function createAggregator(ctx) {
    const scale = ctx.scale, cap = ctx.p.capital;
    return {
      n: 0, losses: 0, cashNeg: 0, cashNegMonths: 0, stockoutMonths: 0, months: 0, lostSales: 0, sales: 0, demand: 0,
      // مجاميع شهرية في مصفوفات مكتوبة: لا كائنات داخل حلقة المحاكاة
      mNet: new Float64Array(12), mCash: new Float64Array(12), mSales: new Float64Array(12),
      mDemand: new Float64Array(12), mStockouts: new Float64Array(12), mCashNeg: new Float64Array(12), mN: new Float64Array(12),
      net: createStreamingStats(-8 * scale, 8 * scale, 1600),
      cash: createStreamingStats(cap - 14 * scale, cap + 14 * scale, 1600),
      minCash: createStreamingStats(cap - 14 * scale, cap + 14 * scale, 1600),
      half1: createStreamingStats(-8 * scale, 8 * scale, 800),
      half2: createStreamingStats(-8 * scale, 8 * scale, 800),
      halfThreshold: Infinity,
      light: !!ctx.light, trackMonthly: !ctx.light, trackCauses: !ctx.light,
      losingCount: 0, causeCounts: new Float64Array(CAUSE_DEFS.length), causeScoreSums: new Float64Array(CAUSE_DEFS.length),
      // v49: هدف المستخدم والنجاح المشترك واسترداد رأس المال وتتابع النقد تحت الحد وأسوأ شهر
      goalHits: 0, goalJointHits: 0, profitCashSafeHits: 0,
      recoveryCounts: new Float64Array(14), // 1..12 شهر الاسترداد، 13 = لم يسترد خلال 12 شهرًا
      streakCounts: new Float64Array(13), // أطول تتابع أشهر نقد تحت الحد 0..12
      worstMonth: createStreamingStats(-8 * scale, 8 * scale, 800),
    };
  }
  // تقييم سيناريو واحد (12 شهرًا) بإشارة صدمة sign=+1 أو −1 (antithetic)
  // ثوابت مسطحة محلية ومصفوفات مكتوبة لتقليل التخصيص وبحث الخصائص داخل الحلقة
  function evalScenario(ctx, z, sign, agg) {
    const F = ctx.flat, L = F.L, C = F.C, MF = F.MF;
    const tailOn = F.tailOn, tailStrength = F.tailStrength, tailThr = F.tailThr;
    const expectedDemand = F.expectedDemand, sellPrice = F.sellPrice, reorderPoint = F.reorderPoint,
      stockTarget = F.stockTarget, marketingBudget = F.marketingBudget, mixDelta = F.mixDelta;
    const productCost = F.productCost, packaging = F.packaging, shipping = F.shipping, feeFixed = F.feeFixed,
      adPerSale = F.adPerSale, fixedMonthly = F.fixedMonthly, orderCost = F.orderCost,
      returnBase = F.returnBase, capacity = F.capacity,
      holdingRate = F.holdingRate, fxExposure = F.fxExposure,
      cashFloor = F.cashFloor, feeRate = F.feeRate;
    const sDemand = F.sDemand, sCost = F.sCost, sFx = F.sFx, sSeason = F.sSeason,
      sComp = F.sComp, sOut = F.sOut, sShip = F.sShip, sAd = F.sAd,
      sRet = F.sRet, sDelay = F.sDelay, sPrice = F.sPrice, sLiq = F.sLiq;
    const persistentRaw = 1 + 0.15 * sign * z[0];
    const persistent = persistentRaw < 0.3 ? 0.3 : persistentRaw > 2 ? 2 : persistentRaw;
    let stock = F.currentStock, cash = F.capital, minCash = cash, receivable = 0, netSum = 0;
    let cDemand = 0, cCost = 0, cFx = 0, cComp = 0, cSupply = 0, cRet = 0, cAd = 0, cPrice = 0, cLiq = 0, cStock = 0, cSeason = 0;
    const trackMonthly = agg.trackMonthly, trackCauses = agg.trackCauses;
    const mNet = agg.mNet, mCash = agg.mCash, mSales = agg.mSales, mDemand = agg.mDemand,
      mStockouts = agg.mStockouts, mCashNeg = agg.mCashNeg, mN = agg.mN;
    let salesTot = 0, demandTot = 0, lostTot = 0, stockoutMonths = 0, cashNegMonths = 0;
    let recoveryMonth = 0, negStreak = 0, maxNegStreak = 0, worstMonthNet = Infinity;
    for (let m = 0; m < 12; m++) {
      const base = 1 + m * 13;
      const zM = sign * z[base];
      let zD = L.demand * zM + C.demand * sign * z[base + 1];
      let zC = L.cost * zM + C.cost * sign * z[base + 2];
      const zA = L.ad * zM + C.ad * sign * z[base + 3];
      const zR = L.returns * zM + C.returns * sign * z[base + 4];
      const zDelay = L.delay * zM + C.delay * sign * z[base + 5];
      const zP = L.price * zM + C.price * sign * z[base + 6];
      const zLiq = L.liquidity * zM + C.liquidity * sign * z[base + 7];
      let zFx = L.fx * zM + C.fx * sign * z[base + 8];
      const zSeason = L.season * zM + C.season * sign * z[base + 9];
      const zComp = L.competitor * zM + C.competitor * sign * z[base + 10];
      const zOut = L.outage * zM + C.outage * sign * z[base + 11];
      const zShip = L.shipDelay * zM + C.shipDelay * sign * z[base + 12];
      // اعتماد ذيلي مبسط معلن: عند شهر سوق شديد السلبية تتزامن الأسوأ معًا
      // (طلب أهبط + تكلفة أعلى + صرف أعلى) بدل أن تعوّض بعضها — نظام ذيل، ليس t-copula كاملة
      if (tailOn && zM < -tailThr) {
        const excess = (-zM - tailThr) * tailStrength;
        zD -= excess; zC += excess; zFx += excess;
      }
      if (trackCauses) {
        if (zD < 0) cDemand -= zD; if (zC > 0) cCost += zC; if (zFx > 0) cFx += zFx;
        if (zComp > 0) cComp += zComp; if (zDelay > 0.5) cSupply += zDelay - 0.5; if (zOut > 1) cSupply += zOut - 1;
        if (zR > 0) cRet += zR; if (zA > 0) cAd += zA; if (zP < 0) cPrice -= zP; if (zLiq < 0) cLiq -= zLiq;
        if (zSeason < 0) cSeason -= zSeason;
      }
      const monthFactor = MF[m] || 1;
      let f = 1 + sDemand * zD; f = f < 0.15 ? 0.15 : f > 2.4 ? 2.4 : f;
      let demand = expectedDemand * monthFactor * persistent * f;
      f = 1 + sSeason * zSeason; demand *= f < 0.4 ? 0.4 : f > 1.8 ? 1.8 : f;
      f = 1 - sComp * (zComp > 0 ? zComp : 0); demand *= f < 0.4 ? 0.4 : f > 1.1 ? 1.1 : f;
      f = 1 - 0.03 * (zShip > 0 ? zShip : 0); demand *= f < 0.8 ? 0.8 : f > 1 ? 1 : f;
      if (demand < 0) demand = 0;
      let costMult = (1 + sCost * zC) * (1 + sFx * fxExposure * zFx);
      costMult = costMult < 0.7 ? 0.7 : costMult > 1.6 ? 1.6 : costMult;
      let adMult = 1 + sAd * zA; adMult = adMult < 0.5 ? 0.5 : adMult > 2 ? 2 : adMult;
      let returnRate = returnBase + sRet * zR; returnRate = returnRate < 0 ? 0 : returnRate > 60 ? 60 : returnRate;
      let priceF = 1 + sPrice * zP - (F.competitorOn && zComp > 0 ? 0.02 * zComp : 0);
      priceF = priceF < 0.8 ? 0.8 : priceF > 1.15 ? 1.15 : priceF;
      const priceReal = sellPrice * priceF;
      let purchaseCost = 0, orderFee = 0;
      if (stock <= reorderPoint + expectedDemand || m === 0) {
        const orderQty = expectedDemand * monthFactor + stockTarget - stock;
        if (orderQty > 0) {
          let receivedFrac = (1 - sDelay * (zDelay > 0.5 ? zDelay - 0.5 : 0)) * (1 - sOut * (zOut > 1 ? zOut - 1 : 0));
          receivedFrac = receivedFrac < 0.3 ? 0.3 : receivedFrac > 1 ? 1 : receivedFrac;
          const received = orderQty * receivedFrac;
          purchaseCost = received * (productCost * costMult + packaging);
          orderFee = orderCost;
          stock += received;
        }
      }
      let sales = demand < stock ? demand : stock;
      if (sales > capacity) sales = capacity;
      const stockout = sales < demand - 0.5;
      if (stockout) { stockoutMonths++; if (trackCauses && demand > 0) cStock += (demand - sales) / demand * 2; }
      lostTot += demand - sales; salesTot += sales; demandTot += demand;
      stock -= sales;
      const keep = 1 - feeRate - returnRate / 100;
      let shipF = 1 + sShip * (zShip > 0 ? zShip : 0); shipF = shipF < 0.8 ? 0.8 : shipF > 2 ? 2 : shipF;
      const unitVar = shipping * shipF + feeFixed + adPerSale * adMult;
      const marketingSpend = marketingBudget * adMult;
      const holding = stock * productCost * holdingRate;
      const accrualNet = sales * (priceReal * keep - (productCost * costMult + packaging + unitVar) + mixDelta)
        - marketingSpend - fixedMonthly - holding - orderFee;
      netSum += accrualNet;
      let collectRate = 0.92 + sLiq * zLiq; collectRate = collectRate < 0.6 ? 0.6 : collectRate > 1 ? 1 : collectRate;
      const grossIn = sales * priceReal * keep;
      const cashIn = grossIn * collectRate + receivable;
      receivable = grossIn * (1 - collectRate);
      cash += cashIn - purchaseCost - orderFee - marketingSpend - fixedMonthly - sales * unitVar - holding;
      if (cash < minCash) minCash = cash;
      if (cash < 0) cashNegMonths++;
      if (accrualNet < worstMonthNet) worstMonthNet = accrualNet;
      if (!recoveryMonth && F.capital > 0 && cash >= F.capital) recoveryMonth = m + 1;
      if (cash < cashFloor) { negStreak++; if (negStreak > maxNegStreak) maxNegStreak = negStreak; } else negStreak = 0;
      if (trackMonthly) {
        mNet[m] += accrualNet; mCash[m] += cash; mSales[m] += sales; mDemand[m] += demand; mN[m]++;
        if (stockout) mStockouts[m]++;
        if (cash < cashFloor) mCashNeg[m]++;
      }
    }
    const avgNet = netSum / 12;
    agg.months += 12; agg.lostSales += lostTot; agg.sales += salesTot; agg.demand += demandTot;
    agg.stockoutMonths += stockoutMonths; agg.cashNegMonths += cashNegMonths;
    if (!agg.light) {
      if (F.sampler === 'halton' ? agg.n < agg.halfThreshold : ((agg.n >> 1) & 1) === 0) agg.half1.add(avgNet); else agg.half2.add(avgNet);
    }
    agg.n++; agg.net.add(avgNet); agg.cash.add(cash); agg.minCash.add(minCash);
    agg.worstMonth.add(worstMonthNet === Infinity ? avgNet : worstMonthNet);
    agg.recoveryCounts[recoveryMonth || 13]++;
    agg.streakCounts[maxNegStreak]++;
    if (avgNet >= 0 && minCash >= cashFloor) agg.profitCashSafeHits++;
    if (F.goalMonthlyNet != null && avgNet >= F.goalMonthlyNet) {
      agg.goalHits++;
      if (minCash >= cashFloor) agg.goalJointHits++;
    }
    if (avgNet < 0) agg.losses++;
    if (minCash < cashFloor) agg.cashNeg++;
    if (trackCauses && (avgNet < 0 || minCash < cashFloor)) {
      agg.losingCount++;
      const scores = [cDemand, cCost, cFx, cComp, cSupply, cRet, cAd, cPrice, cLiq, cStock, cSeason];
      let bestI = 0;
      for (let i = 0; i < scores.length; i++) { agg.causeScoreSums[i] += scores[i] / 12; if (scores[i] > scores[bestI]) bestI = i; }
      agg.causeCounts[bestI]++;
    }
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
      // v49: احتمالات قرار لا مئويات فقط — كلها نسب مئوية 0-100 من نفس السيناريوهات
      goal: ctx.goalMonthlyNet == null ? null : (() => {
        const gp = n ? agg.goalHits / n : 0, gj = n ? agg.goalJointHits / n : 0;
        return { targetMonthlyNet: r2(ctx.goalMonthlyNet),
          probabilityPercent: r2(gp * 100), ci95: ci(gp),
          jointWithCashSafePercent: r2(gj * 100), jointCi95: ci(gj),
          note: 'احتمال أن يبلغ متوسط صافيك الشهري هدفك أو يتجاوزه خلال سنة المحاكاة؛ والمشترك يضيف بقاء أدنى نقد عند حدّك أو فوقه في السيناريو نفسه.' };
      })(),
      jointProfitCashSafePercent: n ? r2(agg.profitCashSafeHits / n * 100) : null,
      capitalRecovery: ctx.p.capital > 0 ? (() => {
        const cum = m => { let a = 0; for (let i = 1; i <= m; i++) a += agg.recoveryCounts[i]; return n ? r2(a / n * 100) : null; };
        let medianMonth = null, acc = 0;
        for (let i = 1; i <= 12; i++) { acc += agg.recoveryCounts[i]; if (n && acc / n >= 0.5) { medianMonth = i; break; } }
        return { byMonth3Percent: cum(3), byMonth6Percent: cum(6), byMonth12Percent: cum(12),
          notRecoveredPercent: n ? r2(agg.recoveryCounts[13] / n * 100) : null, medianMonth,
          distributionPercent: Array.from({ length: 13 }, (_, i) => n ? r2(agg.recoveryCounts[i + 1] / n * 100) : null),
          note: 'الاسترداد = أول نهاية شهر يعود فيها النقد إلى رأس مالك الابتدائي أو فوقه بعد مشتريات البداية؛ «لم يسترد» يعني لم يحدث خلال 12 شهرًا، لا أنه لن يحدث أبدًا.' };
      })() : null,
      negativeCashStreak: (() => {
        const atLeast = k => { let a = 0; for (let i = k; i <= 12; i++) a += agg.streakCounts[i]; return n ? r2(a / n * 100) : null; };
        let meanMax = 0, acc = 0, p90 = null;
        for (let i = 0; i <= 12; i++) { meanMax += i * agg.streakCounts[i]; acc += agg.streakCounts[i]; if (p90 == null && n && acc / n >= 0.9) p90 = i; }
        return { probAtLeast2Percent: atLeast(2), probAtLeast3Percent: atLeast(3),
          meanMaxStreakMonths: n ? r2(meanMax / n) : null, p90MaxStreakMonths: p90,
          note: 'أطول تتابع أشهر متصلة ينتهي نقدها تحت حدّك الصلب داخل السنة الواحدة — التتابع أخطر من شهر منفرد لأن الالتزامات تتراكم.' };
      })(),
      worstMonthNet: { p5: agg.worstMonth.percentile(0.05), p50: agg.worstMonth.percentile(0.5),
        note: 'أسوأ شهر منفرد داخل السنة (صافي استحقاقي)، لا متوسط السنة — يريك حدة أسوأ شهر قد تواجهه.' },
      monthlyFactors: ctx.monthlyFactors.map(x => r2(x)), hijriApplied: ctx.hijriApplied, hijriEvents: ctx.hijriEvents,
      stockoutMonthRate: agg.months ? r2(agg.stockoutMonths / agg.months * 100) : null,
      fillRate: agg.demand > 0 ? r2(agg.sales / agg.demand * 100) : null,
      expectedSalesMonthly: n ? Math.round(agg.sales / n / 12) : null,
      monthly: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, factor: r2(ctx.monthlyFactors[i] || 1),
        avgNet: agg.mN[i] ? r2(agg.mNet[i] / agg.mN[i]) : null, avgCash: agg.mN[i] ? r2(agg.mCash[i] / agg.mN[i]) : null,
        avgSales: agg.mN[i] ? Math.round(agg.mSales[i] / agg.mN[i]) : null, avgDemand: agg.mN[i] ? Math.round(agg.mDemand[i] / agg.mN[i]) : null,
        stockoutRate: agg.mN[i] ? r2(agg.mStockouts[i] / agg.mN[i] * 100) : null,
        belowCashFloorRate: agg.mN[i] ? r2(agg.mCashNeg[i] / agg.mN[i] * 100) : null })),
      sampler: ctx.sampler,
      tail: ctx.tail,
      calibration: ctx.calibration ? { applied: ctx.calibration.applied, observations: ctx.calibration.observations,
        demand: ctx.calibration.demand, cost: ctx.calibration.cost, returns: ctx.calibration.returns, note: ctx.calibration.note } : null,
      convergence: (() => {
        const h1 = agg.half1.percentile(0.5), h2 = agg.half2.percentile(0.5);
        const seMean = n ? sd / Math.sqrt(n) : null;
        const medianDiff = (h1 == null || h2 == null) ? null : r2(Math.abs(h1 - h2));
        // عتبة استقرار معلنة: فرق وسيطي النصفين لا يتجاوز تقريبًا خطأ وسيط عينة نصفية ×1.96
        const threshold = n > 4 ? r2(1.96 * 1.253 * sd / Math.sqrt(Math.max(1, n / 2))) : null;
        const converged = !!(n >= 10000 && medianDiff != null && threshold != null && medianDiff <= threshold);
        return { sampler: ctx.sampler, trials: n, seMean: seMean == null ? null : r2(seMean),
          meanCi95: seMean == null ? null : [r2(agg.net.mean - 1.96 * seMean), r2(agg.net.mean + 1.96 * seMean)],
          medianFirstHalf: h1, medianSecondHalf: h2, halves: ctx.sampler === 'halton' ? 'متتاليان' : 'متداخلان بأزواج antithetic متناوبة', medianHalfDiff: medianDiff, stabilityThreshold: threshold,
          converged,
          verdict: converged ? 'متقارب: وسيطا النصفين مستقرتان داخل العتبة المعلنة.'
            : 'غير مؤكد التقارب بعد: زد الاحتمالات أو بدّل البذرة وقارن — لا تعامل الرقم كدقيق.',
          note: ctx.sampler === 'random'
            ? 'خطأ معياري وفاصل ثقة تقليديان؛ أزواج antithetic تجعلهما تقريبيين محافظين غالبًا.'
            : 'عيّنات شبه عشوائية: الخطأ المعياري التقليدي لا يقيس خطأ QMC الحقيقي؛ الحكم لاستقرار النصفين ومقارنة بذرة/إزاحة أخرى.' };
      })(),
      losingPatterns: {
        definition: 'سيناريو خاسر = متوسط صافي شهري سالب أو أدنى نقد تحت حدّك الصلب؛ السبب الغالب = أعلى درجة شدة معاكسة متوسطة في السنة.',
        losingCount: agg.losingCount,
        losingSharePercent: n ? r2(agg.losingCount / n * 100) : null,
        patterns: CAUSE_DEFS.map((c, i) => ({ id: c[0], label: c[1], count: agg.causeCounts[i],
          shareOfLosingPercent: agg.losingCount ? r2(agg.causeCounts[i] / agg.losingCount * 100) : 0,
          avgAdverseScore: agg.losingCount ? r2(agg.causeScoreSums[i] / agg.losingCount) : 0 }))
          .filter(x => x.count > 0).sort((a, b) => b.count - a.count),
      },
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

  // ===== قطاع v52: خريطة قرار ثنائية (سعر × طلب) وسيناريوهات ضغط مسماة =====
  // مستوحاة من أنماط عامة في منصات التخطيط (جدول ثنائي المتغير وسيناريوهات
  // مسماة) بلا نسخ: الحساب كله expectedMonthlyNet الحتمي على مدخلات المستخدم.
  function decisionGrid(project, planInput, opts) {
    const o = opts || {};
    const base = Core.normalizeProject(project);
    const plan = planInput || currentPlan(base);
    const steps = Array.isArray(o.steps) && o.steps.length ? o.steps : [-20, -10, 0, 10, 20];
    const baseNet = expectedMonthlyNet(base, plan);
    const rows = steps.map(demandPct => ({
      demandPct,
      cells: steps.map(pricePct => {
        const q = { ...base, monthlyDemand: Math.max(0, base.monthlyDemand * (1 + demandPct / 100)) };
        const pl = { ...plan, priceFactor: (plan.priceFactor || 1) * (1 + pricePct / 100) };
        const net = expectedMonthlyNet(q, pl);
        return { pricePct, demandPct, net, delta: r2(net - baseNet), profitable: net >= 0 };
      })
    }));
    const flat = rows.flatMap(r => r.cells);
    const best = flat.reduce((a, c) => (c.net > a.net ? c : a), flat[0]);
    const worst = flat.reduce((a, c) => (c.net < a.net ? c : a), flat[0]);
    const profitableShare = r2(flat.filter(c => c.profitable).length / flat.length * 100);
    const at = (dp, pp) => { const r = rows.find(x => x.demandPct === dp); const c = r && r.cells.find(x => x.pricePct === pp); return c ? c.net : null; };
    // أثر التفاعل: رفع السعر والطلب معًا مقابل مجموع أثريهما منفردين
    const interaction = (at(10, 10) != null && at(0, 10) != null && at(10, 0) != null)
      ? r2(at(10, 10) - at(0, 10) - at(10, 0) + baseNet) : null;
    return { steps, rows, baseNet, best, worst, profitableShare, interaction,
      note: 'صافي شهري متوقع حتمي عند كل تركيبة سعر/طلب، بقية المدخلات ثابتة ومرونة السعر كما أدخلتها؛ خريطة قرار داخل افتراضاتك لا توقع سوق.' };
  }
  function stressScenarios(project, planInput) {
    const base = Core.normalizeProject(project);
    const plan = planInput || currentPlan(base);
    const defs = [
      { id: 'bear', label: 'صعب', detail: 'طلب −30%، تكلفة +15%، مرتجعات +5 نقاط، تسويق +10%',
        apply: q => { q.monthlyDemand *= 0.7; q.productCost *= 1.15; q.returnRatePercent = clamp(q.returnRatePercent + 5, 0, 90); q.marketingBudget *= 1.1; } },
      { id: 'base', label: 'الأساس', detail: 'مدخلاتك كما هي', apply: () => {} },
      { id: 'bull', label: 'جيد', detail: 'طلب +20%، تكلفة −5%، سعر +5%',
        apply: (q, pl) => { q.monthlyDemand *= 1.2; q.productCost *= 0.95; pl.priceFactor = (pl.priceFactor || 1) * 1.05; } },
    ];
    const baseNet = expectedMonthlyNet(base, plan);
    const scenarios = defs.map(d => {
      const q = { ...base }; const pl = { ...plan }; d.apply(q, pl);
      const net = expectedMonthlyNet(q, pl);
      return { id: d.id, label: d.label, detail: d.detail, net, delta: r2(net - baseNet) };
    });
    return { baseNet, scenarios,
      note: 'سيناريوهات ضغط حتمية مركبة على الصافي المتوقع، لا احتمالات لها بذاتها؛ الاحتمالات من المحاكاة.' };
  }


  // ===== قطاع v53: شلال مساهمات — تفكيك الصافي الشهري المتوقع من الإيراد إلى الصافي =====
  // حساب حتمي على نفس مدخلات expectedMonthlyNet: مبيعات × ربح وحدة − تسويق − ثابت − احتفاظ.
  // كل خطوة مبلغ موقّع، ومجموع الخطوات = الصافي حرفيًا (تسوية تقريب ربح الوحدة معلنة إن لزمت).
  function contributionWaterfall(project, planInput) {
    const p = Core.normalizeProject(project);
    const plan = planInput || currentPlan(p);
    const d = derivePlan(p, plan);
    if (d.profitUnit == null) {
      return { valid: false, steps: [], net: null, revenue: 0, salesUnits: 0,
        note: 'لا شلال بعد: ربح الوحدة غير قابل للحساب على مدخلاتك (سعر/تكلفة/رسوم+مرتجعات) — راجع نموذج المشروع.' };
    }
    const hijriApplied = p.hijriEnabled || /هجرية|رمضانية/.test(p.seasonality || '');
    const avgFactor = hijriApplied ? Core.hijriSeasonality(p).rows.reduce((a, r) => a + r.factor, 0) / 12 : 1;
    const demand = d.expectedDemand * avgFactor;
    const sales = Math.min(demand, p.capacity > 0 ? p.capacity : demand);
    const feeRate = Math.min(p.feePercent, 99) / 100;
    const returnRate = Math.min(p.returnRatePercent, 99) / 100;
    const holding = d.stockTarget * p.productCost * p.holdingRatePercent / 100 / 12;
    const raw = [
      { id: 'revenue', label: 'إيراد المبيعات', amount: sales * d.sellPrice },
      { id: 'returns', label: 'مرتجعات متوقعة', amount: -sales * d.sellPrice * returnRate },
      { id: 'fees', label: 'رسوم بيع (نسبة + ثابتة)', amount: -sales * (d.sellPrice * feeRate + p.feeFixed) },
      { id: 'product', label: 'تكلفة المنتج', amount: -sales * p.productCost },
      { id: 'packShip', label: 'تغليف وشحن', amount: -sales * (p.packaging + p.shipping) },
      { id: 'ad', label: 'إعلان لكل بيعة', amount: -sales * p.adPerSale },
    ];
    if (d.mixDelta) raw.push({ id: 'mix', label: 'أثر مزيج المنتجات', amount: sales * d.mixDelta });
    raw.push(
      { id: 'marketing', label: 'ميزانية التسويق', amount: -d.marketingBudget },
      { id: 'fixed', label: 'مصاريف ثابتة شهرية', amount: -p.fixedMonthly },
      { id: 'holding', label: 'تكلفة احتفاظ بالمخزون', amount: -holding },
    );
    const net = expectedMonthlyNet(p, plan);
    const steps = raw.map(s => ({ id: s.id, label: s.label, amount: r2(s.amount) }));
    const residual = r2(net - steps.reduce((a, s) => a + s.amount, 0));
    if (Math.abs(residual) >= 0.01)
      steps.push({ id: 'rounding', label: 'تسوية تقريب ربح الوحدة', amount: residual });
    const revenue = steps[0].amount;
    let cumulative = 0;
    steps.forEach(s => {
      s.before = r2(cumulative);
      cumulative = r2(cumulative + s.amount);
      s.cumulative = cumulative;
      s.shareOfRevenuePercent = revenue > 0 ? r2(s.amount / revenue * 100) : null;
    });
    const drains = steps.filter(s => s.amount < 0);
    const biggestDrain = drains.length ? drains.reduce((a, s) => (s.amount < a.amount ? s : a), drains[0]) : null;
    return { valid: true, steps, net, revenue, salesUnits: r2(sales), sellPrice: d.sellPrice,
      profitUnit: d.profitUnit, biggestDrain,
      netShareOfRevenuePercent: revenue > 0 ? r2(net / revenue * 100) : null,
      note: 'شلال حتمي على الصافي الشهري المتوقع عند مدخلاتك وخطتك الحالية: إيراد ثم كل استنزاف حتى الصافي، ومجموع الخطوات يطابق الصافي. افتراضات الطلب والسعة والموسمية كما في المحاكاة؛ لا توقع سوق.' };
  }


  // ===== قطاع v54: خطة مقابل فعلي أسبوعي + نقطة ضيق نقد متوقعة =====
  // الفعلي من سجل المستخدم الأسبوعي فقط (لا أرقام مختلقة عند غيابه)، والخطة من
  // الطلب المتوقع للخطة الحالية ÷ 4.33. نقطة الضيق توقع نقدي حتمي 12 شهرًا
  // بموسمية المشروع وشراء مخزون عند الحاجة، يبدأ من نقد آخر أسبوع مسجل إن وجد
  // وإلا من رأس المال — والمصدر معلن في الناتج.
  function planVsActual(project, planInput, weeklyEntries, opts) {
    const o = opts || {};
    const p = Core.normalizeProject(project);
    const plan = planInput || currentPlan(p);
    const d = derivePlan(p, plan);
    const WEEKS_PER_MONTH = 4.33;
    const monthlyUnits = Math.min(d.expectedDemand, p.capacity > 0 ? p.capacity : d.expectedDemand);
    const planWeeklyOrders = monthlyUnits > 0 ? r2(monthlyUnits / WEEKS_PER_MONTH) : null;
    const planWeeklySales = planWeeklyOrders != null && d.sellPrice > 0 ? r2(planWeeklyOrders * d.sellPrice) : null;
    const finite = v => Number.isFinite(Number(v)) ? Number(v) : 0;
    // v87: أسبوع مكرر في السجل يُحسب مرة بأحدث أرقامه لا مرتين.
    const byWeek = new Map();
    (Array.isArray(weeklyEntries) ? weeklyEntries : [])
      .filter(e => e && (finite(e.orders) > 0 || finite(e.sales) > 0))
      .forEach((e, i) => byWeek.set(String(e.week || ('أسبوع ' + (i + 1))).trim(),
        { week: String(e.week || ('أسبوع ' + (i + 1))).slice(0, 60),
          orders: Math.max(0, finite(e.orders)), sales: Math.max(0, finite(e.sales)),
          cash: finite(e.cash), spend: Math.max(0, finite(e.spend)) }));
    const list = [...byWeek.values()];
    let cumActual = 0, cumPlan = 0;
    const rows = list.map(e => {
      cumActual = r2(cumActual + e.sales);
      cumPlan = r2(cumPlan + (planWeeklySales || 0));
      return { ...e, sales: r2(e.sales), orders: r2(e.orders), cash: r2(e.cash), spend: r2(e.spend),
        ordersAttainmentPercent: planWeeklyOrders ? r2(e.orders / planWeeklyOrders * 100) : null,
        salesAttainmentPercent: planWeeklySales ? r2(e.sales / planWeeklySales * 100) : null,
        salesDeviation: planWeeklySales != null ? r2(e.sales - planWeeklySales) : null,
        cumulativeActualSales: cumActual,
        cumulativePlanSales: planWeeklySales != null ? cumPlan : null,
        cumulativeDeviation: planWeeklySales != null ? r2(cumActual - cumPlan) : null };
    });
    const weeks = rows.length;
    const totals = { sales: r2(rows.reduce((a, e) => a + e.sales, 0)),
      orders: r2(rows.reduce((a, e) => a + e.orders, 0)),
      spend: r2(rows.reduce((a, e) => a + e.spend, 0)) };
    const attainment = (actual, weeklyPlan) => weeklyPlan && weeks ? r2(actual / (weeklyPlan * weeks) * 100) : null;
    let salesSlope = null;
    if (weeks >= 3) {
      const xm = (weeks - 1) / 2, ym = totals.sales / weeks;
      let numS = 0, den = 0;
      rows.forEach((e, i) => { numS += (i - xm) * (e.sales - ym); den += (i - xm) ** 2; });
      salesSlope = den ? r2(numS / den) : null;
    }
    const summary = weeks ? {
      weeks, totals,
      avgWeeklySales: r2(totals.sales / weeks), avgWeeklyOrders: r2(totals.orders / weeks),
      salesAttainmentPercent: attainment(totals.sales, planWeeklySales),
      ordersAttainmentPercent: attainment(totals.orders, planWeeklyOrders),
      totalSalesDeviation: planWeeklySales != null ? r2(totals.sales - planWeeklySales * weeks) : null,
      lastWeek: rows[weeks - 1], salesTrendPerWeek: salesSlope,
      cacActual: totals.orders > 0 && totals.spend > 0 ? r2(totals.spend / totals.orders) : null,
    } : null;
    const alerts = [];
    if (summary && summary.salesAttainmentPercent != null) {
      if (summary.salesAttainmentPercent < 70)
        alerts.push('تحقق المبيعات أقل من 70% من الخطة — راجع قناة/عرض/سعر قبل زيادة إنفاق.');
      else if (summary.salesAttainmentPercent < 90)
        alerts.push('تحقق المبيعات بين 70% و90% من الخطة — انحراف يستحق متابعة أسبوعين قبل تغيير كبير.');
    }
    if (weeks >= 3 && rows[weeks - 1].sales < rows[weeks - 2].sales && rows[weeks - 2].sales < rows[weeks - 3].sales)
      alerts.push('ثلاثة أسابيع مبيعات متراجعة متتالية — حدّث النموذج بفعليّك قبل قرار توسع.');
    // توقع نقدي حتمي 12 شهرًا لنقطة الضيق
    const pc = Core.pricingCalc({ ...p, sellPrice: d.sellPrice });
    const keepRate = pc ? pc.keepRate : Math.max(0, 1 - Math.min(p.feePercent, 99) / 100 - Math.min(p.returnRatePercent, 99) / 100);
    const lastCash = weeks ? rows[weeks - 1].cash : 0;
    const startCash = lastCash !== 0 ? lastCash : p.capital;
    const startCashSource = lastCash !== 0 ? 'نقد آخر أسبوع مسجل' : 'رأس المال في نموذج المشروع';
    const factors = Core.demandForecast(p).map(m => m.factor);
    const months = clamp(Math.round(o.months || 12), 1, 12);
    const cashFloor = finite(o.cashFloor);
    let cash = startCash, stock = Math.max(0, p.currentStock);
    const forecast = [];
    for (let i = 0; i < months; i++) {
      const units = r2(Math.min(p.capacity > 0 ? p.capacity : Infinity,
        Math.max(0, d.expectedDemand * (factors[i] || 1) * Math.pow(1.02, i))));
      const revenue = r2(units * d.sellPrice * keepRate);
      const buyUnits = Math.max(0, units - stock);
      const purchases = r2(buyUnits * (p.productCost + p.packaging));
      stock = Math.max(0, stock + buyUnits - units);
      const out = r2(purchases + d.marketingBudget + p.fixedMonthly + units * (p.shipping + p.feeFixed + p.adPerSale));
      const net = r2(revenue - out);
      cash = r2(cash + net);
      forecast.push({ month: i + 1, factor: factors[i] || 1, units, revenue, purchases, out, net, cash, stock: r2(stock) });
    }
    const weakestCashMonth = forecast.reduce((a, m) => (m.cash < a.cash ? m : a), forecast[0]);
    const weakestNetMonth = forecast.reduce((a, m) => (m.net < a.net ? m : a), forecast[0]);
    const firstPinchMonth = forecast.find(m => m.cash < cashFloor) || null;
    const reserveExact = r2(Math.max(0, cashFloor - weakestCashMonth.cash));
    const pinch = { startCash: r2(startCash), startCashSource, cashFloor, months: forecast,
      weakestCashMonth, weakestNetMonth,
      weakestWeekNetEquivalent: r2(weakestNetMonth.net / WEEKS_PER_MONTH),
      firstPinchMonth, reserveNeeded: reserveExact,
      reserveRecommended: reserveExact > 0 ? Math.ceil(reserveExact / 100) * 100 : 0 };
    if (firstPinchMonth)
      alerts.push('نقطة ضيق نقد متوقعة في الشهر ' + firstPinchMonth.month + ' من التوقع: النقد ينزل تحت الحد، والاحتياطي اللازم ' + pinch.reserveRecommended + ' ج.م.');
    return { hasActual: weeks > 0, weeks, rows, summary, alerts,
      plan: { weeklyOrders: planWeeklyOrders, weeklySales: planWeeklySales, monthlyUnits: r2(monthlyUnits), sellPrice: d.sellPrice },
      pinch,
      note: weeks
        ? 'خطة أسبوعية من طلب خطتك الحالية المتوقع ÷ 4.33، والفعلي من سجلك الأسبوعي المحفوظ على جهازك؛ نسبة التحقق = فعلي ÷ خطة. نقطة الضيق توقع نقدي حتمي بموسمية مشروعك وشراء مخزون عند الحاجة، لا وعد سوق.'
        : 'لا أسابيع فعلية مسجلة بعد — لا مقارنة خطة/فعلي ولا أرقام مختلقة. نقطة الضيق أدناه توقع حتمي من نموذج مشروعك ورأس مالك فقط؛ سجّل أول أسبوع في «التسجيل» لتبدأ المقارنة الحقيقية.' };
  }


  // ===== قطاع v55: قوالب قرار قطاعية (إعادة طلب / تسعير موسمي / خصم كمية) =====
  // كل قالب حساب حتمي على مدخلات المستخدم وخطته الحالية، بافتراضات وحدود
  // معلنة في الناتج نفسه، ونتيجة قابلة للتنفيذ لا وصفًا عامًا. لا أرقام سوق
  // مختلقة: الموسمية من عوامل مشروعك، والمرونة كما أدخلتها (أو -1.2 معلنة).
  function sectorTemplates(project, planInput, opts) {
    const o = opts || {};
    const p = Core.normalizeProject(project);
    const plan = planInput || currentPlan(p);
    const d = derivePlan(p, plan);
    const finite = v => Number.isFinite(Number(v)) ? Number(v) : 0;
    const expectedDemand = Math.max(0, finite(d.expectedDemand));
    const sellPrice = Math.max(0, finite(d.sellPrice));
    const profitUnit = d.profitUnit == null ? null : finite(d.profitUnit);
    if (!(sellPrice > 0) || !(expectedDemand > 0) || profitUnit == null) {
      return { valid: false, templates: [],
        note: 'لا قوالب بعد: القوالب تحتاج سعر بيع وطلبًا شهريًا وربح وحدة قابلًا للحساب — راجع نموذج المشروع.' };
    }
    const daily = expectedDemand / 30;
    const elasticity = p.elasticity < 0 ? p.elasticity : -1.2;
    const elasticitySource = p.elasticity < 0 ? 'مرونتك المدخلة' : 'افتراض معلن -1.2 (لم تدخل مرونة سالبة)';

    // --- قالب 1: إعادة طلب مخزون ---
    const lead = clamp(finite(p.leadTimeDays) || 7, 0, 365);
    const service = clamp(finite(plan.serviceLevel) || finite(p.serviceLevelPercent) || 95, 50, 99.5);
    const cv = 0.3; // معامل تذبذب طلب معلن، نفسه في اشتقاق الخطة
    const safetyStock = Math.ceil(Math.max(0, invNorm(service / 100)) * daily * cv * Math.sqrt(lead));
    const reorderPoint = Math.ceil(daily * lead + safetyStock);
    const stock = Math.max(0, finite(p.currentStock));
    const coverDaysTarget = clamp(Math.round(finite(o.coverDays) || 30), 7, 90);
    const targetStock = Math.ceil(daily * coverDaysTarget + safetyStock);
    const suggestedQty = Math.max(0, targetStock - Math.round(stock));
    const unitLanded = Math.max(0, p.productCost + p.packaging);
    const orderValue = r2(suggestedQty * unitLanded);
    const holdingUnitYear = p.productCost * Math.max(0, p.holdingRatePercent) / 100;
    const eoq = p.orderCost > 0 && holdingUnitYear > 0
      ? Math.ceil(Math.sqrt(2 * expectedDemand * 12 * p.orderCost / holdingUnitYear)) : null;
    const reorder = {
      id: 'reorder', label: 'إعادة طلب مخزون',
      orderNow: stock <= reorderPoint,
      dailyDemand: r2(daily), leadTimeDays: lead, serviceLevelPercent: r2(service),
      safetyStock, reorderPoint, currentStock: Math.round(stock),
      daysCover: daily > 0 ? r2(stock / daily) : null,
      daysUntilReorder: daily > 0 ? Math.max(0, Math.floor((stock - reorderPoint) / daily)) : null,
      coverDaysTarget, targetStock, suggestedQty, orderValue, eoq,
      cashAfterOrder: p.capital > 0 ? r2(p.capital - orderValue) : null,
      overCapital: p.capital > 0 && orderValue > p.capital,
      action: stock <= reorderPoint
        ? 'اطلب الآن ' + suggestedQty + ' وحدة (قيمتها ' + orderValue + ' ج.م) — مخزونك عند نقطة إعادة الطلب أو تحتها.'
        : 'لا تطلب بعد: اطلب عند وصول المخزون إلى ' + reorderPoint + ' وحدة (بعد نحو ' +
          Math.max(0, Math.floor((stock - reorderPoint) / Math.max(daily, 1e-9))) + ' يوم بالطلب الحالي)، وكمية الطلب المقترحة ' + suggestedQty + ' وحدة.',
      assumptions: 'طلب يومي = طلب خطتك المتوقع ÷ 30، مخزون أمان بمستوى خدمة ' + r2(service) +
        '% وتذبذب طلب معلن 30% ومهلة توريدك ' + lead + ' يوم، وتغطية مستهدفة ' + coverDaysTarget +
        ' يومًا.' + (eoq == null ? ' كمية الطلب الاقتصادية غير محسوبة لأن تكلفة الطلب غير مدخلة.' : ' كمية الطلب الاقتصادية تقارن تكلفة طلبك بتكلفة الاحتفاظ.'),
      limits: 'لا يراعي صلاحية أو مساحة تخزين أو حد أدنى عند المورد؛ راجعها قبل الطلب، وقارن قيمة الطلب بنقدك المتاح.',
    };

    // --- قالب 2: تسعير موسمي ---
    const factors = Core.demandForecast(p).map(m => clamp(finite(m.factor) || 1, 0.05, 4));
    const months = factors.map((factor, i) => ({ month: i + 1, factor: r2(factor),
      demandUnits: r2(expectedDemand * factor) }));
    const peak = months.reduce((a, m) => (m.factor > a.factor ? m : a), months[0]);
    const trough = months.reduce((a, m) => (m.factor < a.factor ? m : a), months[0]);
    const flat = peak.factor === trough.factor;
    const priceGrid = [-15, -10, -5, 0, 5, 10, 15];
    const evalSeason = (factor, pct) => {
      const q = { ...p, monthlyDemand: Math.max(0, p.monthlyDemand * factor) };
      const pl = { ...plan, priceFactor: (plan.priceFactor || 1) * (1 + pct / 100) };
      const net = expectedMonthlyNet(q, pl);
      const dd = derivePlan(q, pl);
      return { pricePct: pct, price: r2(sellPrice * (1 + pct / 100)),
        demandUnits: r2(Math.min(dd.expectedDemand, p.capacity > 0 ? p.capacity : dd.expectedDemand)),
        net: Number.isFinite(net) ? net : null };
    };
    const peakOptions = priceGrid.map(pct => evalSeason(peak.factor, pct));
    const troughOptions = priceGrid.map(pct => evalSeason(trough.factor, pct));
    const bestOf = opts2 => opts2.filter(x => x.net != null)
      .reduce((a, x) => (a == null || x.net > a.net ? x : a), null);
    const bestPeak = bestOf(peakOptions), bestTrough = bestOf(troughOptions);
    const basePeak = peakOptions.find(x => x.pricePct === 0);
    const baseTrough = troughOptions.find(x => x.pricePct === 0);
    const seasonal = {
      id: 'seasonal', label: 'تسعير موسمي', flat, months, peak, trough,
      peakOptions, troughOptions, bestPeak, bestTrough,
      peakGain: bestPeak && basePeak ? r2(bestPeak.net - basePeak.net) : null,
      troughGain: bestTrough && baseTrough ? r2(bestTrough.net - baseTrough.net) : null,
      action: flat
        ? 'موسميتك ثابتة كما أدخلتها (كل العوامل 1) — لا فرق ذروة/ركود لتحريك السعر؛ اختر موسمية مشروعك من التقرير لتفعيل القالب فعليًا.'
        : 'في شهر الذروة (الشهر ' + peak.month + '، عامل ' + peak.factor + ') جرّب سعر ' + bestPeak.price +
          ' ج.م (' + (bestPeak.pricePct > 0 ? '+' : '') + bestPeak.pricePct + '%)، وفي الركود (الشهر ' + trough.month +
          '، عامل ' + trough.factor + ') سعر ' + bestTrough.price + ' ج.م (' +
          (bestTrough.pricePct > 0 ? '+' : '') + bestTrough.pricePct + '%).',
      assumptions: 'عوامل الموسمية من اختيارك في نموذج المشروع، وشبكة سعر من -15% إلى +15% بخطوة 5%،' +
        ' واستجابة الطلب بمرونة ' + elasticity + ' (' + elasticitySource + ')، وبقية المدخلات ثابتة والسعة قصّ عند طاقتك.',
      limits: 'أفضل نقطة على شبكة خشنة داخل افتراضاتك لا سعر سوق أمثل؛ جرّب على جزء من المنتجات وراقب الطلب الفعلي قبل التعميم.',
    };

    // --- قالب 3: خصم كمية ---
    const pc = Core.pricingCalc({ ...p, sellPrice });
    const breakEven = pc ? pc.breakEven : null;
    const maxDiscountPercent = breakEven != null && sellPrice > 0
      ? r2(clamp((1 - breakEven / sellPrice) * 100, 0, 100)) : null;
    const tiersIn = Array.isArray(o.tiers) && o.tiers.length ? o.tiers
      : [{ qty: 2, discountPercent: 5 }, { qty: 3, discountPercent: 10 }, { qty: 5, discountPercent: 15 }];
    const baseMonthlyProfit = r2(expectedDemand * profitUnit);
    const tiers = tiersIn.slice(0, 6).map(t => {
      const qty = clamp(Math.round(finite(t.qty) || 2), 2, 100);
      const discountPercent = clamp(finite(t.discountPercent), 0, 90);
      const pricePerUnit = r2(sellPrice * (1 - discountPercent / 100));
      const pcT = Core.pricingCalc({ ...p, sellPrice: pricePerUnit });
      const profitPerUnit = pcT ? pcT.profit : null;
      const profitPerBundle = profitPerUnit == null ? null : r2(qty * profitPerUnit);
      const requiredUnits = profitPerUnit != null && profitPerUnit > 0
        ? Math.ceil(baseMonthlyProfit / profitPerUnit) : null;
      const requiredUpliftPercent = requiredUnits != null && expectedDemand > 0
        ? r2((requiredUnits / expectedDemand - 1) * 100) : null;
      const verdict = profitPerUnit == null || profitPerUnit <= 0 ? 'مرفوض: ربح الوحدة غير موجب عند هذا الخصم'
        : requiredUpliftPercent <= 0 ? 'مربح حتى بلا زيادة طلب'
        : requiredUpliftPercent <= 50 ? 'قابل للتجربة إن حقق زيادة الطلب المطلوبة'
        : 'محفوف: يحتاج زيادة طلب فوق 50% لتعويض الخصم';
      return { qty, discountPercent: r2(discountPercent), pricePerUnit,
        bundlePrice: r2(pricePerUnit * qty), profitPerUnit, profitPerBundle,
        requiredUnits, requiredUpliftPercent, verdict };
    });
    const viable = tiers.filter(t => t.profitPerUnit != null && t.profitPerUnit > 0 &&
      t.requiredUpliftPercent != null && t.requiredUpliftPercent <= 50);
    const bestTier = viable.length
      ? viable.reduce((a, t) => (t.requiredUpliftPercent < a.requiredUpliftPercent ? t : a), viable[0]) : null;
    const bundle = {
      id: 'bundle', label: 'خصم كمية', tiers, bestTier, breakEven, maxDiscountPercent,
      baseUnits: r2(expectedDemand), baseMonthlyProfit, profitUnit,
      action: bestTier
        ? 'جرّب «اشترِ ' + bestTier.qty + ' بخصم ' + bestTier.discountPercent + '%» (الوحدة ' + bestTier.pricePerUnit +
          ' ج.م): تحتاج بيع ' + bestTier.requiredUnits + ' وحدة شهريًا (' +
          (bestTier.requiredUpliftPercent > 0 ? '+' : '') + bestTier.requiredUpliftPercent +
          '% عن طلبك الحالي) لتعويض الخصم والحفاظ على ربحك.'
        : 'لا درجة خصم مقترحة آمنة على مدخلاتك: كل الدرجات إما ربح وحدتها غير موجب أو تحتاج زيادة طلب فوق 50% — ارفع السعر الأساسي أو خفّض التكلفة أولًا.',
      assumptions: 'درجات افتراضية معلنة (2 بخصم 5%، 3 بخصم 10%، 5 بخصم 15%) على سعر خطتك الحالي،' +
        ' وربح الوحدة بنفس رسومك ومرتجعاتك وتكاليفك، والتعويض يقارن بإجمالي ربح وحدات طلبك الحالي.',
      limits: 'لا يفترض أن الخصم سيجلب الزيادة المطلوبة؛ هي عتبة قياس للتجربة. حد الخصم قبل التعادل ' +
        (maxDiscountPercent == null ? 'غير محسوب' : maxDiscountPercent + '%') + ' على مدخلاتك.',
    };

    return { valid: true, templates: [reorder, seasonal, bundle], reorder, seasonal, bundle,
      note: 'قوالب قرار حتمية على مدخلاتك وخطتك الحالية بافتراضات وحدود معلنة داخل كل قالب؛ نتائج قابلة للتنفيذ والقياس، لا وعد سوق.' };
  }


  // ===== قطاع v56: عرض ممول صفحة واحدة (تجميع حتمي من المحركات القائمة) =====
  // لا رقم جديد: كل قيمة منقولة من expectedMonthlyNet والشلال وخطة/فعلي
  // والقوالب والمحاكاة (ملخص مُمرَّر من الواجهة أو محاكاة ببذرة معلنة هنا).
  // العرض ملخص قرار للمراجعة، لا وعد عائد ولا ادعاء تمويل أو موافقة ممول.
  function funderOnePager(project, planInput, opts) {
    const o = opts || {};
    const p = Core.normalizeProject(project);
    const plan = planInput || currentPlan(p);
    const d = derivePlan(p, plan);
    const finite = v => Number.isFinite(Number(v)) ? Number(v) : null;
    if (!(d.sellPrice > 0) || !(d.expectedDemand > 0) || d.profitUnit == null) {
      return { valid: false, sections: [], risks: [],
        note: 'لا عرض بعد: العرض يحتاج سعر بيع وطلبًا شهريًا وربح وحدة قابلًا للحساب — راجع نموذج المشروع، ولن نختلق أرقامًا لصفحة ممول.' };
    }
    const expectedNet = expectedMonthlyNet(p, plan);
    const waterfall = contributionWaterfall(p, plan);
    const planActual = planVsActual(p, plan, o.weeklyEntries || []);
    const templates = sectorTemplates(p, plan);
    const stress = stressScenarios(p, plan);
    let summary = o.summary || null, trials = finite(o.trials), summarySource = 'ملخص تحليل ذكاء القرار الحالي';
    if (!summary) {
      trials = clamp(Math.round(trials || 20000), 1000, 100000);
      const sim = runSimulation(p, plan, { trials, seed: o.seed == null ? 42 : o.seed,
        weeklyEntries: o.weeklyEntries || [], goalMonthlyNet: o.goalMonthlyNet });
      summary = { netP5: sim.netP5, netP50: sim.netP50, netP95: sim.netP95, netCvar5: sim.netCvar5,
        lossProbability: sim.lossProbability, cashNegativeProbability: sim.cashNegativeProbability,
        goal: sim.goal, jointProfitCashSafePercent: sim.jointProfitCashSafePercent,
        capitalRecovery: sim.capitalRecovery, negativeCashStreak: sim.negativeCashStreak,
        worstMonthNet: sim.worstMonthNet };
      summarySource = 'محاكاة ' + trials + ' احتمال ببذرة ثابتة داخل العرض';
    }
    const pinch = planActual.pinch;
    const row = (label, value, unit, detail) => ({ label, value: value == null ? null : r2(value), unit: unit || 'ج.م', detail: detail || '' });
    const sections = [
      { id: 'headline', title: 'الأساسيات (شهري متوقع)', rows: [
        row('إيراد المبيعات', waterfall.revenue, 'ج.م', waterfall.salesUnits + ' بيعة متوقعة × ' + waterfall.sellPrice + ' ج.م'),
        row('الصافي الشهري المتوقع', expectedNet, 'ج.م', waterfall.netShareOfRevenuePercent == null ? '' : waterfall.netShareOfRevenuePercent + '% من الإيراد'),
        row('ربح الوحدة', d.profitUnit, 'ج.م/بيعة'),
        row('رأس المال المعلن', p.capital, 'ج.م', 'كما أدخلته في نموذج المشروع'),
      ]},
      { id: 'probability', title: 'الاحتمالات (محاكاة)', rows: [
        row('وسيط الصافي الشهري', summary.netP50),
        row('أسوأ ٥% من الاحتمالات', summary.netP5),
        row('أفضل ٥% من الاحتمالات', summary.netP95),
        row('احتمال شهر خاسر', summary.lossProbability, '%'),
        row('احتمال نقد سالب', summary.cashNegativeProbability, '%'),
        ...(summary.goal ? [row('احتمال بلوغ الهدف الشهري', summary.goal.probabilityPercent, '%', 'هدف ' + summary.goal.targetMonthlyNet + ' ج.م')] : []),
        ...(summary.capitalRecovery ? [row('استرداد رأس المال خلال 6 أشهر', summary.capitalRecovery.byMonth6Percent, '%')] : []),
      ]},
      { id: 'cash', title: 'النقد والاحتياطي (توقع حتمي 12 شهرًا)', rows: [
        row('أضعف شهر نقدًا', pinch.weakestCashMonth.cash, 'ج.م', 'الشهر ' + pinch.weakestCashMonth.month + '، بداية من ' + pinch.startCashSource + ' ' + pinch.startCash + ' ج.م'),
        row('أول شهر ضيق تحت الحد', pinch.firstPinchMonth ? pinch.firstPinchMonth.month : null, 'شهر', pinch.firstPinchMonth ? '' : 'لا يوجد في 12 شهرًا'),
        row('الاحتياطي اللازم لتغطية الضيق', pinch.reserveRecommended, 'ج.م', pinch.reserveNeeded > 0 ? 'عجز دقيق ' + pinch.reserveNeeded + ' ج.م مقرّبًا لأعلى 100' : 'لا عجز متوقع تحت الحد'),
        row('قيمة طلب المخزون المقترح', templates.valid ? templates.reorder.orderValue : null, 'ج.م',
          templates.valid ? templates.reorder.suggestedQty + ' وحدة عند نقطة إعادة طلب ' + templates.reorder.reorderPoint : ''),
      ]},
      { id: 'drivers', title: 'أين يذهب الإيراد؟', rows: [
        ...(waterfall.biggestDrain ? [row('أكبر استنزاف: ' + waterfall.biggestDrain.label, waterfall.biggestDrain.amount, 'ج.م/شهر',
          waterfall.biggestDrain.shareOfRevenuePercent == null ? '' : Math.abs(waterfall.biggestDrain.shareOfRevenuePercent) + '% من الإيراد')] : []),
        ...stress.scenarios.map(x => row('سيناريو ضغط ' + x.label, x.net, 'ج.م', x.detail)),
      ]},
      { id: 'actual', title: 'الفعلي المسجل', rows: planActual.hasActual && planActual.summary ? [
        row('أسابيع مسجلة', planActual.weeks, 'أسبوع'),
        row('تحقق المبيعات من الخطة', planActual.summary.salesAttainmentPercent, '%'),
        row('انحراف المبيعات الكلي', planActual.summary.totalSalesDeviation, 'ج.م'),
      ] : [row('أسابيع فعلية مسجلة', 0, 'أسبوع', 'لا مقارنة خطة/فعلي بعد — لا أرقام مختلقة')] },
    ];
    const risks = [];
    if (expectedNet < 0) risks.push('الصافي الشهري المتوقع سالب على المدخلات الحالية — العرض يكشف ذلك لا يجمّله.');
    if (summary.lossProbability > 20) risks.push('احتمال شهر خاسر فوق 20% (' + r2(summary.lossProbability) + '%).');
    if (summary.cashNegativeProbability > 20) risks.push('خطر سيولة: احتمال نقد سالب فوق 20% (' + r2(summary.cashNegativeProbability) + '%).');
    if (pinch.firstPinchMonth) risks.push('نقطة ضيق نقد في الشهر ' + pinch.firstPinchMonth.month + ' والاحتياطي اللازم ' + pinch.reserveRecommended + ' ج.م.');
    if (planActual.summary && planActual.summary.salesAttainmentPercent != null && planActual.summary.salesAttainmentPercent < 70)
      risks.push('تحقق المبيعات الفعلي أقل من 70% من الخطة (' + planActual.summary.salesAttainmentPercent + '%).');
    if (templates.valid && templates.reorder.overCapital) risks.push('قيمة طلب المخزون المقترح فوق رأس المال المعلن.');
    if (!planActual.hasActual) risks.push('لا فعلي أسبوعي مسجل بعد — كل الأرقام من نموذج وافتراضات، لا من سجل تشغيل.');
    return { valid: true, business: String(o.business || p.business || p.name || 'مشروعي').slice(0, 80),
      expectedNet, revenue: waterfall.revenue, netShareOfRevenuePercent: waterfall.netShareOfRevenuePercent,
      profitUnit: d.profitUnit, capital: r2(p.capital), summary, summarySource, trials,
      waterfall, planActual, templates, stress, sections, risks,
      assumptions: 'كل رقم من محركات قراري القائمة على مدخلاتك وخطتك الحالية: صافي متوقع حتمي، شلال مساهمات، ' +
        'توقع نقد 12 شهرًا بموسمية مشروعك، قوالب قرار بافتراضاتها المعلنة، واحتمالات من ' + summarySource + '.',
      limits: 'ملخص قرار صفحة واحدة للمراجعة والنقاش، لا وعد عائد ولا عرض تمويل ولا موافقة ممول؛ ' +
        'الاحتمالات داخل افتراضات النموذج المعلنة وتتغير بتغير التكلفة والطلب والفعلي الأسبوعي.',
      note: 'عرض ممول بلا أرقام جديدة عن التحليل: إن تغيّرت مدخلاتك أعد التحليل قبل مشاركته.' };
  }


  // ===== قطاع v58: سلاسل قرار مركبة — قوالب وخريطة وضغط في خطة تنفيذ ومراقبة =====
  // لا رقم جديد: كل خطوة تنقل مخرجات sectorTemplates وdecisionGrid و
  // stressScenarios وplanVsActual كما هي، وتربطها بترتيب واعتماد وشرط بدء
  // وأثر متوقع ومؤشر مراقبة وعتبة انحراف وإجراء عند تجاوزها. لا تنفيذ
  // تلقائي لأي إجراء خارجي: كل خطوة بموافقة المستخدم الصريحة.
  function decisionChain(project, planInput, opts) {
    const o = opts || {};
    const p = Core.normalizeProject(project);
    const plan = planInput || currentPlan(p);
    const d = derivePlan(p, plan);
    if (!(d.sellPrice > 0) || !(d.expectedDemand > 0) || d.profitUnit == null) {
      return { valid: false, steps: [], totalCashNeeded: null,
        note: 'لا سلسلة بعد: السلسلة تحتاج سعر بيع وطلبًا شهريًا وربح وحدة قابلًا للحساب — راجع نموذج المشروع، ولن نختلق خطوات بلا أرقام.' };
    }
    const templates = sectorTemplates(p, plan);
    const grid = decisionGrid(p, plan);
    const stress = stressScenarios(p, plan);
    const planActual = planVsActual(p, plan, o.weeklyEntries || []);
    const summary = o.summary || null;
    const baseNet = expectedMonthlyNet(p, plan);
    const bear = stress.scenarios.find(x => x.id === 'bear');
    const bull = stress.scenarios.find(x => x.id === 'bull');
    const r = templates.reorder, s = templates.seasonal, b = templates.bundle;
    const pinch = planActual.pinch;
    const attainment = planActual.summary ? planActual.summary.salesAttainmentPercent : null;
    const cashNeg = summary && Number.isFinite(Number(summary.cashNegativeProbability))
      ? r2(Number(summary.cashNegativeProbability)) : null;
    const step = (id, title, source, dependsOn, trigger, action, expectedEffect, monitor, deviationAction) => ({
      id, title, source, dependsOn, trigger, action, expectedEffect, monitor, deviationAction,
      requiresApproval: true });
    const steps = [
      step('reorder', 'أمّن المخزون قبل أي تحريك سعر أو خصم', 'قالب إعادة طلب مخزون', [],
        r.orderNow
          ? { label: 'الآن: مخزونك عند نقطة إعادة الطلب أو تحتها', value: r.currentStock, unit: 'وحدة' }
          : { label: 'عند وصول المخزون إلى نقطة إعادة الطلب (بعد نحو ' + r.daysUntilReorder + ' يوم بالطلب الحالي)',
              value: r.reorderPoint, unit: 'وحدة' },
        r.action,
        { label: 'تغطية مستهدفة بعد الطلب', value: r.coverDaysTarget, unit: 'يوم',
          detail: 'قيمة الطلب ' + r.orderValue + ' ج.م' +
            (r.cashAfterOrder == null ? '' : '، والنقد بعدها من رأس مالك المعلن ' + r.cashAfterOrder + ' ج.م') +
            (r.overCapital ? ' — تنبيه: قيمة الطلب فوق رأس المال المعلن، قلّل الكمية أو قسّطها بموافقتك.' : '') },
        { indicator: 'مخزونك الحالي بالوحدة', cadence: 'أسبوعيًا',
          thresholdLabel: 'لا ينزل عن نقطة إعادة الطلب', thresholdValue: r.reorderPoint, unit: 'وحدة' },
        'إن نزل المخزون تحت النقطة قبل الطلب: اطلب فورًا بموافقتك أو أوقف أي خصم كمية حتى يصل المخزون، وأعد التحليل بطلبك الفعلي.'),
      step('cash', 'احمِ النقد: احتياطي الضيق قبل التوسع', 'نقطة ضيق النقد وخريطة القرار', ['reorder'],
        pinch.firstPinchMonth
          ? { label: 'قبل شهر الضيق المتوقع', value: pinch.firstPinchMonth.month, unit: 'شهر' }
          : { label: 'الآن كاحتياط، ولا شهر ضيق متوقع في 12 شهرًا', value: pinch.reserveRecommended, unit: 'ج.م' },
        pinch.reserveRecommended > 0
          ? 'خصّص احتياطيًا ' + pinch.reserveRecommended + ' ج.م منفصلًا عن قيمة طلب المخزون قبل أي صرف توسعي.'
          : 'لا احتياطي ضيق لازم في هذا التوقع؛ أبقِ نقدك فوق الحد وراقب أضعف شهر متوقع ' +
            pinch.weakestCashMonth.cash + ' ج.م (الشهر ' + pinch.weakestCashMonth.month + ').' +
            (cashNeg != null && cashNeg > 20
              ? ' لكن احتمال نقد سالب في المحاكاة ' + cashNeg + '% فوق عتبة 20% — السيولة خطرة رغم التوقع الحتمي، فخفف المخزون أو أجّل صرفًا.'
              : ''),
        { label: 'أضعف شهر نقدًا في التوقع الحتمي', value: pinch.weakestCashMonth.cash, unit: 'ج.م',
          detail: 'الشهر ' + pinch.weakestCashMonth.month + '، بداية من ' + pinch.startCashSource + ' ' + pinch.startCash + ' ج.م' },
        { indicator: 'نقدك الفعلي آخر كل أسبوع مسجل', cadence: 'أسبوعيًا',
          thresholdLabel: 'لا ينزل تحت حد النقد', thresholdValue: pinch.cashFloor, unit: 'ج.م' },
        'إن نزل النقد تحت الحد أو اقترب منه أسبوعين متتاليين: أجّل طلبًا غير عاجل وخصمًا جديدًا، وحدّث النموذج بفعليّك قبل قرار توسع.'),
      step('seasonal', s.flat ? 'السعر: لا تحريك موسمي قبل إدخال موسمية حقيقية' : 'حرّك السعر مع الموسم بعد تأمين مخزون ونقد',
        'قالب تسعير موسمي', ['reorder', 'cash'],
        s.flat
          ? { label: 'عند اختيار موسمية مشروعك من التقرير وإعادة التحليل', value: null, unit: '' }
          : { label: 'قبل شهر الذروة', value: s.peak.month, unit: 'شهر' },
        s.action,
        s.flat
          ? { label: 'مكسب موسمي محسوب', value: null, unit: 'ج.م',
              detail: 'موسميتك ثابتة كما أدخلتها — لا مكسب مختلق، وخريطة القرار تقول إن ' + grid.profitableShare +
                '% من تركيبات سعر/طلب ±20% رابحة على مدخلاتك.' }
          : { label: 'مكسب سعر الذروة عن سعر اليوم (شهريًا في شهر الذروة)', value: s.peakGain, unit: 'ج.م',
              detail: 'ومكسب سعر الركود ' + s.troughGain + ' ج.م على شبكة السعر المعلنة، وخريطة القرار: ' +
                grid.profitableShare + '% من تركيبات سعر/طلب ±20% رابحة.' },
        { indicator: 'طلبك الأسبوعي الفعلي مقابل خطة الأسبوع', cadence: 'أسبوعيًا',
          thresholdLabel: 'تحقق المبيعات لا ينزل عن', thresholdValue: 70, unit: '%' },
        'إن نزل تحقق المبيعات عن 70% من الخطة بعد تحريك السعر: ارجع لسعر اليوم وراجع المرونة المدخلة قبل محاولة أخرى.'),
      step('bundle', b.bestTier ? 'جرّب خصم الكمية كتجربة مقاسة لا قرارًا دائمًا' : 'لا خصم كمية الآن',
        'قالب خصم كمية', ['reorder', 'seasonal'],
        b.bestTier
          ? { label: 'بعد وصول طلب المخزون وتأمين التغطية، ولمدة أسبوعين قياس', value: 2, unit: 'أسبوع' }
          : { label: 'بعد رفع السعر الأساسي أو خفض التكلفة وإعادة التحليل', value: null, unit: '' },
        b.action,
        b.bestTier
          ? { label: 'وحدات شهرية لازمة لتعويض الخصم والحفاظ على الربح', value: b.bestTier.requiredUnits, unit: 'وحدة',
              detail: 'زيادة طلب لازمة ' + b.bestTier.requiredUpliftPercent + '% عن طلبك الحالي، وحد الخصم قبل التعادل ' +
                b.maxDiscountPercent + '%.' }
          : { label: 'درجة خصم آمنة', value: null, unit: '',
              detail: 'كل الدرجات المعلنة إما ربح وحدتها غير موجب أو تحتاج زيادة طلب فوق 50% — لا تجربة خصم على هذه المدخلات.' },
        b.bestTier
          ? { indicator: 'وحداتك المباعة أسبوعيًا أثناء التجربة', cadence: 'أسبوعيًا',
              thresholdLabel: 'لا تقل عن وتيرة التعويض الأسبوعية', thresholdValue: r2(b.bestTier.requiredUnits / 4.33), unit: 'وحدة/أسبوع' }
          : { indicator: 'ربح الوحدة بعد أي تغيير سعر أو تكلفة', cadence: 'عند كل إعادة تحليل',
              thresholdLabel: 'يبقى موجبًا قبل أي خصم', thresholdValue: 0, unit: 'ج.م/بيعة' },
        b.bestTier
          ? 'إن لم تبلغ وتيرة التعويض أسبوعين متتاليين: أوقف الخصم فورًا — الخصم بلا زيادة طلب كافية يأكل ربح الوحدة.'
          : 'إن بقي ربح الوحدة ضعيفًا: لا خصم، وعالج السعر أو التكلفة أولًا ثم أعد التحليل.'),
      step('stress', 'بوابة الضغط: ماذا لو جاء السيناريو الصعب؟', 'سيناريوهات الضغط المركبة', ['cash'],
        { label: 'عند أول انحراف فعلي: تحقق مبيعات تحت 70% أو ثلاثة أسابيع متراجعة', value: 70, unit: '%' },
        'السيناريو الصعب (' + bear.detail + ') صافيُه المتوقع ' + bear.net + ' ج.م مقابل أساس ' + baseNet +
          ' ج.م وجيد ' + bull.net + ' ج.م — جهّز قرارك قبل وقوعه لا بعده.',
        { label: 'فرق السيناريو الصعب عن الأساس شهريًا', value: bear.delta, unit: 'ج.م',
          detail: bear.net < 0 ? 'الصعب خاسر على مدخلاتك: الاحتياطي وتخفيف الالتزامات الثابتة قبل التوسع.'
            : 'الصعب ما زال موجبًا على مدخلاتك، لكنه يأكل جزءًا من صافيك.' },
        { indicator: 'تحقق مبيعاتك الفعلي من خطة الأسبوع', cadence: 'أسبوعيًا',
          thresholdLabel: 'لا ينزل عن', thresholdValue: 70, unit: '%' },
        'إن تحقق الانحراف: جمّد الخصم والتوسع، راجع قناة/عرض/سعر، وحدّث النموذج بفعليّك ثم أعد التحليل قبل أي التزام جديد.'),
      step('review', 'حلقة المراجعة الأسبوعية وإعادة الحساب', 'خطة مقابل فعلي', ['reorder', 'cash', 'seasonal', 'bundle', 'stress'],
        { label: 'كل أسبوع: سجّل طلباتك ومبيعاتك ونقدك الفعلي', value: 1, unit: 'أسبوع' },
        planActual.hasActual
          ? 'عندك ' + planActual.weeks + ' أسابيع مسجلة وتحقق مبيعاتك ' +
            (attainment == null ? 'بلا خطة مقارنة' : attainment + '%') +
            ' — حدّث السجل أسبوعيًا وأعد التحليل عند أي انحراف فوق العتبات.'
          : 'لا أسابيع فعلية مسجلة بعد — سجّل أول أسبوع في «التسجيل» لتبدأ مراقبة الانحراف الحقيقية بدل الافتراضات.',
        { label: 'خطة مبيعات الأسبوع للمقارنة', value: planActual.plan.weeklySales, unit: 'ج.م/أسبوع',
          detail: 'خطة طلبات الأسبوع ' + planActual.plan.weeklyOrders + ' طلب من طلب خطتك الحالية المتوقع ÷ 4.33.' },
        { indicator: 'أسابيع فعلية مسجلة وتحقق المبيعات', cadence: 'أسبوعيًا',
          thresholdLabel: 'تحقق لا ينزل عن', thresholdValue: 70, unit: '%' },
        'إن تراجعت المبيعات ثلاثة أسابيع متتالية أو نزل التحقق عن 70%: أعد التحليل بفعليّك وعدّل الخطوة المنحرفة وحدها، لا السلسلة كلها دفعة واحدة.'),
    ];
    steps.forEach((x, i) => { x.order = i + 1; });
    return { valid: true, steps,
      baseNet, bearNet: bear.net, bullNet: bull.net,
      orderValue: r.orderValue, reserveRecommended: pinch.reserveRecommended,
      totalCashNeeded: r2(r.orderValue + pinch.reserveRecommended),
      profitableShare: grid.profitableShare, cashNegativeProbability: cashNeg,
      hasActual: planActual.hasActual, attainmentPercent: attainment,
      assumptions: 'سلسلة حتمية من مخرجات القوالب وخريطة القرار وسيناريوهات الضغط وخطة/فعلي على مدخلاتك وخطتك الحالية، ' +
        'بافتراضات كل محرك المعلنة وعتبات انحراف معلنة داخل كل خطوة (تحقق 70%، نقد عند حدّك، مخزون عند نقطة إعادة الطلب).',
      limits: 'خطة تنفيذ ومراقبة للمراجعة بموافقتك خطوة خطوة، لا تنفيذ تلقائي ولا طلب شراء ولا تغيير سعر من المنصة؛ ' +
        'الأثر المتوقع داخل افتراضات النموذج ويتغير بفعليّك الأسبوعي.',
      note: 'كل خطوة بشرط بدء وأثر متوقع ومؤشر مراقبة وعتبة انحراف وإجراء عند تجاوزها — ولا خطوة تُنفَّذ خارجيًا بلا موافقتك.' };
  }

  // ===== جبهة باريتو ثلاثية: ربح (P50) / مخاطرة (نقد سالب) / سيولة (نقد P10 وأشهر سالبة) =====
  function paretoFront(entries) {
    const liq = e => e.summary.cashP10 == null ? -Infinity : e.summary.cashP10;
    const list = (entries || []).filter(e => e && e.summary);
    return list.filter(e => !list.some(o => o !== e
      && o.summary.netP50 >= e.summary.netP50
      && o.summary.cashNegativeProbability <= e.summary.cashNegativeProbability
      && (o.summary.monthlyCashNegativeRate || 0) <= (e.summary.monthlyCashNegativeRate || 0)
      && liq(o) >= liq(e)
      && (o.summary.netP50 > e.summary.netP50 || o.summary.cashNegativeProbability < e.summary.cashNegativeProbability || liq(o) > liq(e))));
  }

  // ===== عيّنات: عشوائي سريع (polar) أو شبه عشوائي Halton/Sobol بإزاحة بذرة =====
  const DIM_COUNT = 1 + 12 * 13;
  function firstPrimes(count) {
    const primes = []; let cand = 2;
    while (primes.length < count) {
      let prime = true;
      for (const q of primes) { if (q * q > cand) break; if (cand % q === 0) { prime = false; break; } }
      if (prime) primes.push(cand);
      cand++;
    }
    return primes;
  }
  const HALTON_BASES = firstPrimes(DIM_COUNT);
  function radicalInverse(index, base) {
    let f = 1, r = 0, i = index;
    while (i > 0) { f /= base; r += f * (i % base); i = Math.floor(i / base); }
    return r;
  }
  // Sobol: اتجاهات من كثيرات حدود بدائية فوق GF(2) وقيم ابتدائية فردية m=1
  // (بناء Sobol صحيح؛ جودة الأبعاد العالية تعتمد على القيم الابتدائية — معلن في الواجهة)
  function gf2Mul(a, b) { let r = 0; while (b) { if (b & 1) r ^= a; a <<= 1; b >>= 1; } return r; }
  function gf2Mod(a, mod) { const dm = 31 - Math.clz32(mod); while (a && (31 - Math.clz32(a)) >= dm) a ^= mod << ((31 - Math.clz32(a)) - dm); return a; }
  function gf2PowMod(base, exp, mod) { let r = 1; while (exp) { if (exp & 1) r = gf2Mod(gf2Mul(r, base), mod); base = gf2Mod(gf2Mul(base, base), mod); exp >>= 1; } return r; }
  function primitivePolys(degree) {
    const out = [], order = Math.pow(2, degree) - 1;
    const factors = [];
    let tmp = order;
    for (let q = 2; q * q <= tmp; q++) if (tmp % q === 0) { factors.push(q); while (tmp % q === 0) tmp /= q; }
    if (tmp > 1) factors.push(tmp);
    for (let poly = (1 << degree) | 1; poly < (1 << (degree + 1)); poly += 2) {
      if (gf2PowMod(2, order, poly) !== 1) continue;
      if (factors.every(q => gf2PowMod(2, order / q, poly) !== 1)) out.push(poly);
    }
    return out;
  }
  let SOBOL_DIRS = null;
  function sobolDirections() {
    if (SOBOL_DIRS) return SOBOL_DIRS;
    const polys = [];
    for (let deg = 1; polys.length < DIM_COUNT && deg <= 12; deg++) polys.push(...primitivePolys(deg).map(poly => ({ deg, poly })));
    SOBOL_DIRS = polys.slice(0, DIM_COUNT).map(({ deg, poly }) => {
      const v = new Uint32Array(32);
      for (let k = 1; k <= 32; k++) {
        if (k <= deg) v[k - 1] = (1 << (32 - k)) >>> 0; // m_k = 1
        else {
          let x = v[k - deg - 1] ^ (v[k - deg - 1] >>> deg);
          for (let j = 1; j < deg; j++) if ((poly >> (deg - j)) & 1) x ^= v[k - j - 1];
          v[k - 1] = x >>> 0;
        }
      }
      return v;
    });
    return SOBOL_DIRS;
  }
  // مولّد نقاط منتظمة (0,1) لكل بُعد — يُصدَّر للاختبار
  function createUniformSampler(kind, seed, dims) {
    const dimCount = dims || DIM_COUNT;
    const rng = Core.seededRng(seed == null ? 42 : seed);
    if (kind === 'halton') {
      const shifts = new Float64Array(dimCount);
      for (let i = 0; i < dimCount; i++) shifts[i] = rng();
      let index = 0;
      return { kind, next(out) { index++; for (let i = 0; i < dimCount; i++) { const u = radicalInverse(index, HALTON_BASES[i]) + shifts[i]; out[i] = u - Math.floor(u); } return out; } };
    }
    if (kind === 'sobol') {
      const dirs = sobolDirections();
      const state = new Uint32Array(dimCount), shift = new Uint32Array(dimCount);
      for (let i = 0; i < dimCount; i++) shift[i] = Math.floor(rng() * 4294967296) >>> 0;
      let index = 0;
      return { kind, next(out) {
        index++;
        // Gray code: البت الأقل صفرًا في (index-1) يحدد اتجاه التحديث
        let c = 0, v = index - 1;
        while (v & 1) { c++; v >>= 1; }
        for (let i = 0; i < dimCount; i++) { state[i] = (state[i] ^ dirs[i][c]) >>> 0; out[i] = ((state[i] ^ shift[i]) >>> 0) / 4294967296; }
        return out;
      } };
    }
    return { kind: 'random', next(out) { for (let i = 0; i < dimCount; i++) out[i] = rng(); return out; } };
  }

  // مهمة محاكاة قابلة للتقطيع: Worker أو خيط رئيسي أو اختبار
  function createSimJob(project, plan, opts) {
    const o = opts || {};
    const trialsIn = Number.isFinite(Number(o.trials)) ? Number(o.trials) : 50000;
    const total = clamp(Math.max(2, Math.round(trialsIn / 2) * 2), 2, 10000000);
    const seed = Number.isFinite(Number(o.seed)) ? Math.round(Number(o.seed)) : 42;
    const ctx = withComplements(simContext(project, plan, o));
    const agg = createAggregator(ctx);
    agg.halfThreshold = Math.floor(total / 2);
    const z = new Float64Array(DIM_COUNT);
    const sampler = ctx.sampler;
    const uniform = sampler === 'random' ? null : createUniformSampler(sampler, seed, DIM_COUNT);
    const u = uniform ? new Float64Array(DIM_COUNT) : null;
    // عشوائي: مولّد mulberry32 مضمّن + polar (زوج طبيعي بلا مثلثات/عكس CDF لكل قيمة)
    let rngState = (Number(seed) >>> 0) || 42;
    let spare = null;
    const nextU = () => { rngState |= 0; rngState = rngState + 0x6D2B79F5 | 0; let t = Math.imul(rngState ^ rngState >>> 15, 1 | rngState); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const fillRandomZ = () => {
      let i = 0, a = rngState;
      if (spare != null) { z[0] = spare; spare = null; i = 1; }
      while (i < DIM_COUNT) {
        let x = 0, y = 0, r2v = 0;
        do {
          a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
          t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; x = (((t ^ t >>> 14) >>> 0) / 2147483648) - 1;
          a |= 0; a = a + 0x6D2B79F5 | 0; t = Math.imul(a ^ a >>> 15, 1 | a);
          t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; y = (((t ^ t >>> 14) >>> 0) / 2147483648) - 1;
          r2v = x * x + y * y;
        } while (r2v >= 1 || r2v === 0);
        const f = Math.sqrt(-2 * Math.log(r2v) / r2v);
        z[i++] = x * f;
        if (i < DIM_COUNT) z[i++] = y * f; else spare = y * f;
      }
      rngState = a;
    };
    let done = 0, cancelled = false;
    return {
      total, seed, ctx,
      get done() { return done; },
      get finished() { return done >= total || cancelled; },
      cancel() { cancelled = true; },
      step(batchTrials) {
        const target = Math.min(total, done + Math.max(2, Math.round((batchTrials || 20000) / 2) * 2));
        while (done < target && !cancelled) {
          if (uniform) { uniform.next(u); for (let i = 0; i < DIM_COUNT; i++) z[i] = zFromU(u[i]); }
          else fillRandomZ();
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
      model: o.model, sampler: o.sampler, weeklyEntries: o.weeklyEntries, tail: o.tail,
    };
    const p = Core.normalizeProject(project);
    const totalTrials = (cfg.screenPlans + 3 + cfg.evolvePlans) * cfg.screenTrials + cfg.finalists * cfg.finalTrials;
    let phase = 'screen', queue = [...seedPlans(p, cfg.model), ...lhsPlans(p, cfg.screenPlans, cfg.seed + 1, cfg.model)];
    let queueIdx = 0, subJob = null, subPlan = null, doneTrials = 0, plansTested = 0, cancelled = false;
    const screened = [], finalResults = [];
    let finalQueue = null;
    function startSub(plan, trials) {
      subPlan = plan;
      subJob = createSimJob(p, plan, { trials, seed: cfg.seed, correlationStrength: cfg.correlationStrength, model: cfg.model, sampler: cfg.sampler, weeklyEntries: cfg.weeklyEntries, tail: cfg.tail, light: phase !== 'final' });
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
          pareto: paretoFront(ranked), paretoIndices: paretoFront(ranked).map(e => ranked.indexOf(e)),
          robust: ranked.length ? (() => { const rb = minimaxRegret(p, ranked, cfg.model); rb.chosenIndex = ranked.findIndex(e => e.plan === rb.chosen.plan); return rb; })() : null,
          sensitivitySobol: sobolIndices(p, best ? best.plan : currentPlan(p), { seed: cfg.seed, samples: 256 }),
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

  // ===== معايرة بايزية من الفعلي الأسبوعي المسجل محليًا فقط =====
  function calibrateFromWeekly(project, entries, modelInput) {
    const p = Core.normalizeProject(project);
    const model = normalizeProjectModel(p, modelInput);
    const k = model.advanced.calibration.priorStrengthWeeks;
    // v87: المعايرة لا ترى الأسبوع المكرر مرتين؛ أحدث إدخال هو المعتمد.
    const byWeek = new Map();
    (Array.isArray(entries) ? entries : []).forEach((e, i) =>
      byWeek.set(e && e.week ? String(e.week).trim() : 'row-' + i, e));
    const list = [...byWeek.values()];
    const demandObs = [], costObs = [], returnObs = [];
    for (const e of list) {
      if (!e || typeof e !== 'object') continue;
      const orders = Number(e.orders) > 0 ? Number(e.orders) : (Number(e.sales) > 0 && p.sellPrice > 0 ? Number(e.sales) / p.sellPrice : 0);
      if (orders > 0) demandObs.push(orders * 4.33);
      const unitCost = Number(e.productCost) > 0 ? Number(e.productCost) : (Number(e.unitCost) > 0 ? Number(e.unitCost) : (Number(e.costPerUnit) > 0 ? Number(e.costPerUnit) : 0));
      if (unitCost > 0) costObs.push(unitCost);
      if (Number(e.returnRatePercent) >= 0 && e.returnRatePercent !== '' && e.returnRatePercent != null) returnObs.push(clamp(Number(e.returnRatePercent), 0, 90));
      else if (orders > 0 && Number(e.returns) >= 0 && e.returns !== '' && e.returns != null) returnObs.push(clamp(Number(e.returns) / orders * 100, 0, 90));
    }
    const stats = arr => {
      const n = arr.length;
      if (!n) return { n: 0, mean: null, sd: null };
      const mean = arr.reduce((a, x) => a + x, 0) / n;
      const sd = n > 1 ? Math.sqrt(arr.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1)) : null;
      return { n, mean, sd };
    };
    // تحديث طبيعي-طبيعي مبسط معلن: الأولي بوزن k أسبوعًا، واللاحق متوسط موزون،
    // وتذبذب لاحق يمزج تذبذب الأولي والمشاهدات بنفس الأوزان
    const update = (priorMean, priorSigma, obs, lo, hi) => {
      const st = stats(obs);
      if (!st.n || !(priorMean > 0)) return { n: st.n, priorMean: r2(priorMean), postMean: r2(priorMean),
        priorSigma: r2(priorSigma), postSigma: r2(priorSigma), observedMean: st.mean == null ? null : r2(st.mean),
        observedSd: st.sd == null ? null : r2(st.sd), applied: false };
      const postMean = (k * priorMean + st.n * st.mean) / (k + st.n);
      const obsSigma = st.sd == null ? priorSigma : st.sd;
      const postSigma = Math.sqrt((k * priorSigma ** 2 + st.n * obsSigma ** 2) / (k + st.n));
      return { n: st.n, priorMean: r2(priorMean), postMean: r2(clamp(postMean, lo, hi)),
        priorSigma: r2(priorSigma), postSigma: r2(clamp(postSigma, 0, hi)),
        observedMean: r2(st.mean), observedSd: st.sd == null ? null : r2(st.sd), applied: true };
    };
    const demand = update(p.monthlyDemand, p.monthlyDemand * model.shocks.demand.sigma / 100, demandObs, 0, 1e9);
    const cost = update(p.productCost, p.productCost * model.shocks.cost.sigma / 100, costObs, 0, 1e9);
    const returns = update(Math.max(p.returnRatePercent, 0.01), model.shocks.returns.sigma, returnObs, 0, 90);
    const applied = demand.applied || cost.applied || returns.applied;
    const calibratedProject = { ...p };
    const calibratedModel = JSON.parse(JSON.stringify(model));
    if (demand.applied) {
      calibratedProject.monthlyDemand = demand.postMean;
      if (demand.postMean > 0) calibratedModel.shocks.demand.sigma = r2(clamp(demand.postSigma / demand.postMean * 100, 3, 60));
    }
    if (cost.applied) {
      calibratedProject.productCost = cost.postMean;
      if (cost.postMean > 0) calibratedModel.shocks.cost.sigma = r2(clamp(cost.postSigma / cost.postMean * 100, 1, 40));
    }
    if (returns.applied) {
      calibratedProject.returnRatePercent = returns.postMean;
      calibratedModel.shocks.returns.sigma = r2(clamp(returns.postSigma, 0.2, 20));
    }
    return { applied, priorStrengthWeeks: k,
      observations: { demand: demand.n, cost: cost.n, returns: returns.n, weeks: list.length },
      demand, cost, returns, calibratedProject, calibratedModel,
      note: applied
        ? 'معايرة بايزية مبسطة من سجلك الأسبوعي فقط: الأولي (أرقام تقريرك) بوزن ' + k + ' أسبوعًا يمتزج بالمشاهدات؛ كلما زادت الأسابيع غلب الفعلي. لا بيانات خارجية.'
        : 'لا مشاهدات أسبوعية صالحة للمعايرة بعد — الافتراضات موسومة كما هي. سجّل أسابيع (طلبات، وتكلفة وحدة ومرتجعات اختيارية) في التسجيل الأسبوعي.' };
  }
  // ===== مقارنة الاعتماد الذيلي مقابل الاستقلال/الارتباط العادي، نفس البذرة =====
  function tailCopulaComparison(project, planInput, modelInput, opts) {
    const p = Core.normalizeProject(project);
    const model = normalizeProjectModel(p, modelInput);
    const plan = planInput || currentPlan(p);
    const o = opts || {}; const trials = Math.max(4000, Math.round((o.trials || 100000) / 2) * 2);
    const seed = o.seed == null ? 42 : o.seed;
    const strength = o.strength == null ? Math.max(0.6, model.advanced.tail.strength) : o.strength;
    const off = runSimulation(p, plan, { trials, seed, model, sampler: o.sampler, weeklyEntries: o.weeklyEntries, tail: { enabled: false } });
    const on = runSimulation(p, plan, { trials, seed, model, sampler: o.sampler, weeklyEntries: o.weeklyEntries,
      tail: { enabled: true, strength, threshold: model.advanced.tail.threshold } });
    const pick = r => ({ netP5: r.netP5, netP50: r.netP50, netCvar5: r.netCvar5, lossProbability: r.lossProbability, cashNegativeProbability: r.cashNegativeProbability });
    return { trials, seed, strength, threshold: model.advanced.tail.threshold, withoutTail: pick(off), withTail: pick(on),
      delta: { netP5: r2(on.netP5 - off.netP5), netCvar5: r2(on.netCvar5 - off.netCvar5),
        lossProbability: r2(on.lossProbability - off.lossProbability),
        cashNegativeProbability: r2(on.cashNegativeProbability - off.cashNegativeProbability) },
      method: 'اعتماد ذيلي مبسط بنظام صدمة مشتركة: في شهر سوق أسوأ من عتبة ' + model.advanced.tail.threshold + ' انحراف، يهبط الطلب وترتفع التكلفة والصرف معًا بقوة ' + strength + ' — ليس t-copula كاملة ولا قياس سوق؛ قارن الذيلين وقرر إن كنت تتحمل تزامن الأسوأ.' };
  }
  // ===== متانة: أقل ندم أعظمي عبر سيناريوهات ممثلة معلنة =====
  const REGRET_SCENARIOS = [
    { id: 'base', label: 'أساسي', mutate: () => {} },
    { id: 'demandDown', label: 'طلب −20%', mutate: q => { q.monthlyDemand *= 0.8; } },
    { id: 'costUp', label: 'تكلفة +10%', mutate: q => { q.productCost *= 1.1; } },
    { id: 'fxUp', label: 'صرف: تكلفة مستوردة +10%', mutate: (q, m) => { q.productCost *= 1 + 0.1 * m.constraints.fxExposurePercent / 100; } },
    { id: 'competitor', label: 'منافس: طلب −10% وسعر −3%', mutate: q => { q.monthlyDemand *= 0.9; q.sellPrice *= 0.97; } },
    { id: 'adUp', label: 'إعلان +30%', mutate: q => { q.adPerSale *= 1.3; q.marketingBudget *= 1.3; } },
    { id: 'returnsUp', label: 'مرتجعات +5 نقاط', mutate: q => { q.returnRatePercent = clamp(q.returnRatePercent + 5, 0, 90); } },
    { id: 'combined', label: 'مدمج قاسٍ: طلب −15% وتكلفة +8% ومرتجعات +3', mutate: q => { q.monthlyDemand *= 0.85; q.productCost *= 1.08; q.returnRatePercent = clamp(q.returnRatePercent + 3, 0, 90); } },
    { id: 'upside', label: 'صعود طلب +20%', mutate: q => { q.monthlyDemand *= 1.2; } },
  ];
  function minimaxRegret(project, entries, modelInput) {
    const p = Core.normalizeProject(project);
    const model = normalizeProjectModel(p, modelInput);
    const list = (entries || []).filter(e => e && e.plan);
    if (!list.length) return null;
    const payoffs = list.map(e => REGRET_SCENARIOS.map(sc => {
      const q = { ...p }; sc.mutate(q, model);
      return expectedMonthlyNet(q, e.plan);
    }));
    const bestPerScenario = REGRET_SCENARIOS.map((_, si) => Math.max(...payoffs.map(row => row[si])));
    const ranked = list.map((e, i) => {
      const regrets = payoffs[i].map((v, si) => r2(bestPerScenario[si] - v));
      return { label: e.plan.label, plan: e.plan, derived: e.derived || null,
        maxRegret: r2(Math.max(...regrets)), avgRegret: r2(regrets.reduce((a, x) => a + x, 0) / regrets.length),
        worstScenario: REGRET_SCENARIOS[regrets.indexOf(Math.max(...regrets))].label, regrets };
    }).sort((a, b) => a.maxRegret - b.maxRegret || a.avgRegret - b.avgRegret);
    return { scenarios: REGRET_SCENARIOS.map(s => s.label), ranked, chosen: ranked[0],
      method: 'ندم كل خطة في سيناريو = أفضل صافي متوقع بين المرشحات في ذلك السيناريو ناقص صافيها؛ المختارة أقل ندم أعظمي (حماية من أسوأ سيناريو ممثل، لا تعظيم متوسط). سيناريوهات معلنة قابلة للتعديل في الكود/النموذج، ليست توقعات.' };
  }
  // ===== خيارات حقيقية مبسطة: انتظار/توسع/إيقاف بعتباتك، تقريب طبيعي معلن =====
  function normCdfApprox(x) { return 0.5 * (1 + Math.tanh(0.7978845608 * x * (1 + 0.044715 * x * x))); }
  function realOptions(project, planInput, modelInput, opts) {
    const p = Core.normalizeProject(project);
    const model = normalizeProjectModel(p, modelInput);
    const o = opts || {};
    const summary = o.summary || runSimulation(p, planInput || currentPlan(p),
      { trials: o.trials || 50000, seed: o.seed == null ? 42 : o.seed, model, sampler: o.sampler, weeklyEntries: o.weeklyEntries });
    const ro = model.advanced.realOptions;
    const mu = summary.netMean, sd = Math.max(1, summary.netSd);
    const monthlyDiscount = Math.pow(1 + ro.discountRatePercent / 100, 1 / 12) - 1;
    const annuity = months => monthlyDiscount > 0 ? (1 - Math.pow(1 + monthlyDiscount, -months)) / monthlyDiscount : months;
    const remaining = Math.max(0, 12 - ro.waitMonths);
    const discWait = Math.pow(1 + monthlyDiscount, -ro.waitMonths);
    // E[X | X > K] وP(X>K) بتقريب طبيعي على توزيع الصافي الشهري المحاكى
    const condAbove = K => {
      const a = (K - mu) / sd, prob = clamp(1 - normCdfApprox(a), 0, 1);
      const pdf = Math.exp(-a * a / 2) / Math.sqrt(2 * Math.PI);
      return { prob, mean: prob > 1e-9 ? mu + sd * pdf / prob : K };
    };
    const condBelow = K => {
      const a = (K - mu) / sd, prob = clamp(normCdfApprox(a), 0, 1);
      const pdf = Math.exp(-a * a / 2) / Math.sqrt(2 * Math.PI);
      return { prob, mean: prob > 1e-9 ? mu - sd * pdf / prob : K };
    };
    const exp = condAbove(ro.expandThreshold);
    const expandGainMonthly = ro.expandGainPercent / 100 * Math.max(0, exp.mean);
    const expandNpvIfExercised = -ro.expandCost + expandGainMonthly * annuity(remaining);
    const expandOptionValue = r2(discWait * exp.prob * Math.max(0, expandNpvIfExercised));
    const immediateExpandNpv = r2(-ro.expandCost + ro.expandGainPercent / 100 * Math.max(0, mu) * annuity(12));
    const waitValue = r2(expandOptionValue - Math.max(0, immediateExpandNpv));
    const stop = condBelow(ro.stopThreshold);
    const stopSavingMonthly = Math.max(0, -stop.mean);
    const stopNpvIfExercised = -ro.stopCost + stopSavingMonthly * annuity(remaining);
    const stopOptionValue = r2(discWait * stop.prob * Math.max(0, stopNpvIfExercised));
    return { inputs: { ...ro, meanMonthlyNet: mu, sdMonthlyNet: sd, trials: summary.trials },
      expand: { probabilityAboveThreshold: r2(exp.prob * 100), conditionalMeanNet: r2(exp.mean),
        gainMonthlyIfExercised: r2(expandGainMonthly), npvIfExercised: r2(expandNpvIfExercised),
        optionValue: expandOptionValue, immediateNpv: immediateExpandNpv },
      wait: { waitMonths: ro.waitMonths, valueVsImmediateExpand: waitValue,
        verdict: waitValue > 0 ? 'الانتظار ' + ro.waitMonths + ' شهرًا ثم التوسع عند تجاوز العتبة أفضل حسابيًا من التوسع فورًا داخل افتراضاتك.'
          : 'التوسع فورًا (إن كان NPV موجبًا) أفضل حسابيًا من الانتظار داخل افتراضاتك، أو لا قيمة لأي منهما.' },
      stop: { probabilityBelowThreshold: r2(stop.prob * 100), conditionalMeanNet: r2(stop.mean),
        savingMonthlyIfStopped: r2(stopSavingMonthly), optionValue: stopOptionValue },
      method: 'خيارات حقيقية مبسطة: توزيع صافي شهري محاكى يُقرَّب طبيعيًا بمتوسطه وانحرافه، عتبات وتكلفة توسع ونسبة مكسب وخصم من نموذجك قابلة للضبط؛ قيمة خيار = احتمال تجاوز العتبة × NPV عند التنفيذ مخصومًا. تقدير قرار لا سعر سوق.' };
  }
  // ===== مؤشرات Sobol من الدرجة الأولى (Saltelli pick-freeze) على صافي متوقع حتمي =====
  function sobolIndices(project, planInput, opts) {
    const o = opts || {};
    const base = Core.normalizeProject(project);
    const plan = planInput || currentPlan(base);
    const N = clamp(Math.round(o.samples || 512), 64, 4096);
    const k = MORRIS_FACTORS.length;
    const rng = Core.seededRng(o.seed == null ? 42 : o.seed);
    const draw = () => Array.from({ length: k }, () => 0.7 + rng() * 0.6);
    const evalRow = row => {
      const q = { ...base };
      MORRIS_FACTORS.forEach((f, i) => f.apply(q, row[i]));
      return expectedMonthlyNet(q, plan);
    };
    const A = [], B = [], yA = [], yB = [];
    for (let i = 0; i < N; i++) { A.push(draw()); B.push(draw()); }
    for (let i = 0; i < N; i++) { yA.push(evalRow(A[i])); yB.push(evalRow(B[i])); }
    const all = [...yA, ...yB];
    const mean = all.reduce((a, x) => a + x, 0) / all.length;
    const variance = all.reduce((a, x) => a + (x - mean) ** 2, 0) / Math.max(1, all.length - 1);
    const ranked = MORRIS_FACTORS.map((f, fi) => {
      let num = 0;
      for (let i = 0; i < N; i++) {
        const row = [...A[i]]; row[fi] = B[i][fi];
        num += yB[i] * (evalRow(row) - yA[i]);
      }
      const s1 = variance > 0 ? num / N / variance : 0;
      return { id: f.id, label: f.label, firstOrder: r4(s1), sharePercent: r2(clamp(s1, 0, 1) * 100) };
    }).sort((a, b) => b.firstOrder - a.firstOrder);
    return { samples: N, evaluations: N * (k + 2), variance: r2(variance), ranked,
      method: 'مؤشرات Sobol من الدرجة الأولى (Saltelli pick-freeze، ' + N + ' عينة أساسية) على صافي شهري متوقع حتمي بمضاعفات 0.7–1.3؛ الحصة = نسبة تباين الصافي العائدة للرافعة وحدها، والتفاعلات غير موزعة فقد لا يجمع المجموع 100%. ترتيب داخل افتراضاتك.' };
  }
  // ===== حزمة تحليل احتمالات متقدم لواجهة نموذج المشروع =====
  function advancedProbability(project, planInput, modelInput, opts) {
    const p = Core.normalizeProject(project);
    const model = normalizeProjectModel(p, modelInput);
    const plan = planInput || currentPlan(p);
    const o = opts || {};
    const trials = o.trials || 100000, seed = o.seed == null ? 42 : o.seed;
    const calibration = calibrateFromWeekly(p, o.weeklyEntries || [], model);
    const base = runSimulation(p, plan, { trials, seed, model, sampler: o.sampler, weeklyEntries: o.weeklyEntries, goalMonthlyNet: o.goalMonthlyNet });
    return {
      trials, seed, sampler: base.sampler, convergence: base.convergence,
      summary: { netP5: base.netP5, netP50: base.netP50, netP95: base.netP95, netCvar5: base.netCvar5,
        lossProbability: base.lossProbability, cashNegativeProbability: base.cashNegativeProbability,
        minCashP10: base.minCashP10, minCashP50: base.minCashP50, cashP5: base.cashP5, cashP10: base.cashP10,
        netP10: base.netP10, netP90: base.netP90, goal: base.goal,
        jointProfitCashSafePercent: base.jointProfitCashSafePercent,
        capitalRecovery: base.capitalRecovery, negativeCashStreak: base.negativeCashStreak,
        worstMonthNet: base.worstMonthNet },
      losingPatterns: base.losingPatterns,
      calibration: { applied: calibration.applied, observations: calibration.observations,
        demand: calibration.demand, cost: calibration.cost, returns: calibration.returns, note: calibration.note },
      tail: tailCopulaComparison(p, plan, model, { trials, seed, sampler: o.sampler, weeklyEntries: o.weeklyEntries }),
      realOptions: realOptions(p, plan, model, { summary: base }),
      sobol: sobolIndices(p, plan, { seed, samples: o.sobolSamples || 512 }),
    };
  }


  // ===== قطاع v58: مقارنة موردين/قنوات باحتمالات =====
  // بدائل يدخلها المستخدم أو بدائل افتراضية معلنة مشتقة من مدخلاته فقط
  // (حساسية افتراضية، لا أسماء/أرقام سوق). كل بديل: صافي حتمي متوقع +
  // محاكاة بنفس البذرة للمقارنة العادلة، وترتيب بدرجة معلنة لا توصية شراء.
  function supplierChannelCompare(project, planInput, opts) {
    const o = opts || {};
    const base = Core.normalizeProject(project);
    const plan = planInput || currentPlan(base);
    const finite = (v, d) => Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : d;
    if (!(base.sellPrice > 0) || !(base.monthlyDemand > 0)) {
      return { valid: false, alternatives: [], ranked: [],
        note: 'لا مقارنة بعد: المقارنة تحتاج سعر بيع وطلبًا شهريًا من نموذج مشروعك أولًا.' };
    }
    const defaults = [
      { id: 'current', name: 'وضعك الحالي', kind: 'حالي', source: 'مدخلاتك كما هي' },
      { id: 'supplier-cheap-slow', name: 'مورد أرخص وأبطأ (افتراضي معلن)', kind: 'مورد',
        productCost: r2(base.productCost * 0.92), leadTimeDays: clamp(base.leadTimeDays + 7, 1, 365),
        source: 'حساسية افتراضية من مدخلاتك: تكلفة −8% ومهلة +7 أيام — ليست عرض مورد حقيقي' },
      { id: 'supplier-fast', name: 'مورد أسرع وأغلى (افتراضي معلن)', kind: 'مورد',
        productCost: r2(base.productCost * 1.06), leadTimeDays: Math.max(1, Math.round(base.leadTimeDays / 2)),
        source: 'حساسية افتراضية من مدخلاتك: تكلفة +6% ومهلة نصف مهلتك — ليست عرض مورد حقيقي' },
      { id: 'channel-low-fee', name: 'قناة رسوم أقل وتحويل أقل (افتراضي معلن)', kind: 'قناة',
        feePercent: Math.max(0, r2(base.feePercent - 2)), demandFactor: 0.92,
        source: 'حساسية افتراضية من مدخلاتك: رسوم −2 نقطة وطلب −8% — ليست شروط قناة حقيقية' },
      { id: 'channel-high-fee', name: 'قناة رسوم أعلى وتحويل أعلى (افتراضي معلن)', kind: 'قناة',
        feePercent: r2(base.feePercent + 3), demandFactor: 1.1,
        source: 'حساسية افتراضية من مدخلاتك: رسوم +3 نقاط وطلب +10% — ليست شروط قناة حقيقية' },
    ];
    const custom = (Array.isArray(o.alternatives) ? o.alternatives : [])
      .filter(a => a && typeof a === 'object').slice(0, 6)
      .map((a, i) => ({ ...a, id: String(a.id || ('custom-' + (i + 1))).slice(0, 40),
        name: String(a.name || ('بديلك ' + (i + 1))).slice(0, 80),
        kind: ['مورد', 'قناة'].includes(a.kind) ? a.kind : 'بديل',
        source: 'بديل أدخلته أنت على جهازك' }));
    const defs = custom.length ? [defaults[0], ...custom] : defaults;
    const trials = clamp(Math.round(finite(o.trials, 8000) / 2) * 2, 100, 50000);
    const seed = Math.round(finite(o.seed, 58058));
    const baseNet = expectedMonthlyNet(base, plan);
    const alternatives = defs.map(def => {
      const q = { ...base };
      if (def.productCost != null) q.productCost = clamp(finite(def.productCost, base.productCost), 0, 1e12);
      if (def.packaging != null) q.packaging = clamp(finite(def.packaging, base.packaging), 0, 1e12);
      if (def.shipping != null) q.shipping = clamp(finite(def.shipping, base.shipping), 0, 1e12);
      if (def.feePercent != null) q.feePercent = clamp(finite(def.feePercent, base.feePercent), 0, 95);
      if (def.feeFixed != null) q.feeFixed = clamp(finite(def.feeFixed, base.feeFixed), 0, 1e12);
      if (def.returnRatePercent != null) q.returnRatePercent = clamp(finite(def.returnRatePercent, base.returnRatePercent), 0, 95);
      if (def.adPerSale != null) q.adPerSale = clamp(finite(def.adPerSale, base.adPerSale), 0, 1e12);
      if (def.leadTimeDays != null) q.leadTimeDays = clamp(finite(def.leadTimeDays, base.leadTimeDays), 0, 365);
      const demandFactor = clamp(finite(def.demandFactor, 1), 0.05, 4);
      q.monthlyDemand = Math.max(0, base.monthlyDemand * demandFactor);
      const d = derivePlan(q, plan);
      const expectedNet = expectedMonthlyNet(q, plan);
      const summary = runSimulation(q, plan, { trials, seed, light: true });
      const score = planScore(summary, q.capital);
      return { id: def.id, name: def.name, kind: def.kind, source: def.source,
        productCost: r2(q.productCost), feePercent: r2(q.feePercent), feeFixed: r2(q.feeFixed),
        shipping: r2(q.shipping), returnRatePercent: r2(q.returnRatePercent),
        leadTimeDays: r2(q.leadTimeDays), demandFactor: r2(demandFactor),
        expectedDemand: d.expectedDemand, profitUnit: d.profitUnit,
        reorderPoint: d.reorderPoint, safetyStock: d.safetyStock,
        expectedNet, deltaVsCurrent: r2(expectedNet - baseNet),
        medianNet: summary.netP50, worst5Net: summary.netP5,
        lossProbability: summary.lossProbability,
        cashNegativeProbability: summary.cashNegativeProbability,
        stockoutMonthRate: summary.stockoutMonthRate,
        score: Number.isFinite(score) ? score : null };
    });
    const ranked = [...alternatives].sort((a, b) =>
      (b.score == null ? -Infinity : b.score) - (a.score == null ? -Infinity : a.score));
    ranked.forEach((a, i) => { a.rank = i + 1; });
    const bestExpected = [...alternatives].sort((a, b) => b.expectedNet - a.expectedNet)[0];
    const safest = [...alternatives].sort((a, b) =>
      a.cashNegativeProbability - b.cashNegativeProbability ||
      a.lossProbability - b.lossProbability)[0];
    return { valid: true, trials, seed, baseNet, alternatives, ranked,
      bestByScore: ranked[0] || null, bestExpected, safest,
      custom: custom.length > 0,
      criteria: 'الترتيب بدرجة معلنة: وسيط الصافي وأسوأ 5% وأفضل 5% بأوزان هدفك في نموذج المشروع، ناقص عقوبة احتمال النقد السالب — نفس درجة بحث أفضل خطة.',
      assumptions: 'كل بديل يُحاكى بنفس البذرة وعدد الاحتمالات (' + trials + ') للمقارنة العادلة، وبقية مدخلاتك ثابتة. البدائل الافتراضية حساسية مشتقة من أرقامك لا عروض سوق.',
      limits: 'ترتيب إرشادي داخل افتراضاتك لا توصية شراء أو تعاقد ملزمة؛ تحقق من السعر والمهلة والمرتجعات والجودة وشروط الدفع عند المورد أو القناة فعليًا قبل أي التزام.',
      note: 'مقارنة موردين/قنوات بصافي متوقع واحتمالات خسارة ونقد سالب لكل بديل، لا بسعر الشراء أو الرسوم وحدها.' };
  }

  // ===== قطاع v59: توظيف/طاقة باحتمالات =====
  // طاقة حالية من مدخلاتك (وحدة/شهر وطلب/يوم) وبدائل توظيف افتراضية معلنة
  // مشتقة من ربحك وطاقتك فقط — لا رواتب سوق مختلقة — أو بديلك الحقيقي
  // (راتب/طاقة إضافية/تدريب). كل بديل: صافي حتمي + محاكاة بنفس البذرة،
  // نقطة تعادل طلبات للراتب، وزمن استرداد التدريب. لا توصية توظيف ملزمة.
  function staffingCapacity(project, planInput, opts) {
    const o = opts || {};
    const base = Core.normalizeProject(project);
    const plan = planInput || currentPlan(base);
    const d = derivePlan(base, plan);
    const finite = (v, fb) => Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : fb;
    if (!(d.sellPrice > 0) || !(d.expectedDemand > 0) || d.profitUnit == null) {
      return { valid: false, alternatives: [], ranked: [],
        note: 'لا مقارنة توظيف بعد: تحتاج سعر بيع وطلبًا شهريًا وربح وحدة قابلًا للحساب من نموذج مشروعك أولًا.' };
    }
    const capacityDeclared = base.capacity > 0;
    const capacityMonthly = capacityDeclared ? base.capacity : d.expectedDemand;
    const servedUnits = Math.min(d.expectedDemand, capacityMonthly);
    const unservedUnits = Math.max(0, d.expectedDemand - capacityMonthly);
    const grossMonthlyProfit = Math.max(0, servedUnits * Math.max(0, d.profitUnit));
    const mk = (id, name, salaryShare, extraShare, trainingShare, source) => {
      const salaryMonthly = r2(grossMonthlyProfit * salaryShare);
      return { id, name, kind: 'توظيف', salaryMonthly,
        extraCapacityMonthly: r2(capacityMonthly * extraShare),
        trainingCost: r2(salaryMonthly * trainingShare), source };
    };
    const defaults = [
      { id: 'current', name: 'طاقتك الحالية', kind: 'حالي', salaryMonthly: 0,
        extraCapacityMonthly: 0, trainingCost: 0, source: 'مدخلاتك كما هي' },
      mk('hire-part', 'مساعد جزئي (افتراضي معلن)', 0.10, 0.25, 0.5,
        'حساسية افتراضية من مدخلاتك: راتب 10% من ربحك الشهري الإجمالي وطاقة +25% وتدريب نصف راتب — ليس راتب سوق'),
      mk('hire-full', 'موظف كامل (افتراضي معلن)', 0.20, 0.50, 1,
        'حساسية افتراضية من مدخلاتك: راتب 20% من ربحك الشهري الإجمالي وطاقة +50% وتدريب راتب شهر — ليس راتب سوق'),
      mk('hire-shift', 'وردية إضافية (افتراضي معلن)', 0.15, 0.35, 0.25,
        'حساسية افتراضية من مدخلاتك: راتب 15% من ربحك الشهري الإجمالي وطاقة +35% وتدريب ربع راتب — ليس راتب سوق'),
    ];
    const custom = (Array.isArray(o.alternatives) ? o.alternatives : [])
      .filter(a => a && typeof a === 'object').slice(0, 6)
      .map((a, i) => ({ id: String(a.id || ('custom-hire-' + (i + 1))).slice(0, 40),
        name: String(a.name || ('بديل توظيفك ' + (i + 1))).slice(0, 80), kind: 'توظيف',
        salaryMonthly: clamp(finite(a.salaryMonthly, 0), 0, 1e12),
        extraCapacityMonthly: clamp(finite(a.extraCapacityMonthly, 0), 0, 1e9),
        trainingCost: clamp(finite(a.trainingCost, 0), 0, 1e12),
        source: 'بديل توظيف أدخلته أنت على جهازك' }));
    const defs = custom.length ? [defaults[0], ...custom] : defaults;
    const trials = clamp(Math.round(finite(o.trials, 8000) / 2) * 2, 100, 50000);
    const seed = Math.round(finite(o.seed, 59059));
    const baseNet = expectedMonthlyNet(base, plan);
    const alternatives = defs.map(def => {
      const salaryMonthly = clamp(finite(def.salaryMonthly, 0), 0, 1e12);
      const extraCapacityMonthly = clamp(finite(def.extraCapacityMonthly, 0), 0, 1e9);
      const trainingCost = clamp(finite(def.trainingCost, 0), 0, 1e12);
      const newCapacityMonthly = capacityMonthly + extraCapacityMonthly;
      const q = { ...base, capacity: newCapacityMonthly,
        fixedMonthly: base.fixedMonthly + salaryMonthly,
        capital: Math.max(0, base.capital - trainingCost) };
      const expectedNet = expectedMonthlyNet(q, plan);
      const deltaVsCurrent = r2(expectedNet - baseNet);
      const servedAfter = Math.min(d.expectedDemand, newCapacityMonthly);
      const incrementalServed = Math.max(0, servedAfter - servedUnits);
      const breakEvenOrdersMonthly = d.profitUnit > 0 && salaryMonthly > 0
        ? Math.ceil(salaryMonthly / d.profitUnit) : (salaryMonthly > 0 ? null : 0);
      const neededExtraDemand = breakEvenOrdersMonthly == null ? null
        : Math.max(0, breakEvenOrdersMonthly - incrementalServed);
      const summary = runSimulation(q, plan, { trials, seed, light: true });
      const score = planScore(summary, q.capital);
      return { id: def.id, name: def.name, kind: def.kind, source: def.source,
        salaryMonthly: r2(salaryMonthly), extraCapacityMonthly: r2(extraCapacityMonthly),
        extraCapacityDaily: r2(extraCapacityMonthly / 30), trainingCost: r2(trainingCost),
        newCapacityMonthly: r2(newCapacityMonthly), newCapacityDaily: r2(newCapacityMonthly / 30),
        utilizationAfterPercent: newCapacityMonthly > 0 ? r2(d.expectedDemand / newCapacityMonthly * 100) : null,
        servedUnits: r2(servedAfter), unservedAfter: r2(Math.max(0, d.expectedDemand - newCapacityMonthly)),
        incrementalServedUnits: r2(incrementalServed),
        breakEvenOrdersMonthly,
        breakEvenOrdersDaily: breakEvenOrdersMonthly == null ? null : r2(breakEvenOrdersMonthly / 30),
        requiredDemandGrowthPercent: neededExtraDemand == null ? null
          : r2(neededExtraDemand / d.expectedDemand * 100),
        paybackMonths: deltaVsCurrent > 0 ? r2(trainingCost / deltaVsCurrent) : null,
        expectedNet, deltaVsCurrent,
        medianNet: summary.netP50, worst5Net: summary.netP5,
        lossProbability: summary.lossProbability,
        cashNegativeProbability: summary.cashNegativeProbability,
        score: Number.isFinite(score) ? score : null,
        verdict: def.id === 'current'
          ? (unservedUnits > 0 ? 'طاقتك الحالية تترك طلبًا غير مخدوم على مدخلاتك.'
            : 'طاقتك الحالية تغطي طلبك المتوقع على مدخلاتك.')
          : deltaVsCurrent > 0
            ? 'يغطي راتبه من طلب كان ضائعًا أو نمو متوقع داخل افتراضاتك — تحقق من الطلب الفعلي قبل التوظيف.'
            : 'لا يغطي راتبه بالطلب الحالي وحده؛ يحتاج طلبًا إضافيًا فوق الحالي كما في نقطة التعادل.' };
    });
    const ranked = [...alternatives].sort((a, b) =>
      (b.score == null ? -Infinity : b.score) - (a.score == null ? -Infinity : a.score));
    ranked.forEach((a, i) => { a.rank = i + 1; });
    const bestExpected = [...alternatives].sort((a, b) => b.expectedNet - a.expectedNet)[0];
    const safest = [...alternatives].sort((a, b) =>
      a.cashNegativeProbability - b.cashNegativeProbability ||
      a.lossProbability - b.lossProbability)[0];
    return { valid: true, trials, seed, baseNet, alternatives, ranked,
      bestByScore: ranked[0] || null, bestExpected, safest,
      custom: custom.length > 0,
      currentCapacity: { monthly: r2(capacityMonthly), daily: r2(capacityMonthly / 30),
        declared: capacityDeclared, expectedDemand: r2(d.expectedDemand),
        expectedDemandDaily: r2(d.expectedDemand / 30),
        utilizationPercent: capacityMonthly > 0 ? r2(d.expectedDemand / capacityMonthly * 100) : null,
        servedUnits: r2(servedUnits), unservedUnits: r2(unservedUnits),
        profitUnit: d.profitUnit, grossMonthlyProfit: r2(grossMonthlyProfit) },
      criteria: 'الترتيب بدرجة معلنة: وسيط الصافي وأسوأ 5% وأفضل 5% بأوزان هدفك في نموذج المشروع، ناقص عقوبة احتمال النقد السالب — نفس درجة بحث أفضل خطة ومقارنة الموردين.',
      assumptions: 'كل بديل يُحاكى بنفس البذرة وعدد الاحتمالات (' + trials + ')، والراتب يُضاف لمصاريفك الثابتة والتدريب يُخصم من رأس مالك مرة واحدة والطاقة الإضافية ترفع سقف المبيعات، وبقية مدخلاتك ثابتة.' +
        (capacityDeclared ? '' : ' لم تعلن طاقة شهرية، فافترضنا طاقتك الحالية تساوي طلبك المتوقع — أدخل طاقتك الحقيقية في نموذج المشروع لقراءة أدق.'),
      limits: 'ترتيب إرشادي داخل افتراضاتك لا توصية توظيف أو تعاقد ملزمة؛ التوظيف لا يخلق طلبًا وحده، والرواتب الافتراضية مشتقة من ربحك لا من سوق العمل — تحقق من الراتب والطاقة الفعلية والإنتاجية وقوانين العمل قبل أي التزام.',
      note: 'توظيف/طاقة بصافي متوقع واحتمالات ونقطة تعادل طلبات للراتب وزمن استرداد التدريب، لا بالراتب وحده.' };
  }

  // ===== قطاع v60: فرع ثانٍ/منتج جديد باحتمالات =====
  // بدائل توسع افتراضية معلنة مشتقة من مدخلاتك فقط (تكلفة فتح وثابت إضافي
  // وطلب جديد وأكل من الحالي كنسب معلنة من ربحك وطلبك) — لا أرقام سوق —
  // أو بديلك الحقيقي. كل بديل: صافي إضافي حتمي + محاكاة بنفس البذرة،
  // تعادل طلبات للثابتات الجديدة، واسترداد تكلفة الفتح. لا توصية فتح ملزمة.
  function expansionCompare(project, planInput, opts) {
    const o = opts || {};
    const base = Core.normalizeProject(project);
    const plan = planInput || currentPlan(base);
    const d = derivePlan(base, plan);
    const finite = (v, fb) => Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : fb;
    if (!(d.sellPrice > 0) || !(d.expectedDemand > 0) || d.profitUnit == null) {
      return { valid: false, alternatives: [], ranked: [],
        note: 'لا مقارنة توسع بعد: تحتاج سعر بيع وطلبًا شهريًا وربح وحدة قابلًا للحساب من نموذج مشروعك أولًا.' };
    }
    const servedUnits = Math.min(d.expectedDemand, base.capacity > 0 ? base.capacity : d.expectedDemand);
    const grossMonthlyProfit = Math.max(0, servedUnits * Math.max(0, d.profitUnit));
    const mk = (id, name, kind, openShare, fixedShare, mktShare, demandShare, cannibal, source) => ({
      id, name, kind,
      openingCost: r2(grossMonthlyProfit * openShare),
      extraFixedMonthly: r2(grossMonthlyProfit * fixedShare),
      extraMarketingMonthly: r2((base.marketingBudget > 0 ? base.marketingBudget : grossMonthlyProfit * 0.2) * mktShare),
      newDemandUnits: r2(d.expectedDemand * demandShare),
      cannibalizationPercent: cannibal, source });
    const defaults = [
      { id: 'current', name: 'وضعك الحالي بلا توسع', kind: 'حالي', openingCost: 0,
        extraFixedMonthly: 0, extraMarketingMonthly: 0, newDemandUnits: 0,
        cannibalizationPercent: 0, source: 'مدخلاتك كما هي' },
      mk('product-light', 'منتج جديد خفيف (افتراضي معلن)', 'منتج جديد', 1, 0.05, 0.1, 0.2, 10,
        'حساسية افتراضية من مدخلاتك: فتح بقدر ربح شهر إجمالي، ثابت إضافي 5% منه، تسويق إضافي 10% من ميزانيتك، طلب جديد +20% من طلبك وأكل 10% منه من الحالي — ليست دراسة سوق'),
      mk('branch-small', 'فرع ثانٍ صغير (افتراضي معلن)', 'فرع ثانٍ', 2, 0.2, 0.5, 0.5, 20,
        'حساسية افتراضية من مدخلاتك: فتح بقدر ربح شهرين إجماليين، ثابت إضافي 20% من ربح شهر، تسويق إضافي 50% من ميزانيتك، طلب جديد +50% من طلبك وأكل 20% منه من الحالي — ليست دراسة سوق'),
      mk('branch-big', 'فرع/منتج موسّع (افتراضي معلن)', 'فرع ثانٍ', 4, 0.4, 1, 1, 30,
        'حساسية افتراضية من مدخلاتك: فتح بقدر ربح 4 أشهر إجمالية، ثابت إضافي 40% من ربح شهر، تسويق إضافي بقدر ميزانيتك، طلب جديد +100% من طلبك وأكل 30% منه من الحالي — ليست دراسة سوق'),
    ];
    const custom = (Array.isArray(o.alternatives) ? o.alternatives : [])
      .filter(a => a && typeof a === 'object').slice(0, 6)
      .map((a, i) => ({ id: String(a.id || ('custom-expansion-' + (i + 1))).slice(0, 40),
        name: String(a.name || ('بديل توسعك ' + (i + 1))).slice(0, 80),
        kind: ['فرع ثانٍ', 'منتج جديد'].includes(a.kind) ? a.kind : 'توسع',
        openingCost: clamp(finite(a.openingCost, 0), 0, 1e12),
        extraFixedMonthly: clamp(finite(a.extraFixedMonthly, 0), 0, 1e12),
        extraMarketingMonthly: clamp(finite(a.extraMarketingMonthly, 0), 0, 1e12),
        newDemandUnits: clamp(finite(a.newDemandUnits, 0), 0, 1e9),
        cannibalizationPercent: clamp(finite(a.cannibalizationPercent, 0), 0, 100),
        source: 'بديل توسع أدخلته أنت على جهازك' }));
    const defs = custom.length ? [defaults[0], ...custom] : defaults;
    const trials = clamp(Math.round(finite(o.trials, 8000) / 2) * 2, 100, 50000);
    const seed = Math.round(finite(o.seed, 60060));
    const baseNet = expectedMonthlyNet(base, plan);
    const alternatives = defs.map(def => {
      const openingCost = clamp(finite(def.openingCost, 0), 0, 1e12);
      const extraFixedMonthly = clamp(finite(def.extraFixedMonthly, 0), 0, 1e12);
      const extraMarketingMonthly = clamp(finite(def.extraMarketingMonthly, 0), 0, 1e12);
      const newDemandUnits = clamp(finite(def.newDemandUnits, 0), 0, 1e9);
      const cannibalizationPercent = clamp(finite(def.cannibalizationPercent, 0), 0, 100);
      const cannibalizedUnits = r2(newDemandUnits * cannibalizationPercent / 100);
      const netNewUnits = r2(newDemandUnits - cannibalizedUnits);
      const totalDemandAfter = r2(d.expectedDemand + netNewUnits);
      const demandScale = d.expectedDemand > 0 ? totalDemandAfter / d.expectedDemand : 1;
      const capacityAfter = base.capacity > 0 ? r2(base.capacity + newDemandUnits) : null;
      const q = { ...base,
        monthlyDemand: Math.max(0, base.monthlyDemand * demandScale),
        capacity: capacityAfter == null ? base.capacity : capacityAfter,
        fixedMonthly: base.fixedMonthly + extraFixedMonthly,
        marketingBudget: base.marketingBudget + extraMarketingMonthly,
        capital: base.capital - openingCost };
      const expectedNet = expectedMonthlyNet(q, plan);
      const deltaVsCurrent = r2(expectedNet - baseNet);
      const extraMonthlyCosts = r2(extraFixedMonthly + extraMarketingMonthly);
      const breakEvenNetUnits = d.profitUnit > 0 && extraMonthlyCosts > 0
        ? Math.ceil(extraMonthlyCosts / d.profitUnit) : (extraMonthlyCosts > 0 ? null : 0);
      const breakEvenNewDemandUnits = breakEvenNetUnits == null || cannibalizationPercent >= 100
        ? null : Math.ceil(breakEvenNetUnits / (1 - cannibalizationPercent / 100));
      const overCapital = openingCost > 0 && openingCost > base.capital;
      const summary = runSimulation(q, plan, { trials, seed, light: true });
      const score = planScore(summary, q.capital);
      return { id: def.id, name: def.name, kind: def.kind, source: def.source,
        openingCost: r2(openingCost), extraFixedMonthly: r2(extraFixedMonthly),
        extraMarketingMonthly: r2(extraMarketingMonthly), extraMonthlyCosts,
        newDemandUnits: r2(newDemandUnits), cannibalizationPercent: r2(cannibalizationPercent),
        cannibalizedUnits, netNewUnits, totalDemandAfter, capacityAfter,
        capitalAfterOpening: r2(base.capital - openingCost), overCapital,
        breakEvenNetUnits, breakEvenNewDemandUnits,
        requiredDemandGrowthPercent: breakEvenNewDemandUnits == null ? null
          : r2(breakEvenNewDemandUnits / d.expectedDemand * 100),
        paybackMonths: deltaVsCurrent > 0 ? r2(openingCost / deltaVsCurrent) : null,
        expectedNet, deltaVsCurrent, incrementalNet: deltaVsCurrent,
        medianNet: summary.netP50, worst5Net: summary.netP5,
        lossProbability: summary.lossProbability,
        cashNegativeProbability: summary.cashNegativeProbability,
        score: Number.isFinite(score) ? score : null,
        verdict: def.id === 'current'
          ? 'بلا توسع: صافيك واحتمالاتك كما في تحليلك الحالي.'
          : deltaVsCurrent > 0 && overCapital
            ? 'صافي إضافي موجب داخل افتراضاتك، لكن تكلفة الفتح فوق رأس مالك المعلن — السيولة أولًا قبل أي فتح.'
            : deltaVsCurrent > 0
              ? 'يغطي ثابتاته الجديدة من الطلب الصافي بعد الأكل داخل افتراضاتك — تحقق من الطلب الجديد فعليًا قبل الفتح.'
              : 'لا يغطي ثابتاته الجديدة بالطلب الصافي بعد الأكل؛ يحتاج طلبًا جديدًا فوق المتوقع كما في تعادل الطلبات.' };
    });
    const ranked = [...alternatives].sort((a, b) =>
      (b.score == null ? -Infinity : b.score) - (a.score == null ? -Infinity : a.score));
    ranked.forEach((a, i) => { a.rank = i + 1; });
    const bestExpected = [...alternatives].sort((a, b) => b.expectedNet - a.expectedNet)[0];
    const safest = [...alternatives].sort((a, b) =>
      a.cashNegativeProbability - b.cashNegativeProbability ||
      a.lossProbability - b.lossProbability)[0];
    return { valid: true, trials, seed, baseNet, alternatives, ranked,
      bestByScore: ranked[0] || null, bestExpected, safest,
      custom: custom.length > 0,
      currentBase: { expectedDemand: r2(d.expectedDemand), servedUnits: r2(servedUnits),
        profitUnit: d.profitUnit, grossMonthlyProfit: r2(grossMonthlyProfit),
        capital: r2(base.capital), fixedMonthly: r2(base.fixedMonthly),
        marketingBudget: r2(base.marketingBudget) },
      criteria: 'الترتيب بدرجة معلنة: وسيط الصافي وأسوأ 5% وأفضل 5% بأوزان هدفك في نموذج المشروع، ناقص عقوبة احتمال النقد السالب — نفس درجة بحث أفضل خطة والمقارنات السابقة.',
      assumptions: 'كل بديل يُحاكى بنفس البذرة وعدد الاحتمالات (' + trials + ')، والطلب الصافي بعد الأكل يُضاف لطلبك، والثابت والتسويق الإضافيان شهريان، وتكلفة الفتح تُخصم من رأس مالك مرة واحدة، وبقية مدخلاتك ثابتة. البدائل الافتراضية حساسية مشتقة من أرقامك لا دراسة سوق أو موقع.',
      limits: 'ترتيب إرشادي داخل افتراضاتك لا توصية فتح أو إطلاق ملزمة؛ الطلب الجديد والأكل من الحالي افتراضان يجب إثباتهما بتجربة/طلبات مسبقة، وتحقق من الإيجار والتراخيص والمخزون والتشغيل قبل أي التزام.',
      note: 'فرع ثانٍ/منتج جديد بصافي إضافي بعد الأكل من الحالي واحتمالات وتعادل طلبات واسترداد تكلفة فتح، لا بحجم الطلب الجديد وحده.' };
  }

  // ===== قطاع v61: تنبيهات استباقية باحتمالات =====
  // رصد عتبات معلنة من مدخلاتك ونتائج المحركات القائمة (محاكاة، قوالب،
  // خطة/فعلي، توسع) قبل وقوع الضيق لا بعده. كل تنبيه: سبب رقمي، عتبة،
  // إجراء مقترح بموافقتك وموعد مراجعة. لا إرسال خارجي تلقائي لأي تنبيه
  // ولا تنفيذ تلقائي لأي إجراء — التنبيه يظهر في المنصة والمذكرة فقط.
  const ALERT_THRESHOLDS = {
    cashNegativeWarnPercent: 10, cashNegativeHighPercent: 20,
    lossWarnPercent: 15, lossHighPercent: 35,
    attainmentWarnPercent: 90, attainmentHighPercent: 70,
    reorderSoonDays: 7, capacityWarnPercent: 90,
    goalWarnPercent: 50, recoveryWarnPercent: 50,
    cashStreakWarnPercent: 20,
  };
  function proactiveAlerts(project, planInput, opts) {
    const o = opts || {};
    const base = Core.normalizeProject(project);
    const plan = planInput || currentPlan(base);
    const d = derivePlan(base, plan);
    const finite = (v, fb) => Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : fb;
    const thIn = (o.thresholds && typeof o.thresholds === 'object') ? o.thresholds : {};
    const th = {};
    Object.keys(ALERT_THRESHOLDS).forEach(k => {
      th[k] = clamp(finite(thIn[k], ALERT_THRESHOLDS[k]), 0, 1000);
    });
    if (!(d.sellPrice > 0) || !(d.expectedDemand > 0) || d.profitUnit == null) {
      return { valid: false, alerts: [], counts: { high: 0, medium: 0, low: 0, total: 0 },
        thresholds: th, externalSend: false,
        note: 'لا تنبيهات بعد: الرصد يحتاج سعر بيع وطلبًا شهريًا وربح وحدة قابلًا للحساب من نموذج مشروعك أولًا.' };
    }
    const todayMs = (() => {
      const t = Date.parse(String(o.today || ''));
      return Number.isFinite(t) ? t : null;
    })();
    const reviewDate = days => todayMs == null ? null
      : new Date(todayMs + days * 86400000).toISOString().slice(0, 10);
    const alerts = [];
    const add = a => alerts.push({ requiresApproval: true, externalSend: false,
      reviewDate: reviewDate(a.reviewInDays), ...a });
    const expectedNet = expectedMonthlyNet(base, plan);

    // --- احتمالات المحاكاة: ملخص مُمرَّر من الواجهة أو محاكاة ببذرة معلنة ---
    let summary = (o.summary && typeof o.summary === 'object') ? o.summary : null;
    let summarySource = 'ملخص تحليل ذكاء القرار الحالي';
    if (!summary) {
      const trials = clamp(Math.round(finite(o.trials, 20000) / 2) * 2, 100, 100000);
      const sim = runSimulation(base, plan, { trials, seed: Math.round(finite(o.seed, 61061)),
        weeklyEntries: o.weeklyEntries || [], goalMonthlyNet: o.goalMonthlyNet, light: true });
      summary = { netP5: sim.netP5, netP50: sim.netP50, lossProbability: sim.lossProbability,
        cashNegativeProbability: sim.cashNegativeProbability, goal: sim.goal,
        capitalRecovery: sim.capitalRecovery, negativeCashStreak: sim.negativeCashStreak };
      summarySource = 'محاكاة ' + trials + ' احتمال ببذرة ثابتة داخل الرصد';
    }
    const pctVal = v => v == null || !Number.isFinite(Number(v)) ? null
      : clamp(r2(Number(v)), 0, 100);
    const cashP = pctVal(summary.cashNegativeProbability);
    if (cashP != null && cashP > th.cashNegativeWarnPercent) {
      const high = cashP > th.cashNegativeHighPercent;
      add({ id: 'cash-negative', category: 'سيولة',
        severity: high ? 'عالٍ' : 'متوسط', severityRank: high ? 3 : 2,
        score: r2(cashP / Math.max(1, th.cashNegativeHighPercent)),
        title: 'احتمال نقد سالب فوق عتبة السيولة',
        reason: 'احتمال نقد سالب ' + cashP + '% في المحاكاة، فوق عتبة ' +
          (high ? 'الخطر ' + th.cashNegativeHighPercent : 'الحذر ' + th.cashNegativeWarnPercent) + '% المعلنة.',
        observed: { value: cashP, unit: '%' },
        threshold: { label: 'عتبة خطر السيولة', value: th.cashNegativeHighPercent, unit: '%' },
        action: 'ابنِ احتياطي نقدي وخفف مخزونًا أو صرفًا قبل أي توسع، ثم أعد التحليل.',
        reviewInDays: high ? 7 : 14, source: summarySource });
    }
    const lossP = pctVal(summary.lossProbability);
    if (lossP != null && lossP > th.lossWarnPercent) {
      const high = lossP > th.lossHighPercent;
      add({ id: 'loss-probability', category: 'ربحية',
        severity: high ? 'عالٍ' : 'متوسط', severityRank: high ? 3 : 2,
        score: r2(lossP / Math.max(1, th.lossHighPercent)),
        title: 'احتمال شهر خاسر فوق العتبة',
        reason: 'احتمال شهر خاسر ' + lossP + '% في المحاكاة، فوق عتبة ' +
          (high ? 'الخطر ' + th.lossHighPercent : 'الحذر ' + th.lossWarnPercent) + '% المعلنة.',
        observed: { value: lossP, unit: '%' },
        threshold: { label: 'عتبة خطر الخسارة', value: th.lossHighPercent, unit: '%' },
        action: 'راجع أكبر عامل حساسية (سعر/تكلفة/طلب) وعالجه قبل زيادة التزامات ثابتة.',
        reviewInDays: high ? 7 : 14, source: summarySource });
    }
    if (expectedNet < 0) {
      add({ id: 'expected-net-negative', category: 'ربحية',
        severity: 'عالٍ', severityRank: 3, score: 2,
        title: 'الصافي الشهري المتوقع سالب',
        reason: 'الصافي الشهري المتوقع ' + expectedNet + ' ج.م على مدخلاتك وخطتك الحالية.',
        observed: { value: expectedNet, unit: 'ج.م/شهر' },
        threshold: { label: 'حد التعادل', value: 0, unit: 'ج.م/شهر' },
        action: 'ارفع السعر أو خفّض التكلفة/الثابت، أو ارفع الطلب، حتى يعبر الصافي المتوقع الصفر.',
        reviewInDays: 7, source: 'الصافي الحتمي المتوقع من نموذجك' });
    }
    // تعادل غير مغطى: طلبك المتوقع لا يغطي وحدات تعادل الثابت والتسويق
    const fixedTotal = Math.max(0, base.fixedMonthly) + Math.max(0, d.marketingBudget);
    const breakEvenUnits = d.profitUnit > 0 && fixedTotal > 0
      ? Math.ceil(fixedTotal / d.profitUnit) : (fixedTotal > 0 ? null : 0);
    if (breakEvenUnits != null && breakEvenUnits > 0 && d.expectedDemand < breakEvenUnits) {
      const coverage = r2(d.expectedDemand / breakEvenUnits * 100);
      add({ id: 'break-even-uncovered', category: 'تعادل',
        severity: coverage < 70 ? 'عالٍ' : 'متوسط', severityRank: coverage < 70 ? 3 : 2,
        score: r2(breakEvenUnits / Math.max(1, d.expectedDemand)),
        title: 'طلبك المتوقع لا يغطي نقطة التعادل',
        reason: 'تعادل الثابت والتسويق يحتاج ' + breakEvenUnits + ' وحدة/شهر، وطلبك المتوقع ' +
          r2(d.expectedDemand) + ' وحدة/شهر — تغطية ' + coverage + '% فقط.',
        observed: { value: coverage, unit: '%' },
        threshold: { label: 'تغطية تعادل كاملة', value: 100, unit: '%' },
        action: 'ارفع الطلب أو ربح الوحدة، أو خفّض الثابت والتسويق، حتى تصل التغطية إلى 100%.',
        reviewInDays: 14, source: 'ربح وحدتك وثابتك وتسويقك كما أدخلتها' });
    }
    const goalP = summary.goal ? pctVal(summary.goal.probabilityPercent) : null;
    if (goalP != null && goalP < th.goalWarnPercent) {
      add({ id: 'goal-unlikely', category: 'هدف',
        severity: 'متوسط', severityRank: 2, score: r2((100 - goalP) / 100),
        title: 'احتمال بلوغ هدفك الشهري تحت النصف',
        reason: 'احتمال بلوغ هدف ' + r2(finite(summary.goal.targetMonthlyNet, 0)) +
          ' ج.م هو ' + goalP + '% فقط في المحاكاة.',
        observed: { value: goalP, unit: '%' },
        threshold: { label: 'عتبة احتمال الهدف', value: th.goalWarnPercent, unit: '%' },
        action: 'اجعل الهدف مرحليًا أصغر أو حرّك رافعة (سعر/تكلفة/طلب) ثم أعد التحليل.',
        reviewInDays: 14, source: summarySource });
    }
    const recP = summary.capitalRecovery ? pctVal(summary.capitalRecovery.byMonth6Percent) : null;
    if (recP != null && base.capital > 0 && recP < th.recoveryWarnPercent) {
      add({ id: 'capital-recovery-slow', category: 'سيولة',
        severity: 'متوسط', severityRank: 2, score: r2((100 - recP) / 100),
        title: 'استرداد رأس المال خلال 6 أشهر غير مرجح',
        reason: 'احتمال استرداد رأس مالك المعلن (' + r2(base.capital) +
          ' ج.م) خلال 6 أشهر هو ' + recP + '% فقط.',
        observed: { value: recP, unit: '%' },
        threshold: { label: 'عتبة احتمال الاسترداد', value: th.recoveryWarnPercent, unit: '%' },
        action: 'خفّض رأس المال المجمّد في مخزون أو ارفع الصافي الشهري قبل التزام جديد.',
        reviewInDays: 30, source: summarySource });
    }
    const streakP = summary.negativeCashStreak
      ? pctVal(summary.negativeCashStreak.probAtLeast2Percent) : null;
    if (streakP != null && streakP > th.cashStreakWarnPercent) {
      add({ id: 'cash-streak', category: 'سيولة',
        severity: 'متوسط', severityRank: 2, score: r2(streakP / Math.max(1, th.cashStreakWarnPercent)),
        title: 'تتابع أشهر تحت حد النقد محتمل',
        reason: 'احتمال شهرين متتاليين تحت حد النقد ' + streakP +
          '% — التتابع أخطر من شهر منفرد لأن الالتزامات تتراكم.',
        observed: { value: streakP, unit: '%' },
        threshold: { label: 'عتبة تتابع النقد', value: th.cashStreakWarnPercent, unit: '%' },
        action: 'رتّب مواعيد الدفع والتحصيل وابنِ احتياطيًا يغطي شهرين لا شهرًا واحدًا.',
        reviewInDays: 14, source: summarySource });
    }

    // --- مخزون وإعادة طلب من القوالب ---
    const templates = sectorTemplates(base, plan);
    if (templates.valid) {
      const r = templates.reorder;
      if (r.orderNow) {
        add({ id: 'reorder-now', category: 'مخزون',
          severity: 'عالٍ', severityRank: 3, score: 2,
          title: 'مخزونك عند نقطة إعادة الطلب أو تحتها',
          reason: 'مخزونك الحالي ' + r.currentStock + ' وحدة ونقطة إعادة الطلب ' +
            r.reorderPoint + ' وحدة (مهلة ' + r.leadTimeDays + ' يوم، تغطية ' + r.daysCover + ' يوم).',
          observed: { value: r.currentStock, unit: 'وحدة' },
          threshold: { label: 'نقطة إعادة الطلب', value: r.reorderPoint, unit: 'وحدة' },
          action: 'راجع طلب ' + r.suggestedQty + ' وحدة بقيمة ' + r.orderValue +
            ' ج.م بموافقتك، وقارنها بنقدك المتاح قبل الطلب.',
          reviewInDays: 3, source: 'قالب إعادة طلب مخزون على مدخلاتك' });
      } else if (r.daysUntilReorder != null && r.daysUntilReorder <= th.reorderSoonDays) {
        add({ id: 'reorder-soon', category: 'مخزون',
          severity: 'متوسط', severityRank: 2,
          score: r2(1 - r.daysUntilReorder / Math.max(1, th.reorderSoonDays + 1)),
          title: 'إعادة طلب المخزون قريبة',
          reason: 'ستصل لنقطة إعادة الطلب (' + r.reorderPoint + ' وحدة) بعد نحو ' +
            r.daysUntilReorder + ' يوم بالطلب الحالي، ومخزونك الآن ' + r.currentStock + ' وحدة.',
          observed: { value: r.daysUntilReorder, unit: 'يوم' },
          threshold: { label: 'أفق تنبيه إعادة الطلب', value: th.reorderSoonDays, unit: 'يوم' },
          action: 'جهّز طلب ' + r.suggestedQty + ' وحدة (' + r.orderValue +
            ' ج.م) وراجع نقدك ومهلة موردك قبل وصولك للنقطة.',
          reviewInDays: Math.max(1, r.daysUntilReorder), source: 'قالب إعادة طلب مخزون على مدخلاتك' });
      }
      if (r.overCapital) {
        add({ id: 'order-over-capital', category: 'سيولة',
          severity: 'متوسط', severityRank: 2, score: r2(r.orderValue / Math.max(1, base.capital)),
          title: 'قيمة طلب المخزون المقترح فوق رأس مالك المعلن',
          reason: 'طلب المخزون المقترح ' + r.orderValue + ' ج.م مقابل رأس مال معلن ' +
            r2(base.capital) + ' ج.م.',
          observed: { value: r.orderValue, unit: 'ج.م' },
          threshold: { label: 'رأس مالك المعلن', value: r2(base.capital), unit: 'ج.م' },
          action: 'قسّم الطلب دفعات أو ارفع رأس المال المعلن بأرقامك الحقيقية قبل الطلب الكامل.',
          reviewInDays: 7, source: 'قالب إعادة طلب مخزون على مدخلاتك' });
      }
    }

    // --- طاقة: طلب فوق طاقتك المعلنة يضيع ---
    if (base.capacity > 0) {
      const util = r2(d.expectedDemand / base.capacity * 100);
      const unserved = Math.max(0, r2(d.expectedDemand - base.capacity));
      if (unserved > 0) {
        add({ id: 'capacity-unserved', category: 'طاقة',
          severity: 'عالٍ', severityRank: 3, score: r2(util / 100),
          title: 'طلب متوقع غير مخدوم فوق طاقتك',
          reason: 'طلبك المتوقع ' + r2(d.expectedDemand) + ' وحدة/شهر وطاقتك المعلنة ' +
            r2(base.capacity) + ' وحدة/شهر — استخدام ' + util + '% وغير مخدوم ' + unserved + ' وحدة/شهر.',
          observed: { value: unserved, unit: 'وحدة/شهر' },
          threshold: { label: 'طاقتك المعلنة', value: r2(base.capacity), unit: 'وحدة/شهر' },
          action: 'قارن توظيف/وردية في لوحة التوظيف أو ارفع طاقتك المعلنة إن كانت غير محدّثة.',
          reviewInDays: 7, source: 'طاقتك وطلبك كما أدخلتهما' });
      } else if (util >= th.capacityWarnPercent) {
        add({ id: 'capacity-tight', category: 'طاقة',
          severity: 'متوسط', severityRank: 2, score: r2(util / 100),
          title: 'طاقتك شبه ممتلئة',
          reason: 'استخدام طاقتك ' + util + '% (' + r2(d.expectedDemand) + ' من ' +
            r2(base.capacity) + ' وحدة/شهر) — أي نمو طلب قادم سيصطدم بالسقف.',
          observed: { value: util, unit: '%' },
          threshold: { label: 'عتبة امتلاء الطاقة', value: th.capacityWarnPercent, unit: '%' },
          action: 'خطط لطاقة إضافية أو حدّد أولوية طلبات قبل قبول نمو جديد.',
          reviewInDays: 14, source: 'طاقتك وطلبك كما أدخلتهما' });
      }
    }

    // --- خطة مقابل فعلي ونقطة ضيق نقد ---
    const planActual = planVsActual(base, plan, o.weeklyEntries || []);
    if (!planActual.hasActual) {
      add({ id: 'no-actuals', category: 'فعلي',
        severity: 'منخفض', severityRank: 1, score: 0.5,
        title: 'لا أسابيع فعلية مسجلة بعد',
        reason: 'كل التنبيهات من نموذج وافتراضات، لا من سجل تشغيل — الانحراف الحقيقي غير مرصود بعد.',
        observed: { value: 0, unit: 'أسبوع' },
        threshold: { label: 'أول تسجيل أسبوعي', value: 1, unit: 'أسبوع' },
        action: 'سجّل أول أسبوع (طلبات/مبيعات/نقد/صرف) لتبدأ مقارنة خطة/فعلي الحقيقية.',
        reviewInDays: 7, source: 'سجلك الأسبوعي المحفوظ على جهازك' });
    } else if (planActual.summary && planActual.summary.salesAttainmentPercent != null) {
      const att = planActual.summary.salesAttainmentPercent;
      if (att < th.attainmentWarnPercent) {
        const high = att < th.attainmentHighPercent;
        add({ id: 'attainment-low', category: 'فعلي',
          severity: high ? 'عالٍ' : 'متوسط', severityRank: high ? 3 : 2,
          score: r2((100 - att) / 100),
          title: 'تحقق المبيعات الفعلي تحت عتبة الخطة',
          reason: 'تحقق مبيعاتك ' + att + '% من الخطة في ' + planActual.weeks +
            ' أسبوعًا مسجلًا، بانحراف كلي ' + planActual.summary.totalSalesDeviation + ' ج.م.',
          observed: { value: att, unit: '%' },
          threshold: { label: 'عتبة تحقق الخطة', value: th.attainmentWarnPercent, unit: '%' },
          action: high
            ? 'راجع قناة/عرض/سعر قبل زيادة إنفاق، وحدّث النموذج بفعليّك.'
            : 'تابع أسبوعين آخرين قبل تغيير كبير، وراقب اتجاه التحقق.',
          reviewInDays: 7, source: 'سجلك الأسبوعي مقابل خطة طلبك المتوقع' });
      }
      const rows = planActual.rows;
      if (rows.length >= 3 && rows[rows.length - 1].sales < rows[rows.length - 2].sales &&
          rows[rows.length - 2].sales < rows[rows.length - 3].sales) {
        add({ id: 'sales-declining', category: 'فعلي',
          severity: 'متوسط', severityRank: 2, score: 0.8,
          title: 'ثلاثة أسابيع مبيعات متراجعة متتالية',
          reason: 'مبيعات آخر ثلاثة أسابيع: ' + rows[rows.length - 3].sales + ' ثم ' +
            rows[rows.length - 2].sales + ' ثم ' + rows[rows.length - 1].sales + ' ج.م.',
          observed: { value: rows[rows.length - 1].sales, unit: 'ج.م/أسبوع' },
          threshold: { label: 'مبيعات الأسبوع قبل الماضي', value: rows[rows.length - 2].sales, unit: 'ج.م/أسبوع' },
          action: 'حدّث النموذج بفعليّك وراجع سبب التراجع قبل قرار توسع أو صرف جديد.',
          reviewInDays: 7, source: 'سجلك الأسبوعي المحفوظ على جهازك' });
      }
    }
    const pinch = planActual.pinch;
    if (pinch && pinch.firstPinchMonth) {
      const m = pinch.firstPinchMonth.month;
      add({ id: 'cash-pinch', category: 'سيولة',
        severity: m <= 2 ? 'عالٍ' : 'متوسط', severityRank: m <= 2 ? 3 : 2,
        score: r2(1 / m + pinch.reserveNeeded / Math.max(1, Math.abs(pinch.weakestCashMonth.cash) + pinch.reserveNeeded)),
        title: 'نقطة ضيق نقد متوقعة في الشهر ' + m,
        reason: 'النقد ينزل تحت الحد في الشهر ' + m + ' من التوقع الحتمي، وأضعف نقد ' +
          pinch.weakestCashMonth.cash + ' ج.م في الشهر ' + pinch.weakestCashMonth.month +
          '، والاحتياطي اللازم ' + pinch.reserveRecommended + ' ج.م.',
        observed: { value: pinch.weakestCashMonth.cash, unit: 'ج.م' },
        threshold: { label: 'حد النقد في التوقع', value: pinch.cashFloor, unit: 'ج.م' },
        action: 'ابنِ احتياطي ' + pinch.reserveRecommended +
          ' ج.م قبل الشهر ' + m + ' أو أجّل مشتريات غير عاجلة.',
        reviewInDays: m <= 2 ? 7 : 30, source: 'توقع نقد حتمي 12 شهرًا بموسمية مشروعك' });
    }

    // --- توسع: فتح فوق رأس المال أو تعادل طلبات غير مغطى ---
    const expansion = (o.expansion && o.expansion.valid) ? o.expansion
      : expansionCompare(base, plan, { trials: clamp(Math.round(finite(o.expansionTrials, 2000) / 2) * 2, 100, 20000),
          alternatives: Array.isArray(o.expansionAlternatives) ? o.expansionAlternatives : [] });
    if (expansion && expansion.valid && expansion.bestByScore &&
        expansion.bestByScore.id !== 'current') {
      const best = expansion.bestByScore;
      if (best.overCapital) {
        add({ id: 'expansion-over-capital', category: 'توسع',
          severity: 'متوسط', severityRank: 2,
          score: r2(best.openingCost / Math.max(1, base.capital + best.openingCost)),
          title: 'أعلى بدائل التوسع درجة فتحه فوق رأس مالك المعلن',
          reason: '«' + best.name + '» تكلفة فتحه ' + best.openingCost +
            ' ج.م مقابل رأس مال معلن ' + r2(base.capital) + ' ج.م، رغم صافي إضافي ' +
            best.incrementalNet + ' ج.م/شهر داخل افتراضاته.',
          observed: { value: best.openingCost, unit: 'ج.م' },
          threshold: { label: 'رأس مالك المعلن', value: r2(base.capital), unit: 'ج.م' },
          action: 'السيولة أولًا: اجمع تكلفة الفتح واحتياطي تشغيل، أو اختر بديلًا أخف، قبل أي فتح.',
          reviewInDays: 30, source: 'مقارنة فرع ثانٍ/منتج جديد باحتمالات' });
      }
      if (best.breakEvenNewDemandUnits != null &&
          best.breakEvenNewDemandUnits > best.newDemandUnits) {
        add({ id: 'expansion-break-even-uncovered', category: 'توسع',
          severity: 'متوسط', severityRank: 2,
          score: r2(best.breakEvenNewDemandUnits / Math.max(1, best.newDemandUnits)),
          title: 'تعادل طلبات التوسع غير مغطى بالطلب الجديد المتوقع',
          reason: '«' + best.name + '» يحتاج ' + best.breakEvenNewDemandUnits +
            ' وحدة جديدة/شهر للتعادل، والمتوقع ' + best.newDemandUnits + ' وحدة جديدة/شهر فقط.',
          observed: { value: best.newDemandUnits, unit: 'وحدة/شهر' },
          threshold: { label: 'تعادل طلبات التوسع', value: best.breakEvenNewDemandUnits, unit: 'وحدة/شهر' },
          action: 'أثبت طلبًا جديدًا أكبر بتجربة/طلبات مسبقة أو خفّض ثابتات التوسع قبل الفتح.',
          reviewInDays: 30, source: 'مقارنة فرع ثانٍ/منتج جديد باحتمالات' });
      }
    }

    alerts.sort((a, b) => b.severityRank - a.severityRank || b.score - a.score ||
      String(a.id).localeCompare(String(b.id)));
    alerts.forEach((a, i) => { a.rank = i + 1; });
    const counts = { high: alerts.filter(a => a.severityRank === 3).length,
      medium: alerts.filter(a => a.severityRank === 2).length,
      low: alerts.filter(a => a.severityRank === 1).length, total: alerts.length };
    return { valid: true, alerts, counts, thresholds: th, expectedNet,
      breakEvenUnits, summarySource, externalSend: false,
      highestSeverity: counts.high ? 'عالٍ' : counts.medium ? 'متوسط' : counts.low ? 'منخفض' : null,
      assumptions: 'العتبات معلنة وقابلة للضبط في المحرك: نقد سالب حذر ' + th.cashNegativeWarnPercent +
        '% وخطر ' + th.cashNegativeHighPercent + '%، خسارة حذر ' + th.lossWarnPercent +
        '% وخطر ' + th.lossHighPercent + '%، تحقق خطة ' + th.attainmentWarnPercent +
        '%، إعادة طلب خلال ' + th.reorderSoonDays + ' يوم، امتلاء طاقة ' + th.capacityWarnPercent +
        '%. كل سبب رقمي من مدخلاتك أو ' + summarySource + ' أو قوالب وخطة/فعلي وتوسع قائمة.',
      limits: 'تنبيهات استباقية داخل افتراضات نموذجك فقط، لا إرسال خارجي تلقائي ولا تنفيذ تلقائي: ' +
        'كل إجراء مقترح بموافقتك، وموعد المراجعة إرشادي من تاريخ التحليل، وراجع الأرقام بفعليّك قبل أي التزام.',
      note: counts.total
        ? counts.total + ' تنبيهًا استباقيًا مرتبًا بالخطورة (' + counts.high + ' عالٍ، ' +
          counts.medium + ' متوسط، ' + counts.low + ' منخفض) — عالجه الأعلى أولًا بموافقتك.'
        : 'لا تنبيهات فوق العتبات المعلنة على مدخلاتك الحالية — استمر في التسجيل الأسبوعي وإعادة التحليل عند تغير رقم.' };
  }


  // ===== قطاع v62: مقارنة أسعار/عروض زمنية باحتمالات =====
  // خصم مؤقت أو تجربة سعر بمدة معلنة مقابل وضعك الحالي على أفق واحد
  // (90 يومًا افتراضيًا): صافي أثناء العرض من مرونة سعرك المعلنة، وصافي
  // ما بعد العرض بأثر طلب معلن (سحب طلب للأمام أو بقاء عملاء)، واحتمالات
  // شهر العرض بمحاكاة بنفس البذرة لكل بديل. البدائل الافتراضية حساسية
  // مشتقة من مدخلاتك لا دراسة سوق، والترتيب إرشادي لا توصية ملزمة.
  function timedOfferCompare(project, planInput, opts) {
    const o = opts || {};
    const base = Core.normalizeProject(project);
    const plan = planInput || currentPlan(base);
    const d = derivePlan(base, plan);
    const finite = (v, fb) => Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : fb;
    if (!(d.sellPrice > 0) || !(d.expectedDemand > 0) || d.profitUnit == null) {
      return { valid: false, alternatives: [], ranked: [],
        note: 'لا مقارنة عروض بعد: تحتاج سعر بيع وطلبًا شهريًا وربح وحدة قابلًا للحساب من نموذج مشروعك أولًا.' };
    }
    const horizonDays = clamp(Math.round(finite(o.horizonDays, 90)), 30, 180);
    const elasticity = base.elasticity < 0 ? base.elasticity : -1.2;
    const mktBase = base.marketingBudget > 0 ? base.marketingBudget
      : Math.max(0, d.expectedDemand * Math.max(0, d.profitUnit) * 0.1);
    const defaults = [
      { id: 'current', name: 'سعرك الحالي بلا عرض', kind: 'حالي', priceChangePercent: 0,
        durationDays: 0, extraMarketingCost: 0, demandBoostPercent: 0,
        postDemandChangePercent: 0, source: 'مدخلاتك كما هي على كامل الأفق' },
      { id: 'discount-10-14', name: 'خصم 10% لأسبوعين (افتراضي معلن)', kind: 'خصم مؤقت',
        priceChangePercent: -10, durationDays: 14,
        extraMarketingCost: r2(mktBase * 0.1), demandBoostPercent: 0,
        postDemandChangePercent: -5,
        source: 'حساسية افتراضية من مدخلاتك: خصم 10% لمدة 14 يومًا، طلب العرض من مرونتك المعلنة (' +
          elasticity + ') وحدها بلا دفعة إضافية، تسويق إضافي 10% من ميزانيتك، وطلب ما بعد العرض −5% سحبًا للأمام — ليست دراسة سوق' },
      { id: 'discount-20-7', name: 'خصم 20% لأسبوع (افتراضي معلن)', kind: 'خصم مؤقت',
        priceChangePercent: -20, durationDays: 7,
        extraMarketingCost: r2(mktBase * 0.15), demandBoostPercent: 0,
        postDemandChangePercent: -8,
        source: 'حساسية افتراضية من مدخلاتك: خصم 20% لمدة 7 أيام، طلب العرض من مرونتك المعلنة (' +
          elasticity + ') وحدها بلا دفعة إضافية، تسويق إضافي 15% من ميزانيتك، وطلب ما بعد العرض −8% سحبًا للأمام — ليست دراسة سوق' },
      { id: 'price-up-5-30', name: 'رفع سعر 5% لشهر تجربة (افتراضي معلن)', kind: 'تجربة سعر',
        priceChangePercent: 5, durationDays: 30, extraMarketingCost: 0,
        demandBoostPercent: 0, postDemandChangePercent: 0,
        source: 'حساسية افتراضية من مدخلاتك: رفع سعر 5% لمدة 30 يومًا، طلب التجربة من مرونتك المعلنة (' +
          elasticity + ')، بلا تسويق إضافي وطلب ما بعدها كما هو — ليست دراسة سوق' },
    ];
    const custom = (Array.isArray(o.alternatives) ? o.alternatives : [])
      .filter(a => a && typeof a === 'object').slice(0, 6)
      .map((a, i) => ({ id: String(a.id || ('custom-offer-' + (i + 1))).slice(0, 40),
        name: String(a.name || ('عرضك ' + (i + 1))).slice(0, 80),
        kind: ['خصم مؤقت', 'تجربة سعر', 'عرض زمني'].includes(a.kind) ? a.kind : 'عرض زمني',
        priceChangePercent: clamp(finite(a.priceChangePercent, 0), -90, 200),
        durationDays: clamp(Math.round(finite(a.durationDays, 14)), 1, horizonDays),
        extraMarketingCost: clamp(finite(a.extraMarketingCost, 0), 0, 1e12),
        demandBoostPercent: clamp(finite(a.demandBoostPercent, 0), -90, 500),
        postDemandChangePercent: clamp(finite(a.postDemandChangePercent, 0), -90, 500),
        source: 'عرض أدخلته أنت على جهازك' }));
    const defs = custom.length ? [defaults[0], ...custom] : defaults;
    const trials = clamp(Math.round(finite(o.trials, 8000) / 2) * 2, 100, 50000);
    const seed = Math.round(finite(o.seed, 62062));
    const baseNet = expectedMonthlyNet(base, plan);
    const horizonMonths = horizonDays / 30;
    const baseHorizonNet = r2(baseNet * horizonMonths);
    const alternatives = defs.map(def => {
      const priceChangePercent = clamp(finite(def.priceChangePercent, 0), -90, 200);
      const durationDays = clamp(Math.round(finite(def.durationDays, 0)), 0, horizonDays);
      const postDays = horizonDays - durationDays;
      const extraMarketingCost = clamp(finite(def.extraMarketingCost, 0), 0, 1e12);
      const demandBoostPercent = clamp(finite(def.demandBoostPercent, 0), -90, 500);
      const postDemandChangePercent = clamp(finite(def.postDemandChangePercent, 0), -90, 500);
      const offerPlan = { ...plan,
        priceFactor: (Number(plan.priceFactor) || 1) * (1 + priceChangePercent / 100) };
      const offerProject = { ...base,
        monthlyDemand: Math.max(0, base.monthlyDemand * (1 + demandBoostPercent / 100)),
        marketingBudget: base.marketingBudget +
          (durationDays > 0 ? extraMarketingCost * 30 / durationDays : 0) };
      const dOffer = derivePlan(offerProject, offerPlan);
      const offerMonthlyNet = durationDays > 0
        ? expectedMonthlyNet(offerProject, offerPlan) : baseNet;
      const postProject = { ...base,
        monthlyDemand: Math.max(0, base.monthlyDemand * (1 + postDemandChangePercent / 100)) };
      const postMonthlyNet = expectedMonthlyNet(postProject, plan);
      const horizonNet = r2(offerMonthlyNet * durationDays / 30 +
        postMonthlyNet * postDays / 30);
      const deltaVsCurrent = r2(horizonNet - baseHorizonNet);
      const monthlyEquivalentNet = r2(horizonNet / horizonMonths);
      // تعادل طلبات شهر العرض: مبيعات تعيد صافي شهر العرض لصافيك الحالي
      const holdingOffer = dOffer.stockTarget * base.productCost *
        base.holdingRatePercent / 100 / 12;
      const breakEvenOfferUnits = durationDays === 0 ? null
        : dOffer.profitUnit > 0
          ? Math.ceil((baseNet + dOffer.marketingBudget + base.fixedMonthly + holdingOffer) /
              dOffer.profitUnit)
          : null;
      const summary = runSimulation(durationDays > 0 ? offerProject : base,
        durationDays > 0 ? offerPlan : plan, { trials, seed, light: true });
      const cashPenalty = (summary.cashNegativeProbability / 100) *
        Math.max(1000, Math.max(0, base.capital) * 0.05);
      const score = r2(monthlyEquivalentNet - cashPenalty);
      return { id: def.id, name: def.name, kind: def.kind, source: def.source,
        priceChangePercent: r2(priceChangePercent), durationDays, postDays,
        offerPrice: dOffer.sellPrice, offerDemandUnits: r2(dOffer.expectedDemand),
        offerProfitUnit: dOffer.profitUnit,
        demandChangePercent: r2((dOffer.expectedDemand / d.expectedDemand - 1) * 100),
        extraMarketingCost: r2(extraMarketingCost), demandBoostPercent: r2(demandBoostPercent),
        postDemandChangePercent: r2(postDemandChangePercent),
        offerMonthlyNet, postMonthlyNet, horizonNet, deltaVsCurrent,
        monthlyEquivalentNet, breakEvenOfferUnits,
        breakEvenGrowthPercent: breakEvenOfferUnits == null ? null
          : r2((breakEvenOfferUnits / d.expectedDemand - 1) * 100),
        breakEvenOverCapacity: breakEvenOfferUnits != null && base.capacity > 0 &&
          breakEvenOfferUnits > base.capacity,
        medianNet: summary.netP50, worst5Net: summary.netP5,
        lossProbability: summary.lossProbability,
        cashNegativeProbability: summary.cashNegativeProbability,
        score: Number.isFinite(score) ? score : null,
        verdict: def.id === 'current'
          ? 'بلا عرض: سعرك وصافيك واحتمالاتك كما في تحليلك الحالي على كامل الأفق.'
          : dOffer.profitUnit != null && dOffer.profitUnit <= 0
            ? 'ربح وحدة العرض غير موجب عند هذا السعر — كل بيعة إضافية تخسر، فلا طلب يعوّضه.'
            : deltaVsCurrent > 0
              ? 'يكسب على أفق ' + horizonDays + ' يومًا داخل افتراضات المرونة وأثر ما بعد العرض المعلنة — قسه فعليًا بطلبات أيام العرض قبل تعميمه.'
              : 'لا يعوّض على أفق ' + horizonDays + ' يومًا: مكسب طلب العرض لا يغطي هامش السعر المتنازل عنه وأثر ما بعده داخل افتراضاتك.' };
    });
    const ranked = [...alternatives].sort((a, b) =>
      (b.score == null ? -Infinity : b.score) - (a.score == null ? -Infinity : a.score));
    ranked.forEach((a, i) => { a.rank = i + 1; });
    const bestHorizon = [...alternatives].sort((a, b) => b.horizonNet - a.horizonNet)[0];
    const safest = [...alternatives].sort((a, b) =>
      a.cashNegativeProbability - b.cashNegativeProbability ||
      a.lossProbability - b.lossProbability)[0];
    return { valid: true, trials, seed, horizonDays, baseNet, baseHorizonNet,
      alternatives, ranked, bestByScore: ranked[0] || null, bestHorizon, safest,
      custom: custom.length > 0,
      currentBase: { sellPrice: d.sellPrice, expectedDemand: r2(d.expectedDemand),
        profitUnit: d.profitUnit, elasticity, marketingBudget: r2(base.marketingBudget),
        capital: r2(base.capital), capacity: r2(base.capacity) },
      criteria: 'الترتيب بدرجة معلنة: الصافي الشهري المكافئ على أفق ' + horizonDays +
        ' يومًا (أثناء العرض وبعده معًا) ناقص عقوبة احتمال النقد السالب في شهر العرض.',
      assumptions: 'كل بديل يُحاكى في شهر عرضه بنفس البذرة وعدد الاحتمالات (' + trials +
        ')، وطلب العرض من مرونة سعرك المعلنة (' + elasticity +
        ') وأي دفعة طلب إضافية معلنة في البديل، والتسويق الإضافي موزع على أيام العرض، ' +
        'وما بعد العرض طلب متغير بالنسبة المعلنة في البديل حتى نهاية أفق ' + horizonDays +
        ' يومًا، وبقية مدخلاتك ثابتة وسقف طاقتك كما هو. البدائل الافتراضية حساسية مشتقة من أرقامك لا دراسة سوق.',
      limits: 'ترتيب إرشادي داخل افتراضاتك لا توصية خصم أو رفع سعر ملزمة؛ المرونة وأثر ما بعد العرض افتراضان يجب قياسهما ' +
        'بطلبات فعلية أثناء العرض وبعده، وراجع مخزونك وطاقتك قبل عرض يرفع الطلب فوقهما.',
      note: 'مقارنة أسعار/عروض زمنية على أفق واحد: صافي أثناء العرض وبعده واحتمالات وتعادل طلبات، لا بنسبة الخصم وحدها.' };
  }

  // ===== قطاع v63: مقارنة قنوات بيع بعمولات زمنية باحتمالات =====
  // قناتك الحالية مقابل قنوات افتراضية معلنة مشتقة من رسومك وطلبك فقط
  // (عمولة ترويجية ترتفع بعد مدة، قناة مباشرة أرخص وطلب أقل، سوق بعمولة
  // أعلى وطلب إضافي) أو قناتك الحقيقية (عمولة أثناء/بعد، رسوم ثابتة، مدة،
  // تغير طلب، تكلفة إعداد وشهري إضافي) وتبقى على جهازك. أفق واحد معلن:
  // صافي أثناء العمولة الترويجية وبعدها وتكلفة الإعداد، احتمال خسارة ونقد
  // سالب في شهر القناة بنفس البذرة، وتعادل طلبات القناة. لا أرقام سوق
  // مختلقة ولا توصية تعاقد ملزمة.
  function timedChannelCompare(project, planInput, opts) {
    const o = opts || {};
    const base = Core.normalizeProject(project);
    const plan = planInput || currentPlan(base);
    const d = derivePlan(base, plan);
    const finite = (v, fb) => Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : fb;
    if (!(d.sellPrice > 0) || !(d.expectedDemand > 0) || d.profitUnit == null) {
      return { valid: false, alternatives: [], ranked: [],
        note: 'لا مقارنة قنوات بعد: تحتاج سعر بيع وطلبًا شهريًا وربح وحدة قابلًا للحساب من نموذج مشروعك أولًا.' };
    }
    const horizonDays = clamp(Math.round(finite(o.horizonDays, 90)), 30, 180);
    const grossMonthly = Math.max(0, d.expectedDemand * Math.max(0, d.profitUnit));
    const defaults = [
      { id: 'current', name: 'قناتك الحالية', kind: 'حالي',
        commissionPercent: base.feePercent, postCommissionPercent: base.feePercent,
        feeFixedPerSale: base.feeFixed, durationDays: 0, demandChangePercent: 0,
        postDemandChangePercent: 0, setupCost: 0, extraMonthlyCost: 0,
        source: 'رسومك وطلبك كما أدخلتهما على كامل الأفق' },
      { id: 'channel-promo', name: 'قناة بعمولة ترويجية ترتفع (افتراضي معلن)', kind: 'عمولة زمنية',
        commissionPercent: r2(base.feePercent + 2),
        postCommissionPercent: r2(base.feePercent + 8),
        feeFixedPerSale: base.feeFixed, durationDays: 30, demandChangePercent: 15,
        postDemandChangePercent: 10, setupCost: r2(grossMonthly * 0.05),
        extraMonthlyCost: 0,
        source: 'حساسية افتراضية من مدخلاتك: عمولة رسومك +2 نقطة لمدة 30 يومًا ثم +8 نقاط، طلب +15% أثناءها و+10% بعدها، وتكلفة إعداد 5% من ربحك الشهري الإجمالي — ليست شروط قناة حقيقية' },
      { id: 'channel-direct', name: 'قناة مباشرة أرخص وطلب أقل (افتراضي معلن)', kind: 'قناة مباشرة',
        commissionPercent: Math.max(0, r2(base.feePercent - 1.5)),
        postCommissionPercent: Math.max(0, r2(base.feePercent - 1.5)),
        feeFixedPerSale: base.feeFixed, durationDays: horizonDays, demandChangePercent: -10,
        postDemandChangePercent: -10, setupCost: r2(grossMonthly * 0.02),
        extraMonthlyCost: 0,
        source: 'حساسية افتراضية من مدخلاتك: عمولة رسومك −1.5 نقطة على كامل الأفق، طلب −10%، وتكلفة إعداد 2% من ربحك الشهري الإجمالي — ليست شروط قناة حقيقية' },
      { id: 'channel-marketplace', name: 'سوق بعمولة أعلى وطلب إضافي (افتراضي معلن)', kind: 'سوق إلكتروني',
        commissionPercent: r2(base.feePercent + 8),
        postCommissionPercent: r2(base.feePercent + 8),
        feeFixedPerSale: r2(base.feeFixed + d.sellPrice * 0.01), durationDays: horizonDays,
        demandChangePercent: 25, postDemandChangePercent: 25,
        setupCost: r2(grossMonthly * 0.08), extraMonthlyCost: r2(grossMonthly * 0.03),
        source: 'حساسية افتراضية من مدخلاتك: عمولة رسومك +8 نقاط ورسوم ثابتة إضافية 1% من سعرك للبيعة على كامل الأفق، طلب +25%، تكلفة إعداد 8% وشهري إضافي 3% من ربحك الشهري الإجمالي — ليست شروط قناة حقيقية' },
    ];
    const custom = (Array.isArray(o.alternatives) ? o.alternatives : [])
      .filter(a => a && typeof a === 'object').slice(0, 6)
      .map((a, i) => ({ id: String(a.id || ('custom-channel-' + (i + 1))).slice(0, 40),
        name: String(a.name || ('قناتك ' + (i + 1))).slice(0, 80),
        kind: ['عمولة زمنية', 'قناة مباشرة', 'سوق إلكتروني', 'قناة'].includes(a.kind) ? a.kind : 'قناة',
        commissionPercent: clamp(finite(a.commissionPercent, base.feePercent), 0, 95),
        postCommissionPercent: clamp(finite(a.postCommissionPercent,
          finite(a.commissionPercent, base.feePercent)), 0, 95),
        feeFixedPerSale: clamp(finite(a.feeFixedPerSale, base.feeFixed), 0, 1e12),
        durationDays: clamp(Math.round(finite(a.durationDays, 30)), 1, horizonDays),
        demandChangePercent: clamp(finite(a.demandChangePercent, 0), -90, 500),
        postDemandChangePercent: clamp(finite(a.postDemandChangePercent,
          finite(a.demandChangePercent, 0)), -90, 500),
        setupCost: clamp(finite(a.setupCost, 0), 0, 1e12),
        extraMonthlyCost: clamp(finite(a.extraMonthlyCost, 0), 0, 1e12),
        source: 'قناة أدخلتها أنت على جهازك' }));
    const defs = custom.length ? [defaults[0], ...custom] : defaults;
    const trials = clamp(Math.round(finite(o.trials, 8000) / 2) * 2, 100, 50000);
    const seed = Math.round(finite(o.seed, 63063));
    const baseNet = expectedMonthlyNet(base, plan);
    const horizonMonths = horizonDays / 30;
    const baseHorizonNet = r2(baseNet * horizonMonths);
    const alternatives = defs.map(def => {
      const commissionPercent = clamp(finite(def.commissionPercent, base.feePercent), 0, 95);
      const postCommissionPercent = clamp(finite(def.postCommissionPercent, commissionPercent), 0, 95);
      const feeFixedPerSale = clamp(finite(def.feeFixedPerSale, base.feeFixed), 0, 1e12);
      const durationDays = clamp(Math.round(finite(def.durationDays, 0)), 0, horizonDays);
      const postDays = horizonDays - durationDays;
      const demandChangePercent = clamp(finite(def.demandChangePercent, 0), -90, 500);
      const postDemandChangePercent = clamp(finite(def.postDemandChangePercent, 0), -90, 500);
      const setupCost = clamp(finite(def.setupCost, 0), 0, 1e12);
      const extraMonthlyCost = clamp(finite(def.extraMonthlyCost, 0), 0, 1e12);
      const channelProject = { ...base, feePercent: commissionPercent,
        feeFixed: feeFixedPerSale,
        monthlyDemand: Math.max(0, base.monthlyDemand * (1 + demandChangePercent / 100)),
        fixedMonthly: base.fixedMonthly + extraMonthlyCost };
      const dChannel = derivePlan(channelProject, plan);
      const channelMonthlyNet = durationDays > 0
        ? expectedMonthlyNet(channelProject, plan) : baseNet;
      const postProject = { ...base, feePercent: postCommissionPercent,
        feeFixed: feeFixedPerSale,
        monthlyDemand: Math.max(0, base.monthlyDemand * (1 + postDemandChangePercent / 100)),
        fixedMonthly: base.fixedMonthly + extraMonthlyCost };
      const postMonthlyNet = durationDays > 0
        ? expectedMonthlyNet(postProject, plan) : baseNet;
      const horizonNet = r2(channelMonthlyNet * durationDays / 30 +
        postMonthlyNet * postDays / 30 - setupCost);
      const deltaVsCurrent = r2(horizonNet - baseHorizonNet);
      const monthlyEquivalentNet = r2(horizonNet / horizonMonths);
      // تعادل طلبات شهر القناة: مبيعات تعيد صافي شهر القناة لصافيك الحالي
      const holdingChannel = dChannel.stockTarget * base.productCost *
        base.holdingRatePercent / 100 / 12;
      const breakEvenChannelUnits = durationDays === 0 ? null
        : dChannel.profitUnit > 0
          ? Math.ceil((baseNet + dChannel.marketingBudget + base.fixedMonthly +
              extraMonthlyCost + holdingChannel) / dChannel.profitUnit)
          : null;
      const summary = runSimulation(durationDays > 0 ? channelProject : base,
        plan, { trials, seed, light: true });
      const cashPenalty = (summary.cashNegativeProbability / 100) *
        Math.max(1000, Math.max(0, base.capital) * 0.05);
      const score = r2(monthlyEquivalentNet - cashPenalty);
      return { id: def.id, name: def.name, kind: def.kind, source: def.source,
        commissionPercent: r2(commissionPercent),
        postCommissionPercent: r2(postCommissionPercent),
        feeFixedPerSale: r2(feeFixedPerSale), durationDays, postDays,
        demandChangePercent: r2(demandChangePercent),
        postDemandChangePercent: r2(postDemandChangePercent),
        channelDemandUnits: r2(dChannel.expectedDemand),
        channelProfitUnit: dChannel.profitUnit,
        setupCost: r2(setupCost), extraMonthlyCost: r2(extraMonthlyCost),
        channelMonthlyNet, postMonthlyNet, horizonNet, deltaVsCurrent,
        monthlyEquivalentNet, breakEvenChannelUnits,
        breakEvenGrowthPercent: breakEvenChannelUnits == null ? null
          : r2((breakEvenChannelUnits / d.expectedDemand - 1) * 100),
        breakEvenOverCapacity: breakEvenChannelUnits != null && base.capacity > 0 &&
          breakEvenChannelUnits > base.capacity,
        medianNet: summary.netP50, worst5Net: summary.netP5,
        lossProbability: summary.lossProbability,
        cashNegativeProbability: summary.cashNegativeProbability,
        score: Number.isFinite(score) ? score : null,
        verdict: def.id === 'current'
          ? 'بلا قناة جديدة: رسومك وصافيك واحتمالاتك كما في تحليلك الحالي على كامل الأفق.'
          : dChannel.profitUnit == null || dChannel.profitUnit <= 0
            ? 'ربح وحدة القناة غير موجب عند هذه العمولة — كل بيعة إضافية تخسر، فلا طلب يعوّضها.'
            : deltaVsCurrent > 0
              ? 'تكسب على أفق ' + horizonDays + ' يومًا داخل افتراضات العمولة والطلب المعلنة — قس طلبها الفعلي ومرتجعاتها قبل نقل حجمك كله إليها.'
              : 'لا تعوّض على أفق ' + horizonDays + ' يومًا: طلب القناة الإضافي لا يغطي عمولتها ورسومها وتكلفة إعدادها داخل افتراضاتك.' };
    });
    const ranked = [...alternatives].sort((a, b) =>
      (b.score == null ? -Infinity : b.score) - (a.score == null ? -Infinity : a.score));
    ranked.forEach((a, i) => { a.rank = i + 1; });
    const bestHorizon = [...alternatives].sort((a, b) => b.horizonNet - a.horizonNet)[0];
    const safest = [...alternatives].sort((a, b) =>
      a.cashNegativeProbability - b.cashNegativeProbability ||
      a.lossProbability - b.lossProbability)[0];
    return { valid: true, trials, seed, horizonDays, baseNet, baseHorizonNet,
      alternatives, ranked, bestByScore: ranked[0] || null, bestHorizon, safest,
      custom: custom.length > 0,
      currentBase: { sellPrice: d.sellPrice, expectedDemand: r2(d.expectedDemand),
        profitUnit: d.profitUnit, feePercent: r2(base.feePercent),
        feeFixed: r2(base.feeFixed), capital: r2(base.capital),
        capacity: r2(base.capacity) },
      criteria: 'الترتيب بدرجة معلنة: الصافي الشهري المكافئ على أفق ' + horizonDays +
        ' يومًا (أثناء العمولة الترويجية وبعدها وبعد تكلفة الإعداد) ناقص عقوبة احتمال النقد السالب في شهر القناة.',
      assumptions: 'كل قناة تُحاكى في شهر عمولتها الأولى بنفس البذرة وعدد الاحتمالات (' + trials +
        ')، وعمولتها ورسومها الثابتة وتغير طلبها كما هو معلن في البديل، وبعد مدتها عمولة وطلب ما بعدها ' +
        'حتى نهاية أفق ' + horizonDays + ' يومًا، وتكلفة الإعداد تُخصم مرة من الأفق والشهري الإضافي ثابت، ' +
        'وبقية مدخلاتك ثابتة وسقف طاقتك كما هو. البدائل الافتراضية حساسية مشتقة من أرقامك لا شروط قنوات حقيقية.',
      limits: 'ترتيب إرشادي داخل افتراضاتك لا توصية تعاقد أو نقل مبيعات ملزمة؛ تحقق من العمولة الفعلية ورسوم الشحن ' +
        'والمرتجعات ومواعيد التحصيل وشروط الإنهاء عند القناة فعليًا، وقس طلبها بطلبات حقيقية قبل الالتزام.',
      note: 'مقارنة قنوات بيع بعمولات زمنية على أفق واحد: صافي أثناء العمولة وبعدها واحتمالات وتعادل طلبات، لا بنسبة العمولة وحدها.' };
  }


  // ===== قطاع v64: خطة مخزون موسمية باحتمالات =====
  // سياسات طلب معلنة (رشيقة/متوازنة/آمنة أو سياستك) عبر أشهر موسميتك كما
  // اخترتها في نموذج المشروع (مسطحة صادقة إن كانت ثابتة): لكل شهر طلب
  // متوقع بعامل الموسم، وكمية طلب ترفع المخزون لمستهدف تغطية + أمان،
  // ومبيعات مقصوصة بالمخزون والطاقة، وتكلفة احتفاظ وطلب، ونقد لازم.
  // الاحتمالات بمحاكاة طلب متذبذب (معامل تذبذب معلن) بنفس البذرة لكل
  // سياسة: احتمال نفاد وفائض ومبيعات ضائعة متوقعة ونقد لازم عند 90%.
  // لا أرقام سوق مختلقة ولا توصية شراء ملزمة.
  function seasonalInventoryPlan(project, planInput, opts) {
    const o = opts || {};
    const p = Core.normalizeProject(project);
    const plan = planInput || currentPlan(p);
    const d = derivePlan(p, plan);
    const finite = (v, fb) => Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : fb;
    if (!(d.sellPrice > 0) || !(d.expectedDemand > 0) || d.profitUnit == null) {
      return { valid: false, policies: [], ranked: [],
        note: 'لا خطة مخزون موسمية بعد: تحتاج سعر بيع وطلبًا شهريًا وربح وحدة قابلًا للحساب من نموذج مشروعك أولًا.' };
    }
    const monthsCount = clamp(Math.round(finite(o.months, 6)), 3, 12);
    const startMonth = clamp(Math.round(finite(o.startMonth, 1)), 1, 12);
    const factorsAll = Core.demandForecast(p).map(m => clamp(finite(m.factor, 1), 0.05, 4));
    const flat = Math.max(...factorsAll) === Math.min(...factorsAll);
    const monthRows = Array.from({ length: monthsCount }, (_, i) => {
      const month = ((startMonth - 1 + i) % 12) + 1;
      const factor = factorsAll[month - 1];
      return { index: i + 1, month, factor: r2(factor),
        expectedDemandUnits: r2(d.expectedDemand * factor) };
    });
    const lead = clamp(finite(p.leadTimeDays, 7) || 7, 0, 365);
    const cv = clamp(finite(o.demandCv, 0.3), 0.05, 1);
    const landed = Math.max(0, p.productCost + p.packaging);
    const holdingMonthlyRate = Math.max(0, p.holdingRatePercent) / 1200;
    const orderCost = clamp(finite(p.orderCost, 0), 0, 1e12);
    const capacity = p.capacity > 0 ? p.capacity : Infinity;
    const openingStock = clamp(finite(p.currentStock, 0), 0, 1e9);
    const defaults = [
      { id: 'lean', name: 'رشيقة: تغطية قصيرة (افتراضي معلن)', coverDays: 7,
        serviceLevelPercent: 90,
        source: 'حساسية افتراضية من مدخلاتك: طلب الشهر + تغطية إضافية 7 أيام بعده ومستوى خدمة 90% — ليست توصية مورد' },
      { id: 'balanced', name: 'متوازنة: تغطية نصف شهر إضافية (افتراضي معلن)', coverDays: 15,
        serviceLevelPercent: 95,
        source: 'حساسية افتراضية من مدخلاتك: طلب الشهر + تغطية إضافية 15 يومًا بعده ومستوى خدمة 95% — ليست توصية مورد' },
      { id: 'safe', name: 'آمنة: شراء قبل الذروة (افتراضي معلن)', coverDays: 30,
        serviceLevelPercent: 98,
        source: 'حساسية افتراضية من مدخلاتك: طلب الشهر + تغطية إضافية 30 يومًا بعده ومستوى خدمة 98% تبني مخزونًا قبل أشهر الذروة — ليست توصية مورد' },
    ];
    const custom = (Array.isArray(o.policies) ? o.policies : [])
      .filter(a => a && typeof a === 'object').slice(0, 6)
      .map((a, i) => ({ id: String(a.id || ('custom-policy-' + (i + 1))).slice(0, 40),
        name: String(a.name || ('سياستك ' + (i + 1))).slice(0, 80),
        coverDays: clamp(Math.round(finite(a.coverDays, 15)), 0, 90),
        serviceLevelPercent: clamp(finite(a.serviceLevelPercent, 95), 50, 99.5),
        source: 'سياسة أدخلتها أنت على جهازك' }));
    const defs = custom.length ? [...defaults.slice(1, 2), ...custom] : defaults;
    const trials = clamp(Math.round(finite(o.trials, 4000) / 2) * 2, 100, 50000);
    const seed = Math.round(finite(o.seed, 64064));
    // تشغيل سياسة واحدة على سلسلة طلب شهرية (حتمية أو محاكاة)
    const runPolicy = (def, demandSeries) => {
      let stock = openingStock, cash = Math.max(0, p.capital), minCash = cash;
      let totalOrderQty = 0, totalPurchaseCash = 0, totalHoldingCost = 0,
        totalOrderFees = 0, totalSales = 0, totalLost = 0, stockoutMonths = 0,
        surplusMonths = 0, peakStockValue = stock * landed;
      const rows = demandSeries.map((demand, i) => {
        const mr = monthRows[i];
        const daily = mr.expectedDemandUnits / 30;
        const safety = Math.ceil(Math.max(0, invNorm(def.serviceLevelPercent / 100)) *
          daily * cv * Math.sqrt(lead));
        const target = Math.ceil(mr.expectedDemandUnits + daily * def.coverDays + safety);
        const opening = stock;
        const orderQty = Math.max(0, Math.ceil(target - opening));
        const purchaseCash = orderQty * landed;
        const orderFee = orderQty > 0 ? orderCost : 0;
        const available = opening + orderQty;
        const sales = Math.min(demand, available, capacity);
        const lost = Math.max(0, demand - sales);
        stock = available - sales;
        const holdingCost = (opening + stock) / 2 * landed * holdingMonthlyRate;
        // نقد تقريبي معلن: شراء واحتفاظ وطلب خارجًا، وإيراد مبيعات بعد المرتجعات داخلًا
        // الشراء يخرج قبل إيراد الشهر: النقد اللازم يلتقط قاع ما قبل البيع
        minCash = Math.min(minCash, cash - purchaseCash - orderFee);
        cash += sales * d.sellPrice * (1 - clamp(p.returnRatePercent, 0, 95) / 100) -
          purchaseCash - holdingCost - orderFee;
        minCash = Math.min(minCash, cash);
        totalOrderQty += orderQty; totalPurchaseCash += purchaseCash;
        totalHoldingCost += holdingCost; totalOrderFees += orderFee;
        totalSales += sales; totalLost += lost;
        if (lost > 0.5) stockoutMonths++;
        const nextDemand = i + 1 < monthRows.length
          ? monthRows[i + 1].expectedDemandUnits : mr.expectedDemandUnits;
        if (stock > Math.max(nextDemand * 1.5, safety * 3)) surplusMonths++;
        peakStockValue = Math.max(peakStockValue, available * landed);
        return { index: mr.index, month: mr.month, factor: mr.factor,
          expectedDemandUnits: mr.expectedDemandUnits,
          openingStock: Math.round(opening), safetyStock: safety,
          targetStock: target, orderQty, purchaseCash: r2(purchaseCash),
          salesUnits: r2(sales), lostUnits: r2(lost),
          closingStock: Math.round(stock), holdingCost: r2(holdingCost),
          cashBalance: r2(cash) };
      });
      return { rows, totalOrderQty, totalPurchaseCash: r2(totalPurchaseCash),
        totalHoldingCost: r2(totalHoldingCost), totalOrderFees: r2(totalOrderFees),
        totalSalesUnits: r2(totalSales), totalLostUnits: r2(totalLost),
        stockoutMonths, surplusMonths, peakStockValue: r2(peakStockValue),
        endingStock: Math.round(stock), minCash: r2(minCash),
        cashNeeded: r2(Math.max(0, -minCash)),
        contribution: r2(totalSales * d.profitUnit - totalHoldingCost - totalOrderFees) };
    };
    const policies = defs.map(def => {
      const det = runPolicy(def, monthRows.map(m => m.expectedDemandUnits));
      // محاكاة بنفس البذرة لكل سياسة: طلب لوغاريتمي طبيعي بمتوسط متوقع
      // ومعامل التذبذب المعلن، أزواج متقابلة لتقليل التباين
      const rng = Core.seededRng(seed);
      let stockoutTrials = 0, surplusTrials = 0, lostSum = 0, holdingSum = 0,
        contribSum = 0;
      const cashNeeds = new Float64Array(trials);
      const sigma = Math.sqrt(Math.log(1 + cv * cv));
      for (let t = 0; t < trials; t += 2) {
        const zs = monthRows.map(() => {
          let u = 0, v = 0;
          while (u === 0) u = rng();
          while (v === 0) v = rng();
          return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
        });
        for (const sign of [1, -1]) {
          const series = monthRows.map((m, i) =>
            m.expectedDemandUnits * Math.exp(sign * sigma * zs[i] - sigma * sigma / 2));
          const r = runPolicy(def, series);
          if (r.stockoutMonths > 0) stockoutTrials++;
          if (r.surplusMonths > 0) surplusTrials++;
          lostSum += r.totalLostUnits; holdingSum += r.totalHoldingCost;
          contribSum += r.contribution;
          cashNeeds[t + (sign > 0 ? 0 : 1)] = r.cashNeeded;
        }
      }
      const sortedCash = [...cashNeeds].sort((a, b) => a - b);
      const cashNeededP90 = r2(sortedCash[Math.min(trials - 1, Math.floor(trials * 0.9))]);
      const stockoutProbability = r2(stockoutTrials / trials * 100);
      const surplusProbability = r2(surplusTrials / trials * 100);
      const expectedContribution = r2(contribSum / trials);
      const cashPenalty = (stockoutProbability / 100) *
        Math.max(1000, Math.max(0, p.capital) * 0.05);
      const score = r2(expectedContribution - cashPenalty);
      return { id: def.id, name: def.name, source: def.source,
        coverDays: def.coverDays, serviceLevelPercent: r2(def.serviceLevelPercent),
        months: det.rows, totalOrderQty: det.totalOrderQty,
        totalPurchaseCash: det.totalPurchaseCash,
        totalHoldingCost: det.totalHoldingCost, totalOrderFees: det.totalOrderFees,
        totalSalesUnits: det.totalSalesUnits, totalLostUnits: det.totalLostUnits,
        stockoutMonths: det.stockoutMonths, surplusMonths: det.surplusMonths,
        peakStockValue: det.peakStockValue, endingStock: det.endingStock,
        cashNeeded: det.cashNeeded, contribution: det.contribution,
        stockoutProbability, surplusProbability,
        expectedLostUnits: r2(lostSum / trials),
        expectedHoldingCost: r2(holdingSum / trials),
        expectedContribution, cashNeededP90,
        overCapital: p.capital > 0 && cashNeededP90 > p.capital,
        score: Number.isFinite(score) ? score : null,
        verdict: stockoutProbability >= 50
          ? 'نفاد مرجح في أفق الخطة داخل تذبذب الطلب المعلن — ارفع التغطية أو مستوى الخدمة أو قصّر مهلة التوريد قبل موسم الذروة.'
          : surplusProbability >= 50
            ? 'فائض مرجح: مخزون راكد فوق طلب الشهر التالي في أغلب الاحتمالات — نقد مجمّد وتكلفة احتفاظ بلا مبيعات مقابلة.'
            : 'توازن مقبول داخل افتراضاتك: نفاد وفائض تحت النصف في الاحتمالات — راقب الطلب الفعلي شهريًا وعدّل التغطية.' };
    });
    const ranked = [...policies].sort((a, b) =>
      (b.score == null ? -Infinity : b.score) - (a.score == null ? -Infinity : a.score));
    ranked.forEach((a, i) => { a.rank = i + 1; });
    const safest = [...policies].sort((a, b) =>
      a.stockoutProbability - b.stockoutProbability ||
      a.cashNeededP90 - b.cashNeededP90)[0];
    const peak = monthRows.reduce((a, m) => (m.factor > a.factor ? m : a), monthRows[0]);
    const trough = monthRows.reduce((a, m) => (m.factor < a.factor ? m : a), monthRows[0]);
    return { valid: true, trials, seed, monthsCount, startMonth, flat,
      seasonality: p.seasonality, monthRows, peak, trough,
      policies, ranked, bestByScore: ranked[0] || null, safest,
      custom: custom.length > 0,
      currentBase: { expectedDemand: r2(d.expectedDemand), profitUnit: d.profitUnit,
        currentStock: Math.round(openingStock), leadTimeDays: lead,
        landedUnitCost: r2(landed), holdingRatePercent: r2(p.holdingRatePercent),
        orderCost: r2(orderCost), capital: r2(p.capital), capacity: r2(p.capacity) },
      criteria: 'الترتيب بدرجة معلنة: مساهمة متوقعة على أفق ' + monthsCount +
        ' أشهر (مبيعات × ربح وحدة − احتفاظ − رسوم طلب) ناقص عقوبة احتمال النفاد.',
      assumptions: 'عوامل الموسمية من اختيارك في نموذج المشروع («' + p.seasonality + '»)' +
        (flat ? ' وهي مسطحة كما أدخلتها فلا ذروة مختلقة' : '') +
        '، وطلب كل شهر = طلب خطتك المتوقع × عامل الشهر، وطلب الشراء أول الشهر يصل داخل الشهر نفسه ' +
        'بمهلة توريدك المعلنة (' + lead + ' يوم) تبسيطًا معلنًا، ومخزون أمان بمستوى خدمة السياسة ' +
        'وتذبذب طلب معلن ' + r2(cv * 100) + '%، واحتفاظ ' + r2(p.holdingRatePercent) +
        '% سنويًا من تكلفة الوحدة الواصلة، ومبيعات مقصوصة بالمخزون وطاقتك، وكل سياسة تُحاكى ' +
        trials + ' احتمالًا بنفس البذرة.',
      limits: 'ترتيب إرشادي داخل افتراضاتك لا توصية شراء ملزمة؛ لا يراعي صلاحية أو مساحة تخزين أو حدًا أدنى ' +
        'عند المورد أو شروط دفع مؤجل، والنقد تقريبي بإيراد بعد مرتجعاتك المعلنة — قارن النقد اللازم ' +
        'عند 90% بنقدك الفعلي قبل طلب كبير قبل الذروة.',
      note: flat
        ? 'خطة مخزون عبر أشهر بموسمية مسطحة كما أدخلتها: لا ذروة مختلقة، والفرق بين السياسات تغطية وأمان فقط.'
        : 'خطة مخزون موسمية: شراء قبل الذروة مقابل أثناءها بنقد واحتمال نفاد وفائض لكل سياسة.' };
  }


  // ===== قطاع v65: خطة تسويق موسمية باحتمالات =====
  // توزيع ميزانية تسويقك الشهرية نفسها عبر أشهر موسميتك كما اخترتها
  // (مسطحة صادقة إن كانت ثابتة): بالتساوي، أو تركيزًا على الذروة، أو
  // صرفًا قبل الذروة بشهر، أو توزيعك الحقيقي (تركيز/قبل ذروة). الإجمالي
  // ثابت بين الاستراتيجيات فالفرق توقيت فقط، واستجابة الطلب للصرف بعائد
  // متناقص معلن هو منحنى المحرك نفسه. احتمالات بمحاكاة طلب متذبذب بنفس
  // البذرة لكل استراتيجية: طلب إضافي متوقع واحتمال خسارة ونقد سالب وتعادل.
  // لا أرقام سوق مختلقة ولا توصية إنفاق ملزمة.
  function seasonalMarketingPlan(project, planInput, opts) {
    const o = opts || {};
    const p = Core.normalizeProject(project);
    const plan = planInput || currentPlan(p);
    const d = derivePlan(p, plan);
    const finite = (v, fb) => Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : fb;
    if (!(d.sellPrice > 0) || !(d.expectedDemand > 0) || d.profitUnit == null) {
      return { valid: false, strategies: [], ranked: [],
        note: 'لا خطة تسويق موسمية بعد: تحتاج سعر بيع وطلبًا شهريًا وربح وحدة قابلًا للحساب من نموذج مشروعك أولًا.' };
    }
    const monthsCount = clamp(Math.round(finite(o.months, 6)), 3, 12);
    const startMonth = clamp(Math.round(finite(o.startMonth, 1)), 1, 12);
    const factorsAll = Core.demandForecast(p).map(m => clamp(finite(m.factor, 1), 0.05, 4));
    const flat = Math.max(...factorsAll) === Math.min(...factorsAll);
    const monthRows = Array.from({ length: monthsCount }, (_, i) => {
      const month = ((startMonth - 1 + i) % 12) + 1;
      const factor = factorsAll[month - 1];
      return { index: i + 1, month, factor: r2(factor),
        baseDemandUnits: r2(d.expectedDemand * factor) };
    });
    const monthlyBudget = Math.max(0, d.marketingBudget);
    const budgetDeclared = p.marketingBudget > 0;
    const totalBudget = r2(monthlyBudget * monthsCount);
    const capacity = p.capacity > 0 ? p.capacity : Infinity;
    const cv = clamp(finite(o.demandCv, 0.3), 0.05, 1);
    // منحنى استجابة المحرك المعلن نفسه: صرف صفر يبقي 55% من الطلب،
    // والعائد متناقص (أس 0.35) بسقف 1.65 — لا استجابة سوق مختلقة
    const mktFactor = mult => mult <= 0 ? 0.55
      : Math.min(1.65, 0.55 + 0.45 * Math.pow(mult, 0.35));
    const defaults = [
      { id: 'even', name: 'توزيع متساوٍ: ميزانيتك كما هي كل شهر (افتراضي معلن)',
        peakTiltPercent: 0, prePeakPercent: 0,
        source: 'حساسية افتراضية من مدخلاتك: نفس ميزانيتك الشهرية في كل شهر بلا تركيز موسمي — ليست خطة قناة حقيقية' },
      { id: 'peak', name: 'تركيز على الذروة: صرف أثقل في أشهر الطلب (افتراضي معلن)',
        peakTiltPercent: 100, prePeakPercent: 0,
        source: 'حساسية افتراضية من مدخلاتك: توزيع نفس الإجمالي بوزن عامل موسميتك كل شهر — ليست خطة قناة حقيقية' },
      { id: 'prepeak', name: 'صرف قبل الذروة: تقديم ميزانية الشهر التالي (افتراضي معلن)',
        peakTiltPercent: 100, prePeakPercent: 100,
        source: 'حساسية افتراضية من مدخلاتك: وزن كل شهر هو عامل موسمية الشهر الذي يليه فتصرف قبل الذروة بشهر — ليست خطة قناة حقيقية' },
    ];
    const custom = (Array.isArray(o.strategies) ? o.strategies : [])
      .filter(a => a && typeof a === 'object').slice(0, 6)
      .map((a, i) => ({ id: String(a.id || ('custom-marketing-' + (i + 1))).slice(0, 40),
        name: String(a.name || ('توزيعك ' + (i + 1))).slice(0, 80),
        peakTiltPercent: clamp(finite(a.peakTiltPercent, 50), 0, 100),
        prePeakPercent: clamp(finite(a.prePeakPercent, 0), 0, 100),
        source: 'توزيع أدخلته أنت على جهازك' }));
    const defs = custom.length ? [defaults[0], ...custom] : defaults;
    const trials = clamp(Math.round(finite(o.trials, 4000) / 2) * 2, 100, 50000);
    const seed = Math.round(finite(o.seed, 65065));
    const weightsOf = def => {
      const tilt = def.peakTiltPercent / 100, pre = def.prePeakPercent / 100;
      const base = monthRows.map(m => (1 - tilt) + tilt * m.factor);
      const shifted = base.map((w, i) =>
        (1 - pre) * w + pre * (i + 1 < base.length ? base[i + 1] : w));
      const sum = shifted.reduce((a, w) => a + w, 0) || 1;
      return shifted.map(w => w / sum * monthsCount); // متوسط المضاعف 1: الإجمالي ثابت
    };
    const runStrategy = (def, demandNoise) => {
      const weights = weightsOf(def);
      let cash = Math.max(0, p.capital), minCash = cash;
      let totalSpend = 0, totalSales = 0, totalDemand = 0, totalNet = 0,
        negativeMonths = 0;
      const rows = monthRows.map((mr, i) => {
        const mult = weights[i];
        const spend = monthlyBudget * mult;
        const demand = mr.baseDemandUnits * mktFactor(mult) *
          (demandNoise ? demandNoise[i] : 1);
        const sales = Math.min(demand, capacity);
        const net = sales * d.profitUnit - spend - p.fixedMonthly;
        // الصرف والثابت يخرجان قبل إيراد الشهر: النقد السالب يلتقط القاع
        minCash = Math.min(minCash, cash - spend - p.fixedMonthly);
        cash += net;
        minCash = Math.min(minCash, cash);
        totalSpend += spend; totalSales += sales; totalDemand += demand;
        totalNet += net;
        if (net < 0) negativeMonths++;
        return { index: mr.index, month: mr.month, factor: mr.factor,
          baseDemandUnits: mr.baseDemandUnits, weight: r2(mult),
          spend: r2(spend), demandUnits: r2(demand), salesUnits: r2(sales),
          net: r2(net), cashBalance: r2(cash) };
      });
      return { rows, totalSpend: r2(totalSpend), totalSalesUnits: r2(totalSales),
        totalDemandUnits: r2(totalDemand), horizonNet: r2(totalNet),
        negativeMonths, minCash: r2(minCash) };
    };
    const evenDet = runStrategy(defaults[0], null);
    const strategies = defs.map(def => {
      const det = runStrategy(def, null);
      const rng = Core.seededRng(seed);
      let lossTrials = 0, cashNegTrials = 0, netSum = 0, salesSum = 0;
      const nets = new Float64Array(trials);
      const sigma = Math.sqrt(Math.log(1 + cv * cv));
      for (let t = 0; t < trials; t += 2) {
        const zs = monthRows.map(() => {
          let u = 0, v = 0;
          while (u === 0) u = rng();
          while (v === 0) v = rng();
          return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
        });
        for (const sign of [1, -1]) {
          const noise = zs.map(z => Math.exp(sign * sigma * z - sigma * sigma / 2));
          const r = runStrategy(def, noise);
          if (r.horizonNet < 0) lossTrials++;
          if (r.minCash < 0) cashNegTrials++;
          netSum += r.horizonNet; salesSum += r.totalSalesUnits;
          nets[t + (sign > 0 ? 0 : 1)] = r.horizonNet;
        }
      }
      const sorted = [...nets].sort((a, b) => a - b);
      const lossProbability = r2(lossTrials / trials * 100);
      const cashNegativeProbability = r2(cashNegTrials / trials * 100);
      const expectedNet = r2(netSum / trials);
      const expectedSalesUnits = r2(salesSum / trials);
      const extraUnits = r2(det.totalSalesUnits - evenDet.totalSalesUnits);
      const breakEvenExtraUnits = d.profitUnit > 0
        ? Math.ceil(totalBudget / d.profitUnit) : null;
      const cashPenalty = (cashNegativeProbability / 100) * totalBudget * 0.1;
      const score = r2(expectedNet - cashPenalty);
      return { id: def.id, name: def.name, source: def.source,
        peakTiltPercent: r2(def.peakTiltPercent),
        prePeakPercent: r2(def.prePeakPercent),
        months: det.rows, totalSpend: det.totalSpend,
        totalSalesUnits: det.totalSalesUnits,
        totalDemandUnits: det.totalDemandUnits,
        horizonNet: det.horizonNet,
        deltaVsEven: r2(det.horizonNet - evenDet.horizonNet),
        extraUnitsVsEven: extraUnits,
        expectedNet, expectedSalesUnits,
        medianNet: r2(sorted[Math.floor(trials / 2)]),
        worst5Net: r2(sorted[Math.min(trials - 1, Math.floor(trials * 0.05))]),
        lossProbability, cashNegativeProbability,
        negativeMonths: det.negativeMonths, minCash: det.minCash,
        breakEvenExtraUnits,
        breakEvenOverCapacity: breakEvenExtraUnits != null &&
          Number.isFinite(capacity) && breakEvenExtraUnits > capacity * monthsCount,
        score: Number.isFinite(score) ? score : null,
        verdict: d.profitUnit <= 0
          ? 'ربح وحدة غير موجب — كل طلب إضافي يجلبه التسويق يخسر، فلا توقيت صرف يعوّضه قبل إصلاح الهامش.'
          : flat
            ? 'موسميتك مسطحة كما أدخلتها فالتوزيعات متطابقة عمليًا — لا مكسب توقيت مختلق، والفرق الحقيقي يأتي من قناة وطلب فعليين.'
            : det.horizonNet > evenDet.horizonNet + 0.01
              ? 'يكسب عن التوزيع المتساوي على أفق الخطة داخل افتراضات الاستجابة المعلنة — قس طلبك الفعلي في شهر ذروة قبل نقل ميزانية أكبر.'
              : det.horizonNet < evenDet.horizonNet - 0.01
                ? 'لا يعوّض عن التوزيع المتساوي: العائد المتناقص يجعل تركيز الصرف أغلى من الطلب الإضافي الذي يجلبه داخل افتراضاتك.'
                : 'مساوٍ للتوزيع المتساوي عمليًا داخل افتراضاتك — التوقيت وحده لا يصنع فرقًا هنا.' };
    });
    const ranked = [...strategies].sort((a, b) =>
      (b.score == null ? -Infinity : b.score) - (a.score == null ? -Infinity : a.score));
    ranked.forEach((a, i) => { a.rank = i + 1; });
    const safest = [...strategies].sort((a, b) =>
      a.cashNegativeProbability - b.cashNegativeProbability ||
      a.lossProbability - b.lossProbability)[0];
    const peak = monthRows.reduce((a, m) => (m.factor > a.factor ? m : a), monthRows[0]);
    const trough = monthRows.reduce((a, m) => (m.factor < a.factor ? m : a), monthRows[0]);
    return { valid: true, trials, seed, monthsCount, startMonth, flat,
      cashExplanation: p.capital <= 0
        ? 'احتمال نقد سالب ١٠٠٪ هنا لأن رأس مالك المعلن صفر والصرف والثابت يخرجان قبل إيراد الشهر في النموذج — ليس حكم خسارة؛ الصافي الموجب أو السالب منفصل عنه، وأدخل رأس مال حقيقيًا لقراءة سيولة أصدق.'
        : null,
      seasonality: p.seasonality, monthRows, peak, trough,
      strategies, ranked, bestByScore: ranked[0] || null, safest,
      custom: custom.length > 0,
      currentBase: { expectedDemand: r2(d.expectedDemand), profitUnit: d.profitUnit,
        marketingMonthly: r2(monthlyBudget), totalBudget,
        budgetDeclared, fixedMonthly: r2(p.fixedMonthly),
        capital: r2(p.capital), capacity: r2(p.capacity) },
      criteria: 'الترتيب بدرجة معلنة: صافي متوقع على أفق ' + monthsCount +
        ' أشهر (مبيعات × ربح وحدة − تسويق − ثابت) ناقص عقوبة احتمال النقد السالب ' +
        '(١٠٪ من إجمالي ميزانية الأفق عند يقين النقد السالب).',
      assumptions: 'عوامل الموسمية من اختيارك في نموذج المشروع («' + p.seasonality + '»)' +
        (flat ? ' وهي مسطحة كما أدخلتها فلا ذروة مختلقة' : '') +
        '، وإجمالي ميزانية الأفق ثابت بين الاستراتيجيات (' + totalBudget + ' ج.م = ' +
        monthsCount + ' × ميزانيتك الشهرية ' + r2(monthlyBudget) + ' ج.م' +
        (budgetDeclared ? '' : ' وهي ميزانية مشتقة معلنة لأنك لم تدخل ميزانية تسويق') +
        ') فالفرق توقيت الصرف فقط، واستجابة الطلب للصرف بمنحنى المحرك المعلن ' +
        '(صرف صفر يبقي ٥٥٪ من الطلب، وعائد متناقص بأس ٠٫٣٥ وسقف ١٫٦٥)، ' +
        'ومبيعات مقصوصة بطاقتك، وثابتك الشهري كل شهر، وتذبذب طلب معلن ' +
        r2(cv * 100) + '%، وكل استراتيجية تُحاكى ' + trials + ' احتمالًا بنفس البذرة.',
      limits: 'ترتيب إرشادي داخل افتراضاتك لا توصية إنفاق ملزمة؛ لا يراعي جودة إعلان أو قناة ' +
        'أو منافسًا أو كفاية مخزون لطلب الذروة أو تأخر أثر الصرف عن شهره، والنقد تقريبي ' +
        'بصرف وثابت قبل إيراد الشهر — قس تكلفة اكتساب عميلك الفعلية في شهر ذروة قبل تركيز أكبر.',
      note: flat
        ? 'خطة تسويق عبر أشهر بموسمية مسطحة كما أدخلتها: لا ذروة مختلقة، والتوزيعات متطابقة عمليًا.'
        : 'خطة تسويق موسمية: نفس إجمالي الميزانية بتوقيتات مختلفة — متساوٍ، وتركيز ذروة، وصرف قبل الذروة — بصافي وطلب إضافي واحتمالات لكل توقيت.' };
  }


  // ===== قطاع v67: أسعار منافسين تدخلها أنت باحتمالات =====
  // لا جلب أسعار من الخارج ولا منافسون افتراضيون كحقائق سوق: كل سعر
  // منافس يدخله المستخدم بنفسه ويبقى على جهازه. المقارنة بين التمييز
  // بسعرك الحالي ومجاراة سعر كل منافس، بطلب من مرونتك المعلنة وربح وحدة
  // عند السعر الجديد من حساب التسعير نفسه، واحتمالات شهر بمحاكاة بنفس
  // البذرة لكل بديل. الترتيب إرشادي لا توصية سعر ملزمة.
  function competitorPriceCompare(project, planInput, opts) {
    const o = opts || {};
    const p = Core.normalizeProject(project);
    const plan = planInput || currentPlan(p);
    const d = derivePlan(p, plan);
    const finite = (v, fb) => Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : fb;
    if (!(d.sellPrice > 0) || !(d.expectedDemand > 0) || d.profitUnit == null) {
      return { valid: false, hasCompetitors: false, competitors: [], alternatives: [], ranked: [],
        note: 'لا مقارنة منافسين بعد: تحتاج سعر بيع وطلبًا شهريًا وربح وحدة قابلًا للحساب من نموذج مشروعك أولًا.' };
    }
    const elasticity = p.elasticity < 0 ? p.elasticity : -1.2;
    const elasticitySource = p.elasticity < 0 ? 'مرونتك المدخلة' : 'افتراض معلن -1.2 (لم تدخل مرونة سالبة)';
    const hijriApplied = p.hijriEnabled || /هجرية|رمضانية/.test(p.seasonality || '');
    const avgFactor = hijriApplied
      ? Core.hijriSeasonality(p).rows.reduce((a, r) => a + r.factor, 0) / 12 : 1;
    const baseDemand = d.expectedDemand * avgFactor;
    const capacity = p.capacity > 0 ? p.capacity : Infinity;
    const holding = d.stockTarget * p.productCost * p.holdingRatePercent / 100 / 12;
    const monthlyOutflow = d.marketingBudget + p.fixedMonthly;
    const cv = clamp(finite(o.demandCv, 0.3), 0.05, 1);
    const trials = clamp(Math.round(finite(o.trials, 8000) / 2) * 2, 100, 50000);
    const seed = Math.round(finite(o.seed, 66066));
    const rawList = Array.isArray(o.competitors) ? o.competitors : [];
    const competitors = [];
    let rejectedCount = 0;
    for (const c of rawList.slice(0, 12)) {
      if (!c || typeof c !== 'object' || !(Number(c.price) > 0) ||
          !Number.isFinite(Number(c.price))) { rejectedCount++; continue; }
      if (competitors.length >= 6) { rejectedCount++; continue; }
      competitors.push({
        name: String(c.name || ('منافس ' + (competitors.length + 1))).trim().slice(0, 80) ||
          ('منافس ' + (competitors.length + 1)),
        price: r2(clamp(Number(c.price), 0.01, 1e7)),
        note: String(c.note || '').trim().slice(0, 120),
      });
    }
    const profitUnitAt = price => {
      const pc = Core.pricingCalc({ ...p, sellPrice: price });
      return pc ? r2(pc.profit + d.mixDelta) : null;
    };
    const demandAt = price => {
      const ratio = clamp(price / d.sellPrice, 0.01, 100);
      const eff = elasticity * (1 + 0.9 * Math.max(0, ratio - 1));
      return clamp(baseDemand * Math.pow(ratio, eff), 0, 1e7);
    };
    const runAlt = def => {
      const demand = demandAt(def.price);
      const profitUnit = profitUnitAt(def.price);
      const sales = Math.min(demand, capacity);
      const net = r2(sales * profitUnit - monthlyOutflow - holding);
      const rng = Core.seededRng(seed);
      const sigma = Math.sqrt(Math.log(1 + cv * cv));
      let lossTrials = 0, cashNegTrials = 0, netSum = 0, salesSum = 0;
      const nets = new Float64Array(trials);
      for (let t = 0; t < trials; t += 2) {
        let u = 0, v = 0;
        while (u === 0) u = rng();
        while (v === 0) v = rng();
        const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
        for (const sign of [1, -1]) {
          const noise = Math.exp(sign * sigma * z - sigma * sigma / 2);
          const simSales = Math.min(demand * noise, capacity);
          const simNet = simSales * profitUnit - monthlyOutflow - holding;
          // التسويق والثابت يخرجان قبل إيراد الشهر: النقد السالب يلتقط القاع
          const minCash = Math.min(p.capital - monthlyOutflow, p.capital + simNet);
          if (simNet < 0) lossTrials++;
          if (minCash < 0) cashNegTrials++;
          netSum += simNet; salesSum += simSales;
          nets[t + (sign > 0 ? 0 : 1)] = simNet;
        }
      }
      const sorted = [...nets].sort((a, b) => a - b);
      const lossProbability = r2(lossTrials / trials * 100);
      const cashNegativeProbability = r2(cashNegTrials / trials * 100);
      const expectedNet = r2(netSum / trials);
      const cashPenalty = (cashNegativeProbability / 100) * Math.max(1000, p.capital * 0.05);
      const breakEvenUnits = profitUnit > 0
        ? Math.ceil((monthlyOutflow + holding) / profitUnit) : null;
      return { ...def, price: r2(def.price), demandUnits: r2(demand),
        demandChangePercent: r2((demand / baseDemand - 1) * 100),
        salesUnits: r2(sales), profitUnit, net, expectedNet,
        expectedSalesUnits: r2(salesSum / trials),
        medianNet: r2(sorted[Math.floor(trials / 2)]),
        worst5Net: r2(sorted[Math.min(trials - 1, Math.floor(trials * 0.05))]),
        lossProbability, cashNegativeProbability, breakEvenUnits,
        breakEvenOverCapacity: breakEvenUnits != null &&
          Number.isFinite(capacity) && breakEvenUnits > capacity,
        score: r2(expectedNet - cashPenalty) };
    };
    const current = runAlt({ id: 'current', kind: 'current',
      name: 'تمييز بسعرك الحالي', price: d.sellPrice, competitorName: null,
      competitorNote: '', priceGap: 0, priceGapPercent: 0,
      source: 'سعرك وطلبك ومرونتك كما أدخلتها في نموذج مشروعك' });
    const alternatives = [current, ...competitors.map((c, i) => runAlt({
      id: 'match-' + (i + 1), kind: 'match',
      name: 'مجاراة «' + c.name + '»', price: c.price,
      competitorName: c.name, competitorNote: c.note,
      priceGap: r2(c.price - d.sellPrice),
      priceGapPercent: r2((c.price / d.sellPrice - 1) * 100),
      source: 'سعر منافس أدخلته أنت على جهازك' + (c.note ? ' — ملحوظتك: ' + c.note : '') +
        '؛ ليس سعر سوق جلبناه ولا تحققنا منه',
    }))];
    for (const a of alternatives) {
      a.deltaVsCurrent = r2(a.net - current.net);
      a.expectedDeltaVsCurrent = r2(a.expectedNet - current.expectedNet);
      a.verdict = a.kind === 'current'
        ? (competitors.length
          ? 'التمييز بسعرك الحالي هو خط الأساس: قارنه بمجاراة كل منافس أدناه لا بالفجوة وحدها.'
          : 'خط أساسك الحالي بلا منافسين مدخلين بعد — أضف سعر منافس حقيقي رأيته بنفسك للمقارنة.')
        : a.profitUnit <= 0
          ? 'مجاراة هذا السعر تخسر في كل وحدة بهامشك الحالي — لا طلب إضافي يعوّضها قبل خفض تكلفة أو رفع قيمة.'
          : a.deltaVsCurrent > 0.01
            ? 'المجاراة تكسب عن سعرك الحالي داخل افتراضات مرونتك — جرّبها بطلب فعلي مقاس قبل تثبيتها، فالمنافس قد يرد.'
            : a.deltaVsCurrent < -0.01
              ? 'المجاراة لا تعوّض: الطلب الإضافي بمرونتك لا يغطي هامش الوحدة المفقود — التمييز بسعرك أقوى هنا.'
              : 'المجاراة مساوية لسعرك الحالي عمليًا داخل افتراضاتك — قرّر بالخدمة والثقة لا بالسعر وحده.';
    }
    const ranked = [...alternatives].sort((a, b) => b.score - a.score);
    ranked.forEach((a, i) => { a.rank = i + 1; });
    const safest = [...alternatives].sort((a, b) =>
      a.cashNegativeProbability - b.cashNegativeProbability ||
      a.lossProbability - b.lossProbability)[0];
    const prices = competitors.map(c => c.price).sort((a, b) => a - b);
    const medianCompetitorPrice = prices.length
      ? r2(prices.length % 2 ? prices[(prices.length - 1) / 2]
        : (prices[prices.length / 2 - 1] + prices[prices.length / 2]) / 2) : null;
    const cashExplanation = p.capital <= 0
      ? 'احتمال نقد سالب ١٠٠٪ هنا لأن رأس مالك المعلن صفر والتسويق والثابت يخرجان قبل إيراد الشهر في النموذج — ليس حكم خسارة؛ الصافي الموجب أو السالب منفصل عنه، وأدخل رأس مال حقيقيًا لقراءة سيولة أصدق.'
      : p.capital < monthlyOutflow
        ? 'احتمال نقد سالب مرتفع لأن رأس مالك المعلن أقل من صرف التسويق والثابت الذي يخرج قبل إيراد الشهر في النموذج — راجع توقيت التحصيل والدفع قبل الحكم على السعر.'
        : null;
    return { valid: true, hasCompetitors: competitors.length > 0,
      competitors, rejectedCount, alternatives, ranked,
      bestByScore: ranked[0] || null, safest, current,
      medianCompetitorPrice,
      medianGapPercent: medianCompetitorPrice == null ? null
        : r2((medianCompetitorPrice / d.sellPrice - 1) * 100),
      trials, seed, cashExplanation,
      currentBase: { sellPrice: r2(d.sellPrice), expectedDemand: r2(baseDemand),
        profitUnit: d.profitUnit, elasticity, elasticitySource,
        marketingMonthly: r2(d.marketingBudget), fixedMonthly: r2(p.fixedMonthly),
        holdingMonthly: r2(holding), capital: r2(p.capital),
        capacity: r2(p.capacity) },
      criteria: 'الترتيب بدرجة معلنة: صافي شهري متوقع بالمحاكاة (مبيعات × ربح وحدة عند السعر − تسويق − ثابت − احتفاظ) ' +
        'ناقص عقوبة احتمال النقد السالب (الأكبر من ١٠٠٠ ج.م أو ٥٪ من رأس مالك عند يقين النقد السالب).',
      assumptions: 'أسعار المنافسين كما أدخلتها أنت فقط وتبقى على جهازك — لم نجلب سعرًا من السوق ولم نتحقق من أي اسم أو سعر. ' +
        'طلب كل سعر من مرونتك ' + elasticity + ' (' + elasticitySource + ') باستجابة محدبة معلنة عند رفع السعر، ' +
        'وربح الوحدة عند كل سعر من حساب تسعيرك نفسه (رسوم ومرتجعات وتكاليف ثابتة للوحدة)، ' +
        'ومبيعات مقصوصة بطاقتك، وتسويق وثابت واحتفاظ كما في نموذجك، وتذبذب طلب معلن ' +
        r2(cv * 100) + '%، وكل بديل يُحاكى ' + trials + ' احتمالًا بنفس البذرة.' +
        (cashExplanation ? ' ' + cashExplanation : ''),
      limits: 'ترتيب إرشادي داخل افتراضاتك لا توصية سعر ملزمة؛ لا يراعي جودة منافس أو خدمته أو شحنه أو ثقة عملائه أو رد فعله على تغيير سعرك، ' +
        'وسعر منافس قديم أو لمنتج غير مطابق يجعل المقارنة مضللة — حدّث الأسعار التي رأيتها بنفسك وقس طلبك الفعلي بعد أي تغيير.',
      note: competitors.length
        ? 'مقارنة سعرك الحالي بأسعار ' + competitors.length + ' منافس أدخلتها أنت: فجوة سعر وطلب متوقع عند المجاراة وصافي واحتمالات لكل بديل.'
        : 'لا أسعار منافسين مدخلة بعد — لن نختلق منافسين ولا أسعار سوق؛ أضف اسمًا وسعرًا رأيته بنفسك وستظهر المقارنة هنا.' };
  }


  // ===== معايرة المرونة/الطلب من الفعلي الأسبوعي بحدود صدق (v67) =====
  // من أسابيعك المسجلة فقط: طلب شهري مشاهد من الطلبات، ومرونة من انحدار
  // لوغاريتمي سعر/طلب إن تغيّر السعر فعلًا عبر أسابيع كافية. اقتراح بموافقتك
  // فقط — لا تطبيق تلقائي على مدخلاتك ولا معايرة مختلقة عند قلة البيانات.
  function elasticityCalibration(project, planInput, opts) {
    const o = opts || {};
    const p = Core.normalizeProject(project);
    const plan = planInput || currentPlan(p);
    const d = derivePlan(p, plan);
    const finite = (v, fb) => Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : fb;
    if (!(d.sellPrice > 0) || !(d.expectedDemand > 0) || d.profitUnit == null) {
      return { valid: false, status: 'invalid', weeks: 0, rows: [], proposal: null,
        applied: false, requiresApproval: true,
        note: 'لا معايرة بعد: تحتاج سعر بيع وطلبًا شهريًا وربح وحدة قابلًا للحساب من نموذج مشروعك أولًا.' };
    }
    const WEEKS_PER_MONTH = 4.33;
    const MIN_DEMAND_WEEKS = 4, MIN_ELASTICITY_WEEKS = 6, MIN_PRICE_SPREAD = 0.05;
    const priorElasticity = p.elasticity < 0 ? p.elasticity : -1.2;
    const elasticitySource = p.elasticity < 0 ? 'مرونتك المدخلة' : 'افتراض معلن -1.2 (لم تدخل مرونة سالبة)';
    const raw = Array.isArray(o.weeklyEntries) ? o.weeklyEntries : [];
    const rows = [];
    let rejectedCount = 0;
    for (const e of raw.slice(-52)) {
      if (!e || typeof e !== 'object') { rejectedCount++; continue; }
      let orders = Number(e.orders) > 0 ? Number(e.orders) : 0;
      const sales = Number(e.sales) > 0 ? Number(e.sales) : 0;
      if (!(orders > 0) && sales > 0 && d.sellPrice > 0) orders = sales / d.sellPrice;
      if (!(orders > 0) || !Number.isFinite(orders)) { rejectedCount++; continue; }
      let price = Number(e.price) > 0 ? Number(e.price)
        : (sales > 0 ? sales / orders : null);
      if (price != null && (!Number.isFinite(price) || price <= 0)) price = null;
      rows.push({ week: String(e.week || ('أسبوع ' + (rows.length + 1))).slice(0, 60),
        orders: r2(clamp(orders, 0, 1e7)), sales: r2(sales),
        price: price == null ? null : r2(clamp(price, 0.01, 1e7)),
        priceSource: Number(e.price) > 0 ? 'سعر سجلته' : (price != null ? 'مستنتج مبيعات÷طلبات' : 'بلا سعر'),
        monthlyDemand: r2(clamp(orders, 0, 1e7) * WEEKS_PER_MONTH) });
    }
    const weeks = rows.length;
    const stats = arr => {
      const n = arr.length;
      if (!n) return { n: 0, mean: null, sd: null };
      const mean = arr.reduce((a, x) => a + x, 0) / n;
      const sd = n > 1 ? Math.sqrt(arr.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1)) : null;
      return { n, mean, sd };
    };
    const demandObs = rows.map(r => r.monthlyDemand);
    const ds = stats(demandObs);
    const K = 4; // وزن الأولي بأسابيع معلن
    const demandReady = weeks >= MIN_DEMAND_WEEKS;
    const proposedDemand = demandReady
      ? r2((K * d.expectedDemand + weeks * ds.mean) / (K + weeks)) : null;
    const demandCi = demandReady && ds.sd != null
      ? { low: r2(Math.max(0, ds.mean - 1.96 * ds.sd / Math.sqrt(weeks))),
          high: r2(ds.mean + 1.96 * ds.sd / Math.sqrt(weeks)) } : null;
    // مرونة: انحدار ln(طلبات) على ln(سعر) لأسابيع بسعر معروف
    const priced = rows.filter(r => r.price > 0);
    const prices = priced.map(r => r.price);
    const priceMean = prices.length ? prices.reduce((a, x) => a + x, 0) / prices.length : null;
    const priceSpread = prices.length && priceMean > 0
      ? r2((Math.max(...prices) - Math.min(...prices)) / priceMean * 100) / 100 : 0;
    const distinctPrices = new Set(prices.map(x => Math.round(x * 100))).size;
    let regression = null;
    if (priced.length >= 3 && distinctPrices >= 3) {
      const xs = priced.map(r => Math.log(r.price)), ys = priced.map(r => Math.log(r.orders));
      const n = xs.length, xm = xs.reduce((a, x) => a + x, 0) / n, ym = ys.reduce((a, y) => a + y, 0) / n;
      let sxy = 0, sxx = 0, syy = 0;
      xs.forEach((x, i) => { sxy += (x - xm) * (ys[i] - ym); sxx += (x - xm) ** 2; syy += (ys[i] - ym) ** 2; });
      if (sxx > 0) {
        const slope = sxy / sxx, intercept = ym - slope * xm;
        let sse = 0; xs.forEach((x, i) => { sse += (ys[i] - intercept - slope * x) ** 2; });
        const se = n > 2 ? Math.sqrt(sse / (n - 2) / sxx) : null;
        regression = { n, slope: r2(slope), intercept: r2(intercept),
          se: se == null ? null : r2(se),
          r2: syy > 0 ? r2(sxy * sxy / (sxx * syy)) : null,
          ciLow: se == null ? null : r2(slope - 1.96 * se),
          ciHigh: se == null ? null : r2(slope + 1.96 * se) };
      }
    }
    const elasticityReasons = [];
    if (priced.length < MIN_ELASTICITY_WEEKS)
      elasticityReasons.push('أسابيع بسعر معروف ' + priced.length + ' من ' + MIN_ELASTICITY_WEEKS + ' لازمة على الأقل');
    if (distinctPrices < 3)
      elasticityReasons.push('أسعار مميزة ' + distinctPrices + ' من ٣ لازمة على الأقل');
    if (priceSpread < MIN_PRICE_SPREAD)
      elasticityReasons.push('مدى تغير السعر ' + r2(priceSpread * 100) + '٪ أقل من ٥٪ لازمة لتمييز أثر السعر عن الضجيج');
    if (regression && !(regression.slope >= -4 && regression.slope <= -0.1))
      elasticityReasons.push('ميل الانحدار ' + regression.slope + ' خارج مدى مرونة معقول [-٤، -٠٫١] — غالبًا عوامل أخرى حرّكت الطلب');
    const elasticityReady = !elasticityReasons.length && !!regression;
    const wEl = elasticityReady ? priced.length / (priced.length + 6) : 0;
    const proposedElasticity = elasticityReady
      ? r2(clamp(wEl * regression.slope + (1 - wEl) * priorElasticity, -4, -0.1)) : null;
    const status = !demandReady ? 'insufficient'
      : elasticityReady ? 'full' : 'demand-only';
    // محاكاة صافي: مدخلاتك الحالية مقابل الطلب المقترح، نفس البذرة
    const trials = clamp(Math.round(finite(o.trials, 8000) / 2) * 2, 100, 50000);
    const seed = Math.round(finite(o.seed, 67067));
    const cv = clamp(finite(o.demandCv, 0.3), 0.05, 1);
    const holding = d.stockTarget * p.productCost * p.holdingRatePercent / 100 / 12;
    const monthlyOutflow = d.marketingBudget + p.fixedMonthly;
    const capacity = p.capacity > 0 ? p.capacity : Infinity;
    const simNet = demand => {
      const sales = Math.min(demand, capacity);
      const net = r2(sales * d.profitUnit - monthlyOutflow - holding);
      const rng = Core.seededRng(seed);
      const sigma = Math.sqrt(Math.log(1 + cv * cv));
      let loss = 0, cashNeg = 0, sum = 0;
      const nets = new Float64Array(trials);
      for (let t = 0; t < trials; t += 2) {
        let u = 0, v = 0;
        while (u === 0) u = rng();
        while (v === 0) v = rng();
        const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
        for (const sign of [1, -1]) {
          const noise = Math.exp(sign * sigma * z - sigma * sigma / 2);
          const simSales = Math.min(demand * noise, capacity);
          const sn = simSales * d.profitUnit - monthlyOutflow - holding;
          const minCash = Math.min(p.capital - monthlyOutflow, p.capital + sn);
          if (sn < 0) loss++;
          if (minCash < 0) cashNeg++;
          sum += sn; nets[t + (sign > 0 ? 0 : 1)] = sn;
        }
      }
      const sorted = [...nets].sort((a, b) => a - b);
      return { demandUnits: r2(demand), net, expectedNet: r2(sum / trials),
        medianNet: r2(sorted[Math.floor(trials / 2)]),
        worst5Net: r2(sorted[Math.min(trials - 1, Math.floor(trials * 0.05))]),
        lossProbability: r2(loss / trials * 100),
        cashNegativeProbability: r2(cashNeg / trials * 100) };
    };
    const current = simNet(d.expectedDemand);
    const proposed = proposedDemand == null ? null : simNet(proposedDemand);
    if (proposed) proposed.deltaVsCurrent = r2(proposed.net - current.net);
    const demandAtPrice = (elasticity, ratio) =>
      r2((proposedDemand == null ? d.expectedDemand : proposedDemand) * Math.pow(ratio, elasticity));
    const priceSensitivity = [0.9, 1.1].map(ratio => ({
      ratio, price: r2(d.sellPrice * ratio),
      demandPriorElasticity: demandAtPrice(priorElasticity, ratio),
      demandProposedElasticity: proposedElasticity == null ? null
        : demandAtPrice(proposedElasticity, ratio) }));
    const proposal = demandReady ? {
      monthlyDemand: proposedDemand,
      elasticity: proposedElasticity,
      requiresApproval: true, applied: false,
      instruction: 'اقتراح فقط بموافقتك: راجعه ثم عدّل طلبك الشهري' +
        (proposedElasticity == null ? '' : ' ومرونتك') +
        ' بنفسك في نموذج المشروع إن اقتنعت — لم نطبّق شيئًا على مدخلاتك.',
    } : null;
    const cashExplanation = p.capital <= 0
      ? 'احتمال نقد سالب ١٠٠٪ هنا لأن رأس مالك المعلن صفر والتسويق والثابت يخرجان قبل إيراد الشهر في النموذج — ليس حكم خسارة، وأدخل رأس مال حقيقيًا لقراءة سيولة أصدق.'
      : null;
    return { valid: true, status, weeks, rejectedCount, rows, trials, seed,
      thresholds: { minDemandWeeks: MIN_DEMAND_WEEKS,
        minElasticityWeeks: MIN_ELASTICITY_WEEKS, minPriceSpreadPercent: 5,
        priorWeightWeeks: K },
      currentBase: { sellPrice: r2(d.sellPrice), expectedDemand: r2(d.expectedDemand),
        profitUnit: d.profitUnit, elasticity: priorElasticity, elasticitySource,
        capital: r2(p.capital) },
      demand: { ready: demandReady, observedMonthlyMean: ds.mean == null ? null : r2(ds.mean),
        observedMonthlySd: ds.sd == null ? null : r2(ds.sd),
        observedCvPercent: ds.mean > 0 && ds.sd != null ? r2(ds.sd / ds.mean * 100) : null,
        ci95: demandCi, proposed: proposedDemand,
        deltaPercent: proposedDemand == null ? null
          : r2((proposedDemand / d.expectedDemand - 1) * 100) },
      elasticity: { ready: elasticityReady, pricedWeeks: priced.length,
        distinctPrices, priceSpreadPercent: r2(priceSpread * 100),
        regression, proposed: proposedElasticity, reasons: elasticityReasons },
      current, proposed, priceSensitivity, proposal,
      applied: false, requiresApproval: true, cashExplanation,
      criteria: 'الطلب المقترح متوسط موزون معلن: مدخلاتك الحالية بوزن ٤ أسابيع تمتزج بمتوسط طلبك الشهري المشاهد، ' +
        'والمرونة المقترحة ميل انحدار لوغاريتمي (طلبات مقابل سعر) منكمش نحو مرونتك الحالية بوزن الأسابيع، ' +
        'وصافي الحالية والمقترحة يُحاكيان ' + trials + ' احتمالًا بنفس البذرة وتذبذب طلب معلن ' + r2(cv * 100) + '٪.',
      assumptions: 'من أسابيعك المسجلة فقط على جهازك — لا بيانات سوق خارجية. سعر الأسبوع كما سجلته أو مستنتج مبيعات÷طلبات، ' +
        'وطلب شهري مشاهد = طلبات الأسبوع × ٤٫٣٣. لا اقتراح طلب قبل ٤ أسابيع، ولا اقتراح مرونة قبل ٦ أسابيع بسعر معروف ' +
        'و٣ أسعار مميزة ومدى سعر ٥٪ على الأقل وميل داخل [-٤، -٠٫١].' +
        (cashExplanation ? ' ' + cashExplanation : ''),
      limits: 'اقتراح إرشادي بموافقتك فقط ولا يُطبَّق تلقائيًا؛ أسابيع قليلة أو موسم أو حملة أو نفاد مخزون قد تحرّك الطلب لا السعر، ' +
        'فالمرونة المشاهدة ارتباط لا سببية مؤكدة — قارنها بتجربة سعر مقاسة قبل تثبيتها.',
      note: status === 'insufficient'
        ? 'لا معايرة مختلقة بعد: أسابيع صالحة مسجلة ' + weeks + ' من ٤ لازمة لاقتراح طلب — سجّل أسابيعك في التسجيل الأسبوعي وستظهر المعايرة هنا.'
        : status === 'demand-only'
          ? 'طلبك قابل للمعايرة من ' + weeks + ' أسبوعًا، لكن المرونة لا تُقترح بعد: ' + elasticityReasons.join('؛ ') + '.'
          : 'معايرة كاملة من ' + weeks + ' أسبوعًا: طلب ومرونة مقترحان من فعليّك، بموافقتك فقط وبلا تطبيق تلقائي.' };
  }


  // ===== حساسية التكلفة والمرتجعات من الفعلي الأسبوعي بحدود صدق (v68) =====
  // من أسابيعك المسجلة فقط: تكلفة وحدة ومرتجعات مشاهدة منكمشة نحو
  // مدخلاتك، وسيناريوهات حساسية معلنة (تكلفة ±١٠٪، مرتجعات ±٥ نقاط)
  // وحدّا انقلاب الربح. اقتراح بموافقتك فقط — لا تطبيق تلقائي ولا
  // معايرة مختلقة عند قلة البيانات.
  function costReturnsSensitivity(project, planInput, opts) {
    const o = opts || {};
    const p = Core.normalizeProject(project);
    const plan = planInput || currentPlan(p);
    const d = derivePlan(p, plan);
    const finite = (v, fb) => Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : fb;
    if (!(d.sellPrice > 0) || !(d.expectedDemand > 0) || d.profitUnit == null) {
      return { valid: false, status: 'invalid', weeks: 0, rows: [], proposal: null,
        applied: false, requiresApproval: true,
        note: 'لا حساسية بعد: تحتاج سعر بيع وطلبًا شهريًا وربح وحدة قابلًا للحساب من نموذج مشروعك أولًا.' };
    }
    const MIN_WEEKS = 4, K = 4; // حد أسابيع ووزن أولي معلنان
    const raw = Array.isArray(o.weeklyEntries) ? o.weeklyEntries : [];
    const rows = [];
    let rejectedCount = 0;
    for (const e of raw.slice(-52)) {
      if (!e || typeof e !== 'object') { rejectedCount++; continue; }
      let orders = Number(e.orders) > 0 ? Number(e.orders) : 0;
      const sales = Number(e.sales) > 0 ? Number(e.sales) : 0;
      if (!(orders > 0) && sales > 0) orders = sales / d.sellPrice;
      const costRaw = Number(e.productCost) > 0 ? Number(e.productCost)
        : (Number(e.unitCost) > 0 ? Number(e.unitCost)
          : (Number(e.costPerUnit) > 0 ? Number(e.costPerUnit) : null));
      let returnRate = null, returnSource = 'بلا مرتجعات مسجلة';
      if (e.returnRatePercent != null && e.returnRatePercent !== '' &&
          Number.isFinite(Number(e.returnRatePercent)) && Number(e.returnRatePercent) >= 0) {
        returnRate = clamp(Number(e.returnRatePercent), 0, 90);
        returnSource = 'نسبة سجلتها';
      } else if (orders > 0 && e.returns != null && e.returns !== '' &&
          Number.isFinite(Number(e.returns)) && Number(e.returns) >= 0) {
        returnRate = clamp(Number(e.returns) / orders * 100, 0, 90);
        returnSource = 'مستنتجة مرتجعات÷طلبات';
      }
      if (costRaw == null && returnRate == null) { rejectedCount++; continue; }
      rows.push({ week: String(e.week || ('أسبوع ' + (rows.length + 1))).slice(0, 60),
        orders: r2(clamp(orders, 0, 1e7)),
        productCost: costRaw == null ? null : r2(clamp(costRaw, 0.01, 1e7)),
        returnsCount: e.returns != null && e.returns !== '' &&
          Number.isFinite(Number(e.returns)) ? r2(Math.max(0, Number(e.returns))) : null,
        returnRatePercent: returnRate == null ? null : r2(returnRate),
        returnSource });
    }
    const stats = arr => {
      const n = arr.length;
      if (!n) return { n: 0, mean: null, sd: null };
      const mean = arr.reduce((a, x) => a + x, 0) / n;
      const sd = n > 1 ? Math.sqrt(arr.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1)) : null;
      return { n, mean, sd };
    };
    const dim = (current, obs, lo, hi) => {
      const st = stats(obs);
      const ready = st.n >= MIN_WEEKS;
      return { ready, weeks: st.n, current: r2(current),
        observedMean: st.mean == null ? null : r2(st.mean),
        observedSd: st.sd == null ? null : r2(st.sd),
        ci95: ready && st.sd != null
          ? { low: r2(clamp(st.mean - 1.96 * st.sd / Math.sqrt(st.n), lo, hi)),
              high: r2(clamp(st.mean + 1.96 * st.sd / Math.sqrt(st.n), lo, hi)) } : null,
        proposed: ready ? r2(clamp((K * current + st.n * st.mean) / (K + st.n), lo, hi)) : null };
    };
    const cost = dim(p.productCost,
      rows.filter(r => r.productCost != null).map(r => r.productCost), 0, 1e7);
    cost.deltaPercent = cost.proposed == null || !(p.productCost > 0) ? null
      : r2((cost.proposed / p.productCost - 1) * 100);
    const returns = dim(p.returnRatePercent,
      rows.filter(r => r.returnRatePercent != null).map(r => r.returnRatePercent), 0, 90);
    returns.deltaPoints = returns.proposed == null ? null
      : r2(returns.proposed - p.returnRatePercent);
    const status = cost.ready && returns.ready ? 'full'
      : (cost.ready || returns.ready) ? 'partial' : 'insufficient';
    // سيناريوهات حساسية معلنة + المقترح من فعليّك، نفس البذرة لكل سيناريو
    const trials = clamp(Math.round(finite(o.trials, 8000) / 2) * 2, 100, 50000);
    const seed = Math.round(finite(o.seed, 68068));
    const cv = clamp(finite(o.demandCv, 0.3), 0.05, 1);
    const monthlyOutflow = d.marketingBudget + p.fixedMonthly;
    const capacity = p.capacity > 0 ? p.capacity : Infinity;
    const salesBase = Math.min(d.expectedDemand, capacity);
    const profitUnitFor = (unitCost, returnRatePercent) => {
      const pc = Core.pricingCalc({ ...p, sellPrice: d.sellPrice,
        productCost: unitCost, returnRatePercent });
      return pc ? r2(pc.profit + d.mixDelta) : null;
    };
    const scenario = (id, name, unitCost, returnRatePercent, source) => {
      const profitUnit = profitUnitFor(unitCost, returnRatePercent);
      const holding = d.stockTarget * unitCost * p.holdingRatePercent / 100 / 12;
      if (profitUnit == null) return { id, name, productCost: r2(unitCost),
        returnRatePercent: r2(returnRatePercent), profitUnit: null, net: null,
        expectedNet: null, medianNet: null, worst5Net: null,
        lossProbability: null, cashNegativeProbability: null, source,
        verdict: 'ربح الوحدة غير قابل للحساب عند هذه التركيبة — الرسوم والمرتجعات تلتهم السعر كله.' };
      const net = r2(salesBase * profitUnit - monthlyOutflow - holding);
      const rng = Core.seededRng(seed);
      const sigma = Math.sqrt(Math.log(1 + cv * cv));
      let loss = 0, cashNeg = 0, sum = 0;
      const nets = new Float64Array(trials);
      for (let t = 0; t < trials; t += 2) {
        let u = 0, v = 0;
        while (u === 0) u = rng();
        while (v === 0) v = rng();
        const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
        for (const sign of [1, -1]) {
          const noise = Math.exp(sign * sigma * z - sigma * sigma / 2);
          const simSales = Math.min(d.expectedDemand * noise, capacity);
          const sn = simSales * profitUnit - monthlyOutflow - holding;
          const minCash = Math.min(p.capital - monthlyOutflow, p.capital + sn);
          if (sn < 0) loss++;
          if (minCash < 0) cashNeg++;
          sum += sn; nets[t + (sign > 0 ? 0 : 1)] = sn;
        }
      }
      const sorted = [...nets].sort((a, b) => a - b);
      return { id, name, productCost: r2(unitCost),
        returnRatePercent: r2(returnRatePercent), profitUnit, net,
        expectedNet: r2(sum / trials),
        medianNet: r2(sorted[Math.floor(trials / 2)]),
        worst5Net: r2(sorted[Math.min(trials - 1, Math.floor(trials * 0.05))]),
        lossProbability: r2(loss / trials * 100),
        cashNegativeProbability: r2(cashNeg / trials * 100), source, verdict: '' };
    };
    const scenarios = [
      scenario('current', 'مدخلاتك الحالية', p.productCost, p.returnRatePercent,
        'تكلفة ومرتجعات نموذج مشروعك كما هي'),
      scenario('cost-down', 'تكلفة أقل ١٠٪', p.productCost * 0.9, p.returnRatePercent,
        'سيناريو حساسية معلن لا عرض مورد'),
      scenario('cost-up', 'تكلفة أعلى ١٠٪', p.productCost * 1.1, p.returnRatePercent,
        'سيناريو حساسية معلن لا توقع سوق'),
      scenario('returns-down', 'مرتجعات أقل ٥ نقاط', p.productCost,
        Math.max(0, p.returnRatePercent - 5), 'سيناريو حساسية معلن'),
      scenario('returns-up', 'مرتجعات أعلى ٥ نقاط', p.productCost,
        Math.min(90, p.returnRatePercent + 5), 'سيناريو حساسية معلن'),
    ];
    if (status !== 'insufficient') {
      scenarios.push(scenario('proposed', 'مقترح من فعليّك الأسبوعي',
        cost.ready ? cost.proposed : p.productCost,
        returns.ready ? returns.proposed : p.returnRatePercent,
        'من أسابيعك المسجلة منكمشًا نحو مدخلاتك — اقتراح بموافقتك فقط'));
    }
    const current = scenarios[0];
    for (const s of scenarios) {
      s.deltaVsCurrent = s.net == null || current.net == null ? null
        : r2(s.net - current.net);
      if (!s.verdict) s.verdict = s.id === 'current'
        ? 'خط أساسك الحالي: قارن به حساسية التكلفة والمرتجعات والمقترح من فعليّك.'
        : s.profitUnit <= 0
          ? 'عند هذه التركيبة تخسر كل وحدة — لا طلب إضافي يعوّض قبل خفض تكلفة أو مرتجعات أو رفع سعر.'
          : s.deltaVsCurrent > 0.01
            ? 'يكسب عن الحالي داخل افتراضاتك — تحقق أنه قابل للتحقيق فعلًا لا رقمًا على ورق.'
            : s.deltaVsCurrent < -0.01
              ? 'يخسر عن الحالي داخل افتراضاتك — هذا حجم ما يجب أن تحميه من تدهور التكلفة أو المرتجعات.'
              : 'مساوٍ للحالي عمليًا داخل افتراضاتك.';
    }
    const flip = {
      costIncreasePercentToZeroProfit: d.profitUnit > 0 && p.productCost > 0
        ? r2(d.profitUnit / p.productCost * 100) : null,
      returnsIncreasePointsToZeroProfit: d.profitUnit > 0
        ? r2(d.profitUnit * 100 / d.sellPrice) : null,
      netPerCostPound: r2(-salesBase),
      netPerReturnsPoint: r2(-salesBase * d.sellPrice / 100),
    };
    const proposal = status === 'insufficient' ? null : {
      productCost: cost.ready ? cost.proposed : null,
      returnRatePercent: returns.ready ? returns.proposed : null,
      requiresApproval: true, applied: false,
      instruction: 'اقتراح فقط بموافقتك: راجعه ثم عدّل ' +
        [cost.ready ? 'تكلفة منتجك' : null,
         returns.ready ? 'نسبة مرتجعاتك' : null].filter(Boolean).join(' و') +
        ' بنفسك في نموذج المشروع إن اقتنعت — لم نطبّق شيئًا على مدخلاتك.',
    };
    const cashExplanation = p.capital <= 0
      ? 'احتمال نقد سالب ١٠٠٪ هنا لأن رأس مالك المعلن صفر والتسويق والثابت يخرجان قبل إيراد الشهر في النموذج — ليس حكم خسارة، وأدخل رأس مال حقيقيًا لقراءة سيولة أصدق.'
      : null;
    return { valid: true, status, weeks: rows.length, rejectedCount, rows,
      trials, seed,
      thresholds: { minWeeks: MIN_WEEKS, priorWeightWeeks: K },
      currentBase: { sellPrice: r2(d.sellPrice), expectedDemand: r2(d.expectedDemand),
        profitUnit: d.profitUnit, productCost: r2(p.productCost),
        returnRatePercent: r2(p.returnRatePercent), capital: r2(p.capital) },
      cost, returns, scenarios, current, flip, proposal,
      applied: false, requiresApproval: true, cashExplanation,
      criteria: 'المقترح متوسط موزون معلن لكل بُعد وحده: مدخلاتك الحالية بوزن ٤ أسابيع تمتزج بمتوسط مشاهداتك، ' +
        'وسيناريوهات الحساسية تكلفة ±١٠٪ ومرتجعات ±٥ نقاط حول الحالي، وكل سيناريو يُحاكى ' +
        trials + ' احتمالًا بنفس البذرة وتذبذب طلب معلن ' + r2(cv * 100) + '٪، ' +
        'وحدّا الانقلاب من خطية ربح الوحدة في التكلفة والمرتجعات.',
      assumptions: 'من أسابيعك المسجلة فقط على جهازك — لا بيانات سوق خارجية. تكلفة الأسبوع كما سجلتها، ' +
        'ونسبة مرتجعاته كما سجلتها أو مستنتجة مرتجعات÷طلبات. لا اقتراح لأي بُعد قبل ٤ أسابيع مسجلة فيه، ' +
        'والبُعد غير الجاهز يبقى على مدخلاتك الحالية في سيناريو المقترح.' +
        (cashExplanation ? ' ' + cashExplanation : ''),
      limits: 'اقتراح إرشادي بموافقتك فقط ولا يُطبَّق تلقائيًا؛ تكلفة أسبوع قد تشمل شحنة استثنائية ومرتجعات قد تتأخر عن أسبوع بيعها، ' +
        'فالمشاهد ارتباط بأسابيعك لا حقيقة ثابتة — راجع الأسابيع الشاذة قبل اعتماد المقترح.',
      note: status === 'insufficient'
        ? 'لا معايرة مختلقة بعد: أسابيع بتكلفة مسجلة ' + cost.weeks +
          ' وبمرتجعات مسجلة ' + returns.weeks + ' من ٤ لازمة لكل بُعد — ' +
          'سجّل تكلفة الوحدة ومرتجعات الأسبوع في التسجيل الأسبوعي وسيظهر المقترح هنا، وسيناريوهات الحساسية حول الحالي معروضة من الآن.'
        : status === 'partial'
          ? 'بُعد واحد قابل للمعايرة من فعليّك والآخر لا بعد: تكلفة ' + cost.weeks +
            ' أسبوعًا ومرتجعات ' + returns.weeks + ' أسبوعًا من ٤ لازمة لكل بُعد.'
          : 'معايرة كاملة من فعليّك: تكلفة ' + cost.weeks + ' أسبوعًا ومرتجعات ' +
            returns.weeks + ' أسبوعًا، بموافقتك فقط وبلا تطبيق تلقائي.' };
  }

  // ===== حساسية الرسوم والشحن من الفعلي الأسبوعي بحدود صدق (v69) =====
  // من أسابيعك المسجلة فقط: رسوم نسبية وثابتة وشحن للبيعة مشاهدة منكمشة
  // نحو مدخلاتك، وسيناريوهات حساسية معلنة (رسوم ±٢ نقطة، شحن ±٢٥٪)
  // وحدّا انقلاب الربح. اقتراح بموافقتك فقط — لا تطبيق تلقائي ولا
  // معايرة مختلقة عند قلة البيانات.
  function feesShippingSensitivity(project, planInput, opts) {
    const o = opts || {};
    const p = Core.normalizeProject(project);
    const plan = planInput || currentPlan(p);
    const d = derivePlan(p, plan);
    const finite = (v, fb) => Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : fb;
    if (!(d.sellPrice > 0) || !(d.expectedDemand > 0) || d.profitUnit == null) {
      return { valid: false, status: 'invalid', weeks: 0, rows: [], proposal: null,
        applied: false, requiresApproval: true,
        note: 'لا حساسية بعد: تحتاج سعر بيع وطلبًا شهريًا وربح وحدة قابلًا للحساب من نموذج مشروعك أولًا.' };
    }
    const MIN_WEEKS = 4, K = 4; // حد أسابيع ووزن أولي معلنان
    const raw = Array.isArray(o.weeklyEntries) ? o.weeklyEntries : [];
    const rows = [];
    let rejectedCount = 0;
    const given = v => v != null && v !== '' && Number.isFinite(Number(v)) && Number(v) >= 0;
    for (const e of raw.slice(-52)) {
      if (!e || typeof e !== 'object') { rejectedCount++; continue; }
      let orders = Number(e.orders) > 0 ? Number(e.orders) : 0;
      const sales = Number(e.sales) > 0 ? Number(e.sales) : 0;
      if (!(orders > 0) && sales > 0) orders = sales / d.sellPrice;
      let feePercent = null, feeSource = 'بلا رسوم مسجلة';
      if (given(e.feePercent)) {
        feePercent = clamp(Number(e.feePercent), 0, 90);
        feeSource = 'نسبة سجلتها';
      } else if (sales > 0 && given(e.feesTotal)) {
        feePercent = clamp(Number(e.feesTotal) / sales * 100, 0, 90);
        feeSource = 'مستنتجة إجمالي رسوم÷مبيعات';
      }
      const feeFixed = given(e.feeFixed) ? clamp(Number(e.feeFixed), 0, 1e7) : null;
      let shipping = null, shippingSource = 'بلا شحن مسجل';
      if (given(e.shippingPerUnit)) {
        shipping = clamp(Number(e.shippingPerUnit), 0, 1e7);
        shippingSource = 'شحن للبيعة سجلته';
      } else if (given(e.shipping) && e.shipping !== 0) {
        shipping = clamp(Number(e.shipping), 0, 1e7);
        shippingSource = 'شحن للبيعة سجلته';
      } else if (orders > 0 && given(e.shippingTotal)) {
        shipping = clamp(Number(e.shippingTotal) / orders, 0, 1e7);
        shippingSource = 'مستنتج إجمالي شحن÷طلبات';
      }
      if (feePercent == null && feeFixed == null && shipping == null) { rejectedCount++; continue; }
      rows.push({ week: String(e.week || ('أسبوع ' + (rows.length + 1))).slice(0, 60),
        orders: r2(clamp(orders, 0, 1e7)),
        feePercent: feePercent == null ? null : r2(feePercent), feeSource,
        feeFixed: feeFixed == null ? null : r2(feeFixed),
        shipping: shipping == null ? null : r2(shipping), shippingSource });
    }
    const stats = arr => {
      const n = arr.length;
      if (!n) return { n: 0, mean: null, sd: null };
      const mean = arr.reduce((a, x) => a + x, 0) / n;
      const sd = n > 1 ? Math.sqrt(arr.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1)) : null;
      return { n, mean, sd };
    };
    const dim = (current, obs, lo, hi) => {
      const st = stats(obs);
      const ready = st.n >= MIN_WEEKS;
      return { ready, weeks: st.n, current: r2(current),
        observedMean: st.mean == null ? null : r2(st.mean),
        observedSd: st.sd == null ? null : r2(st.sd),
        ci95: ready && st.sd != null
          ? { low: r2(clamp(st.mean - 1.96 * st.sd / Math.sqrt(st.n), lo, hi)),
              high: r2(clamp(st.mean + 1.96 * st.sd / Math.sqrt(st.n), lo, hi)) } : null,
        proposed: ready ? r2(clamp((K * current + st.n * st.mean) / (K + st.n), lo, hi)) : null };
    };
    const feePercentDim = dim(p.feePercent,
      rows.filter(r => r.feePercent != null).map(r => r.feePercent), 0, 90);
    feePercentDim.deltaPoints = feePercentDim.proposed == null ? null
      : r2(feePercentDim.proposed - p.feePercent);
    const feeFixedDim = dim(p.feeFixed,
      rows.filter(r => r.feeFixed != null).map(r => r.feeFixed), 0, 1e7);
    feeFixedDim.deltaPercent = feeFixedDim.proposed == null || !(p.feeFixed > 0) ? null
      : r2((feeFixedDim.proposed / p.feeFixed - 1) * 100);
    const shippingDim = dim(p.shipping,
      rows.filter(r => r.shipping != null).map(r => r.shipping), 0, 1e7);
    shippingDim.deltaPercent = shippingDim.proposed == null || !(p.shipping > 0) ? null
      : r2((shippingDim.proposed / p.shipping - 1) * 100);
    const readyCount = [feePercentDim, feeFixedDim, shippingDim].filter(x => x.ready).length;
    const status = readyCount === 3 ? 'full' : readyCount > 0 ? 'partial' : 'insufficient';
    const trials = clamp(Math.round(finite(o.trials, 8000) / 2) * 2, 100, 50000);
    const seed = Math.round(finite(o.seed, 69069));
    const cv = clamp(finite(o.demandCv, 0.3), 0.05, 1);
    const monthlyOutflow = d.marketingBudget + p.fixedMonthly;
    const capacity = p.capacity > 0 ? p.capacity : Infinity;
    const salesBase = Math.min(d.expectedDemand, capacity);
    const holding = d.stockTarget * p.productCost * p.holdingRatePercent / 100 / 12;
    const profitUnitFor = (feePercent, feeFixed, shipping) => {
      const pc = Core.pricingCalc({ ...p, sellPrice: d.sellPrice,
        feePercent, feeFixed, shipping });
      return pc ? r2(pc.profit + d.mixDelta) : null;
    };
    const scenario = (id, name, feePercent, feeFixed, shipping, source) => {
      const profitUnit = profitUnitFor(feePercent, feeFixed, shipping);
      if (profitUnit == null) return { id, name, feePercent: r2(feePercent),
        feeFixed: r2(feeFixed), shipping: r2(shipping), profitUnit: null, net: null,
        expectedNet: null, medianNet: null, worst5Net: null,
        lossProbability: null, cashNegativeProbability: null, source,
        verdict: 'ربح الوحدة غير قابل للحساب عند هذه التركيبة — الرسوم والمرتجعات تلتهم السعر كله.' };
      const net = r2(salesBase * profitUnit - monthlyOutflow - holding);
      const rng = Core.seededRng(seed);
      const sigma = Math.sqrt(Math.log(1 + cv * cv));
      let loss = 0, cashNeg = 0, sum = 0;
      const nets = new Float64Array(trials);
      for (let t = 0; t < trials; t += 2) {
        let u = 0, v = 0;
        while (u === 0) u = rng();
        while (v === 0) v = rng();
        const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
        for (const sign of [1, -1]) {
          const noise = Math.exp(sign * sigma * z - sigma * sigma / 2);
          const simSales = Math.min(d.expectedDemand * noise, capacity);
          const sn = simSales * profitUnit - monthlyOutflow - holding;
          const minCash = Math.min(p.capital - monthlyOutflow, p.capital + sn);
          if (sn < 0) loss++;
          if (minCash < 0) cashNeg++;
          sum += sn; nets[t + (sign > 0 ? 0 : 1)] = sn;
        }
      }
      const sorted = [...nets].sort((a, b) => a - b);
      return { id, name, feePercent: r2(feePercent), feeFixed: r2(feeFixed),
        shipping: r2(shipping), profitUnit, net,
        expectedNet: r2(sum / trials),
        medianNet: r2(sorted[Math.floor(trials / 2)]),
        worst5Net: r2(sorted[Math.min(trials - 1, Math.floor(trials * 0.05))]),
        lossProbability: r2(loss / trials * 100),
        cashNegativeProbability: r2(cashNeg / trials * 100), source, verdict: '' };
    };
    const scenarios = [
      scenario('current', 'مدخلاتك الحالية', p.feePercent, p.feeFixed, p.shipping,
        'رسوم وشحن نموذج مشروعك كما هي'),
      scenario('fees-down', 'رسوم نسبية أقل نقطتين', Math.max(0, p.feePercent - 2),
        p.feeFixed, p.shipping, 'سيناريو حساسية معلن لا عرض قناة'),
      scenario('fees-up', 'رسوم نسبية أعلى نقطتين', Math.min(90, p.feePercent + 2),
        p.feeFixed, p.shipping, 'سيناريو حساسية معلن لا توقع عمولة'),
      scenario('shipping-down', 'شحن أقل ٢٥٪', p.feePercent, p.feeFixed,
        p.shipping * 0.75, 'سيناريو حساسية معلن لا عرض شركة شحن'),
      scenario('shipping-up', 'شحن أعلى ٢٥٪', p.feePercent, p.feeFixed,
        p.shipping * 1.25, 'سيناريو حساسية معلن لا توقع أسعار شحن'),
    ];
    if (status !== 'insufficient') {
      scenarios.push(scenario('proposed', 'مقترح من فعليّك الأسبوعي',
        feePercentDim.ready ? feePercentDim.proposed : p.feePercent,
        feeFixedDim.ready ? feeFixedDim.proposed : p.feeFixed,
        shippingDim.ready ? shippingDim.proposed : p.shipping,
        'من أسابيعك المسجلة منكمشًا نحو مدخلاتك — اقتراح بموافقتك فقط'));
    }
    const current = scenarios[0];
    for (const s of scenarios) {
      s.deltaVsCurrent = s.net == null || current.net == null ? null
        : r2(s.net - current.net);
      if (!s.verdict) s.verdict = s.id === 'current'
        ? 'خط أساسك الحالي: قارن به حساسية الرسوم والشحن والمقترح من فعليّك.'
        : s.profitUnit <= 0
          ? 'عند هذه التركيبة تخسر كل وحدة — لا طلب إضافي يعوّض قبل خفض رسوم أو شحن أو رفع سعر.'
          : s.deltaVsCurrent > 0.01
            ? 'يكسب عن الحالي داخل افتراضاتك — تحقق أنه قابل للتحقيق فعلًا لا رقمًا على ورق.'
            : s.deltaVsCurrent < -0.01
              ? 'يخسر عن الحالي داخل افتراضاتك — هذا حجم ما يجب أن تحميه من تدهور الرسوم أو الشحن.'
              : 'مساوٍ للحالي عمليًا داخل افتراضاتك.';
    }
    const flip = {
      feeIncreasePointsToZeroProfit: d.profitUnit > 0
        ? r2(d.profitUnit * 100 / d.sellPrice) : null,
      shippingIncreasePercentToZeroProfit: d.profitUnit > 0 && p.shipping > 0
        ? r2(d.profitUnit / p.shipping * 100) : null,
      netPerFeePoint: r2(-salesBase * d.sellPrice / 100),
      netPerShippingPound: r2(-salesBase),
    };
    const proposal = status === 'insufficient' ? null : {
      feePercent: feePercentDim.ready ? feePercentDim.proposed : null,
      feeFixed: feeFixedDim.ready ? feeFixedDim.proposed : null,
      shipping: shippingDim.ready ? shippingDim.proposed : null,
      requiresApproval: true, applied: false,
      instruction: 'اقتراح فقط بموافقتك: راجعه ثم عدّل ' +
        [feePercentDim.ready ? 'رسومك النسبية' : null,
         feeFixedDim.ready ? 'رسومك الثابتة' : null,
         shippingDim.ready ? 'شحنك للبيعة' : null].filter(Boolean).join(' و') +
        ' بنفسك في نموذج المشروع إن اقتنعت — لم نطبّق شيئًا على مدخلاتك.',
    };
    const cashExplanation = p.capital <= 0
      ? 'احتمال نقد سالب ١٠٠٪ هنا لأن رأس مالك المعلن صفر والتسويق والثابت يخرجان قبل إيراد الشهر في النموذج — ليس حكم خسارة، وأدخل رأس مال حقيقيًا لقراءة سيولة أصدق.'
      : null;
    return { valid: true, status, weeks: rows.length, rejectedCount, rows,
      trials, seed,
      thresholds: { minWeeks: MIN_WEEKS, priorWeightWeeks: K },
      currentBase: { sellPrice: r2(d.sellPrice), expectedDemand: r2(d.expectedDemand),
        profitUnit: d.profitUnit, feePercent: r2(p.feePercent),
        feeFixed: r2(p.feeFixed), shipping: r2(p.shipping), capital: r2(p.capital) },
      feePercent: feePercentDim, feeFixed: feeFixedDim, shipping: shippingDim,
      scenarios, current, flip, proposal,
      applied: false, requiresApproval: true, cashExplanation,
      criteria: 'المقترح متوسط موزون معلن لكل بُعد وحده: مدخلاتك الحالية بوزن ٤ أسابيع تمتزج بمتوسط مشاهداتك، ' +
        'وسيناريوهات الحساسية رسوم نسبية ±٢ نقطة وشحن ±٢٥٪ حول الحالي، وكل سيناريو يُحاكى ' +
        trials + ' احتمالًا بنفس البذرة وتذبذب طلب معلن ' + r2(cv * 100) + '٪، ' +
        'وحدّا الانقلاب من خطية ربح الوحدة في الرسوم والشحن.',
      assumptions: 'من أسابيعك المسجلة فقط على جهازك — لا بيانات سوق خارجية. رسوم الأسبوع وشحنه كما سجلتهما، ' +
        'أو مستنتجين إجمالي رسوم÷مبيعات وإجمالي شحن÷طلبات. لا اقتراح لأي بُعد قبل ٤ أسابيع مسجلة فيه، ' +
        'والبُعد غير الجاهز يبقى على مدخلاتك الحالية في سيناريو المقترح.' +
        (cashExplanation ? ' ' + cashExplanation : ''),
      limits: 'اقتراح إرشادي بموافقتك فقط ولا يُطبَّق تلقائيًا؛ رسوم أسبوع قد تشمل تسوية مؤجلة وشحن قد يختلف بمناطق الطلبات، ' +
        'فالمشاهد ارتباط بأسابيعك لا حقيقة ثابتة — راجع الأسابيع الشاذة قبل اعتماد المقترح.',
      note: status === 'insufficient'
        ? 'لا معايرة مختلقة بعد: أسابيع برسوم نسبية مسجلة ' + feePercentDim.weeks +
          ' وبرسوم ثابتة ' + feeFixedDim.weeks + ' وبشحن ' + shippingDim.weeks +
          ' من ٤ لازمة لكل بُعد — سجّل رسوم وشحن الأسبوع في التسجيل الأسبوعي وسيظهر المقترح هنا، ' +
          'وسيناريوهات الحساسية حول الحالي معروضة من الآن.'
        : status === 'partial'
          ? 'بعض الأبعاد قابل للمعايرة من فعليّك وبعضها لا بعد: رسوم نسبية ' +
            feePercentDim.weeks + ' أسبوعًا وثابتة ' + feeFixedDim.weeks +
            ' وشحن ' + shippingDim.weeks + ' من ٤ لازمة لكل بُعد.'
          : 'معايرة كاملة من فعليّك: رسوم نسبية ' + feePercentDim.weeks +
            ' أسبوعًا وثابتة ' + feeFixedDim.weeks + ' وشحن ' + shippingDim.weeks +
            ' أسبوعًا، بموافقتك فقط وبلا تطبيق تلقائي.' };
  }


  // ===== حساسية التغليف والإعلان لكل بيعة من الفعلي الأسبوعي بحدود صدق (v70) =====
  // من أسابيعك المسجلة فقط: تغليف وإعلان لكل بيعة مشاهدان منكمشان نحو
  // مدخلاتك، وسيناريوهات حساسية معلنة (تغليف ±٢٥٪ وإعلان ±٢٥٪)
  // وحدّا انقلاب الربح. اقتراح بموافقتك فقط — لا تطبيق تلقائي ولا
  // معايرة مختلقة عند قلة البيانات.
  function packagingAdSensitivity(project, planInput, opts) {
    const o = opts || {};
    const p = Core.normalizeProject(project);
    const plan = planInput || currentPlan(p);
    const d = derivePlan(p, plan);
    const finite = (v, fb) => Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : fb;
    if (!(d.sellPrice > 0) || !(d.expectedDemand > 0) || d.profitUnit == null) {
      return { valid: false, status: 'invalid', weeks: 0, rows: [], proposal: null,
        applied: false, requiresApproval: true,
        note: 'لا حساسية بعد: تحتاج سعر بيع وطلبًا شهريًا وربح وحدة قابلًا للحساب من نموذج مشروعك أولًا.' };
    }
    const MIN_WEEKS = 4, K = 4; // حد أسابيع ووزن أولي معلنان
    const raw = Array.isArray(o.weeklyEntries) ? o.weeklyEntries : [];
    const rows = [];
    let rejectedCount = 0;
    const given = v => v != null && v !== '' && Number.isFinite(Number(v)) && Number(v) >= 0;
    for (const e of raw.slice(-52)) {
      if (!e || typeof e !== 'object') { rejectedCount++; continue; }
      let orders = Number(e.orders) > 0 ? Number(e.orders) : 0;
      const sales = Number(e.sales) > 0 ? Number(e.sales) : 0;
      if (!(orders > 0) && sales > 0) orders = sales / d.sellPrice;
      let packaging = null, packagingSource = 'بلا تغليف مسجل';
      if (given(e.packagingPerUnit)) {
        packaging = clamp(Number(e.packagingPerUnit), 0, 1e7);
        packagingSource = 'تغليف للبيعة سجلته';
      } else if (given(e.packaging) && e.packaging !== 0) {
        packaging = clamp(Number(e.packaging), 0, 1e7);
        packagingSource = 'تغليف للبيعة سجلته';
      } else if (orders > 0 && given(e.packagingTotal)) {
        packaging = clamp(Number(e.packagingTotal) / orders, 0, 1e7);
        packagingSource = 'مستنتج إجمالي تغليف÷طلبات';
      }
      let adPerSale = null, adSource = 'بلا إعلان مسجل';
      if (given(e.adPerSale)) {
        adPerSale = clamp(Number(e.adPerSale), 0, 1e7);
        adSource = 'إعلان للبيعة سجلته';
      } else if (orders > 0 && given(e.adTotal)) {
        adPerSale = clamp(Number(e.adTotal) / orders, 0, 1e7);
        adSource = 'مستنتج إجمالي إعلان÷طلبات';
      } else if (orders > 0 && given(e.spend) && Number(e.spend) > 0) {
        adPerSale = clamp(Number(e.spend) / orders, 0, 1e7);
        adSource = 'مستنتج إنفاق تسويقي÷طلبات';
      }
      if (packaging == null && adPerSale == null) { rejectedCount++; continue; }
      rows.push({ week: String(e.week || ('أسبوع ' + (rows.length + 1))).slice(0, 60),
        orders: r2(clamp(orders, 0, 1e7)),
        packaging: packaging == null ? null : r2(packaging), packagingSource,
        adPerSale: adPerSale == null ? null : r2(adPerSale), adSource });
    }
    const stats = arr => {
      const n = arr.length;
      if (!n) return { n: 0, mean: null, sd: null };
      const mean = arr.reduce((a, x) => a + x, 0) / n;
      const sd = n > 1 ? Math.sqrt(arr.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1)) : null;
      return { n, mean, sd };
    };
    const dim = (current, obs) => {
      const st = stats(obs);
      const ready = st.n >= MIN_WEEKS;
      const proposed = ready ? r2(clamp((K * current + st.n * st.mean) / (K + st.n), 0, 1e7)) : null;
      return { ready, weeks: st.n, current: r2(current),
        observedMean: st.mean == null ? null : r2(st.mean),
        observedSd: st.sd == null ? null : r2(st.sd),
        ci95: ready && st.sd != null
          ? { low: r2(clamp(st.mean - 1.96 * st.sd / Math.sqrt(st.n), 0, 1e7)),
              high: r2(clamp(st.mean + 1.96 * st.sd / Math.sqrt(st.n), 0, 1e7)) } : null,
        proposed,
        deltaPercent: proposed == null || !(current > 0) ? null
          : r2((proposed / current - 1) * 100) };
    };
    const packagingDim = dim(p.packaging,
      rows.filter(r => r.packaging != null).map(r => r.packaging));
    const adDim = dim(p.adPerSale,
      rows.filter(r => r.adPerSale != null).map(r => r.adPerSale));
    const readyCount = [packagingDim, adDim].filter(x => x.ready).length;
    const status = readyCount === 2 ? 'full' : readyCount > 0 ? 'partial' : 'insufficient';
    const trials = clamp(Math.round(finite(o.trials, 8000) / 2) * 2, 100, 50000);
    const seed = Math.round(finite(o.seed, 70070));
    const cv = clamp(finite(o.demandCv, 0.3), 0.05, 1);
    const monthlyOutflow = d.marketingBudget + p.fixedMonthly;
    const capacity = p.capacity > 0 ? p.capacity : Infinity;
    const salesBase = Math.min(d.expectedDemand, capacity);
    const holding = d.stockTarget * p.productCost * p.holdingRatePercent / 100 / 12;
    const profitUnitFor = (packaging, adPerSale) => {
      const pc = Core.pricingCalc({ ...p, sellPrice: d.sellPrice, packaging, adPerSale });
      return pc ? r2(pc.profit + d.mixDelta) : null;
    };
    const scenario = (id, name, packaging, adPerSale, source) => {
      const profitUnit = profitUnitFor(packaging, adPerSale);
      if (profitUnit == null) return { id, name, packaging: r2(packaging),
        adPerSale: r2(adPerSale), profitUnit: null, net: null,
        expectedNet: null, medianNet: null, worst5Net: null,
        lossProbability: null, cashNegativeProbability: null, source,
        verdict: 'ربح الوحدة غير قابل للحساب عند هذه التركيبة — الرسوم والمرتجعات تلتهم السعر كله.' };
      const net = r2(salesBase * profitUnit - monthlyOutflow - holding);
      const rng = Core.seededRng(seed);
      const sigma = Math.sqrt(Math.log(1 + cv * cv));
      let loss = 0, cashNeg = 0, sum = 0;
      const nets = new Float64Array(trials);
      for (let t = 0; t < trials; t += 2) {
        let u = 0, v = 0;
        while (u === 0) u = rng();
        while (v === 0) v = rng();
        const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
        for (const sign of [1, -1]) {
          const noise = Math.exp(sign * sigma * z - sigma * sigma / 2);
          const simSales = Math.min(d.expectedDemand * noise, capacity);
          const sn = simSales * profitUnit - monthlyOutflow - holding;
          const minCash = Math.min(p.capital - monthlyOutflow, p.capital + sn);
          if (sn < 0) loss++;
          if (minCash < 0) cashNeg++;
          sum += sn; nets[t + (sign > 0 ? 0 : 1)] = sn;
        }
      }
      const sorted = [...nets].sort((a, b) => a - b);
      return { id, name, packaging: r2(packaging), adPerSale: r2(adPerSale),
        profitUnit, net,
        expectedNet: r2(sum / trials),
        medianNet: r2(sorted[Math.floor(trials / 2)]),
        worst5Net: r2(sorted[Math.min(trials - 1, Math.floor(trials * 0.05))]),
        lossProbability: r2(loss / trials * 100),
        cashNegativeProbability: r2(cashNeg / trials * 100), source, verdict: '' };
    };
    const scenarios = [
      scenario('current', 'مدخلاتك الحالية', p.packaging, p.adPerSale,
        'تغليف وإعلان نموذج مشروعك كما هما'),
      scenario('packaging-down', 'تغليف أقل ٢٥٪', p.packaging * 0.75, p.adPerSale,
        'سيناريو حساسية معلن لا عرض مورد تغليف'),
      scenario('packaging-up', 'تغليف أعلى ٢٥٪', p.packaging * 1.25, p.adPerSale,
        'سيناريو حساسية معلن لا توقع أسعار خامات'),
      scenario('ad-down', 'إعلان أقل ٢٥٪', p.packaging, p.adPerSale * 0.75,
        'سيناريو حساسية معلن — لا يفترض ثبات الطلب عند خفض الإعلان فعلًا'),
      scenario('ad-up', 'إعلان أعلى ٢٥٪', p.packaging, p.adPerSale * 1.25,
        'سيناريو حساسية معلن لا توقع مزاد إعلاني'),
    ];
    if (status !== 'insufficient') {
      scenarios.push(scenario('proposed', 'مقترح من فعليّك الأسبوعي',
        packagingDim.ready ? packagingDim.proposed : p.packaging,
        adDim.ready ? adDim.proposed : p.adPerSale,
        'من أسابيعك المسجلة منكمشًا نحو مدخلاتك — اقتراح بموافقتك فقط'));
    }
    const current = scenarios[0];
    for (const s of scenarios) {
      s.deltaVsCurrent = s.net == null || current.net == null ? null
        : r2(s.net - current.net);
      if (!s.verdict) s.verdict = s.id === 'current'
        ? 'خط أساسك الحالي: قارن به حساسية التغليف والإعلان والمقترح من فعليّك.'
        : s.profitUnit <= 0
          ? 'عند هذه التركيبة تخسر كل وحدة — لا طلب إضافي يعوّض قبل خفض تغليف أو إعلان أو رفع سعر.'
          : s.deltaVsCurrent > 0.01
            ? 'يكسب عن الحالي داخل افتراضاتك — تحقق أنه قابل للتحقيق فعلًا لا رقمًا على ورق.'
            : s.deltaVsCurrent < -0.01
              ? 'يخسر عن الحالي داخل افتراضاتك — هذا حجم ما يجب أن تحميه من تدهور التغليف أو الإعلان.'
              : 'مساوٍ للحالي عمليًا داخل افتراضاتك.';
    }
    const flip = {
      packagingIncreasePercentToZeroProfit: d.profitUnit > 0 && p.packaging > 0
        ? r2(d.profitUnit / p.packaging * 100) : null,
      adIncreasePercentToZeroProfit: d.profitUnit > 0 && p.adPerSale > 0
        ? r2(d.profitUnit / p.adPerSale * 100) : null,
      netPerPackagingPound: r2(-salesBase),
      netPerAdPound: r2(-salesBase),
    };
    const proposal = status === 'insufficient' ? null : {
      packaging: packagingDim.ready ? packagingDim.proposed : null,
      adPerSale: adDim.ready ? adDim.proposed : null,
      requiresApproval: true, applied: false,
      instruction: 'اقتراح فقط بموافقتك: راجعه ثم عدّل ' +
        [packagingDim.ready ? 'تغليفك للبيعة' : null,
         adDim.ready ? 'إعلانك لكل بيعة' : null].filter(Boolean).join(' و') +
        ' بنفسك في نموذج المشروع إن اقتنعت — لم نطبّق شيئًا على مدخلاتك.',
    };
    const cashExplanation = p.capital <= 0
      ? 'احتمال نقد سالب ١٠٠٪ هنا لأن رأس مالك المعلن صفر والتسويق والثابت يخرجان قبل إيراد الشهر في النموذج — ليس حكم خسارة، وأدخل رأس مال حقيقيًا لقراءة سيولة أصدق.'
      : null;
    return { valid: true, status, weeks: rows.length, rejectedCount, rows,
      trials, seed,
      thresholds: { minWeeks: MIN_WEEKS, priorWeightWeeks: K },
      currentBase: { sellPrice: r2(d.sellPrice), expectedDemand: r2(d.expectedDemand),
        profitUnit: d.profitUnit, packaging: r2(p.packaging),
        adPerSale: r2(p.adPerSale), capital: r2(p.capital) },
      packaging: packagingDim, adPerSale: adDim,
      scenarios, current, flip, proposal,
      applied: false, requiresApproval: true, cashExplanation,
      criteria: 'المقترح متوسط موزون معلن لكل بُعد وحده: مدخلاتك الحالية بوزن ٤ أسابيع تمتزج بمتوسط مشاهداتك، ' +
        'وسيناريوهات الحساسية تغليف ±٢٥٪ وإعلان لكل بيعة ±٢٥٪ حول الحالي، وكل سيناريو يُحاكى ' +
        trials + ' احتمالًا بنفس البذرة وتذبذب طلب معلن ' + r2(cv * 100) + '٪، ' +
        'وحدّا الانقلاب من خطية ربح الوحدة في التغليف والإعلان.',
      assumptions: 'من أسابيعك المسجلة فقط على جهازك — لا بيانات سوق خارجية. تغليف الأسبوع وإعلانه كما سجلتهما، ' +
        'أو مستنتجين إجمالي تغليف÷طلبات وإجمالي إعلان أو إنفاق تسويقي÷طلبات. لا اقتراح لأي بُعد قبل ٤ أسابيع مسجلة فيه، ' +
        'والبُعد غير الجاهز يبقى على مدخلاتك الحالية في سيناريو المقترح. حساسية الإعلان وحدها لا تفترض أن الطلب يثبت عند خفضه فعلًا.' +
        (cashExplanation ? ' ' + cashExplanation : ''),
      limits: 'اقتراح إرشادي بموافقتك فقط ولا يُطبَّق تلقائيًا؛ تغليف أسبوع قد يشمل شراء خامات بالجملة وإعلان أسبوع قد يثمر طلبات الأسبوع التالي، ' +
        'فالمشاهد ارتباط بأسابيعك لا حقيقة ثابتة — راجع الأسابيع الشاذة قبل اعتماد المقترح.',
      note: status === 'insufficient'
        ? 'لا معايرة مختلقة بعد: أسابيع بتغليف مسجل ' + packagingDim.weeks +
          ' وبإعلان مسجل ' + adDim.weeks + ' من ٤ لازمة لكل بُعد — ' +
          'سجّل تغليف وإعلان الأسبوع في التسجيل الأسبوعي وسيظهر المقترح هنا، ' +
          'وسيناريوهات الحساسية حول الحالي معروضة من الآن.'
        : status === 'partial'
          ? 'بُعد واحد قابل للمعايرة من فعليّك والآخر لا بعد: تغليف ' +
            packagingDim.weeks + ' أسبوعًا وإعلان ' + adDim.weeks +
            ' أسبوعًا من ٤ لازمة لكل بُعد.'
          : 'معايرة كاملة من فعليّك: تغليف ' + packagingDim.weeks +
            ' أسبوعًا وإعلان ' + adDim.weeks +
            ' أسبوعًا، بموافقتك فقط وبلا تطبيق تلقائي.' };
  }

  // ===== حساسية الثابت الشهري والتسويق من الفعلي الأسبوعي بحدود صدق (v71) =====
  // من أسابيعك المسجلة فقط: ثابت وتسويق أسبوعيان يحوَّلان لمعادل شهري
  // (×٥٢÷١٢) ومنكمشان نحو مدخلاتك، وسيناريوهات حساسية معلنة
  // (ثابت ±٢٥٪ وتسويق ±٢٥٪) وحدّا انقلاب الصافي. تغيير التسويق يحرّك
  // الطلب المتوقع بمنحنى الاستجابة المعلن نفسه في derivePlan، لا مصروفًا
  // وحده. اقتراح بموافقتك فقط — لا تطبيق تلقائي ولا معايرة مختلقة.
  function fixedMarketingSensitivity(project, planInput, opts) {
    const o = opts || {};
    const p = Core.normalizeProject(project);
    const plan = planInput || currentPlan(p);
    const d = derivePlan(p, plan);
    const finite = (v, fb) => Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : fb;
    if (!(d.sellPrice > 0) || !(d.expectedDemand > 0) || d.profitUnit == null) {
      return { valid: false, status: 'invalid', weeks: 0, rows: [], proposal: null,
        applied: false, requiresApproval: true,
        note: 'لا حساسية بعد: تحتاج سعر بيع وطلبًا شهريًا وربح وحدة قابلًا للحساب من نموذج مشروعك أولًا.' };
    }
    const MIN_WEEKS = 4, K = 4, WPM = 52 / 12; // حد ووزن أولي وأسابيع/شهر معلنة
    const raw = Array.isArray(o.weeklyEntries) ? o.weeklyEntries : [];
    const rows = [];
    let rejectedCount = 0;
    const given = v => v != null && v !== '' && Number.isFinite(Number(v)) && Number(v) >= 0;
    for (const e of raw.slice(-52)) {
      if (!e || typeof e !== 'object') { rejectedCount++; continue; }
      let fixedMonthly = null, fixedSource = 'بلا ثابت مسجل';
      if (given(e.fixedWeekly)) {
        fixedMonthly = clamp(Number(e.fixedWeekly) * WPM, 0, 1e8);
        fixedSource = 'ثابت أسبوعي سجلته ×٥٢÷١٢';
      } else if (given(e.fixedMonthlyActual)) {
        fixedMonthly = clamp(Number(e.fixedMonthlyActual), 0, 1e8);
        fixedSource = 'ثابت شهري سجلته';
      } else if (given(e.fixedTotal)) {
        fixedMonthly = clamp(Number(e.fixedTotal) * WPM, 0, 1e8);
        fixedSource = 'إجمالي ثابت الأسبوع ×٥٢÷١٢';
      }
      let marketingMonthly = null, marketingSource = 'بلا تسويق مسجل';
      if (given(e.marketingWeekly)) {
        marketingMonthly = clamp(Number(e.marketingWeekly) * WPM, 0, 1e8);
        marketingSource = 'تسويق أسبوعي سجلته ×٥٢÷١٢';
      } else if (given(e.marketingMonthlyActual)) {
        marketingMonthly = clamp(Number(e.marketingMonthlyActual), 0, 1e8);
        marketingSource = 'تسويق شهري سجلته';
      } else if (given(e.spend) && Number(e.spend) > 0) {
        marketingMonthly = clamp(Number(e.spend) * WPM, 0, 1e8);
        marketingSource = 'إنفاق تسويقي الأسبوع ×٥٢÷١٢';
      }
      if (fixedMonthly == null && marketingMonthly == null) { rejectedCount++; continue; }
      rows.push({ week: String(e.week || ('أسبوع ' + (rows.length + 1))).slice(0, 60),
        fixedMonthly: fixedMonthly == null ? null : r2(fixedMonthly), fixedSource,
        marketingMonthly: marketingMonthly == null ? null : r2(marketingMonthly), marketingSource });
    }
    const stats = arr => {
      const n = arr.length;
      if (!n) return { n: 0, mean: null, sd: null };
      const mean = arr.reduce((a, x) => a + x, 0) / n;
      const sd = n > 1 ? Math.sqrt(arr.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1)) : null;
      return { n, mean, sd };
    };
    const dim = (current, obs) => {
      const st = stats(obs);
      const ready = st.n >= MIN_WEEKS;
      const proposed = ready ? r2(clamp((K * current + st.n * st.mean) / (K + st.n), 0, 1e8)) : null;
      return { ready, weeks: st.n, current: r2(current),
        observedMean: st.mean == null ? null : r2(st.mean),
        observedSd: st.sd == null ? null : r2(st.sd),
        ci95: ready && st.sd != null
          ? { low: r2(clamp(st.mean - 1.96 * st.sd / Math.sqrt(st.n), 0, 1e8)),
              high: r2(clamp(st.mean + 1.96 * st.sd / Math.sqrt(st.n), 0, 1e8)) } : null,
        proposed,
        deltaPercent: proposed == null || !(current > 0) ? null
          : r2((proposed / current - 1) * 100) };
    };
    const fixedDim = dim(p.fixedMonthly,
      rows.filter(r => r.fixedMonthly != null).map(r => r.fixedMonthly));
    const marketingDim = dim(d.marketingBudget,
      rows.filter(r => r.marketingMonthly != null).map(r => r.marketingMonthly));
    const readyCount = [fixedDim, marketingDim].filter(x => x.ready).length;
    const status = readyCount === 2 ? 'full' : readyCount > 0 ? 'partial' : 'insufficient';
    const trials = clamp(Math.round(finite(o.trials, 8000) / 2) * 2, 100, 50000);
    const seed = Math.round(finite(o.seed, 71071));
    const cv = clamp(finite(o.demandCv, 0.3), 0.05, 1);
    const capacity = p.capacity > 0 ? p.capacity : Infinity;
    const holding = d.stockTarget * p.productCost * p.holdingRatePercent / 100 / 12;
    // منحنى استجابة التسويق المعلن نفسه في derivePlan
    const marketingBase = p.marketingBudget > 0 ? p.marketingBudget
      : Math.max(500, p.capital * 0.02);
    const mktFactor = mult => mult <= 0 ? 0.55
      : Math.min(1.65, 0.55 + 0.45 * Math.pow(mult, 0.35));
    const currentMult = marketingBase > 0 ? d.marketingBudget / marketingBase : 1;
    const demandFor = marketing => d.expectedDemand *
      mktFactor(marketingBase > 0 ? marketing / marketingBase : 1) / mktFactor(currentMult);
    const netFor = (fixedMonthly, marketing) =>
      Math.min(demandFor(marketing), capacity) * d.profitUnit -
      marketing - fixedMonthly - holding;
    const scenario = (id, name, fixedMonthly, marketing, source) => {
      const demand = demandFor(marketing);
      const net = r2(netFor(fixedMonthly, marketing));
      const outflow = marketing + fixedMonthly;
      const rng = Core.seededRng(seed);
      const sigma = Math.sqrt(Math.log(1 + cv * cv));
      let loss = 0, cashNeg = 0, sum = 0;
      const nets = new Float64Array(trials);
      for (let t = 0; t < trials; t += 2) {
        let u = 0, v = 0;
        while (u === 0) u = rng();
        while (v === 0) v = rng();
        const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
        for (const sign of [1, -1]) {
          const noise = Math.exp(sign * sigma * z - sigma * sigma / 2);
          const simSales = Math.min(demand * noise, capacity);
          const sn = simSales * d.profitUnit - outflow - holding;
          const minCash = Math.min(p.capital - outflow, p.capital + sn);
          if (sn < 0) loss++;
          if (minCash < 0) cashNeg++;
          sum += sn; nets[t + (sign > 0 ? 0 : 1)] = sn;
        }
      }
      const sorted = [...nets].sort((a, b) => a - b);
      return { id, name, fixedMonthly: r2(fixedMonthly),
        marketingBudget: r2(marketing), expectedDemand: r2(demand),
        profitUnit: d.profitUnit, net,
        expectedNet: r2(sum / trials),
        medianNet: r2(sorted[Math.floor(trials / 2)]),
        worst5Net: r2(sorted[Math.min(trials - 1, Math.floor(trials * 0.05))]),
        lossProbability: r2(loss / trials * 100),
        cashNegativeProbability: r2(cashNeg / trials * 100), source, verdict: '' };
    };
    const scenarios = [
      scenario('current', 'مدخلاتك الحالية', p.fixedMonthly, d.marketingBudget,
        'ثابت وتسويق نموذج مشروعك كما هما'),
      scenario('fixed-down', 'ثابت أقل ٢٥٪', p.fixedMonthly * 0.75, d.marketingBudget,
        'سيناريو حساسية معلن لا خطة خفض مصاريف'),
      scenario('fixed-up', 'ثابت أعلى ٢٥٪', p.fixedMonthly * 1.25, d.marketingBudget,
        'سيناريو حساسية معلن لا توقع إيجارات أو رواتب'),
      scenario('marketing-down', 'تسويق أقل ٢٥٪', p.fixedMonthly, d.marketingBudget * 0.75,
        'سيناريو حساسية معلن — الطلب ينخفض بمنحنى الاستجابة المعلن، لا وفورات مجانية'),
      scenario('marketing-up', 'تسويق أعلى ٢٥٪', p.fixedMonthly, d.marketingBudget * 1.25,
        'سيناريو حساسية معلن — الطلب يرتفع بمنحنى الاستجابة المعلن بعائد متناقص'),
    ];
    if (status !== 'insufficient') {
      scenarios.push(scenario('proposed', 'مقترح من فعليّك الأسبوعي',
        fixedDim.ready ? fixedDim.proposed : p.fixedMonthly,
        marketingDim.ready ? marketingDim.proposed : d.marketingBudget,
        'من أسابيعك المسجلة منكمشًا نحو مدخلاتك — اقتراح بموافقتك فقط'));
    }
    const current = scenarios[0];
    for (const s of scenarios) {
      s.deltaVsCurrent = r2(s.net - current.net);
      if (!s.verdict) s.verdict = s.id === 'current'
        ? 'خط أساسك الحالي: قارن به حساسية الثابت والتسويق والمقترح من فعليّك.'
        : s.net <= 0
          ? 'عند هذه التركيبة الصافي الشهري غير موجب داخل افتراضاتك — الثابت والتسويق يلتهمان مساهمة الطلب.'
          : s.deltaVsCurrent > 0.01
            ? 'يكسب عن الحالي داخل افتراضاتك — تحقق أنه قابل للتحقيق فعلًا لا رقمًا على ورق.'
            : s.deltaVsCurrent < -0.01
              ? 'يخسر عن الحالي داخل افتراضاتك — هذا حجم ما يجب أن تحميه من تدهور الثابت أو التسويق.'
              : 'مساوٍ للحالي عمليًا داخل افتراضاتك.';
    }
    // حد انقلاب التسويق بمنحنى الاستجابة: تنصيف داخل حد الخطة المعلن
    // (مضاعف تسويق حتى ٤ أضعاف الأساس كما في derivePlan) لا خارجه
    let marketingFlip = null;
    const maxMultRatio = currentMult > 0 ? 4 / currentMult : 0;
    if (current.net > 0 && d.marketingBudget > 0 && maxMultRatio > 1 &&
        netFor(p.fixedMonthly, d.marketingBudget * maxMultRatio) < 0) {
      let lo = 1, hi = maxMultRatio;
      for (let i = 0; i < 60; i++) {
        const mid = (lo + hi) / 2;
        if (netFor(p.fixedMonthly, d.marketingBudget * mid) > 0) lo = mid; else hi = mid;
      }
      marketingFlip = r2((lo - 1) * 100);
    }
    const multNow = currentMult;
    const dFactor = multNow > 0 && mktFactor(multNow) < 1.65
      ? 0.45 * 0.35 * Math.pow(multNow, -0.65) : 0;
    const flip = {
      fixedIncreasePercentToZeroNet: current.net > 0 && p.fixedMonthly > 0
        ? r2(current.net / p.fixedMonthly * 100) : null,
      marketingIncreasePercentToZeroNet: marketingFlip,
      breakEvenDemand: d.profitUnit > 0
        ? r2((d.marketingBudget + p.fixedMonthly + holding) / d.profitUnit) : null,
      netPerFixedPound: -1,
      netPerMarketingPound: marketingBase > 0
        ? r2(d.profitUnit * d.expectedDemand / mktFactor(multNow) *
            dFactor / marketingBase - 1) : -1,
    };
    const proposal = status === 'insufficient' ? null : {
      fixedMonthly: fixedDim.ready ? fixedDim.proposed : null,
      marketingBudget: marketingDim.ready ? marketingDim.proposed : null,
      requiresApproval: true, applied: false,
      instruction: 'اقتراح فقط بموافقتك: راجعه ثم عدّل ' +
        [fixedDim.ready ? 'مصاريفك الثابتة الشهرية' : null,
         marketingDim.ready ? 'ميزانية تسويقك الشهرية' : null].filter(Boolean).join(' و') +
        ' بنفسك في نموذج المشروع إن اقتنعت — لم نطبّق شيئًا على مدخلاتك.',
    };
    const cashExplanation = p.capital <= 0
      ? 'احتمال نقد سالب ١٠٠٪ هنا لأن رأس مالك المعلن صفر والتسويق والثابت يخرجان قبل إيراد الشهر في النموذج — ليس حكم خسارة، وأدخل رأس مال حقيقيًا لقراءة سيولة أصدق.'
      : null;
    return { valid: true, status, weeks: rows.length, rejectedCount, rows,
      trials, seed,
      thresholds: { minWeeks: MIN_WEEKS, priorWeightWeeks: K, weeksPerMonth: r2(WPM) },
      currentBase: { sellPrice: r2(d.sellPrice), expectedDemand: r2(d.expectedDemand),
        profitUnit: d.profitUnit, fixedMonthly: r2(p.fixedMonthly),
        marketingBudget: r2(d.marketingBudget), capital: r2(p.capital) },
      fixedMonthly: fixedDim, marketingBudget: marketingDim,
      scenarios, current, flip, proposal,
      applied: false, requiresApproval: true, cashExplanation,
      criteria: 'المقترح متوسط موزون معلن لكل بُعد وحده: مدخلاتك الحالية بوزن ٤ أسابيع تمتزج بمتوسط مشاهداتك الشهرية المعادلة، ' +
        'وسيناريوهات الحساسية ثابت ±٢٥٪ وتسويق ±٢٥٪ حول الحالي، وكل سيناريو يُحاكى ' +
        trials + ' احتمالًا بنفس البذرة وتذبذب طلب معلن ' + r2(cv * 100) + '٪، ' +
        'وحد انقلاب الثابت من خطية الصافي وحد انقلاب التسويق بتنصيف على منحنى الاستجابة المعلن داخل حد الخطة (مضاعف تسويق حتى ٤ أضعاف الأساس)، فإن لم ينقلب داخله قيل ذلك صراحة.',
      assumptions: 'من أسابيعك المسجلة فقط على جهازك — لا بيانات سوق خارجية. ثابت الأسبوع وتسويقه كما سجلتهما، ' +
        'ويحوَّلان لمعادل شهري ×٥٢÷١٢، والتسويق يُستنتج أيضًا من إنفاقك التسويقي الأسبوعي المسجل. ' +
        'لا اقتراح لأي بُعد قبل ٤ أسابيع مسجلة فيه، والبُعد غير الجاهز يبقى على مدخلاتك الحالية في سيناريو المقترح. ' +
        'تغيير التسويق يحرّك الطلب المتوقع بمنحنى الاستجابة المعلن في النموذج بعائد متناقص، فخفضه ليس وفورات مجانية.' +
        (cashExplanation ? ' ' + cashExplanation : ''),
      limits: 'اقتراح إرشادي بموافقتك فقط ولا يُطبَّق تلقائيًا؛ ثابت أسبوع قد يشمل دفعة شهرية كاملة أو موسمية، ' +
        'وتسويق أسبوع قد يثمر طلبات الأسبوع التالي، فالمشاهد ارتباط بأسابيعك لا حقيقة ثابتة — راجع الأسابيع الشاذة قبل اعتماد المقترح.',
      note: status === 'insufficient'
        ? 'لا معايرة مختلقة بعد: أسابيع بثابت مسجل ' + fixedDim.weeks +
          ' وبتسويق مسجل ' + marketingDim.weeks + ' من ٤ لازمة لكل بُعد — ' +
          'سجّل ثابت وتسويق الأسبوع في التسجيل الأسبوعي وسيظهر المقترح هنا، ' +
          'وسيناريوهات الحساسية حول الحالي معروضة من الآن.'
        : status === 'partial'
          ? 'بُعد واحد قابل للمعايرة من فعليّك والآخر لا بعد: ثابت ' +
            fixedDim.weeks + ' أسبوعًا وتسويق ' + marketingDim.weeks +
            ' أسبوعًا من ٤ لازمة لكل بُعد.'
          : 'معايرة كاملة من فعليّك: ثابت ' + fixedDim.weeks +
            ' أسبوعًا وتسويق ' + marketingDim.weeks +
            ' أسبوعًا، بموافقتك فقط وبلا تطبيق تلقائي.' };
  }


  // ===== حساسية رأس المال والاحتياطي من الفعلي الأسبوعي بحدود صدق (v72) =====
  // من أسابيعك المسجلة فقط: رأس مال/نقد متاح واحتياطي نقدي منفصل
  // منكمشان نحو مدخلاتك، وسيناريوهات حساسية معلنة (رأس مال ±٢٥٪
  // واحتياطي ±٢٥٪، وعند صفر معلن خطوة شهر التزامات معلنة بدل نسبة
  // من صفر). رأس المال والاحتياطي لا يغيّران ربحك الشهري في النموذج —
  // يغيّران السيولة: احتمال نقد سالب وتغطية الالتزامات وأدنى نقد.
  // اقتراح بموافقتك فقط — لا تطبيق تلقائي ولا معايرة مختلقة.
  function capitalReserveSensitivity(project, planInput, opts) {
    const o = opts || {};
    const p = Core.normalizeProject(project);
    const plan = planInput || currentPlan(p);
    const d = derivePlan(p, plan);
    const finite = (v, fb) => Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : fb;
    if (!(d.sellPrice > 0) || !(d.expectedDemand > 0) || d.profitUnit == null) {
      return { valid: false, status: 'invalid', weeks: 0, rows: [], proposal: null,
        applied: false, requiresApproval: true,
        note: 'لا حساسية بعد: تحتاج سعر بيع وطلبًا شهريًا وربح وحدة قابلًا للحساب من نموذج مشروعك أولًا.' };
    }
    const MIN_WEEKS = 4, K = 4; // حد ووزن أولي معلنان
    const raw = Array.isArray(o.weeklyEntries) ? o.weeklyEntries : [];
    const rows = [];
    let rejectedCount = 0;
    const given = v => v != null && v !== '' && Number.isFinite(Number(v)) && Number(v) >= 0;
    for (const e of raw.slice(-52)) {
      if (!e || typeof e !== 'object') { rejectedCount++; continue; }
      let capital = null, capitalSource = 'بلا رأس مال مسجل';
      if (given(e.capitalActual)) {
        capital = clamp(Number(e.capitalActual), 0, 1e9);
        capitalSource = 'رأس مال/نقد متاح سجلته';
      } else if (given(e.cash) && Number(e.cash) > 0) {
        capital = clamp(Number(e.cash), 0, 1e9);
        capitalSource = 'نقد آخر الأسبوع سجلته';
      }
      let reserve = null, reserveSource = 'بلا احتياطي مسجل';
      if (given(e.reserveActual)) {
        reserve = clamp(Number(e.reserveActual), 0, 1e9);
        reserveSource = 'احتياطي نقدي منفصل سجلته';
      }
      if (capital == null && reserve == null) { rejectedCount++; continue; }
      rows.push({ week: String(e.week || ('أسبوع ' + (rows.length + 1))).slice(0, 60),
        capital: capital == null ? null : r2(capital), capitalSource,
        reserve: reserve == null ? null : r2(reserve), reserveSource });
    }
    const stats = arr => {
      const n = arr.length;
      if (!n) return { n: 0, mean: null, sd: null };
      const mean = arr.reduce((a, x) => a + x, 0) / n;
      const sd = n > 1 ? Math.sqrt(arr.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1)) : null;
      return { n, mean, sd };
    };
    const dim = (current, obs) => {
      const st = stats(obs);
      const ready = st.n >= MIN_WEEKS;
      const proposed = ready ? r2(clamp((K * current + st.n * st.mean) / (K + st.n), 0, 1e9)) : null;
      return { ready, weeks: st.n, current: r2(current),
        observedMean: st.mean == null ? null : r2(st.mean),
        observedSd: st.sd == null ? null : r2(st.sd),
        ci95: ready && st.sd != null
          ? { low: r2(clamp(st.mean - 1.96 * st.sd / Math.sqrt(st.n), 0, 1e9)),
              high: r2(clamp(st.mean + 1.96 * st.sd / Math.sqrt(st.n), 0, 1e9)) } : null,
        proposed,
        deltaPercent: proposed == null || !(current > 0) ? null
          : r2((proposed / current - 1) * 100) };
    };
    const currentCapital = Math.max(0, p.capital);
    // لا حقل احتياطي في نموذج المشروع: الحالي صفر معلن ما لم يُمرَّر صراحة
    const currentReserve = Math.max(0, finite(o.currentReserve, finite(p.reserve, 0)));
    const capitalDim = dim(currentCapital,
      rows.filter(r => r.capital != null).map(r => r.capital));
    const reserveDim = dim(currentReserve,
      rows.filter(r => r.reserve != null).map(r => r.reserve));
    const readyCount = [capitalDim, reserveDim].filter(x => x.ready).length;
    const status = readyCount === 2 ? 'full' : readyCount > 0 ? 'partial' : 'insufficient';
    const trials = clamp(Math.round(finite(o.trials, 8000) / 2) * 2, 100, 50000);
    const seed = Math.round(finite(o.seed, 72072));
    const cv = clamp(finite(o.demandCv, 0.3), 0.05, 1);
    const capacity = p.capacity > 0 ? p.capacity : Infinity;
    const holding = d.stockTarget * p.productCost * p.holdingRatePercent / 100 / 12;
    const outflow = d.marketingBudget + p.fixedMonthly + holding;
    const net = expectedMonthlyNet(p, plan);
    // توزيع صافي واحد بنفس البذرة لكل السيناريوهات: رأس المال والاحتياطي
    // لا يحرّكان الربح، فيُقاس أثرهما على السيولة وحدها بلا ضجيج مقارنة
    const rng = Core.seededRng(seed);
    const sigma = Math.sqrt(Math.log(1 + cv * cv));
    const nets = new Float64Array(trials);
    for (let t = 0; t < trials; t += 2) {
      let u = 0, v = 0;
      while (u === 0) u = rng();
      while (v === 0) v = rng();
      const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
      for (const sign of [1, -1]) {
        const noise = Math.exp(sign * sigma * z - sigma * sigma / 2);
        const simSales = Math.min(d.expectedDemand * noise, capacity);
        nets[t + (sign > 0 ? 0 : 1)] = simSales * d.profitUnit - outflow;
      }
    }
    const sorted = [...nets].sort((a, b) => a - b);
    const expectedNet = r2(nets.reduce((a, x) => a + x, 0) / trials);
    const medianNet = r2(sorted[Math.floor(trials / 2)]);
    const worst5Net = r2(sorted[Math.min(trials - 1, Math.floor(trials * 0.05))]);
    const lossProbability = r2(nets.filter(x => x < 0).length / trials * 100);
    const scenario = (id, name, capital, reserve, source) => {
      const available = capital + reserve;
      let cashNeg = 0;
      const minCash = new Float64Array(trials);
      for (let t = 0; t < trials; t++) {
        const mc = Math.min(available - outflow, available + nets[t]);
        minCash[t] = mc;
        if (mc < 0) cashNeg++;
      }
      const sortedMin = [...minCash].sort((a, b) => a - b);
      return { id, name, capital: r2(capital), reserve: r2(reserve),
        available: r2(available),
        coverageMonths: outflow > 0 ? r2(available / outflow) : null,
        shortfall: r2(Math.max(0, outflow - available)),
        net, expectedNet, medianNet, worst5Net, lossProbability,
        cashNegativeProbability: r2(cashNeg / trials * 100),
        medianMinCash: r2(sortedMin[Math.floor(trials / 2)]),
        worst5MinCash: r2(sortedMin[Math.min(trials - 1, Math.floor(trials * 0.05))]),
        source, verdict: '' };
    };
    // خطوة حساسية معلنة: ٢٥٪ من القيمة، وعند صفر معلن شهر التزامات
    // (تسويق + ثابت + احتفاظ) بدل نسبة من صفر لا تحرّك شيئًا
    const step = base => base > 0 ? base * 0.25 : outflow;
    const capName = dir => currentCapital > 0
      ? 'رأس مال ' + dir + ' ٢٥٪' : 'رأس مال ' + dir + ' شهر التزامات';
    const resName = dir => currentReserve > 0
      ? 'احتياطي ' + dir + ' ٢٥٪' : 'احتياطي ' + dir + ' شهر التزامات';
    const scenarios = [
      scenario('current', 'مدخلاتك الحالية', currentCapital, currentReserve,
        'رأس مال نموذج مشروعك واحتياطي معلن صفر ما لم تسجّل غيره'),
      scenario('capital-down', capName('أقل'),
        Math.max(0, currentCapital - step(currentCapital)), currentReserve,
        'سيناريو حساسية معلن لا توقع سحب أو خسارة رأس مال'),
      scenario('capital-up', capName('أعلى'),
        currentCapital + step(currentCapital), currentReserve,
        'سيناريو حساسية معلن لا وعد تمويل أو إيداع'),
      scenario('reserve-down', resName('أقل'), currentCapital,
        Math.max(0, currentReserve - step(currentReserve)),
        'سيناريو حساسية معلن لا نصيحة بإنفاق الاحتياطي'),
      scenario('reserve-up', resName('أعلى'), currentCapital,
        currentReserve + step(currentReserve),
        'سيناريو حساسية معلن — احتياطي منفصل لا يُنفق في التشغيل المعتاد'),
    ];
    if (status !== 'insufficient') {
      scenarios.push(scenario('proposed', 'مقترح من فعليّك الأسبوعي',
        capitalDim.ready ? capitalDim.proposed : currentCapital,
        reserveDim.ready ? reserveDim.proposed : currentReserve,
        'من أسابيعك المسجلة منكمشًا نحو مدخلاتك — اقتراح بموافقتك فقط'));
    }
    const current = scenarios[0];
    for (const s of scenarios) {
      s.deltaVsCurrent = r2(s.net - current.net);
      s.cashNegDeltaPoints = r2(s.cashNegativeProbability -
        current.cashNegativeProbability);
      if (!s.verdict) s.verdict = s.id === 'current'
        ? 'خط أساسك الحالي: الربح نفسه في كل السيناريوهات، والفرق سيولة فقط.'
        : s.cashNegDeltaPoints < -0.01
          ? 'سيولة أأمن داخل افتراضاتك: احتمال نقد سالب أقل، بلا أي زيادة ربح مختلقة.'
          : s.cashNegDeltaPoints > 0.01
            ? 'سيولة أخطر داخل افتراضاتك: احتمال نقد سالب أعلى رغم ثبات الربح.'
            : 'لا فرق سيولة يذكر عن الحالي داخل افتراضاتك عند هذا المستوى.';
    }
    // عتبات سيولة من نفس التوزيع: متاح يغطي خروج ما قبل الإيراد،
    // ومتاح يبقي احتمال نقد سالب عند ١٠٪ أو أقل
    const p10Net = sorted[Math.min(trials - 1, Math.floor(trials * 0.10))];
    const availableForCashNeg10 = r2(Math.max(outflow, -p10Net, 0));
    const flip = {
      monthlyOutflow: r2(outflow),
      reserveToCoverOutflow: r2(Math.max(0, outflow - currentCapital)),
      availableForCashNeg10,
      extraForCashNeg10: r2(Math.max(0,
        availableForCashNeg10 - currentCapital - currentReserve)),
      coverageMonthsCurrent: outflow > 0
        ? r2((currentCapital + currentReserve) / outflow) : null,
      breakEvenDemand: d.profitUnit > 0 ? r2(outflow / d.profitUnit) : null,
    };
    const proposal = status === 'insufficient' ? null : {
      capital: capitalDim.ready ? capitalDim.proposed : null,
      reserve: reserveDim.ready ? reserveDim.proposed : null,
      requiresApproval: true, applied: false,
      instruction: 'اقتراح فقط بموافقتك: راجعه ثم عدّل ' +
        [capitalDim.ready ? 'رأس مالك في نموذج المشروع' : null,
         reserveDim.ready ? 'احتياطيّك النقدي المنفصل' : null].filter(Boolean).join(' و') +
        ' بنفسك إن اقتنعت — لم نطبّق شيئًا على مدخلاتك.',
    };
    const cashExplanation = currentCapital + currentReserve <= 0
      ? 'احتمال نقد سالب ١٠٠٪ هنا لأن رأس مالك واحتياطيّك المعلنين صفر والتسويق والثابت يخرجان قبل إيراد الشهر في النموذج — ليس حكم خسارة، وأدخل رأس مال حقيقيًا لقراءة سيولة أصدق.'
      : null;
    return { valid: true, status, weeks: rows.length, rejectedCount, rows,
      trials, seed,
      thresholds: { minWeeks: MIN_WEEKS, priorWeightWeeks: K },
      currentBase: { sellPrice: r2(d.sellPrice), expectedDemand: r2(d.expectedDemand),
        profitUnit: d.profitUnit, capital: r2(currentCapital),
        reserve: r2(currentReserve), monthlyOutflow: r2(outflow),
        fixedMonthly: r2(p.fixedMonthly), marketingBudget: r2(d.marketingBudget) },
      capital: capitalDim, reserve: reserveDim,
      scenarios, current, flip, proposal,
      applied: false, requiresApproval: true, cashExplanation,
      criteria: 'المقترح متوسط موزون معلن لكل بُعد وحده: مدخلاتك الحالية بوزن ٤ أسابيع تمتزج بمتوسط مشاهداتك، ' +
        'وسيناريوهات الحساسية رأس مال ±٢٥٪ واحتياطي ±٢٥٪ حول الحالي (وعند صفر معلن خطوة شهر التزامات معلنة بدل نسبة من صفر)، ' +
        'وتوزيع صافي واحد يُحاكى ' + trials + ' احتمالًا بنفس البذرة وتذبذب طلب معلن ' +
        r2(cv * 100) + '٪ لكل السيناريوهات، فالفرق بينها سيولة فقط بلا ضجيج مقارنة، ' +
        'وعتبة متاح لاحتمال نقد سالب ١٠٪ من نفس التوزيع.',
      assumptions: 'من أسابيعك المسجلة فقط على جهازك — لا بيانات سوق خارجية. رأس المال كما سجلته أو نقد آخر الأسبوع، ' +
        'والاحتياطي كما سجلته منفصلًا فقط بلا استنتاج. لا اقتراح لأي بُعد قبل ٤ أسابيع مسجلة فيه، ' +
        'والبُعد غير الجاهز يبقى على مدخلاتك الحالية في سيناريو المقترح. رأس المال والاحتياطي لا يغيّران ربحك الشهري في النموذج — ' +
        'يغيّران احتمال النقد السالب وتغطية الالتزامات وأدنى نقد.' +
        (cashExplanation ? ' ' + cashExplanation : ''),
      limits: 'اقتراح إرشادي بموافقتك فقط ولا يُطبَّق تلقائيًا؛ نقد أسبوع قد يشمل مبيعات لم تُحصَّل أو التزامات لم تُدفع، ' +
        'واحتياطي مسجل قد يكون مخصصًا لغرض آخر، فالمشاهد ارتباط بأسابيعك لا حقيقة ثابتة — راجع الأسابيع الشاذة قبل اعتماد المقترح.',
      note: status === 'insufficient'
        ? 'لا معايرة مختلقة بعد: أسابيع برأس مال مسجل ' + capitalDim.weeks +
          ' وباحتياطي مسجل ' + reserveDim.weeks + ' من ٤ لازمة لكل بُعد — ' +
          'سجّل رأس مال/نقد واحتياطي الأسبوع في التسجيل الأسبوعي وسيظهر المقترح هنا، ' +
          'وسيناريوهات الحساسية حول الحالي معروضة من الآن.'
        : status === 'partial'
          ? 'بُعد واحد قابل للمعايرة من فعليّك والآخر لا بعد: رأس مال ' +
            capitalDim.weeks + ' أسبوعًا واحتياطي ' + reserveDim.weeks +
            ' أسبوعًا من ٤ لازمة لكل بُعد.'
          : 'معايرة كاملة من فعليّك: رأس مال ' + capitalDim.weeks +
            ' أسبوعًا واحتياطي ' + reserveDim.weeks +
            ' أسبوعًا، بموافقتك فقط وبلا تطبيق تلقائي.' };
  }


  // ===== حساسية المخزون الحالي ومهلة التوريد من الفعلي الأسبوعي بحدود صدق (v73) =====
  // من أسابيعك المسجلة فقط: مخزون حالي ومهلة توريد مشاهدان منكمشان نحو
  // مدخلاتك، وسيناريوهات حساسية معلنة (مخزون ±٢٥٪ ومهلة ±٢٥٪، وعند
  // مخزون صفر معلن خطوة طلب أسبوع معلنة بدل نسبة من صفر). الأثر: احتمال
  // نفاد خلال المهلة وعجز متوقع وتغطية أيام ونقطة إعادة طلب واحتفاظ
  // ونقد مربوط، وصافي شهري مرسّى على الحالي (فرق احتفاظ + فرق هامش عجز
  // متوقع) فلا مكسب مختلق من رفع المخزون. اقتراح بموافقتك فقط.
  function stockLeadSensitivity(project, planInput, opts) {
    const o = opts || {};
    const p = Core.normalizeProject(project);
    const plan = planInput || currentPlan(p);
    const d = derivePlan(p, plan);
    const finite = (v, fb) => Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : fb;
    if (!(d.sellPrice > 0) || !(d.expectedDemand > 0) || d.profitUnit == null) {
      return { valid: false, status: 'invalid', weeks: 0, rows: [], proposal: null,
        applied: false, requiresApproval: true,
        note: 'لا حساسية بعد: تحتاج سعر بيع وطلبًا شهريًا وربح وحدة قابلًا للحساب من نموذج مشروعك أولًا.' };
    }
    const MIN_WEEKS = 4, K = 4; // حد ووزن أولي معلنان
    const raw = Array.isArray(o.weeklyEntries) ? o.weeklyEntries : [];
    const rows = [];
    let rejectedCount = 0;
    const given = v => v != null && v !== '' && Number.isFinite(Number(v)) && Number(v) >= 0;
    for (const e of raw.slice(-52)) {
      if (!e || typeof e !== 'object') { rejectedCount++; continue; }
      let stock = null, stockSource = 'بلا مخزون مسجل';
      if (given(e.stockActual)) {
        stock = clamp(Number(e.stockActual), 0, 1e9);
        stockSource = 'مخزون حالي سجلته';
      } else if (given(e.currentStock)) {
        stock = clamp(Number(e.currentStock), 0, 1e9);
        stockSource = 'مخزون حالي سجلته';
      } else if (given(e.stock)) {
        stock = clamp(Number(e.stock), 0, 1e9);
        stockSource = 'مخزون سجلته';
      }
      let lead = null, leadSource = 'بلا مهلة مسجلة';
      if (given(e.leadTimeActual)) {
        lead = clamp(Number(e.leadTimeActual), 0, 365);
        leadSource = 'مهلة توريد سجلتها';
      } else if (given(e.leadTimeDays)) {
        lead = clamp(Number(e.leadTimeDays), 0, 365);
        leadSource = 'مهلة توريد سجلتها';
      } else if (given(e.leadDays)) {
        lead = clamp(Number(e.leadDays), 0, 365);
        leadSource = 'مهلة توريد سجلتها';
      }
      if (stock == null && lead == null) { rejectedCount++; continue; }
      rows.push({ week: String(e.week || ('أسبوع ' + (rows.length + 1))).slice(0, 60),
        stock: stock == null ? null : r2(stock), stockSource,
        leadTimeDays: lead == null ? null : r2(lead), leadSource });
    }
    const stats = arr => {
      const n = arr.length;
      if (!n) return { n: 0, mean: null, sd: null };
      const mean = arr.reduce((a, x) => a + x, 0) / n;
      const sd = n > 1 ? Math.sqrt(arr.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1)) : null;
      return { n, mean, sd };
    };
    const dim = (current, obs, cap) => {
      const st = stats(obs);
      const ready = st.n >= MIN_WEEKS;
      const proposed = ready ? r2(clamp((K * current + st.n * st.mean) / (K + st.n), 0, cap)) : null;
      return { ready, weeks: st.n, current: r2(current),
        observedMean: st.mean == null ? null : r2(st.mean),
        observedSd: st.sd == null ? null : r2(st.sd),
        ci95: ready && st.sd != null
          ? { low: r2(clamp(st.mean - 1.96 * st.sd / Math.sqrt(st.n), 0, cap)),
              high: r2(clamp(st.mean + 1.96 * st.sd / Math.sqrt(st.n), 0, cap)) } : null,
        proposed,
        deltaPercent: proposed == null || !(current > 0) ? null
          : r2((proposed / current - 1) * 100) };
    };
    const currentStock = Math.max(0, finite(p.currentStock, 0));
    const currentLead = clamp(finite(p.leadTimeDays, 7) || 7, 0, 365);
    const stockDim = dim(currentStock,
      rows.filter(r => r.stock != null).map(r => r.stock), 1e9);
    const leadDim = dim(currentLead,
      rows.filter(r => r.leadTimeDays != null).map(r => r.leadTimeDays), 365);
    const readyCount = [stockDim, leadDim].filter(x => x.ready).length;
    const status = readyCount === 2 ? 'full' : readyCount > 0 ? 'partial' : 'insufficient';
    const trials = clamp(Math.round(finite(o.trials, 8000) / 2) * 2, 100, 50000);
    const seed = Math.round(finite(o.seed, 73073));
    const cv = clamp(finite(o.demandCv, 0.3), 0.05, 1);
    const capacity = p.capacity > 0 ? p.capacity : Infinity;
    const daily = d.expectedDemand / 30;
    const service = clamp(finite(p.serviceLevelPercent, 95) || 95, 50, 99.5);
    const zService = Math.max(0, invNorm(service / 100));
    const baseNet = expectedMonthlyNet(p, plan);
    const holdingFor = stock => stock * p.productCost * p.holdingRatePercent / 100 / 12;
    const normCdf = z => 0.5 * (1 + Math.tanh(0.7978845608028654 * z *
      (1 + 0.044715 * z * z))); // تقريب معلن لاحتمال النفاد والعجز المتوقع
    // طلب المهلة لوغاريتمي طبيعي كالمحاكاة: متوسط يومي×مهلة وتذبذب
    // نسبي cv÷جذر المهلة (أيام مستقلة معلنة)، فالتحليلي والمحاكاة متسقان
    const leadStats = (stock, lead) => {
      const mean = daily * lead;
      const sd = daily * cv * Math.sqrt(Math.max(lead, 0));
      if (!(mean > 0)) return { mean, sd: 0,
        stockoutProbability: 0, expectedShortage: 0 };
      if (!(stock > 0)) return { mean, sd,
        stockoutProbability: 100, expectedShortage: mean };
      const cvLead = cv / Math.sqrt(lead);
      const sigma = Math.sqrt(Math.log(1 + cvLead * cvLead));
      const mu = Math.log(mean) - sigma * sigma / 2;
      const z = (Math.log(stock) - mu) / sigma;
      return { mean, sd,
        stockoutProbability: r2(clamp((1 - normCdf(z)) * 100, 0, 100)),
        expectedShortage: Math.max(0,
          mean * normCdf((mu + sigma * sigma - Math.log(stock)) / sigma) -
          stock * (1 - normCdf(z))) };
    };
    const currentLeadStats = leadStats(currentStock, currentLead);
    const scenario = (id, name, stock, lead, source) => {
      const ls = leadStats(stock, lead);
      const holding = holdingFor(stock);
      const holdingDelta = holding - holdingFor(currentStock);
      const shortageDelta = ls.expectedShortage - currentLeadStats.expectedShortage;
      // صافي حتمي مرسّى: الحالي يطابق expectedMonthlyNet حرفيًا، والفرق
      // احتفاظ إضافي + هامش عجز متوقع إضافي خلال مهلة واحدة في الشهر
      const net = r2(baseNet - holdingDelta - shortageDelta * d.profitUnit);
      const safetyStock = Math.ceil(zService * daily * cv * Math.sqrt(Math.max(lead, 0)));
      const reorderPoint = Math.ceil(daily * lead + safetyStock);
      const rng = Core.seededRng(seed);
      const sigma = Math.sqrt(Math.log(1 + cv * cv));
      const leadSigma = lead > 0 ? cv / Math.sqrt(lead) : 0;
      const sigmaLead = Math.sqrt(Math.log(1 + leadSigma * leadSigma));
      let loss = 0, cashNeg = 0, stockout = 0, sum = 0, shortageSum = 0;
      const nets = new Float64Array(trials);
      const outflow = d.marketingBudget + p.fixedMonthly + holding;
      for (let t = 0; t < trials; t += 2) {
        let u = 0, v = 0;
        while (u === 0) u = rng();
        while (v === 0) v = rng();
        const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
        for (const sign of [1, -1]) {
          const noise = Math.exp(sign * sigma * z - sigma * sigma / 2);
          const monthDemand = Math.min(d.expectedDemand * noise, capacity);
          const leadDemand = lead > 0
            ? daily * lead * Math.exp(sign * sigmaLead * z - sigmaLead * sigmaLead / 2) : 0;
          const shortage = Math.max(0, leadDemand - stock);
          const sn = baseNet + (monthDemand - d.expectedDemand) * d.profitUnit -
            holdingDelta - (shortage - currentLeadStats.expectedShortage) * d.profitUnit;
          const minCash = Math.min(p.capital - outflow, p.capital + sn);
          if (sn < 0) loss++;
          if (minCash < 0) cashNeg++;
          if (leadDemand > stock) stockout++;
          sum += sn; shortageSum += shortage;
          nets[t + (sign > 0 ? 0 : 1)] = sn;
        }
      }
      const sorted = [...nets].sort((a, b) => a - b);
      return { id, name, stock: r2(stock), leadTimeDays: r2(lead),
        daysCover: daily > 0 ? r2(stock / daily) : null,
        leadDemandMean: r2(ls.mean), safetyStock, reorderPoint,
        daysUntilReorder: daily > 0 ? r2(Math.max(0, (stock - reorderPoint) / daily)) : null,
        stockValue: r2(stock * (p.productCost + p.packaging)),
        holdingMonthly: r2(holding),
        stockoutProbability: ls.stockoutProbability,
        stockoutSimProbability: r2(stockout / trials * 100),
        expectedShortage: r2(ls.expectedShortage),
        expectedShortageSim: r2(shortageSum / trials),
        net, expectedNet: r2(sum / trials),
        medianNet: r2(sorted[Math.floor(trials / 2)]),
        worst5Net: r2(sorted[Math.min(trials - 1, Math.floor(trials * 0.05))]),
        lossProbability: r2(loss / trials * 100),
        cashNegativeProbability: r2(cashNeg / trials * 100),
        source, verdict: '' };
    };
    // خطوة مخزون معلنة: ٢٥٪، وعند صفر معلن طلب أسبوع واحد بدل نسبة من صفر
    const stockStep = currentStock > 0 ? currentStock * 0.25 : daily * 7;
    const stockName = dir => currentStock > 0
      ? 'مخزون ' + dir + ' ٢٥٪' : 'مخزون ' + dir + ' طلب أسبوع';
    const scenarios = [
      scenario('current', 'مدخلاتك الحالية', currentStock, currentLead,
        'مخزون ومهلة نموذج مشروعك كما هما'),
      scenario('stock-down', stockName('أقل'),
        Math.max(0, currentStock - stockStep), currentLead,
        'سيناريو حساسية معلن لا نصيحة بتصفية مخزون'),
      scenario('stock-up', stockName('أعلى'),
        currentStock + stockStep, currentLead,
        'سيناريو حساسية معلن لا أمر شراء'),
      scenario('lead-down', 'مهلة أقصر ٢٥٪', currentStock, currentLead * 0.75,
        'سيناريو حساسية معلن لا وعد مورد'),
      scenario('lead-up', 'مهلة أطول ٢٥٪', currentStock, currentLead * 1.25,
        'سيناريو حساسية معلن لا توقع تأخير'),
    ];
    if (status !== 'insufficient') {
      scenarios.push(scenario('proposed', 'مقترح من فعليّك الأسبوعي',
        stockDim.ready ? stockDim.proposed : currentStock,
        leadDim.ready ? leadDim.proposed : currentLead,
        'من أسابيعك المسجلة منكمشًا نحو مدخلاتك — اقتراح بموافقتك فقط'));
    }
    const current = scenarios[0];
    for (const s of scenarios) {
      s.deltaVsCurrent = r2(s.net - current.net);
      s.stockoutDeltaPoints = r2(s.stockoutProbability - current.stockoutProbability);
      if (!s.verdict) s.verdict = s.id === 'current'
        ? 'خط أساسك الحالي: قارن به حساسية المخزون والمهلة والمقترح من فعليّك.'
        : s.stockoutDeltaPoints > 0.01
          ? 'خطر نفاد أعلى داخل افتراضاتك — هذا ثمن مخزون أقل أو مهلة أطول قبل وصول التوريد.'
          : s.stockoutDeltaPoints < -0.01
            ? 'خطر نفاد أقل داخل افتراضاتك، مقابل احتفاظ ونقد مربوط يظهران في الصافي والقيمة.'
            : s.deltaVsCurrent > 0.01
              ? 'يكسب عن الحالي داخل افتراضاتك بلا فرق نفاد يذكر — تحقق أنه قابل للتحقيق فعلًا.'
              : s.deltaVsCurrent < -0.01
                ? 'يخسر عن الحالي داخل افتراضاتك بلا فرق نفاد يذكر عند هذا المستوى.'
                : 'مساوٍ للحالي عمليًا داخل افتراضاتك.';
    }
    // عتبات خدمة: مخزون لازم لاحتمال نفاد عند مستوى خدمتك، وأطول مهلة
    // يتحملها مخزونك الحالي عند المستوى نفسه (حل تربيعي لجذر المهلة)
    const stockForService = Math.ceil(daily * currentLead +
      zService * daily * cv * Math.sqrt(Math.max(currentLead, 0)));
    let maxLeadForService = null;
    if (daily > 0 && currentStock > 0) {
      const b = zService * cv, c = -currentStock / daily;
      const root = (-b + Math.sqrt(b * b - 4 * c)) / 2;
      maxLeadForService = r2(root * root);
    } else if (currentStock <= 0) maxLeadForService = 0;
    const flip = {
      serviceLevelPercent: r2(service),
      stockForService,
      extraStockForService: Math.max(0, stockForService - Math.round(currentStock)),
      maxLeadForService,
      leadReductionForService: maxLeadForService == null ? null
        : r2(Math.max(0, currentLead - maxLeadForService)),
      reorderPointCurrent: current.reorderPoint,
      daysCoverCurrent: current.daysCover,
      daysUntilReorderCurrent: current.daysUntilReorder,
      holdingPerStockUnit: r2(p.productCost * p.holdingRatePercent / 100 / 12),
      stockValueCurrent: current.stockValue,
    };
    const proposal = status === 'insufficient' ? null : {
      stock: stockDim.ready ? stockDim.proposed : null,
      leadTimeDays: leadDim.ready ? leadDim.proposed : null,
      requiresApproval: true, applied: false,
      instruction: 'اقتراح فقط بموافقتك: راجعه ثم عدّل ' +
        [stockDim.ready ? 'مخزونك الحالي' : null,
         leadDim.ready ? 'مهلة توريدك' : null].filter(Boolean).join(' و') +
        ' بنفسك في نموذج المشروع إن اقتنعت — لم نطبّق شيئًا على مدخلاتك ولا طلبنا شراءً.',
    };
    const cashExplanation = p.capital <= 0
      ? 'احتمال نقد سالب ١٠٠٪ هنا لأن رأس مالك المعلن صفر والتسويق والثابت والاحتفاظ تخرج قبل إيراد الشهر في النموذج — ليس حكم خسارة، وأدخل رأس مال حقيقيًا لقراءة سيولة أصدق.'
      : null;
    return { valid: true, status, weeks: rows.length, rejectedCount, rows,
      trials, seed,
      thresholds: { minWeeks: MIN_WEEKS, priorWeightWeeks: K },
      currentBase: { sellPrice: r2(d.sellPrice), expectedDemand: r2(d.expectedDemand),
        dailyDemand: r2(daily), profitUnit: d.profitUnit,
        stock: r2(currentStock), leadTimeDays: r2(currentLead),
        serviceLevelPercent: r2(service), capital: r2(p.capital) },
      stock: stockDim, leadTimeDays: leadDim,
      scenarios, current, flip, proposal,
      applied: false, requiresApproval: true, cashExplanation,
      criteria: 'المقترح متوسط موزون معلن لكل بُعد وحده: مدخلاتك الحالية بوزن ٤ أسابيع تمتزج بمتوسط مشاهداتك، ' +
        'وسيناريوهات الحساسية مخزون ±٢٥٪ ومهلة ±٢٥٪ حول الحالي (وعند مخزون صفر معلن خطوة طلب أسبوع معلنة بدل نسبة من صفر)، ' +
        'وكل سيناريو يُحاكى ' + trials + ' احتمالًا بنفس البذرة وتذبذب طلب معلن ' +
        r2(cv * 100) + '٪، واحتمال النفاد والعجز المتوقع من طلب مهلة لوغاريتمي طبيعي كالمحاكاة، ' +
        'وعتبة مخزون/مهلة لمستوى خدمتك المعلن ' + r2(service) + '٪.',
      assumptions: 'من أسابيعك المسجلة فقط على جهازك — لا بيانات سوق خارجية. المخزون والمهلة كما سجلتهما فقط بلا استنتاج. ' +
        'لا اقتراح لأي بُعد قبل ٤ أسابيع مسجلة فيه، والبُعد غير الجاهز يبقى على مدخلاتك الحالية في سيناريو المقترح. ' +
        'طلب أيام المهلة مستقل بتذبذب معلن، والعجز يضيع هامشه مرة واحدة في الشهر عند وصول التوريد، ' +
        'والاحتفاظ على تكلفة المنتج بمعدلك المعلن، والصافي مرسّى على الحالي فالفرق احتفاظ وعجز فقط.' +
        (cashExplanation ? ' ' + cashExplanation : ''),
      limits: 'اقتراح إرشادي بموافقتك فقط ولا يُطبَّق تلقائيًا ولا يطلب شراءً؛ مخزون أسبوع قد يشمل بضاعة تالفة أو محجوزة، ' +
        'ومهلة أسبوع قد تكون استثناء مورد لا قاعدة، فالمشاهد ارتباط بأسابيعك لا حقيقة ثابتة — راجع الأسابيع الشاذة قبل اعتماد المقترح.',
      note: status === 'insufficient'
        ? 'لا معايرة مختلقة بعد: أسابيع بمخزون مسجل ' + stockDim.weeks +
          ' وبمهلة مسجلة ' + leadDim.weeks + ' من ٤ لازمة لكل بُعد — ' +
          'سجّل مخزون ومهلة الأسبوع في التسجيل الأسبوعي وسيظهر المقترح هنا، ' +
          'وسيناريوهات الحساسية حول الحالي معروضة من الآن.'
        : status === 'partial'
          ? 'بُعد واحد قابل للمعايرة من فعليّك والآخر لا بعد: مخزون ' +
            stockDim.weeks + ' أسبوعًا ومهلة ' + leadDim.weeks +
            ' أسبوعًا من ٤ لازمة لكل بُعد.'
          : 'معايرة كاملة من فعليّك: مخزون ' + stockDim.weeks +
            ' أسبوعًا ومهلة ' + leadDim.weeks +
            ' أسبوعًا، بموافقتك فقط وبلا تطبيق تلقائي.' };
  }


  const api = { SIM_LEVELS, levelById, createStreamingStats, planBounds, currentPlan, derivePlan, planToFields, simContext, createSimJob, runSimulation, lhsPlans, seedPlans, mutatePlans, createSearchJob, runSearch, planScore, morrisSensitivity, paretoFront, expectedMonthlyNet, SHOCK_ASSUMPTIONS, SHOCK_CATALOG, normalizeProjectModel, pipeline, explainDecision, valueOfInformation, comparePlansDetailed, calibrateFromWeekly, tailCopulaComparison, minimaxRegret, realOptions, sobolIndices, advancedProbability, decisionGrid, stressScenarios, contributionWaterfall, planVsActual, sectorTemplates, funderOnePager, decisionChain, supplierChannelCompare, staffingCapacity, expansionCompare, proactiveAlerts, timedOfferCompare, timedChannelCompare, seasonalInventoryPlan, seasonalMarketingPlan, competitorPriceCompare, elasticityCalibration, costReturnsSensitivity, feesShippingSensitivity, packagingAdSensitivity, fixedMarketingSensitivity, capitalReserveSensitivity, stockLeadSensitivity, ALERT_THRESHOLDS, createUniformSampler, CAUSE_DEFS, REGRET_SCENARIOS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SimEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
