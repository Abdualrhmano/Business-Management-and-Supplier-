/* قراري v28 — طبقة ذكاء القرار: شرح احتمالات، ماذا-لو، خطة عمل، سيناريوهات محفوظة، تنبيهات مخاطرة، مذكرة قرار.
   نواة نقية قابلة للاختبار + واجهة. لا أرقام مختلقة: كل ناتج من مدخلات المستخدم أو محرك المحاكاة. */
(function (root) {
  'use strict';
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : (d || 0); };
  const r2 = n => Math.round(n * 100) / 100;
  const fmt = n => n == null || !Number.isFinite(Number(n)) ? '—'
    : Math.round(Number(n)) === 0 ? '٠' // صفر مشرقي موحد مع بقية أرقام اللوحات (جهاز v63: صفر لاتيني في خلايا)
    : Number(n).toLocaleString('ar-EG', { maximumFractionDigits: 0 });
  // وحدة الاحتمالات في المحرك والسيناريوهات المحفوظة: نسبة مئوية 0-100 دائمًا
  // (lossProbability: 0.5 تعني 0.5% لا 50%). prob01 يحوّلها لكسر داخلي،
  // وpct تنسّق كسرًا 0-1 (حصص حساسية ونسب تنبيهات) — لا تخلط بينهما.
  const prob01 = n => { if (n == null || !Number.isFinite(Number(n))) return null; return clamp(Number(n) / 100, 0, 1); };
  const pct = n => { if (n == null || !Number.isFinite(Number(n))) return '—'; return r2(Number(n) * 100) + '%'; };
  // رقم موقّع بصيغة موحدة: الإشارة ملتصقة بالرقم دائمًا، والصفر بلا إشارة.
  // لا تفترض أن الطرف الأعلى موجب: التسويق والمخزون عكسيان (+٨٧ عند -10%
  // و-٨٧ عند +10%) فكانت «+» الثابتة تنتج «+-٨٧» الملتبسة في RTL.
  // قيمة دقيقة بكسورها إن وجدت (عيب جهاز v70: ١١٫٢٥ ظهرت ١١ مقرّبة بلا إشارة
  // بينما فروق الصافي محسوبة بالقيمة الدقيقة فلا يعيد القارئ الحساب من المعروض)
  const fmtExact = n => n == null || !Number.isFinite(Number(n)) ? '—'
    : Number.isInteger(Number(n)) ? fmt(n)
    : cleanNumAr(Number(n).toLocaleString('ar-EG',
        { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const cleanNumAr = t => String(t).replace(/[\u061c\u200e\u200f]/g, '');
  const fmtSigned = n => {
    if (n == null || !Number.isFinite(Number(n))) return '—';
    const v = Number(n);
    if (Math.round(v) === 0) return fmt(0);
    return (v > 0 ? '+' : '') + fmt(v);
  };
  // مدى حساسية مرتّب من الأصغر للأكبر مهما كان اتجاه العامل
  const tornadoRange = r => fmtSigned(Math.min(num(r.lowDelta), num(r.highDelta))) +
    ' … ' + fmtSigned(Math.max(num(r.lowDelta), num(r.highDelta)));

  /* ---------- 1) شرح الاحتمالات بلغة بسيطة + درجة ثقة ---------- */
  function confidenceGrade(summary, meta) {
    const m = meta || {};
    let score = 0; const reasons = [];
    const trials = num(m.trials);
    if (trials >= 250000) { score += 35; reasons.push('عدد احتمالات كبير يقلل خطأ المعاينة'); }
    else if (trials >= 50000) { score += 25; reasons.push('عدد احتمالات كافٍ لقراءة مستقرة'); }
    else if (trials > 0) { score += 12; reasons.push('عدد احتمالات محدود — ارفع المستوى لثقة أعلى'); }
    const weeks = num(m.weeklyObservations);
    if (weeks >= 8) { score += 30; reasons.push('معايرة من ' + weeks + ' أسابيع فعلية'); }
    else if (weeks >= 3) { score += 18; reasons.push('معايرة جزئية من ' + weeks + ' أسابيع فعلية'); }
    else reasons.push('بلا معايرة فعلية بعد — سجّل أسابيعك لرفع الثقة');
    const known = num(m.knownFields), total = num(m.totalFields);
    if (total > 0) {
      const ratio = known / total;
      score += Math.round(ratio * 35);
      reasons.push(ratio >= 0.8 ? 'معظم افتراضاتك بأرقامك انت' : 'جزء من الافتراضات إرشادي — عدّله بأرقامك');
    }
    score = clamp(score, 0, 100);
    const grade = score >= 75 ? 'عالية' : score >= 50 ? 'متوسطة' : score >= 30 ? 'منخفضة' : 'استكشافية';
    return { score, grade, reasons };
  }

  function explainProbability(summary, meta) {
    if (!summary) return null;
    const s = Object.assign({}, summary, { lossProbability: prob01(summary.lossProbability), cashNegativeProbability: prob01(summary.cashNegativeProbability) });
    const lines = [];
    lines.push('في نصف الاحتمالات تقريبًا صافيك الشهري حول ' + fmt(s.netP50) + ' ج.م أو أعلى، وفي النصف الآخر أقل من ذلك.');
    lines.push('السيناريو الصعب (أسوأ 5%): الصافي قد ينزل إلى ' + fmt(s.netP5) + ' ج.م، ومتوسط أسوأ الحالات ' + fmt(s.netCvar5) + ' ج.م — ده الرقم اللي لازم نقدك يتحمله.');
    lines.push('السيناريو الجيد (أفضل 5%): الصافي قد يصل إلى ' + fmt(s.netP95) + ' ج.م — لا تبنِ التزامات ثابتة عليه.');
    if (s.lossProbability != null)
      lines.push('احتمال شهر خاسر: ' + pct(s.lossProbability) + (s.lossProbability > 0.35 ? ' — مرتفع؛ راجع السعر أو التكلفة قبل التوسع.' : s.lossProbability > 0.15 ? ' — موجود لكنه قابل للإدارة بنقد احتياطي.' : ' — منخفض نسبيًا.'));
    if (s.cashNegativeProbability != null)
      lines.push('احتمال نقد سالب خلال الشهر: ' + pct(s.cashNegativeProbability) + (s.cashNegativeProbability > 0.2 ? ' — خطر سيولة حقيقي؛ خفف المخزون أو أجّل صرفًا.' : s.cashNegativeProbability > 0.05 ? ' — خطر سيولة يستحق احتياطيًا ومراقبة.' : ' — ضمن حدود آمنة غالبًا.'));
    goalOutlook(summary).rows.slice(0, 2).forEach(r => lines.push(r.label + ': ' + r.value + ' — ' + r.detail));
    const conf = confidenceGrade(s, meta);
    const lossTxt = s.lossProbability != null ? 'احتمال خسارة ' + pct(s.lossProbability) : null;
    const cashTxt = s.cashNegativeProbability != null ? 'احتمال نقد سالب ' + pct(s.cashNegativeProbability) : null;
    const bothTxt = [lossTxt, cashTxt].filter(Boolean).join(' و');
    // عتبة سيولة معلنة: فوق 20% لا يجوز أن يقول الحكم «متماسكة» وحده
    const verdict = (s.lossProbability != null && s.lossProbability > 0.4) || (s.netP50 != null && s.netP50 < 0)
      ? 'الحكم: الخطة الحالية خطرة — عدّل قبل التنفيذ' + (bothTxt ? ' (' + bothTxt + ')' : '') + '.'
      : (s.cashNegativeProbability != null && s.cashNegativeProbability > 0.2)
        ? 'الحكم: الربحية قد تكون متماسكة لكن السيولة خطرة — ' + bothTxt + '؛ ابنِ الاحتياطي وخفف المخزون أو الصرف قبل أي توسع.'
        : ((s.lossProbability != null && s.lossProbability > 0.2) || (s.cashNegativeProbability != null && s.cashNegativeProbability > 0.1))
          ? 'الحكم: الخطة قابلة للتنفيذ بحذر وباحتياطي نقدي' + (bothTxt ? ' (' + bothTxt + ')' : '') + '.'
          : 'الحكم: الخطة متماسكة إحصائيًا — نفّذ وراقب الفعلي أسبوعيًا' + (bothTxt ? ' (' + bothTxt + ')' : '') + '.';
    return { lines, verdict, confidence: conf };
  }

  /* هدف المستخدم واسترداد رأس المال وتتابع النقد (v49): أرقام المحرك كما هي،
     احتمالاتها نسبة مئوية 0-100، والشرح لا يضيف رقمًا من عنده. */
  function goalOutlook(summary) {
    const s = summary || {};
    const rows = [];
    if (s.goal && s.goal.probabilityPercent != null)
      rows.push({ id: 'goal', label: 'احتمال بلوغ هدفك الشهري (' + fmt(s.goal.targetMonthlyNet) + ' ج.م)',
        value: r2(s.goal.probabilityPercent) + '%',
        detail: 'ومع بقاء النقد عند حدّك أو فوقه في السيناريو نفسه: ' + r2(s.goal.jointWithCashSafePercent) + '% — الفرق بين الرقمين هو ثمن السيولة.' });
    if (s.jointProfitCashSafePercent != null)
      rows.push({ id: 'joint', label: 'احتمال ربح وسيولة آمنة معًا', value: r2(s.jointProfitCashSafePercent) + '%',
        detail: 'متوسط صافي غير سالب وأدنى نقد عند حدّك أو فوقه في السيناريو نفسه — لا يكفي أن ينجح كلٌّ وحده.' });
    if (s.capitalRecovery)
      rows.push({ id: 'recovery', label: 'استرداد رأس المال خلال ٦ أشهر', value: r2(s.capitalRecovery.byMonth6Percent) + '%',
        detail: 'خلال ٣ أشهر ' + r2(s.capitalRecovery.byMonth3Percent) + '%، وخلال ١٢ شهرًا ' + r2(s.capitalRecovery.byMonth12Percent) +
          '%، ولم يسترد خلال السنة ' + r2(s.capitalRecovery.notRecoveredPercent) + '%' +
          (s.capitalRecovery.medianMonth ? '، والوسيط شهر ' + s.capitalRecovery.medianMonth + '.' : '، وأقل من النصف يسترد خلال السنة فلا وسيط داخلها.') });
    if (s.negativeCashStreak)
      rows.push({ id: 'streak', label: 'احتمال شهرين متتاليين تحت حد النقد', value: r2(s.negativeCashStreak.probAtLeast2Percent) + '%',
        detail: 'وثلاثة متتالية ' + r2(s.negativeCashStreak.probAtLeast3Percent) + '% — التتابع أخطر من شهر منفرد لأن الالتزامات تتراكم.' });
    if (s.worstMonthNet && s.worstMonthNet.p50 != null)
      rows.push({ id: 'worstMonth', label: 'أسوأ شهر منفرد (وسيط الاحتمالات)', value: fmt(s.worstMonthNet.p50) + ' ج.م',
        detail: 'وفي أسوأ 5% من السنوات ينزل أسوأ شهر إلى ' + fmt(s.worstMonthNet.p5) + ' ج.م — جهّز نقدك لهذا الشهر لا للمتوسط.' });
    return { rows, hasGoal: !!(s.goal && s.goal.probabilityPercent != null),
      note: 'كلها من سيناريوهات المحاكاة نفسها وافتراضاتها المعلنة، لا وعد نتيجة.' };
  }

  /* ---------- 2) حساسية ماذا-لو (تورنادو) من فروق صافي متوقع ---------- */
  function tornadoSensitivity(baseNet, variants) {
    // variants: [{id,label,lowNet,highNet}] صافي عند -10% و+10% لكل عامل
    const rows = (variants || []).filter(v => Number.isFinite(v.lowNet) && Number.isFinite(v.highNet))
      .map(v => ({ id: v.id, label: v.label, lowDelta: r2(v.lowNet - baseNet), highDelta: r2(v.highNet - baseNet),
        swing: r2(Math.abs(v.highNet - v.lowNet)) }))
      .sort((a, b) => b.swing - a.swing);
    const totalSwing = rows.reduce((a, r) => a + r.swing, 0) || 1;
    rows.forEach(r => { r.share = r2(r.swing / totalSwing); });
    return { baseNet: r2(baseNet), rows,
      topDriver: rows[0] || null,
      note: rows[0] ? 'أقوى عامل يحرّك صافيك: ' + rows[0].label + ' (' + pct(rows[0].share) + ' من إجمالي الحساسية) — ركّز رقابتك عليه أولًا.' : 'لا بيانات حساسية بعد.' };
  }

  /* احتياطي نقدي مشتق من التحليل نفسه لا صفرًا: الأكبر بين عجز أسوأ نقد
     متوقع (النسبة المئوية العاشرة لأدنى نقد)، وفجوة صافي أسوأ 5% عن الوسيط
     (شهر صعب مقابل شهر معتاد)، وأسبوع من الالتزامات الثابتة والتسويق.
     يُقرَّب لأعلى 100 ج.م ليكون هدفًا عمليًا قابلًا للقياس. */
  function reserveTarget(summary, current) {
    const s = summary || {}, cur = current || {};
    const cashDip = s.minCashP10 != null && Number.isFinite(Number(s.minCashP10))
      ? Math.max(0, -Number(s.minCashP10)) : 0;
    const downsideGap = (s.netP50 != null && s.netCvar5 != null)
      ? Math.max(0, num(s.netP50) - num(s.netCvar5))
      : Math.max(0, -num(s.netCvar5));
    const commitmentsFloor = (Math.max(0, num(cur.fixedMonthly)) + Math.max(0, num(cur.marketing))) / 4;
    const raw = Math.max(cashDip, downsideGap, commitmentsFloor);
    const amount = raw > 0 ? Math.ceil(raw / 100) * 100 : 0;
    const basis = amount === 0 ? 'لا بيانات كافية لحساب احتياطي'
      : cashDip >= downsideGap && cashDip >= commitmentsFloor ? 'عجز أسوأ نقد متوقع في المحاكاة'
      : downsideGap >= commitmentsFloor ? 'فجوة صافي أسوأ 5% عن الوسيط'
      : 'أسبوع من الالتزامات الثابتة والتسويق';
    return { amount, cashDip: r2(cashDip), downsideGap: r2(downsideGap),
      commitmentsFloor: r2(commitmentsFloor), basis };
  }

  /* ---------- 3) مولّد خطة عمل من نتيجة المحاكاة (جديد) ---------- */
  function actionPlan(input) {
    const i = input || {};
    const cur = i.current || {}, best = i.best || null, s = Object.assign({}, i.summary || {}, { lossProbability: prob01((i.summary||{}).lossProbability), cashNegativeProbability: prob01((i.summary||{}).cashNegativeProbability) });
    const tasks = [];
    const add = (horizon, title, why, metric) => tasks.push({ horizon, title, why, metric });
    if (best && cur.price && best.price && Math.abs(best.price / cur.price - 1) > 0.03) {
      const dir = best.price > cur.price ? 'ارفع' : 'خفّض';
      add('٧ أيام', dir + ' السعر تدريجيًا نحو ' + fmt(best.price) + ' ج.م',
        'الخطة الأفضل في المحاكاة عند هذا السعر مقابل ' + fmt(cur.price) + ' حاليًا — جرّب على جزء من المنتجات أولًا وراقب الطلب.',
        'طلبات يومية لا تنخفض أكثر من 15%');
    }
    const hasSummary = !!(i.summary && (i.summary.netP50 != null || i.summary.netCvar5 != null || i.summary.cashNegativeProbability != null));
    if (hasSummary) {
      const reserve = reserveTarget(i.summary, cur);
      if (reserve.amount > 0) {
        const cashP = s.cashNegativeProbability;
        const riskyCash = cashP != null && cashP > 0.15;
        add('٧ أيام', riskyCash ? 'ابنِ احتياطي نقدي يغطي أسوأ حالة' : 'حافظ على احتياطي نقدي محافظ',
          (cashP != null ? 'احتمال نقد سالب ' + pct(cashP) + ' و' : '') +
          'متوسط أسوأ الحالات ' + fmt(s.netCvar5) + ' ج.م؛ الاحتياطي محسوب من ' + reserve.basis + '.',
          'احتياطي نقدي جاهز ≥ ' + fmt(reserve.amount) + ' ج.م قبل أي توسع');
      }
    }
    if (s.lossProbability != null && s.lossProbability > 0.25)
      add('٣٠ يومًا', 'خفّض احتمال الشهر الخاسر تحت 25%', 'الاحتمال الحالي ' + pct(s.lossProbability) + ' — راجع أكبر عامل حساسية وعالجه قبل أي توسع.',
        'إعادة محاكاة باحتمال خسارة أقل');
    if (i.summary && i.summary.goal && i.summary.goal.probabilityPercent != null && i.summary.goal.probabilityPercent < 50)
      add('٣٠ يومًا', 'هدفك الشهري أبعد من الاحتمال الأوسط — راجعه أو حرّك رافعة',
        'احتمال بلوغ ' + fmt(i.summary.goal.targetMonthlyNet) + ' ج.م هو ' + r2(i.summary.goal.probabilityPercent) + '% فقط، ومع سيولة آمنة ' + r2(i.summary.goal.jointWithCashSafePercent) + '% — إما هدف مرحلي أصغر أو تغيير سعر/تكلفة/طلب يرفع الاحتمال.',
        'إعادة تحليل باحتمال هدف فوق 50% أو هدف مرحلي معتمد');
    add('٣٠ يومًا', 'سجّل فعليّك أسبوعيًا وقارنه بالخطة', 'المعايرة من أسابيع حقيقية ترفع ثقة النموذج وتكشف الانحراف بدري.',
      '٤ تسجيلات أسبوعية مكتملة');
    if (best && best.marketing != null && cur.marketing != null && Math.abs(best.marketing - cur.marketing) > 0.2 * Math.max(1, cur.marketing))
      add('٣٠ يومًا', 'عدّل صرف التسويق نحو ' + fmt(best.marketing) + ' ج.م شهريًا',
        'المحاكاة تفضّل هذا المستوى مقابل ' + fmt(cur.marketing) + ' حاليًا بقيودك المعلنة.',
        'تكلفة اكتساب عميل ضمن هدفك');
    if (!tasks.some(t => t.horizon === '٧ أيام'))
      add('٧ أيام', 'ثبّت خط الأساس هذا الأسبوع', 'سجّل سعر اليوم والطلب والمخزون والنقد كما هي، وراجع أعلى عامل حساسية مرة واحدة — بلا تغييرات كبيرة قبل أول قياس فعلي.',
        'تسجيل أسبوعي أول مكتمل وأرقام أساس محفوظة');
    add('٩٠ يومًا', 'أعد المحاكاة بأرقامك الفعلية وحدّث القرار', 'القرار الجيد يُراجع: قارن الخطة بالفعلي وعدّل السعر والمخزون والصرف.',
      'مذكرة قرار محدثة ومقارنة سيناريوهات');
    return { tasks, generatedFrom: { hasBest: !!best, lossProbability: s.lossProbability != null ? s.lossProbability : null } };
  }

  /* ---------- 4) سيناريوهات محفوظة ومقارنتها (جديد) ---------- */
  function compareScenarios(list) {
    const items = (list || []).filter(x => x && x.summary);
    if (items.length < 2) return { rows: items, winner: items[0] || null, note: 'احفظ سيناريوهين على الأقل للمقارنة.' };
    const score = x => num(x.summary.netP50) - 0.5 * Math.abs(Math.min(0, num(x.summary.netCvar5)))
      - 20000 * (prob01(x.summary.lossProbability) || 0) - 20000 * (prob01(x.summary.cashNegativeProbability) || 0);
    const rows = items.map(x => Object.assign({}, x, { score: r2(score(x)) }))
      .sort((a, b) => b.score - a.score);
    const w = rows[0], second = rows[1];
    return { rows, winner: w,
      note: 'الأقوى توازنًا بين الصافي والمخاطرة: «' + w.name + '» — وسيطه ' + fmt(w.summary.netP50) +
        ' ج.م واحتمال خسارته ' + pct(prob01(w.summary.lossProbability)) + ' مقابل «' + second.name + '» وسيطه ' +
        fmt(second.summary.netP50) + ' ج.م وخسارته ' + pct(prob01(second.summary.lossProbability)) + '.' };
  }

  /* ---------- 5) تنبيهات مخاطرة من السجل الأسبوعي (جديد) ---------- */
  function riskAlerts(weekly, opts) {
    const o = opts || {};
    const list = (weekly || []).filter(w => w && (num(w.sales) > 0 || num(w.orders) > 0));
    const alerts = [];
    if (list.length < 2) return { alerts, note: 'سجّل أسبوعين على الأقل لتفعيل تنبيهات المخاطرة.' };
    const last = list[list.length - 1], prev = list[list.length - 2];
    const drop = (a, b) => b > 0 ? (a - b) / b : 0;
    if (drop(num(last.sales), num(prev.sales)) < -0.25)
      alerts.push({ level: 'عالٍ', title: 'هبوط مبيعات حاد', detail: 'مبيعات آخر أسبوع ' + fmt(last.sales) + ' مقابل ' + fmt(prev.sales) + ' قبله (' + pct(drop(num(last.sales), num(prev.sales))) + '). راجع السعر والمخزون والإعلان قبل الصرف الجديد.' });
    if (num(last.cash) < num(o.cashFloor, 0) || (num(last.cash) > 0 && num(prev.cash) > 0 && drop(num(last.cash), num(prev.cash)) < -0.3))
      alerts.push({ level: 'عالٍ', title: 'نقد يتراجع بسرعة', detail: 'النقد الحالي ' + fmt(last.cash) + ' ج.م. أجّل مشتريات غير عاجلة وسرّع التحصيل.' });
    const retRate = num(last.orders) > 0 && last.returns != null ? num(last.returns) / num(last.orders) : null;
    if (retRate != null && retRate > 0.15)
      alerts.push({ level: 'متوسط', title: 'مرتجعات مرتفعة', detail: 'نسبة المرتجعات ' + pct(retRate) + ' من طلبات الأسبوع — راجع الوصف والصور والمقاسات والتغليف.' });
    const cac = num(last.orders) > 0 ? num(last.spend) / num(last.orders) : null;
    if (cac != null && o.maxCac && cac > num(o.maxCac))
      alerts.push({ level: 'متوسط', title: 'تكلفة اكتساب فوق هدفك', detail: 'CAC الفعلي ' + fmt(cac) + ' ج.م مقابل هدف ' + fmt(o.maxCac) + ' — أوقف أضعف قناة وحوّل صرفها.' });
    if (list.length >= 3) {
      const s3 = list.slice(-3).map(w => num(w.sales));
      if (s3[2] < s3[1] && s3[1] < s3[0])
        alerts.push({ level: 'متوسط', title: 'ثلاثة أسابيع تراجع متتالية', detail: 'المبيعات تنخفض أسبوعًا بعد أسبوع — شغّل محاكاة جديدة بأرقام محدثة قبل قرار كبير.' });
    }
    return { alerts, note: alerts.length ? alerts.length + ' تنبيه مخاطرة من سجلك الفعلي.' : 'لا تنبيهات مخاطرة من آخر أسابيعك — استمر في التسجيل.' };
  }


  /* ---------- 7) حارس جودة المدخلات v28: يمسك التناقض قبل المحاكاة ---------- */
  function inputGuard(project) {
    const p = project || {};
    const price=num(p.sellPrice||p.price), cost=num(p.productCost), pack=num(p.packaging),
      ship=num(p.shipping), feeFixed=num(p.feeFixed), ad=num(p.adPerSale),
      feePct=num(p.feePercent), ret=num(p.returnRatePercent), demand=num(p.monthlyDemand),
      capacity=num(p.capacity), marketing=num(p.marketingBudget||p.marketing),
      fixed=num(p.fixedMonthly), capital=num(p.capital), stock=num(p.currentStock),
      lead=num(p.leadTimeDays), elast=p.elasticity==null||p.elasticity==='' ? null : num(p.elasticity);
    const issues=[];
    const add=(level,id,title,detail,fix)=>issues.push({level,id,title,detail,fix});
    const unitVar=cost+pack+ship+feeFixed+ad;
    const keep=1-feePct/100-ret/100;
    const unitNet=price*keep-unitVar;
    if(price>0 && unitNet<=0) add('مانع','unit-loss','كل بيعة تخسر قبل المصاريف الثابتة',
      'صافي الوحدة '+fmt(unitNet)+' ج.م: السعر '+fmt(price)+' بعد رسوم ومرتجعات لا يغطي تكلفة الوحدة '+fmt(unitVar)+' ج.م.',
      'ارفع السعر أو خفّض التكلفة/الشحن/الإعلان لكل بيعة ثم أعد التحليل.');
    else if(price>0 && unitNet/price<0.05) add('تحذير','thin-margin','هامش الوحدة أقل من 5% من السعر',
      'صافي الوحدة '+fmt(unitNet)+' ج.م فقط — أي صدمة تكلفة صغيرة تقلبه خسارة.',
      'جرّب سعرًا أعلى أو تكلفة أقل في سيناريو محفوظ وقارن.');
    if(feePct+ret>=100) add('مانع','keep-negative','الرسوم + المرتجعات تلتهم السعر كله',
      'رسوم '+feePct+'% + مرتجعات '+ret+'% = '+(feePct+ret)+'% — لا يتبقى شيء من كل بيعة.',
      'راجع النسبتين: غالبًا واحدة منهما مدخلة كرقم مطلق لا نسبة.');
    else if(ret>40) add('تحذير','high-returns','نسبة مرتجعات فوق 40%',
      'المرتجعات '+ret+'% تأكل الهامش والنقد معًا.',
      'عالج سبب المرتجع (وصف/مقاس/جودة) قبل زيادة الصرف.');
    const revenue=price*demand;
    if(revenue>0 && marketing>revenue) add('مانع','marketing-over-revenue','التسويق أكبر من إيراد الشهر كله',
      'تسويق '+fmt(marketing)+' ج.م مقابل إيراد متوقع '+fmt(revenue)+' ج.م.',
      'خفّض الصرف أو راجع الطلب الشهري — الرقمان لا يجتمعان.');
    else if(revenue>0 && marketing/revenue>0.35) add('تحذير','marketing-heavy','التسويق فوق 35% من الإيراد المتوقع',
      'تسويق '+fmt(marketing)+' من إيراد '+fmt(revenue)+' ج.م.',
      'راقب تكلفة اكتساب العميل أسبوعيًا وخفّض تدريجيًا إن لم يرتفع الطلب.');
    if(capacity>0 && demand>capacity) add('تحذير','demand-over-capacity','الطلب الشهري فوق الطاقة',
      'طلب '+fmt(demand)+' مقابل طاقة '+fmt(capacity)+' — المحاكاة ستقصّ المبيعات عند الطاقة.',
      'ارفع الطاقة أو اخفض الطلب المتوقع لأرقام قابلة للتنفيذ.');
    if(demand>0 && unitNet>0 && fixed>demand*unitNet) add('تحذير','fixed-over-gross','الثابت الشهري أكبر من إجمالي هامش الطلب',
      'ثابت '+fmt(fixed)+' ج.م مقابل هامش إجمالي '+fmt(demand*unitNet)+' ج.م قبل التسويق.',
      'خفّض الثابت أو ارفع الطلب/الهامش — الخطة خاسرة بنيويًا كما هي.');
    if(capital>0 && stock>0 && stock*(cost+pack)>capital) add('تحذير','stock-over-capital','قيمة المخزون الحالي أكبر من رأس المال المعلن',
      'مخزون '+fmt(stock)+' وحدة × '+fmt(cost+pack)+' = '+fmt(stock*(cost+pack))+' ج.م مقابل رأس مال '+fmt(capital)+' ج.م.',
      'راجع رأس المال أو عدد وحدات المخزون — أحدهما غير محدّث غالبًا.');
    if(lead>90) add('تحذير','lead-long','مهلة توريد فوق 90 يومًا',
      'مهلة '+lead+' يومًا تجمّد النقد في مخزون الطريق.',
      'تفاوض على مهلة أقصر أو دفعات أصغر، أو ارفع احتياطي النقد.');
    if(elast!=null && elast>0) add('تحذير','elasticity-sign','مرونة سعر موجبة — غالبًا خطأ إشارة',
      'المرونة '+elast+' تعني أن رفع السعر يزيد الطلب، عكس المعتاد.',
      'المرونة عادة سالبة (مثل -1.2) إلا لمنتج فاخر/ندرة موثقة.');
    const blockers=issues.filter(i=>i.level==='مانع').length;
    const warnings=issues.length-blockers;
    const score=price>0?clamp(100-blockers*35-warnings*12,0,100):null; // v87: no project = not scored, never 100/100
    return { issues, blockers, warnings, score,
      verdict: blockers? 'أصلح الموانع أولًا — المحاكاة على مدخلات متناقضة تعطي ثقة زائفة.'
        : warnings? 'المدخلات قابلة للمحاكاة مع تحذيرات تستحق المراجعة.'
        : price>0? 'المدخلات متماسكة — لا تناقضات ظاهرة قبل المحاكاة.'
        : 'لا نموذج مشروع بعد — املأ التقرير أولًا.' };
  }

  /* ---------- 6) مذكرة قرار قابلة للتصدير (جديد) ---------- */
  function decisionMemo(input) {
    const i = input || {};
    const exp = i.summary ? explainProbability(i.summary, i.meta) : null;
    const plan = actionPlan(i);
    const L = [];
    L.push('# مذكرة قرار — ' + (i.business || 'مشروعي'));
    L.push('التاريخ: ' + (i.date || new Date().toISOString().slice(0, 10)) + ' · أُنتجت من «قراري» ببيانات محلية على الجهاز');
    L.push('');
    L.push('## القرار');
    L.push(i.decision || (exp ? exp.verdict : 'لم يُحسم بعد — شغّل المحاكاة أولًا.'));
    if (exp) {
      L.push('');
      L.push('## ماذا تقول الاحتمالات؟');
      exp.lines.forEach(x => L.push('- ' + x));
      L.push('- ثقة النموذج: ' + exp.confidence.grade + ' (' + exp.confidence.score + '/100) — ' + exp.confidence.reasons.join('؛ '));
    }
    if (i.tornado && i.tornado.rows && i.tornado.rows.length) {
      L.push('');
      L.push('## أقوى عوامل الحساسية');
      i.tornado.rows.slice(0, 4).forEach(r => L.push('- ' + r.label + ': أثر ±10% بين ' + tornadoRange(r) + ' ج.م شهريًا'));
    }
    if (i.stress && i.stress.scenarios) {
      L.push(''); L.push('## سيناريوهات ضغط مركبة (صافي متوقع)');
      i.stress.scenarios.forEach(x => L.push('- ' + x.label + ' (' + x.detail + '): ' + fmt(x.net) + ' ج.م'));
    }
    if (i.grid) {
      L.push(''); L.push('## خريطة قرار سعر × طلب');
      L.push('- خلايا رابحة ' + i.grid.profitableShare + '% من الخريطة، وأفضل تركيبة سعر ' + i.grid.best.pricePct + '% وطلب ' + i.grid.best.demandPct + '% بصافي ' + fmt(i.grid.best.net) + ' ج.م، وأثر تفاعل +10%/+10% هو ' + fmtSigned(i.grid.interaction) + ' ج.م فوق مجموع الأثرين منفردين.');
    }
    if (i.waterfall && i.waterfall.valid && i.waterfall.steps && i.waterfall.steps.length) {
      L.push(''); L.push('## شلال المساهمات (من الإيراد إلى الصافي الشهري المتوقع)');
      i.waterfall.steps.forEach(s => L.push('- ' + s.label + ': ' + fmtSigned(s.amount) + ' ج.م (تراكمي ' + fmt(s.cumulative) + ' ج.م)'));
      L.push('- الصافي الشهري المتوقع: ' + fmt(i.waterfall.net) + ' ج.م — مجموع خطوات الشلال يطابقه حرفيًا.');
      if (i.waterfall.biggestDrain) L.push('- أكبر استنزاف: ' + i.waterfall.biggestDrain.label + ' بمبلغ ' + fmtSigned(i.waterfall.biggestDrain.amount) + ' ج.م شهريًا.');
    }
    if (i.planActual) {
      const pa = i.planActual;
      L.push(''); L.push('## خطة مقابل فعلي ونقطة ضيق النقد');
      if (pa.hasActual && pa.summary) {
        L.push('- أسابيع مسجلة: ' + pa.weeks + '، خطة مبيعات الأسبوع ' + fmt(pa.plan.weeklySales) + ' ج.م، ومتوسط الفعلي ' + fmt(pa.summary.avgWeeklySales) + ' ج.م.');
        L.push('- نسبة تحقق المبيعات: ' + (pa.summary.salesAttainmentPercent == null ? 'لا خطة للمقارنة' : pa.summary.salesAttainmentPercent + '%') + '، والطلبات: ' + (pa.summary.ordersAttainmentPercent == null ? 'لا خطة للمقارنة' : pa.summary.ordersAttainmentPercent + '%') + '، وانحراف المبيعات الكلي ' + fmtSigned(pa.summary.totalSalesDeviation) + ' ج.م.');
      } else L.push('- لا أسابيع فعلية مسجلة بعد — لا مقارنة خطة/فعلي.');
      if (pa.pinch) {
        L.push('- أضعف شهر نقدًا في التوقع الحتمي: الشهر ' + pa.pinch.weakestCashMonth.month + ' بنقد ' + fmt(pa.pinch.weakestCashMonth.cash) + ' ج.م (بداية من ' + pa.pinch.startCashSource + ' ' + fmt(pa.pinch.startCash) + ' ج.م).');
        L.push('- أول شهر ضيق تحت الحد: ' + (pa.pinch.firstPinchMonth ? 'الشهر ' + pa.pinch.firstPinchMonth.month : 'لا يوجد في 12 شهرًا') + '، والاحتياطي اللازم ' + fmt(pa.pinch.reserveRecommended) + ' ج.م.');
      }
      (pa.alerts || []).forEach(a => L.push('- تنبيه: ' + a));
    }
    if (i.templates && i.templates.valid) {
      const t = i.templates;
      L.push(''); L.push('## قوالب قرار قطاعية');
      L.push('- إعادة طلب مخزون: ' + t.reorder.action + ' نقطة إعادة الطلب ' + t.reorder.reorderPoint +
        ' وحدة (أمان ' + t.reorder.safetyStock + '، مهلة ' + t.reorder.leadTimeDays + ' يوم، خدمة ' +
        t.reorder.serviceLevelPercent + '%)، ومخزونك الحالي ' + t.reorder.currentStock + ' وحدة يكفي ' +
        t.reorder.daysCover + ' يومًا.');
      L.push('- تسعير موسمي: ' + t.seasonal.action +
        (t.seasonal.flat ? '' : ' مكسب الذروة عن سعر اليوم ' + fmtSigned(t.seasonal.peakGain) +
        ' ج.م ومكسب الركود ' + fmtSigned(t.seasonal.troughGain) + ' ج.م على شبكة السعر المعلنة.'));
      L.push('- خصم كمية: ' + t.bundle.action + ' حد الخصم قبل التعادل ' +
        (t.bundle.maxDiscountPercent == null ? 'غير محسوب' : t.bundle.maxDiscountPercent + '%') + '.');
      t.templates.forEach(x => L.push('- افتراضات «' + x.label + '»: ' + x.assumptions + ' حدوده: ' + x.limits));
    }
    if (i.chain && i.chain.valid) {
      L.push(''); L.push('## سلاسل قرار مركبة — خطة تنفيذ ومراقبة انحراف');
      L.push('- نقد لازم للسلسلة: قيمة طلب مخزون ' + fmt(i.chain.orderValue) + ' ج.م + احتياطي ضيق ' +
        fmt(i.chain.reserveRecommended) + ' ج.م = ' + fmt(i.chain.totalCashNeeded) + ' ج.م. صافي الأساس ' +
        fmt(i.chain.baseNet) + ' ج.م، والصعب ' + fmt(i.chain.bearNet) + ' ج.م، والجيد ' + fmt(i.chain.bullNet) + ' ج.م.');
      i.chain.steps.forEach(x => {
        L.push('### ' + x.order + ') ' + x.title + ' (مصدرها: ' + x.source + (x.dependsOn.length ? '، تعتمد على: ' + x.dependsOn.join('، ') : '') + ')');
        L.push('- شرط البدء: ' + x.trigger.label + (x.trigger.value == null ? '' : ' — ' + fmt(x.trigger.value) + ' ' + x.trigger.unit));
        L.push('- الإجراء بموافقتك: ' + x.action);
        L.push('- الأثر المتوقع: ' + x.expectedEffect.label + (x.expectedEffect.value == null ? '' : ': ' + fmt(x.expectedEffect.value) + ' ' + x.expectedEffect.unit) + (x.expectedEffect.detail ? ' — ' + x.expectedEffect.detail : ''));
        L.push('- المراقبة ' + x.monitor.cadence + ': ' + x.monitor.indicator + '، والعتبة: ' + x.monitor.thresholdLabel + ' ' + fmt(x.monitor.thresholdValue) + ' ' + x.monitor.unit + '.');
        L.push('- عند تجاوز العتبة: ' + x.deviationAction);
      });
      L.push('- ' + i.chain.limits);
    }

    if (i.compare && i.compare.valid) {
      L.push(''); L.push('## مقارنة موردين/قنوات باحتمالات');
      L.push('- ' + i.compare.criteria);
      i.compare.ranked.forEach(a => L.push('- ' + a.rank + ') ' + a.name + ' (' + a.kind + '): صافي متوقع ' +
        fmt(a.expectedNet) + ' ج.م (فرق عن الحالي ' + fmtSigned(a.deltaVsCurrent) + ')، وسيط ' + fmt(a.medianNet) +
        ' ج.م، أسوأ 5% ' + fmt(a.worst5Net) + ' ج.م، احتمال خسارة ' + a.lossProbability +
        '%، نقد سالب ' + a.cashNegativeProbability + '%، مهلة ' + a.leadTimeDays +
        ' يوم، تكلفة ' + fmt(a.productCost) + ' ج.م، رسوم ' + a.feePercent + '%. مصدره: ' + a.source + '.'));
      L.push('- ' + i.compare.assumptions);
      L.push('- ' + i.compare.limits);
    }
    if (i.staffing && i.staffing.valid) {
      L.push(''); L.push('## توظيف/طاقة باحتمالات');
      const cc = i.staffing.currentCapacity;
      L.push('- طاقتك الحالية: ' + fmt(cc.monthly) + ' وحدة/شهر (' + fmt(cc.daily) + ' طلب/يوم)، طلب متوقع ' +
        fmt(cc.expectedDemand) + ' وحدة/شهر، استخدام ' + cc.utilizationPercent + '%، غير مخدوم ' + fmt(cc.unservedUnits) + ' وحدة.');
      i.staffing.ranked.forEach(a => L.push('- ' + a.rank + ') ' + a.name + ': راتب ' + fmt(a.salaryMonthly) +
        ' ج.م/شهر، طاقة إضافية ' + fmt(a.extraCapacityMonthly) + ' وحدة/شهر، تدريب ' + fmt(a.trainingCost) +
        ' ج.م، صافي متوقع ' + fmt(a.expectedNet) + ' ج.م (فرق عن الحالي ' + fmtSigned(a.deltaVsCurrent) +
        ')، وسيط ' + fmt(a.medianNet) + ' ج.م، احتمال خسارة ' + a.lossProbability + '%، نقد سالب ' +
        a.cashNegativeProbability + '%، نقطة تعادل الراتب ' +
        (a.breakEvenOrdersMonthly == null ? 'غير محسوبة' : a.breakEvenOrdersMonthly + ' طلب/شهر') +
        '، استرداد التدريب ' + (a.paybackMonths == null ? 'لا يسترد بالطلب الحالي' : a.paybackMonths + ' شهر') +
        '. ' + a.verdict + ' مصدره: ' + a.source + '.'));
      L.push('- ' + i.staffing.assumptions);
      L.push('- ' + i.staffing.limits);
    }
    if (i.expansion && i.expansion.valid) {
      L.push(''); L.push('## فرع ثانٍ/منتج جديد باحتمالات');
      const cb = i.expansion.currentBase;
      L.push('- قاعدتك الحالية: طلب متوقع ' + fmt(cb.expectedDemand) + ' وحدة/شهر، ربح وحدة ' +
        fmt(cb.profitUnit) + ' ج.م، رأس مال معلن ' + fmt(cb.capital) + ' ج.م.');
      i.expansion.ranked.forEach(a => L.push('- ' + a.rank + ') ' + a.name + ' (' + a.kind + '): تكلفة فتح ' +
        fmt(a.openingCost) + ' ج.م، ثابت إضافي ' + fmt(a.extraFixedMonthly) + ' ج.م/شهر، تسويق إضافي ' +
        fmt(a.extraMarketingMonthly) + ' ج.م/شهر، طلب جديد ' + fmt(a.newDemandUnits) + ' وحدة/شهر بأكل ' +
        a.cannibalizationPercent + '% من الحالي (صافي جديد ' + fmt(a.netNewUnits) + ' وحدة)، صافي متوقع ' +
        fmt(a.expectedNet) + ' ج.م (صافي إضافي ' + fmtSigned(a.incrementalNet) + ')، وسيط ' + fmt(a.medianNet) +
        ' ج.م، احتمال خسارة ' + a.lossProbability + '%، نقد سالب ' + a.cashNegativeProbability +
        '%، تعادل الطلبات ' + (a.breakEvenNewDemandUnits == null ? 'غير محسوب' : a.breakEvenNewDemandUnits + ' وحدة جديدة/شهر') +
        '، استرداد تكلفة الفتح ' + (a.paybackMonths == null ? 'لا يسترد بالطلب المتوقع' : a.paybackMonths + ' شهر') +
        '. ' + a.verdict + ' مصدره: ' + a.source + '.'));
      L.push('- ' + i.expansion.assumptions);
      L.push('- ' + i.expansion.limits);
    }
    if (i.proactive && i.proactive.valid) {
      L.push(''); L.push('## تنبيهات استباقية باحتمالات');
      L.push('- ' + i.proactive.note);
      i.proactive.alerts.forEach(a => L.push('- ' + a.rank + ') (' + a.severity + '، ' + a.category + ') ' +
        a.title + ': ' + a.reason + ' المرصود ' + a.observed.value + ' ' + a.observed.unit +
        '، ' + a.threshold.label + ' ' + a.threshold.value + ' ' + a.threshold.unit +
        '. الإجراء المقترح بموافقتك: ' + a.action + ' موعد المراجعة: ' +
        (a.reviewDate || ('خلال ' + a.reviewInDays + ' يوم')) + '. مصدره: ' + a.source + '.'));
      L.push('- ' + i.proactive.assumptions);
      L.push('- ' + i.proactive.limits);
    }
    if (i.offers && i.offers.valid) {
      L.push(''); L.push('## مقارنة أسعار/عروض زمنية باحتمالات');
      const ob = i.offers.currentBase;
      L.push('- قاعدتك الحالية: سعر ' + fmt(ob.sellPrice) + ' ج.م، طلب متوقع ' +
        fmt(ob.expectedDemand) + ' وحدة/شهر، ربح وحدة ' + fmt(ob.profitUnit) +
        ' ج.م، مرونة سعر معلنة ' + ob.elasticity + '، وأفق المقارنة ' + i.offers.horizonDays + ' يومًا.');
      i.offers.ranked.forEach(a => L.push('- ' + a.rank + ') ' + a.name + ' (' + a.kind + '): سعر العرض ' +
        fmt(a.offerPrice) + ' ج.م (' + a.priceChangePercent + '%) لمدة ' + a.durationDays +
        ' يومًا، طلب عرض متوقع ' + fmt(a.offerDemandUnits) + ' وحدة/شهر (' + a.demandChangePercent +
        '%)، صافي شهر العرض ' + fmt(a.offerMonthlyNet) + ' ج.م، صافي ما بعد العرض ' +
        fmt(a.postMonthlyNet) + ' ج.م/شهر (طلب ما بعده ' + a.postDemandChangePercent +
        '%)، صافي الأفق ' + fmt(a.horizonNet) + ' ج.م (فرق عن الحالي ' + fmtSigned(a.deltaVsCurrent) +
        ')، احتمال خسارة شهر العرض ' + a.lossProbability + '%، نقد سالب ' +
        a.cashNegativeProbability + '%، تعادل طلبات العرض ' +
        (a.breakEvenOfferUnits == null ? 'غير محسوب' : a.breakEvenOfferUnits + ' وحدة/شهر') +
        '. ' + a.verdict + ' مصدره: ' + a.source + '.'));
      L.push('- ' + i.offers.assumptions);
      L.push('- ' + i.offers.limits);
    }
    if (i.channels && i.channels.valid) {
      L.push(''); L.push('## مقارنة قنوات بيع بعمولات زمنية باحتمالات');
      const cb2 = i.channels.currentBase;
      L.push('- قاعدتك الحالية: سعر ' + fmt(cb2.sellPrice) + ' ج.م، طلب متوقع ' +
        fmt(cb2.expectedDemand) + ' وحدة/شهر، ربح وحدة ' + fmt(cb2.profitUnit) +
        ' ج.م، رسوم حالية ' + cb2.feePercent + '%، وأفق المقارنة ' + i.channels.horizonDays + ' يومًا.');
      i.channels.ranked.forEach(a => L.push('- ' + a.rank + ') ' + a.name + ' (' + a.kind + '): عمولة ' +
        a.commissionPercent + '% لمدة ' + a.durationDays + ' يومًا ثم ' + a.postCommissionPercent +
        '%، رسوم ثابتة ' + fmt(a.feeFixedPerSale) + ' ج.م/بيعة، طلب قناة متوقع ' +
        fmt(a.channelDemandUnits) + ' وحدة/شهر (' + a.demandChangePercent +
        '%)، صافي شهر القناة ' + fmt(a.channelMonthlyNet) + ' ج.م، صافي ما بعدها ' +
        fmt(a.postMonthlyNet) + ' ج.م/شهر، تكلفة إعداد ' + fmt(a.setupCost) +
        ' ج.م، صافي الأفق ' + fmt(a.horizonNet) + ' ج.م (فرق عن الحالي ' + fmtSigned(a.deltaVsCurrent) +
        ')، احتمال خسارة شهر القناة ' + a.lossProbability + '%، نقد سالب ' +
        a.cashNegativeProbability + '%، تعادل طلبات القناة ' +
        (a.breakEvenChannelUnits == null ? 'غير محسوب' : a.breakEvenChannelUnits + ' وحدة/شهر') +
        '. ' + a.verdict + ' مصدره: ' + a.source + '.'));
      L.push('- ' + i.channels.assumptions);
      L.push('- ' + i.channels.limits);
    }
    if (i.seasonalStock && i.seasonalStock.valid) {
      L.push(''); L.push('## خطة مخزون موسمية باحتمالات');
      const sb = i.seasonalStock.currentBase;
      L.push('- موسميتك «' + i.seasonalStock.seasonality + '» على أفق ' + i.seasonalStock.monthsCount +
        ' أشهر من الشهر ' + i.seasonalStock.startMonth + '، طلب أساسي ' + fmt(sb.expectedDemand) +
        ' وحدة/شهر، مخزون حالي ' + fmt(sb.currentStock) + ' وحدة، مهلة توريد ' + sb.leadTimeDays + ' يوم.');
      i.seasonalStock.ranked.forEach(a => L.push('- ' + a.rank + ') ' + a.name +
        ': تغطية إضافية ' + a.coverDays + ' يوم، خدمة ' + a.serviceLevelPercent +
        '%، كمية طلب كلية ' + fmt(a.totalOrderQty) + ' وحدة بشراء ' + fmt(a.totalPurchaseCash) +
        ' ج.م، احتفاظ متوقع ' + fmt(a.expectedHoldingCost) + ' ج.م، مساهمة متوقعة ' +
        fmt(a.expectedContribution) + ' ج.م، احتمال نفاد ' + a.stockoutProbability +
        '% وضائع متوقع ' + fmt(a.expectedLostUnits) + ' وحدة، احتمال فائض ' +
        a.surplusProbability + '%، نقد لازم عند 90% ' + fmt(a.cashNeededP90) +
        ' ج.م. ' + a.verdict + ' مصدرها: ' + a.source + '.'));
      L.push('- خطة أشهر الأعلى درجة: ' + i.seasonalStock.bestByScore.months.map(m =>
        'شهر ' + m.month + ' (عامل ' + m.factor + ') طلب ' + fmt(m.expectedDemandUnits) +
        ' وحدة وشراء ' + fmt(m.orderQty) + ' وحدة وختامي ' + fmt(m.closingStock) + ' وحدة').join('؛ ') + '.');
      L.push('- ' + i.seasonalStock.assumptions);
      L.push('- ' + i.seasonalStock.limits);
    }
    if (i.seasonalMarketing && i.seasonalMarketing.valid) {
      L.push(''); L.push('## خطة تسويق موسمية باحتمالات');
      const mb = i.seasonalMarketing.currentBase;
      L.push('- موسميتك «' + i.seasonalMarketing.seasonality + '» على أفق ' + i.seasonalMarketing.monthsCount +
        ' أشهر من الشهر ' + i.seasonalMarketing.startMonth + '، طلب أساسي ' + fmt(mb.expectedDemand) +
        ' وحدة/شهر، ميزانية تسويق شهرية ' + fmt(mb.marketingMonthly) + ' ج.م وإجمالي أفق ' +
        fmt(mb.totalBudget) + ' ج.م ثابت بين التوزيعات.');
      i.seasonalMarketing.ranked.forEach(a => L.push('- ' + a.rank + ') ' + a.name +
        ': تركيز ذروة ' + a.peakTiltPercent + '% وصرف قبل الذروة ' + a.prePeakPercent +
        '%، صرف كلي ' + fmt(a.totalSpend) + ' ج.م، مبيعات متوقعة ' + fmt(a.totalSalesUnits) +
        ' وحدة (طلب إضافي عن المتساوي ' + fmtSigned(a.extraUnitsVsEven) + ' وحدة)، صافي أفق ' +
        fmt(a.horizonNet) + ' ج.م (فرق عن المتساوي ' + fmtSigned(a.deltaVsEven) +
        ')، صافي متوقع بالمحاكاة ' + fmt(a.expectedNet) + ' ج.م، احتمال خسارة ' +
        a.lossProbability + '% ونقد سالب ' + a.cashNegativeProbability +
        '%، تعادل طلبات إضافية لتغطية التسويق ' +
        (a.breakEvenExtraUnits == null ? 'غير محسوب' : a.breakEvenExtraUnits + ' وحدة') +
        '. ' + a.verdict + ' مصدرها: ' + a.source + '.'));
      L.push('- خطة أشهر الأعلى درجة: ' + i.seasonalMarketing.bestByScore.months.map(m =>
        'شهر ' + m.month + ' (عامل ' + m.factor + ') صرف ' + fmt(m.spend) +
        ' ج.م وطلب ' + fmt(m.demandUnits) + ' وحدة وصافي ' + fmt(m.net) + ' ج.م').join('؛ ') + '.');
      L.push('- ' + i.seasonalMarketing.assumptions);
      L.push('- ' + i.seasonalMarketing.limits);
    }
    if (i.competitors && i.competitors.valid) {
      L.push(''); L.push('## أسعار منافسين تدخلها باحتمالات');
      const kb = i.competitors.currentBase;
      if (!i.competitors.hasCompetitors) {
        L.push('- لا أسعار منافسين مدخلة بعد — لم تُختلق أسماء ولا أسعار سوق. سعرك الحالي ' +
          fmt(kb.sellPrice) + ' ج.م وطلبك المتوقع ' + fmt(kb.expectedDemand) +
          ' وحدة/شهر وربح وحدتك ' + fmt(kb.profitUnit) + ' ج.م.');
      } else {
        L.push('- سعرك الحالي ' + fmt(kb.sellPrice) + ' ج.م وطلب متوقع ' +
          fmt(kb.expectedDemand) + ' وحدة/شهر ومرونة ' + kb.elasticity +
          ' (' + kb.elasticitySource + ')، ووسيط أسعار منافسيك المدخلة ' +
          fmt(i.competitors.medianCompetitorPrice) + ' ج.م (فجوة وسيط ' +
          fmtSigned(i.competitors.medianGapPercent) + '% عن سعرك).');
        i.competitors.ranked.forEach(a => L.push('- ' + a.rank + ') ' + a.name +
          ': سعر ' + fmt(a.price) + ' ج.م (فجوة ' + fmtSigned(a.priceGap) +
          ' ج.م، ' + fmtSigned(a.priceGapPercent) + '%)، طلب متوقع ' +
          fmt(a.demandUnits) + ' وحدة/شهر (' + fmtSigned(a.demandChangePercent) +
          '%)، ربح وحدة ' + fmt(a.profitUnit) + ' ج.م، صافي شهري ' + fmt(a.net) +
          ' ج.م (فرق عن الحالي ' + fmtSigned(a.deltaVsCurrent) +
          ')، صافي متوقع بالمحاكاة ' + fmt(a.expectedNet) + ' ج.م، احتمال خسارة ' +
          a.lossProbability + '% ونقد سالب ' + a.cashNegativeProbability +
          '%، تعادل ' + (a.breakEvenUnits == null ? 'غير محسوب' : a.breakEvenUnits + ' وحدة/شهر') +
          '. ' + a.verdict + ' مصدرها: ' + a.source + '.'));
      }
      if (i.competitors.cashExplanation) L.push('- ' + i.competitors.cashExplanation);
      L.push('- ' + i.competitors.assumptions);
      L.push('- ' + i.competitors.limits);
    }
    if (i.calibration && i.calibration.valid) {
      const ca = i.calibration;
      L.push(''); L.push('## معايرة المرونة والطلب من فعليّك الأسبوعي');
      L.push('- ' + ca.note);
      L.push('- أسابيع صالحة مسجلة: ' + ca.weeks + '، طلبك الحالي ' +
        fmt(ca.currentBase.expectedDemand) + ' وحدة/شهر ومرونتك ' +
        ca.currentBase.elasticity + ' (' + ca.currentBase.elasticitySource + ').');
      if (ca.demand.ready) {
        L.push('- طلب شهري مشاهد: متوسط ' + fmt(ca.demand.observedMonthlyMean) +
          ' وحدة/شهر (انحراف ' + fmt(ca.demand.observedMonthlySd) +
          '، فترة ثقة ٩٥٪ ' + fmt(ca.demand.ci95.low) + '–' + fmt(ca.demand.ci95.high) +
          ')، ومقترح منكمش نحو مدخلاتك: ' + fmt(ca.demand.proposed) +
          ' وحدة/شهر (فرق ' + fmtSigned(ca.demand.deltaPercent) + '%).');
        L.push('- صافي بمدخلاتك الحالية: حتمي ' + fmt(ca.current.net) +
          ' ج.م ومتوقع بالمحاكاة ' + fmt(ca.current.expectedNet) +
          ' ج.م، خسارة ' + ca.current.lossProbability + '% ونقد سالب ' +
          ca.current.cashNegativeProbability + '%؛ وبالطلب المقترح: حتمي ' +
          fmt(ca.proposed.net) + ' ج.م (فرق ' + fmtSigned(ca.proposed.deltaVsCurrent) +
          ') ومتوقع ' + fmt(ca.proposed.expectedNet) + ' ج.م، خسارة ' +
          ca.proposed.lossProbability + '% ونقد سالب ' +
          ca.proposed.cashNegativeProbability + '%.');
      }
      if (ca.elasticity.ready) {
        L.push('- مرونة مشاهدة: ميل انحدار لوغاريتمي ' + ca.elasticity.regression.slope +
          ' (فترة ثقة ' + ca.elasticity.regression.ciLow + '–' +
          ca.elasticity.regression.ciHigh + '، تفسير ' +
          Math.round(ca.elasticity.regression.r2 * 100) + '% من تباين الطلب)، ومقترحة منكمشة: ' +
          ca.elasticity.proposed + '.');
        ca.priceSensitivity.forEach(s => L.push('- عند سعر ' + fmt(s.price) +
          ' ج.م: طلب بمرونتك الحالية ' + fmt(s.demandPriorElasticity) +
          ' وحدة/شهر وبالمقترحة ' + fmt(s.demandProposedElasticity) + ' وحدة/شهر.'));
      } else if (ca.demand.ready) {
        L.push('- مرونة لا تُقترح بعد: ' + ca.elasticity.reasons.join('؛ ') + '.');
      }
      if (ca.proposal) L.push('- ' + ca.proposal.instruction);
      if (ca.cashExplanation) L.push('- ' + ca.cashExplanation);
      L.push('- ' + ca.criteria);
      L.push('- ' + ca.assumptions);
      L.push('- ' + ca.limits);
    }
    if (i.costReturns && i.costReturns.valid) {
      const cr = i.costReturns;
      L.push(''); L.push('## حساسية التكلفة والمرتجعات من فعليّك الأسبوعي');
      L.push('- ' + cr.note);
      L.push('- تكلفتك الحالية ' + fmt(cr.currentBase.productCost) +
        ' ج.م ومرتجعاتك ' + cr.currentBase.returnRatePercent +
        '% وربح وحدتك ' + fmt(cr.currentBase.profitUnit) + ' ج.م عند طلب ' +
        fmt(cr.currentBase.expectedDemand) + ' وحدة/شهر.');
      cr.scenarios.forEach(s2 => L.push('- ' + s2.name + ': تكلفة ' +
        fmt(s2.productCost) + ' ج.م ومرتجعات ' + s2.returnRatePercent +
        '% وربح وحدة ' + (s2.profitUnit == null ? 'غير محسوب' : fmt(s2.profitUnit) + ' ج.م') +
        '، صافي شهري ' + (s2.net == null ? 'غير محسوب' : fmt(s2.net) +
        ' ج.م (فرق عن الحالي ' + fmtSigned(s2.deltaVsCurrent) + ')') +
        '، صافي متوقع بالمحاكاة ' + (s2.expectedNet == null ? 'غير محسوب' : fmt(s2.expectedNet) + ' ج.م') +
        '، احتمال خسارة ' + (s2.lossProbability == null ? 'غير محسوب' : s2.lossProbability + '%') +
        ' ونقد سالب ' + (s2.cashNegativeProbability == null ? 'غير محسوب' : s2.cashNegativeProbability + '%') +
        '. ' + s2.verdict + ' مصدرها: ' + s2.source + '.'));
      if (cr.cost.proposed != null) L.push('- تكلفة مشاهدة: متوسط ' +
        fmt(cr.cost.observedMean) + ' ج.م من ' + cr.cost.weeks +
        ' أسبوعًا، ومقترحة منكمشة نحو مدخلاتك: ' + fmt(cr.cost.proposed) +
        ' ج.م (فرق ' + fmtSigned(cr.cost.deltaPercent) + '%).');
      if (cr.returns.proposed != null) L.push('- مرتجعات مشاهدة: متوسط ' +
        cr.returns.observedMean + '% من ' + cr.returns.weeks +
        ' أسبوعًا، ومقترحة منكمشة نحو مدخلاتك: ' + cr.returns.proposed +
        '% (فرق ' + fmtSigned(cr.returns.deltaPoints) + ' نقطة).');
      if (cr.flip.costIncreasePercentToZeroProfit != null) L.push(
        '- حدّا انقلاب الربح: زيادة تكلفة ' +
        cr.flip.costIncreasePercentToZeroProfit + '% أو مرتجعات +' +
        cr.flip.returnsIncreasePointsToZeroProfit +
        ' نقطة تصفّر ربح وحدتك عند سعرك الحالي؛ كل جنيه تكلفة إضافي يخصم ' +
        fmt(Math.abs(cr.flip.netPerCostPound)) +
        ' ج.م من صافيك الشهري، وكل نقطة مرتجعات إضافية تخصم ' +
        fmt(Math.abs(cr.flip.netPerReturnsPoint)) + ' ج.م.');
      if (cr.proposal) L.push('- ' + cr.proposal.instruction);
      if (cr.cashExplanation) L.push('- ' + cr.cashExplanation);
      L.push('- ' + cr.criteria);
      L.push('- ' + cr.assumptions);
      L.push('- ' + cr.limits);
    }
    if (i.feesShipping && i.feesShipping.valid) {
      const fs2 = i.feesShipping;
      L.push(''); L.push('## حساسية الرسوم والشحن من فعليّك الأسبوعي');
      L.push('- ' + fs2.note);
      L.push('- رسومك النسبية الحالية ' + fs2.currentBase.feePercent +
        '% والثابتة ' + fmt(fs2.currentBase.feeFixed) + ' ج.م وشحنك ' +
        fmt(fs2.currentBase.shipping) + ' ج.م للبيعة وربح وحدتك ' +
        fmt(fs2.currentBase.profitUnit) + ' ج.م عند طلب ' +
        fmt(fs2.currentBase.expectedDemand) + ' وحدة/شهر.');
      fs2.scenarios.forEach(s2 => L.push('- ' + s2.name + ': رسوم نسبية ' +
        s2.feePercent + '% وثابتة ' + fmt(s2.feeFixed) + ' ج.م وشحن ' +
        fmt(s2.shipping) + ' ج.م وربح وحدة ' + (s2.profitUnit == null ? 'غير محسوب' : fmt(s2.profitUnit) + ' ج.م') +
        '، صافي شهري ' + (s2.net == null ? 'غير محسوب' : fmt(s2.net) +
        ' ج.م (فرق عن الحالي ' + fmtSigned(s2.deltaVsCurrent) + ')') +
        '، صافي متوقع بالمحاكاة ' + (s2.expectedNet == null ? 'غير محسوب' : fmt(s2.expectedNet) + ' ج.م') +
        '، احتمال خسارة ' + (s2.lossProbability == null ? 'غير محسوب' : s2.lossProbability + '%') +
        ' ونقد سالب ' + (s2.cashNegativeProbability == null ? 'غير محسوب' : s2.cashNegativeProbability + '%') +
        '. ' + s2.verdict + ' مصدرها: ' + s2.source + '.'));
      if (fs2.feePercent.proposed != null) L.push('- رسوم نسبية مشاهدة: متوسط ' +
        fs2.feePercent.observedMean + '% من ' + fs2.feePercent.weeks +
        ' أسبوعًا، ومقترحة منكمشة نحو مدخلاتك: ' + fs2.feePercent.proposed +
        '% (فرق ' + fmtSigned(fs2.feePercent.deltaPoints) + ' نقطة).');
      if (fs2.feeFixed.proposed != null) L.push('- رسوم ثابتة مشاهدة: متوسط ' +
        fmt(fs2.feeFixed.observedMean) + ' ج.م من ' + fs2.feeFixed.weeks +
        ' أسبوعًا، ومقترحة منكمشة نحو مدخلاتك: ' + fmt(fs2.feeFixed.proposed) +
        ' ج.م (فرق ' + fmtSigned(fs2.feeFixed.deltaPercent) + '%).');
      if (fs2.shipping.proposed != null) L.push('- شحن مشاهد: متوسط ' +
        fmt(fs2.shipping.observedMean) + ' ج.م للبيعة من ' + fs2.shipping.weeks +
        ' أسبوعًا، ومقترح منكمش نحو مدخلاتك: ' + fmt(fs2.shipping.proposed) +
        ' ج.م (فرق ' + fmtSigned(fs2.shipping.deltaPercent) + '%).');
      if (fs2.flip.feeIncreasePointsToZeroProfit != null) L.push(
        '- حدّا انقلاب الربح: زيادة رسوم نسبية +' +
        fs2.flip.feeIncreasePointsToZeroProfit + ' نقطة أو شحن +' +
        fs2.flip.shippingIncreasePercentToZeroProfit +
        '% تصفّر ربح وحدتك عند سعرك الحالي؛ كل نقطة رسوم إضافية تخصم ' +
        fmt(Math.abs(fs2.flip.netPerFeePoint)) +
        ' ج.م من صافيك الشهري، وكل جنيه شحن إضافي يخصم ' +
        fmt(Math.abs(fs2.flip.netPerShippingPound)) + ' ج.م.');
      if (fs2.proposal) L.push('- ' + fs2.proposal.instruction);
      if (fs2.cashExplanation) L.push('- ' + fs2.cashExplanation);
      L.push('- ' + fs2.criteria);
      L.push('- ' + fs2.assumptions);
      L.push('- ' + fs2.limits);
    }
    if (i.packagingAd && i.packagingAd.valid) {
      const pa = i.packagingAd;
      L.push(''); L.push('## حساسية التغليف والإعلان لكل بيعة من فعليّك الأسبوعي');
      L.push('- ' + pa.note);
      L.push('- تغليفك الحالي ' + fmtExact(pa.currentBase.packaging) +
        ' ج.م وإعلانك ' + fmtExact(pa.currentBase.adPerSale) +
        ' ج.م لكل بيعة وربح وحدتك ' + fmtExact(pa.currentBase.profitUnit) +
        ' ج.م عند طلب ' + fmt(pa.currentBase.expectedDemand) + ' وحدة/شهر.');
      pa.scenarios.forEach(s2 => L.push('- ' + s2.name + ': تغليف ' +
        fmtExact(s2.packaging) + ' ج.م وإعلان ' + fmtExact(s2.adPerSale) +
        ' ج.م وربح وحدة ' + (s2.profitUnit == null ? 'غير محسوب' : fmtExact(s2.profitUnit) + ' ج.م') +
        '، صافي شهري ' + (s2.net == null ? 'غير محسوب' : fmt(s2.net) +
        ' ج.م (فرق عن الحالي ' + fmtSigned(s2.deltaVsCurrent) + ')') +
        '، صافي متوقع بالمحاكاة ' + (s2.expectedNet == null ? 'غير محسوب' : fmt(s2.expectedNet) + ' ج.م') +
        '، احتمال خسارة ' + (s2.lossProbability == null ? 'غير محسوب' : s2.lossProbability + '%') +
        ' ونقد سالب ' + (s2.cashNegativeProbability == null ? 'غير محسوب' : s2.cashNegativeProbability + '%') +
        '. ' + s2.verdict + ' مصدرها: ' + s2.source + '.'));
      if (pa.packaging.proposed != null) L.push('- تغليف مشاهد: متوسط ' +
        fmtExact(pa.packaging.observedMean) + ' ج.م من ' + pa.packaging.weeks +
        ' أسبوعًا، ومقترح منكمش نحو مدخلاتك: ' + fmtExact(pa.packaging.proposed) +
        ' ج.م (فرق ' + fmtSigned(pa.packaging.deltaPercent) + '%).');
      if (pa.adPerSale.proposed != null) L.push('- إعلان مشاهد: متوسط ' +
        fmtExact(pa.adPerSale.observedMean) + ' ج.م لكل بيعة من ' + pa.adPerSale.weeks +
        ' أسبوعًا، ومقترح منكمش نحو مدخلاتك: ' + fmtExact(pa.adPerSale.proposed) +
        ' ج.م (فرق ' + fmtSigned(pa.adPerSale.deltaPercent) + '%).');
      if (pa.flip.packagingIncreasePercentToZeroProfit != null) L.push(
        '- حدّا انقلاب الربح: زيادة تغليف +' +
        pa.flip.packagingIncreasePercentToZeroProfit + '% أو إعلان +' +
        pa.flip.adIncreasePercentToZeroProfit +
        '% تصفّر ربح وحدتك عند سعرك الحالي؛ كل جنيه تغليف إضافي يخصم ' +
        fmt(Math.abs(pa.flip.netPerPackagingPound)) +
        ' ج.م من صافيك الشهري، وكل جنيه إعلان إضافي يخصم ' +
        fmt(Math.abs(pa.flip.netPerAdPound)) + ' ج.م.');
      if (pa.proposal) L.push('- ' + pa.proposal.instruction);
      if (pa.cashExplanation) L.push('- ' + pa.cashExplanation);
      L.push('- ' + pa.criteria);
      L.push('- ' + pa.assumptions);
      L.push('- ' + pa.limits);
    }
    if (i.fixedMarketing && i.fixedMarketing.valid) {
      const fm = i.fixedMarketing;
      L.push(''); L.push('## حساسية الثابت الشهري والتسويق من فعليّك الأسبوعي');
      L.push('- ' + fm.note);
      L.push('- ثابتك الشهري الحالي ' + fmtExact(fm.currentBase.fixedMonthly) +
        ' ج.م وتسويقك ' + fmtExact(fm.currentBase.marketingBudget) +
        ' ج.م/شهر وربح وحدتك ' + fmtExact(fm.currentBase.profitUnit) +
        ' ج.م عند طلب ' + fmt(fm.currentBase.expectedDemand) + ' وحدة/شهر.');
      fm.scenarios.forEach(s2 => L.push('- ' + s2.name + ': ثابت ' +
        fmtExact(s2.fixedMonthly) + ' ج.م وتسويق ' + fmtExact(s2.marketingBudget) +
        ' ج.م/شهر وطلب متوقع ' + fmtExact(s2.expectedDemand) + ' وحدة/شهر' +
        '، صافي شهري ' + fmt(s2.net) +
        ' ج.م (فرق عن الحالي ' + fmtSigned(s2.deltaVsCurrent) + ')' +
        '، صافي متوقع بالمحاكاة ' + fmt(s2.expectedNet) + ' ج.م' +
        '، احتمال خسارة ' + s2.lossProbability + '%' +
        ' ونقد سالب ' + s2.cashNegativeProbability + '%' +
        '. ' + s2.verdict + ' مصدرها: ' + s2.source + '.'));
      if (fm.fixedMonthly.proposed != null) L.push('- ثابت مشاهد: متوسط شهري معادل ' +
        fmtExact(fm.fixedMonthly.observedMean) + ' ج.م من ' + fm.fixedMonthly.weeks +
        ' أسبوعًا، ومقترح منكمش نحو مدخلاتك: ' + fmtExact(fm.fixedMonthly.proposed) +
        ' ج.م (فرق ' + fmtSigned(fm.fixedMonthly.deltaPercent) + '%).');
      if (fm.marketingBudget.proposed != null) L.push('- تسويق مشاهد: متوسط شهري معادل ' +
        fmtExact(fm.marketingBudget.observedMean) + ' ج.م من ' + fm.marketingBudget.weeks +
        ' أسبوعًا، ومقترح منكمش نحو مدخلاتك: ' + fmtExact(fm.marketingBudget.proposed) +
        ' ج.م (فرق ' + fmtSigned(fm.marketingBudget.deltaPercent) + '%).');
      L.push('- حدّا انقلاب الصافي: زيادة ثابت +' +
        (fm.flip.fixedIncreasePercentToZeroNet == null ? 'لا حد موجب (صافي غير موجب أو ثابت صفري)'
          : fm.flip.fixedIncreasePercentToZeroNet + '%') +
        ' تصفّر صافيك الشهري، وزيادة تسويق ' +
        (fm.flip.marketingIncreasePercentToZeroNet == null
          ? 'لا تصفّر صافيك داخل حد الخطة المعلن (مضاعف تسويق حتى ٤ أضعاف الأساس)'
          : '+' + fm.flip.marketingIncreasePercentToZeroNet + '% تصفّره بمنحنى الاستجابة المعلن') +
        '؛ طلب التعادل ' + fmtExact(fm.flip.breakEvenDemand) +
        ' وحدة/شهر، وكل جنيه ثابت إضافي يخصم ١ ج.م من صافيك، وأثر جنيه تسويق إضافي عند الحالي ' +
        fmtSigned(fm.flip.netPerMarketingPound) + ' ج.م بعد استجابة الطلب المعلنة.');
      if (fm.proposal) L.push('- ' + fm.proposal.instruction);
      if (fm.cashExplanation) L.push('- ' + fm.cashExplanation);
      L.push('- ' + fm.criteria);
      L.push('- ' + fm.assumptions);
      L.push('- ' + fm.limits);
    }
    if (i.capitalReserve && i.capitalReserve.valid) {
      const cr = i.capitalReserve;
      L.push(''); L.push('## حساسية رأس المال والاحتياطي من فعليّك الأسبوعي');
      L.push('- ' + cr.note);
      L.push('- رأس مالك الحالي ' + fmtExact(cr.currentBase.capital) +
        ' ج.م واحتياطيّك المعلن ' + fmtExact(cr.currentBase.reserve) +
        ' ج.م وخروجك الشهري قبل الإيراد ' + fmtExact(cr.currentBase.monthlyOutflow) +
        ' ج.م عند طلب ' + fmt(cr.currentBase.expectedDemand) + ' وحدة/شهر.');
      cr.scenarios.forEach(s2 => L.push('- ' + s2.name + ': رأس مال ' +
        fmtExact(s2.capital) + ' ج.م واحتياطي ' + fmtExact(s2.reserve) +
        ' ج.م ومتاح ' + fmtExact(s2.available) + ' ج.م وتغطية ' +
        (s2.coverageMonths == null ? 'غير محسوبة' : fmtExact(s2.coverageMonths) + ' شهر التزامات') +
        '، صافي شهري ' + fmt(s2.net) + ' ج.م (ثابت في كل السيناريوهات: رأس المال لا يغيّر الربح)' +
        '، احتمال خسارة ' + s2.lossProbability + '%' +
        ' ونقد سالب ' + s2.cashNegativeProbability + '%' +
        ' (فرق عن الحالي ' + fmtSigned(s2.cashNegDeltaPoints) + ' نقطة)' +
        '، أدنى نقد وسيط ' + fmt(s2.medianMinCash) + ' ج.م' +
        '. ' + s2.verdict + ' مصدرها: ' + s2.source + '.'));
      if (cr.capital.proposed != null) L.push('- رأس مال مشاهد: متوسط ' +
        fmtExact(cr.capital.observedMean) + ' ج.م من ' + cr.capital.weeks +
        ' أسبوعًا، ومقترح منكمش نحو مدخلاتك: ' + fmtExact(cr.capital.proposed) +
        ' ج.م (فرق ' + fmtSigned(cr.capital.deltaPercent) + '%).');
      if (cr.reserve.proposed != null) L.push('- احتياطي مشاهد: متوسط ' +
        fmtExact(cr.reserve.observedMean) + ' ج.م من ' + cr.reserve.weeks +
        ' أسبوعًا، ومقترح منكمش نحو مدخلاتك: ' + fmtExact(cr.reserve.proposed) +
        ' ج.م' + (cr.reserve.deltaPercent == null ? ' (لا فرق نسبي عن صفر معلن)' :
        ' (فرق ' + fmtSigned(cr.reserve.deltaPercent) + '%)') + '.');
      L.push('- عتبات السيولة: احتياطي يغطي خروج ما قبل الإيراد ' +
        fmtExact(cr.flip.reserveToCoverOutflow) +
        ' ج.م فوق رأس مالك الحالي، ومتاح لاحتمال نقد سالب ١٠٪ أو أقل ' +
        fmtExact(cr.flip.availableForCashNeg10) + ' ج.م (إضافي لازم ' +
        fmtExact(cr.flip.extraForCashNeg10) + ' ج.م)، وتغطيتك الحالية ' +
        (cr.flip.coverageMonthsCurrent == null ? 'غير محسوبة'
          : fmtExact(cr.flip.coverageMonthsCurrent) + ' شهر التزامات') +
        '، وطلب التعادل ' + fmtExact(cr.flip.breakEvenDemand) + ' وحدة/شهر.');
      if (cr.proposal) L.push('- ' + cr.proposal.instruction);
      if (cr.cashExplanation) L.push('- ' + cr.cashExplanation);
      L.push('- ' + cr.criteria);
      L.push('- ' + cr.assumptions);
      L.push('- ' + cr.limits);
    }
    if (i.stockLead && i.stockLead.valid) {
      const sl = i.stockLead;
      L.push(''); L.push('## حساسية المخزون الحالي ومهلة التوريد من فعليّك الأسبوعي');
      L.push('- ' + sl.note);
      L.push('- مخزونك الحالي ' + fmtExact(sl.currentBase.stock) +
        ' وحدة ومهلتك ' + fmtExact(sl.currentBase.leadTimeDays) +
        ' يوم وربح وحدتك ' + fmtExact(sl.currentBase.profitUnit) +
        ' ج.م عند طلب ' + fmt(sl.currentBase.expectedDemand) + ' وحدة/شهر.');
      sl.scenarios.forEach(s2 => L.push('- ' + s2.name + ': مخزون ' +
        fmtExact(s2.stock) + ' وحدة ومهلة ' + fmtExact(s2.leadTimeDays) +
        ' يوم وتغطية ' + (s2.daysCover == null ? 'غير محسوبة' : fmtExact(s2.daysCover) + ' يوم') +
        ' ونقطة إعادة طلب ' + fmt(s2.reorderPoint) + ' وحدة' +
        '، صافي شهري ' + fmt(s2.net) +
        ' ج.م (فرق عن الحالي ' + fmtSigned(s2.deltaVsCurrent) + ')' +
        '، صافي متوقع بالمحاكاة ' + fmt(s2.expectedNet) + ' ج.م' +
        '، احتمال نفاد خلال المهلة ' + s2.stockoutProbability + '%' +
        ' وعجز متوقع ' + fmtExact(s2.expectedShortage) + ' وحدة' +
        '، احتمال خسارة ' + s2.lossProbability + '%' +
        ' ونقد سالب ' + s2.cashNegativeProbability + '%' +
        '. ' + s2.verdict + ' مصدرها: ' + s2.source + '.'));
      if (sl.stock.proposed != null) L.push('- مخزون مشاهد: متوسط ' +
        fmtExact(sl.stock.observedMean) + ' وحدة من ' + sl.stock.weeks +
        ' أسبوعًا، ومقترح منكمش نحو مدخلاتك: ' + fmtExact(sl.stock.proposed) +
        ' وحدة (فرق ' + fmtSigned(sl.stock.deltaPercent) + '%).');
      if (sl.leadTimeDays.proposed != null) L.push('- مهلة مشاهدة: متوسط ' +
        fmtExact(sl.leadTimeDays.observedMean) + ' يوم من ' + sl.leadTimeDays.weeks +
        ' أسبوعًا، ومقترح منكمش نحو مدخلاتك: ' + fmtExact(sl.leadTimeDays.proposed) +
        ' يوم (فرق ' + fmtSigned(sl.leadTimeDays.deltaPercent) + '%).');
      L.push('- عتبات الخدمة: مخزون لازم لمستوى خدمة ' + sl.flip.serviceLevelPercent +
        '% عند مهلتك الحالية ' + fmt(sl.flip.stockForService) +
        ' وحدة (إضافي لازم ' + fmt(sl.flip.extraStockForService) + ')' +
        '، وأطول مهلة يتحملها مخزونك الحالي عند المستوى نفسه ' +
        (sl.flip.maxLeadForService == null ? 'غير محسوبة' : fmtExact(sl.flip.maxLeadForService) + ' يوم') +
        '، ونقطة إعادة طلبك الحالية ' + fmt(sl.flip.reorderPointCurrent) +
        ' وحدة بعد ' + fmtExact(sl.flip.daysUntilReorderCurrent) + ' يوم بالطلب الحالي.');
      if (sl.proposal) L.push('- ' + sl.proposal.instruction);
      if (sl.cashExplanation) L.push('- ' + sl.cashExplanation);
      L.push('- ' + sl.criteria);
      L.push('- ' + sl.assumptions);
      L.push('- ' + sl.limits);
    }
    if (i.onePager && i.onePager.valid) {
      L.push(''); L.push('## عرض ممول — صفحة واحدة');
      i.onePager.sections.forEach(sec => {
        L.push('### ' + sec.title);
        sec.rows.forEach(r => L.push('- ' + r.label + ': ' +
          (r.value == null ? 'لا يوجد' : fmt(r.value) + ' ' + r.unit) + (r.detail ? ' (' + r.detail + ')' : '')));
      });
      i.onePager.risks.forEach(r => L.push('- خطر معلن: ' + r));
      L.push('- ' + i.onePager.limits);
    }
    L.push('');
    L.push('## خطة العمل');
    plan.tasks.forEach(t => L.push('- [' + t.horizon + '] ' + t.title + ' — ' + t.why + ' (مقياس نجاح: ' + t.metric + ')'));
    if (i.alerts && i.alerts.length) {
      L.push('');
      L.push('## تنبيهات مخاطرة حالية');
      i.alerts.forEach(a => L.push('- (' + a.level + ') ' + a.title + ': ' + a.detail));
    }
    if (i.guard && i.guard.issues && i.guard.issues.length) {
      L.push(''); L.push('## حارس جودة المدخلات (' + i.guard.score + '/100)');
      i.guard.issues.forEach(g => L.push('- (' + g.level + ') ' + g.title + ': ' + g.detail + ' الإصلاح: ' + g.fix));
    }
    L.push('');
    L.push('## حدود هذه المذكرة');
    L.push('الأرقام تقديرات من نموذج وافتراضات معلنة، لا وعد نتيجة. راجعها بفعليّك الأسبوعي وحدّثها عند تغير التكلفة أو الطلب.');
    return L.join('\n');
  }


  /* عرض ممول صفحة واحدة كنص قابل للنسخ: نفس أرقام المحرك، بلا رقم جديد */
  function onePagerText(op, date) {
    if (!op || !op.valid) return 'لا عرض ممول بعد — ' + ((op && op.note) || 'شغّل التحليل أولًا.');
    const L = [];
    L.push('# عرض ممول — صفحة واحدة: ' + op.business);
    L.push('التاريخ: ' + (date || new Date().toISOString().slice(0, 10)) + ' · أُنتج من «قراري» ببيانات محلية على الجهاز');
    op.sections.forEach(sec => {
      L.push(''); L.push('## ' + sec.title);
      sec.rows.forEach(r => L.push('- ' + r.label + ': ' +
        (r.value == null ? 'لا يوجد' : fmt(r.value) + ' ' + r.unit) + (r.detail ? ' (' + r.detail + ')' : '')));
    });
    L.push(''); L.push('## مخاطر معلنة');
    if (op.risks.length) op.risks.forEach(r => L.push('- ' + r));
    else L.push('- لا مخاطر فوق العتبات المعلنة في هذا التحليل.');
    L.push(''); L.push('## الافتراضات والحدود');
    L.push(op.assumptions);
    L.push(op.limits);
    return L.join('\n');
  }

  // تقدير ماذا-لو فوري: إزاحة توزيع الصافي بمقدار تغير الصافي المتوقع، لا إعادة محاكاة
  function whatIfEstimate(summary, baseNet, scenarioNet) {
    const s = summary || {};
    const delta = r2(num(scenarioNet) - num(baseNet));
    const sd = (s.netP95 != null && s.netP5 != null && num(s.netP95) > num(s.netP5))
      ? (num(s.netP95) - num(s.netP5)) / 3.29 : null;
    let loss = null;
    if (sd && s.netP50 != null) {
      const z = (num(s.netP50) + delta) / sd;
      const t = 1 / (1 + 0.2316419 * Math.abs(z));
      const poly = t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
      const cdf = 1 - Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) * poly;
      loss = r2((z >= 0 ? 1 - cdf : cdf) * 100);
    }
    return { delta, netEstimate: r2(num(s.netP50) + delta), lossEstimatePercent: loss,
      note: 'تقدير حساسية فوري بإزاحة توزيع آخر تحليل، لا إعادة محاكاة كاملة — اضغط «حلّل قراري الآن» بعد اعتماد تغيير فعلي.' };
  }
  const api = { reserveTarget, inputGuard, confidenceGrade, explainProbability, goalOutlook, tornadoSensitivity, tornadoRange, actionPlan, compareScenarios, riskAlerts, decisionMemo, onePagerText, whatIfEstimate, fmt, fmtSigned, pct };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DecisionIntelligence = api;

  /* ================= واجهة وجهة «ذكاء القرار» ================= */
  if (typeof document === 'undefined') return;
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // عزل اتجاه الرقم الموقّع حتى لا تنفصل إشارته أو تنعكس في نص RTL
  // ar-EG يسبق السالب بعلامة اتجاه عربية (U+061C) تقلب ترتيب الإشارة داخل عزل LTR؛ تُحذف هنا
  const cleanNum = t => String(t).replace(/[\u061c\u200e\u200f]/g, '');
  // صفر مشرقي ٠ يبدو نقطة تعداد بخط الجهاز (عيب جهاز v68) حتى مكبرًا بقياس
  // لقطة مقارنة: الصفر المنفرد وحده يظهر 0 لاتينيًا واضحًا، وبقية الأرقام مشرقية
  const zeroWrap = t => t === '٠' ? '<span class="zero-digit">0</span>' : t;
  const signedHtml = n => '<span class="signed-num" dir="ltr">' + zeroWrap(esc(cleanNum(fmtSigned(n)))) + '</span>';
  // نسبة موقّعة داخل عزل اتجاه واحد: الإشارة قبل الرقم و% ملتصقة به، فلا % يتيمة أول سطر ولا «20%+»
  const signedPctHtml = n => '<span class="signed-num" dir="ltr">' +
    (Math.round(Number(n) * 100) === 0 ? zeroWrap('٠')
      : (Number(n) > 0 ? '+' : '−') + esc(cleanNum(fmtExact(Math.abs(Number(n)))))) + '٪</span>';
  // قيمة موقّعة بكسورها (أثر جنيه تسويق −٠٫١٦ كان يظهر 0 بالتقريب الصحيح)
  const signedExactHtml = n => '<span class="signed-num" dir="ltr">' +
    (Math.round(Number(n) * 100) === 0 ? zeroWrap('٠')
      : (Number(n) > 0 ? '+' : '−') + esc(cleanNum(fmtExact(Math.abs(Number(n)))))) + '</span>';
  // نسبة بأرقام مشرقية موحدة (جهاز v61: «0%» و«46.06%» لاتينية بجوار مشرقية)
  const pctHtml = n => '<span class="signed-num" dir="ltr">' +
    zeroWrap(esc(String(n) === '0' ? '٠' : toArDigits(String(n)))) + '٪</span>';
  const numHtml = n => '<span class="signed-num" dir="ltr">' + zeroWrap(esc(cleanNum(fmt(n)))) + '</span>';
  // رقم بكسوره الدقيقة إن وجدت (عيب جهاز v70: قيم بيعة ±٢٥٪ مقرّبة لصحيح)
  const numExactHtml = n => '<span class="signed-num" dir="ltr">' +
    zeroWrap(esc(cleanNum(fmtExact(n)))) + '</span>';
  const isolateSignedText = t => bidiRichText(t); // أرقام مشرقية موحدة (جهاز v62: −30% لاتينية)

  // توحيد أرقام اللوحات: مشرقية كاملة بصفرها وعلامة ٪ العربية
  // (جهاز v63: علامة % لاتينية منتشرة وصفر لاتيني في خلايا بجوار مشرقية)
  const toArDigits = t => String(t == null ? '' : t).replace(/[0-9]+(?:\.[0-9]+)?/g, run =>
    run.replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)]).replace('.', '٫'));
  const arText = t => esc(toArDigits(t).replace(/%/g, '٪'));
  // نسبة داخل نص عربي تُعزل اتجاهيًا حتى لا تنعكس (٪ قبل الرقم بصريًا)
  const arRichText = t => arText(t).replace(/([+\-]?[٠-٩0-9]+(?:[٫.][٠-٩0-9]+)?٪)/g,
    '<span class="signed-num" dir="ltr">$1</span>');

  // عزل اتجاه كل رقم/نسبة/مبلغ/معادلة/قوس داخل نص عربي (عيوب جهاز v57 في السلاسل):
  // بلا عزل تنفصل + و% وتنعكس ± والمبالغ والأقواس و«اشترِ ٢ بخصم ٥%» بصريًا
  const bidiRichText = t => {
    const NUM = '[٠-٩0-9]+(?:[٫.][٠-٩0-9]+)?';
    const UNIT = '(?:ج\\.م(?:\\/(?:أسبوع|شهر|بيعة))?|وحدة(?:\\/أسبوع)?|يومًا|يوم|أسبوع|طلب|نقاط|نقطة|شهرًا|شهر|بيعة)';
    const re = new RegExp(
      '(اشترِ\\s+' + NUM + '\\s+بخصم\\s+' + NUM + '٪)' +
      '|(\\([^)]*' + NUM + '[^)]*\\))' +
      '|(±' + NUM + '٪)|([+\\-−]' + NUM + '٪)|(' + NUM + '٪)' +
      '|(' + NUM + '\\s*[÷×]\\s*' + NUM + '(?:\\s*' + UNIT + ')?)' +
      '|([÷×]\\s*' + NUM + ')' +
      '|([+\\-−]?' + NUM + '\\s*' + UNIT + ')' +
      '|([+\\-−]' + NUM + ')|(' + NUM + ')', 'g');
    // صفر النسبة مشرقي موحد مع بقية النسب (جهاز v61)، و«راتب/دراسة سوق»
    // لا تنفرد «سوق» سطرًا أخيرًا في عمود البديل (جهاز v61)
    return arText(t).replace(re, m => {
      // النسبة داخل قوس/عبارة عربية تُعزل LTR وحدها حتى لا تسبق رقمها بصريًا
      const inner = m.replace(/([+\-−±]?[٠-٩0-9]+(?:[٫.][٠-٩0-9]+)?٪)/g,
        '<span class="signed-num" dir="ltr">$1</span>');
      // قوس طويل (سيناريو صعب) لا يُحبس nowrap فيتداخل مع العمود المجاور (جهاز v58)
      const cls = m.startsWith('(') ? 'bidi-iso bidi-wrap' : 'bidi-iso';
      return '<bdi class="' + cls + '">' + inner + '</bdi>';
    }).replace(/(راتب سوق|دراسة سوق)/g, '<span class="nowrap">$1</span>')
      .replace(/(?<![٠-٩٫])٠(?![٠-٩٫])/g, '<span class="zero-digit">0</span>');
  };
  const arPctHtml = n => '<span class="signed-num" dir="ltr">' +
    zeroWrap(esc(String(n) === '0' ? '٠' : toArDigits(String(n)))) + '٪</span>';
  // «(افتراضي معلن)» لا تنكسر وحدها لسطر ثانٍ في عمود البديل (جهاز v60)
  // وأرقام الاسم مشرقية موحدة مع بقية اللوحة (جهاز v61: «خصم 10%» لاتينية)
  // نسبة في اسم صف تُعزل LTR فتقع ٪ يمين الرقم كما في خلايا النسب
  // (جهاز v69: «شحن أعلى ٪٢٥» بلا عزل مقابل «خسارة 0٪» معزولة)
  const nameHtml = n => esc(toArDigits(n).replace(/%/g, '٪'))
    .replace(/([+\-−±]?[٠-٩]+(?:[٫.][٠-٩]+)?٪)/g,
      '<span class="signed-num" dir="ltr">$1</span>')
    .replace('(افتراضي معلن)', '<span class="nowrap">(افتراضي معلن)</span>');
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (_) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  const SCEN_KEY = 'platform-scenarios-v1';
  let lastSummary = null, lastMeta = null, lastTornado = null, lastGrid = null, lastStress = null, lastWaterfall = null, lastPlanActual = null, lastTemplates = null, lastOnePager = null, lastChain = null, lastCompare = null, lastStaffing = null, lastExpansion = null, lastProactive = null, lastOffers = null, lastChannels = null, lastSeasonalStock = null, lastSeasonalMarketing = null, lastCompetitors = null, lastCalibration = null, lastCostReturns = null, lastFeesShipping = null, lastPackagingAd = null, lastFixedMarketing = null, lastCapitalReserve = null, lastStockLead = null;
  const GOAL_KEY = 'platform-goal-net-v1';
  const ALT_KEY = 'platform-alternatives-v1';
  const HIRE_KEY = 'platform-hiring-v1';
  const EXPANSION_KEY = 'platform-expansion-v1';
  const OFFERS_KEY = 'platform-timed-offers-v1';
  const CHANNELS_KEY = 'platform-timed-channels-v1';
  const SEASONAL_STOCK_KEY = 'platform-seasonal-stock-v1';
  const SEASONAL_MARKETING_KEY = 'platform-seasonal-marketing-v1';
  const COMPETITORS_KEY = 'platform-competitor-prices-v1';
  function goalValue() { const el = $('#intelGoalInput'); const v = el ? el.value : load(GOAL_KEY, ''); return v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v); }

  function ensureSim() {
    if (root.SimEngine) return Promise.resolve(true);
    return new Promise(res => {
      const sc = document.createElement('script'); sc.src = 'sim-engine.js?v=v87';
      sc.onload = () => res(!!root.SimEngine); sc.onerror = () => res(false);
      document.head.appendChild(sc);
    });
  }
  function project() { return load('platform-project', {}) || {}; }
  function weekly() { const w = load('platform-weekly-log', []);
    if (!Array.isArray(w)) return [];
    // v87: أسبوع مسجل مرتين يصل كل تحليل مرة واحدة بأحدث أرقامه.
    const byWeek = new Map();
    w.forEach((e, i) => byWeek.set(e && e.week ? String(e.week).trim() : 'row-' + i, e));
    return [...byWeek.values()]; }


  function renderGuard() {
    const box = $('#intelGuard'); if (!box) return null;
    const g = inputGuard(project());
    box.innerHTML = (g.score==null
      ? '<p class="intel-guard-score note"><b>درجة تماسك المدخلات: لم تُحسب بعد</b><span>' + bidiRichText(g.verdict) + '</span></p>'
      : '<p class="intel-guard-score ' + (g.blockers ? 'note intel-error' : 'note ok') + '"><b>درجة تماسك المدخلات: ' + toArDigits(g.score) + '/' + toArDigits(100) + '</b><span class="intel-guard-meter" role="img" aria-label="درجة التماسك ' + g.score + ' من 100"><i style="width:' + g.score + '%"></i></span><span>' + bidiRichText(g.verdict) + '</span></p>') +
      g.issues.map(x => '<article class="intel-alert"><b>' + esc(x.level) + ' — ' + bidiRichText(x.title) + '</b><p>' + bidiRichText(x.detail) + '</p><small>الإصلاح: ' + bidiRichText(x.fix) + '</small></article>').join('');
    return g;
  }
  function renderAlerts() {
    const box = $('#intelAlerts'); if (!box) return;
    const p = project();
    const r = riskAlerts(weekly(), { maxCac: num(p.maxCac) || null });
    box.innerHTML = '<p class="note">' + bidiRichText(r.note) + '</p>' + r.alerts.map(a =>
      '<article class="intel-alert"><b>' + esc(a.level) + ' — ' + bidiRichText(a.title) + '</b><p>' + bidiRichText(a.detail) + '</p></article>').join('');
    return r.alerts;
  }
  function renderScenarios() {
    const box = $('#intelScenarios'); if (!box) return;
    const list = load(SCEN_KEY, []);
    if (!list.length) {
      box.innerHTML = '<div class="empty-state"><b>لا سيناريوهات محفوظة بعد</b><p>شغّل التحليل ثم احفظ النتيجة باسم (مثل: السعر الحالي / رفع ١٠٪) وقارن بينها هنا.</p></div>';
      return;
    }
    const cmp = compareScenarios(list);
    box.innerHTML = '<p class="ok-line">' + bidiRichText(cmp.note) + '</p><div class="intel-table-wrap" role="region" aria-label="مقارنة السيناريوهات المحفوظة" tabindex="0"><table class="intel-table"><thead><tr><th>السيناريو</th><th>وسيط الصافي</th><th>أسوأ ٥٪</th><th>احتمال خسارة</th><th>نقد سالب</th><th></th></tr></thead><tbody>' +
      cmp.rows.map((x, idx) => '<tr' + (idx === 0 && cmp.rows.length > 1 ? ' class="intel-winner"' : '') + '><td>' + esc(x.name) + (idx === 0 && cmp.rows.length > 1 ? ' ★' : '') + '</td><td>' + fmt(x.summary.netP50) + ' ج.م</td><td>' + fmt(x.summary.netP5) + ' ج.م</td><td>' + arPctHtml(r2(num(x.summary.lossProbability))) + '</td><td>' + arPctHtml(r2(num(x.summary.cashNegativeProbability))) + '</td><td><button type="button" class="btn btn-ghost btn-small" data-del-scen="' + esc(x.id) + '">حذف</button></td></tr>').join('') +
      '</tbody></table></div>';
    box.querySelectorAll('[data-del-scen]').forEach(b => b.addEventListener('click', () => {
      save(SCEN_KEY, load(SCEN_KEY, []).filter(x => String(x.id) !== b.dataset.delScen));
      renderScenarios();
    }));
  }
  function renderPlan(alerts) {
    const box = $('#intelPlan'); if (!box) return;
    const p = project();
    const plan = actionPlan({ current: { price: num(p.sellPrice || p.price) || null, marketing: num(p.marketingBudget || p.marketing) || null, fixedMonthly: num(p.fixedMonthly) || null }, summary: lastSummary || {} });
    box.innerHTML = plan.tasks.map(t =>
      '<article class="intel-task"><span class="badge badge-gold">' + esc(t.horizon) + '</span><b>' + bidiRichText(t.title) + '</b><p>' + bidiRichText(t.why) + '</p><small>مقياس نجاح: ' + bidiRichText(t.metric) + '</small></article>').join('');
    const memoBtn = $('#intelMemoBtn'); if (memoBtn) memoBtn.disabled = false;
    box.dataset.alerts = JSON.stringify(alerts || []);
  }
  function renderGoal() {
    const box = $('#intelGoal'); if (!box) return;
    const out = goalOutlook(lastSummary || {});
    if (!lastSummary) {
      box.innerHTML = '<div class="empty-state"><b>لا تحليل بعد</b><p>اكتب هدف صافي شهري (اختياري) ثم حلّل: سنحسب احتمال بلوغه، واحتمال الربح والسيولة الآمنة معًا، واسترداد رأس المال، وتتابع أشهر النقد تحت الحد.</p></div>';
      return;
    }
    box.innerHTML = (out.hasGoal ? '' : '<p class="note">لم تكتب هدفًا شهريًا بعد — اكتبه فوق ثم «حلّل قراري الآن» لحساب احتمال بلوغه. بقية الأرقام من تحليلك الحالي:</p>') +
      '<div class="intel-goal-stats">' + out.rows.map(r =>
        '<article class="intel-goal-stat"><span>' + arRichText(r.label) + '</span><b>' + bidiRichText(r.value) + '</b><small>' + bidiRichText(r.detail) + '</small></article>').join('') +
      '</div><p class="note">' + bidiRichText(out.note) + '</p>';
  }

  function renderDecisionGrid(E, proj, plan) {
    const box = $('#intelDecisionGrid'); if (!box || !E.decisionGrid) return;
    lastGrid = E.decisionGrid(proj, plan);
    lastStress = E.stressScenarios(proj, plan);
    const g = lastGrid, maxAbs = Math.max(1, ...g.rows.flatMap(r => r.cells.map(c => Math.abs(c.net))));
    const cell = c => {
      const a = Math.min(0.5, Math.abs(c.net) / maxAbs * 0.5).toFixed(2);
      // السالب أحمر واضح بحد أدنى للتشبع حتى لا يشبه المنخفض الموجب السماوي الباهت
      const bg = c.net >= 0 ? 'rgba(34,211,238,' + a + ')'
        : 'rgba(220,38,38,' + Math.max(0.22, Number(a)).toFixed(2) + ')';
      const cur = c.pricePct === 0 && c.demandPct === 0;
      return '<td class="intel-heat' + (c.net < 0 ? ' intel-heat-neg' : '') + (cur ? ' intel-heat-current' : '') + '" style="background:' + bg + '" title="سعر ' + c.pricePct + '% وطلب ' + c.demandPct + '%">' + numHtml(c.net) + (cur ? ' ★' : '') + '</td>';
    };
    box.innerHTML =
      '<p class="note">كل خلية صافي شهري متوقع (ج.م) عند سعر وطلب معًا — ★ وضعك الحالي، والخلية الحمراء خسارة والسماوية ربح. الخلايا الرابحة ' + pctHtml(g.profitableShare) + ' من الخريطة، وأفضلها سعر ' + signedPctHtml(g.best.pricePct) + ' وطلب ' + signedPctHtml(g.best.demandPct) + ' بصافي ' + numHtml(g.best.net) + ' ج.م.</p>' +
      '<div class="intel-table-wrap" role="region" aria-label="خريطة قرار سعر في طلب" tabindex="0"><table class="intel-table intel-heatmap"><caption>الصافي الشهري المتوقع (ج.م): الصفوف تغير الطلب والأعمدة تغير السعر</caption><thead><tr><th>طلب \\ سعر</th>' +
      g.steps.map(x => '<th>' + signedPctHtml(x) + '</th>').join('') + '</tr></thead><tbody>' +
      g.rows.map(r => '<tr><th>' + signedPctHtml(r.demandPct) + '</th>' + r.cells.map(cell).join('') + '</tr>').join('') +
      '</tbody></table></div>' +
      '<p class="note">أثر التفاعل عند رفع السعر والطلب ' + signedPctHtml(10) + ' معًا: <b>' + signedHtml(g.interaction) + ' ج.م</b> فوق مجموع أثريهما منفردين — وهو ما لا تراه حساسية عامل واحد.</p>' +
      '<div class="intel-stress">' + lastStress.scenarios.map(x =>
        '<article class="intel-goal-stat"><span>سيناريو ' + esc(x.label) + '</span><b>' + numHtml(x.net) + ' ج.م</b><small>' + isolateSignedText(x.detail) + ' · الفرق عن الأساس ' + signedHtml(x.delta) + ' ج.م</small></article>').join('') + '</div>' +
      '<p class="note">' + bidiRichText(g.note) + ' ' + bidiRichText(lastStress.note) + '</p>';
  }

  function renderWaterfall(E, proj, plan) {
    const box = $('#intelWaterfall'); if (!box || !E.contributionWaterfall) return;
    lastWaterfall = E.contributionWaterfall(proj, plan);
    const w = lastWaterfall;
    if (!w.valid) {
      box.innerHTML = '<div class="empty-state"><b>لا شلال بعد</b><p>' + bidiRichText(w.note) + '</p></div>';
      return;
    }
    const lo = Math.min(0, ...w.steps.map(s => Math.min(s.before, s.cumulative)));
    const hi = Math.max(1, ...w.steps.map(s => Math.max(s.before, s.cumulative)));
    const span = hi - lo || 1;
    const pos = v => ((v - lo) / span * 100).toFixed(2);
    const zero = pos(0);
    const rows = w.steps.map(s => {
      const left = pos(Math.min(s.before, s.cumulative));
      const widthNum = Math.max(1.8, Math.abs(s.amount) / span * 100); // حد أدنى مرئي للصفوف الصغيرة (ملاحظة جهاز)
      const width = widthNum.toFixed(2);
      const cls = s.id === 'revenue' ? 'wf-revenue' : (s.amount < 0 ? 'wf-drain' : 'wf-gain');
      return '<div class="wf-row"><span class="wf-label">' + esc(s.label) + '</span>' +
        '<span class="wf-track" dir="ltr" aria-hidden="true"><span class="wf-zero" style="left:' + zero + '%"></span>' +
         '<span class="wf-bar ' + cls + '" style="left:' + Math.min(Number(left), 100 - widthNum).toFixed(2) + '%;width:' + width + '%"></span></span>' +
        '<span class="wf-amount"><span><b>' + signedHtml(s.amount) + '</b> ج.م</span><small>تراكمي ' + numHtml(s.cumulative) + ' ج.م</small></span></div>';
    }).join('');
    box.innerHTML =
      '<p class="note">من إيراد ' + numHtml(w.revenue) + ' ج.م (' + numHtml(w.salesUnits) + ' بيعة متوقعة × ' + numHtml(w.sellPrice) + ' ج.م) إلى صافي شهري متوقع <b>' + numHtml(w.net) + ' ج.م</b>' +
      (w.netShareOfRevenuePercent != null ? ' — أي ' + pctHtml(w.netShareOfRevenuePercent) + ' من الإيراد' : '') +
      (w.biggestDrain ? '. أكبر استنزاف: ' + esc(w.biggestDrain.label) + ' بمبلغ ' + signedHtml(w.biggestDrain.amount) + ' ج.م.' : '.') + '</p>' +
      '<div class="wf-chart" role="img" aria-label="شلال مساهمات: إيراد ' + esc(fmt(w.revenue)) + ' ج.م ينتهي بصافي ' + esc(fmt(w.net)) + ' ج.م، وأكبر استنزاف ' + esc(w.biggestDrain ? w.biggestDrain.label : 'لا شيء') + '">' + rows + '</div>' +
      '<p class="note">' + bidiRichText(w.note) + '</p>';
  }

  function renderPlanActual(E, proj, plan) {
    const box = $('#intelPlanActual'); if (!box || !E.planVsActual) return;
    lastPlanActual = E.planVsActual(proj, plan, weekly());
    const pa = lastPlanActual, pinch = pa.pinch;
    const pinchCards =
      '<div class="intel-stress pa-pinch">' +
      '<article class="intel-goal-stat"><span>أضعف شهر نقدًا (توقع ١٢ شهرًا)</span><b>الشهر ' + numHtml(pinch.weakestCashMonth.month) + ' · ' + numHtml(pinch.weakestCashMonth.cash) + ' ج.م</b><small>بداية النقد من ' + esc(pinch.startCashSource) + ': ' + numHtml(pinch.startCash) + ' ج.م</small></article>' +
      '<article class="intel-goal-stat"><span>أول شهر ضيق تحت الحد</span><b>' + (pinch.firstPinchMonth ? 'الشهر ' + numHtml(pinch.firstPinchMonth.month) : 'لا يوجد') + '</b><small>الحد ' + numHtml(pinch.cashFloor) + ' ج.م، وأضعف صافي شهري ' + numHtml(pinch.weakestNetMonth.net) + ' ج.م في الشهر ' + numHtml(pinch.weakestNetMonth.month) + ' (يعادل ' + numHtml(pinch.weakestWeekNetEquivalent) + ' ج.م/أسبوع)</small></article>' +
      '<article class="intel-goal-stat"><span>الاحتياطي اللازم لتغطية الضيق</span><b>' + numHtml(pinch.reserveRecommended) + ' ج.م</b><small>' + (pinch.reserveNeeded > 0 ? 'العجز الدقيق ' + numHtml(pinch.reserveNeeded) + ' ج.م مقرّبًا لأعلى 100' : 'لا عجز متوقع تحت الحد في هذا التوقع الحتمي') + '</small></article></div>';
    if (!pa.hasActual) {
      box.innerHTML = '<div class="empty-state"><b>لا أسابيع فعلية مسجلة بعد</b><p>' + bidiRichText(pa.note) + '</p>' +
        '<a class="btn btn-primary btn-small" href="#/weekly">سجّل أول أسبوع</a></div>' + pinchCards;
      return;
    }
    const sm = pa.summary;
    const maxSales = Math.max(1, pa.plan.weeklySales || 0, ...pa.rows.map(r => r.sales));
    const bars = pa.rows.map(r =>
      '<div class="pa-row"><span class="pa-label">' + esc(r.week) + '</span>' +
      '<span class="pa-bars" aria-hidden="true">' +
      '<span class="pa-bar pa-actual" style="width:' + (r.sales / maxSales * 100).toFixed(1) + '%"></span>' +
      '<span class="pa-bar pa-plan" style="width:' + ((pa.plan.weeklySales || 0) / maxSales * 100).toFixed(1) + '%"></span></span>' +
      '<span class="pa-amount"><b>' + numHtml(r.sales) + ' ج.م</b><small>تحقق ' + (r.salesAttainmentPercent == null ? '—' : pctHtml(r.salesAttainmentPercent)) + ' · انحراف ' + signedHtml(r.salesDeviation) + ' ج.م</small></span></div>').join('');
    box.innerHTML =
      '<p class="note">خطة الأسبوع: ' + numHtml(pa.plan.weeklyOrders) + ' طلب و' + numHtml(pa.plan.weeklySales) + ' ج.م مبيعات. في ' + numHtml(pa.weeks) + ' أسابيع مسجلة حققت مبيعاتك ' +
      (sm.salesAttainmentPercent == null ? '—' : pctHtml(sm.salesAttainmentPercent)) + ' من الخطة وطلباتك ' +
      (sm.ordersAttainmentPercent == null ? '—' : pctHtml(sm.ordersAttainmentPercent)) + '، بانحراف كلي ' + signedHtml(sm.totalSalesDeviation) + ' ج.م ومتوسط فعلي ' + numHtml(sm.avgWeeklySales) + ' ج.م/أسبوع.</p>' +
      '<div class="pa-chart" role="img" aria-label="مبيعات فعلية أسبوعية مقابل خطة ' + esc(fmt(pa.plan.weeklySales)) + ' ج.م، نسبة التحقق الكلية ' + esc(String(sm.salesAttainmentPercent)) + ' بالمئة">' +
      '<p class="pa-legend"><span class="pa-key pa-actual"></span>فعلي <span class="pa-key pa-plan"></span>خطة الأسبوع</p>' + bars + '</div>' +
      pinchCards +
      (pa.alerts.length ? pa.alerts.map(a => '<p class="note intel-error">' + bidiRichText(a) + '</p>').join('') : '<p class="note ok">لا تنبيه انحراف أو ضيق نقد من سجلك وتوقعك الحاليين.</p>') +
      '<p class="note">' + bidiRichText(pa.note) + '</p>';
  }

  function renderTemplates(E, proj, plan) {
    const box = $('#intelTemplates'); if (!box || !E.sectorTemplates) return;
    lastTemplates = E.sectorTemplates(proj, plan);
    const t = lastTemplates;
    if (!t.valid) {
      box.innerHTML = '<div class="empty-state"><b>لا قوالب بعد</b><p>' + arRichText(t.note) + '</p></div>';
      return;
    }
    const money = n => '<span class="nowrap">' + numHtml(n) + ' ج.م</span>';
    const r = t.reorder, se = t.seasonal, b = t.bundle;
    const stockMax = Math.max(1, r.targetStock, r.currentStock, r.reorderPoint);
    const stockBar = (label, v, cls) => '<div class="tpl-bar-row"><span>' + label + '</span>' +
      '<span class="tpl-track" aria-hidden="true"><span class="tpl-bar ' + cls + '" style="width:' +
      Math.max(2, v / stockMax * 100).toFixed(1) + '%"></span></span><b>' + numHtml(v) + ' وحدة</b></div>';
    const monthMax = Math.max(1, ...se.months.map(m => m.demandUnits));
    const monthBars = se.months.map(m => '<span class="tpl-month' +
      (m.month === se.peak.month && !se.flat ? ' tpl-peak' : '') +
      (m.month === se.trough.month && !se.flat ? ' tpl-trough' : '') +
      '" title="الشهر ' + m.month + ': عامل ' + m.factor + '، طلب ' + esc(fmt(m.demandUnits)) + ' وحدة">' +
      '<b class="tpl-month-value">' + numHtml(m.demandUnits) + '</b>' +
      '<span class="tpl-month-factor">×' + arText(String(m.factor).replace('.', '٫')) + '</span>' +
      '<i style="height:' + Math.max(6, m.demandUnits / monthMax * 100).toFixed(1) + '%"></i><small>' + numHtml(m.month) + '</small></span>').join('');
    const upliftMax = Math.max(1, ...b.tiers.map(x => Math.abs(x.requiredUpliftPercent || 0)));
    const tierRows = b.tiers.map(x => '<div class="tpl-bar-row"><span>اشترِ ' + numHtml(x.qty) + ' بخصم ' + arPctHtml(x.discountPercent) + '</span>' +
      '<span class="tpl-track" aria-hidden="true"><span class="tpl-bar ' +
      (x.profitPerUnit != null && x.profitPerUnit > 0 && x.requiredUpliftPercent <= 50 ? 'tpl-ok' : 'tpl-risk') +
      '" style="width:' + Math.max(2, Math.abs(x.requiredUpliftPercent || 0) / upliftMax * 100).toFixed(1) + '%"></span></span>' +
      '<b>' + (x.requiredUpliftPercent == null ? '—' : signedPctHtml(x.requiredUpliftPercent)) + ' طلب</b></div>' +
      '<small class="tpl-tier-note">الوحدة ' + money(x.pricePerUnit) + '، ربحها ' +
      (x.profitPerUnit == null ? 'غير موجب' : money(x.profitPerUnit)) + ' — ' + arRichText(x.verdict) + '.</small>').join('');
    const card = (title, action, body, assumptions, limits) =>
      '<article class="tpl-card"><h4>' + title + '</h4><p class="tpl-action">' + arRichText(action) + '</p>' + body +
      '<small><b>الافتراضات:</b> ' + arRichText(assumptions) + '</small>' +
      '<small><b>الحدود:</b> ' + arRichText(limits) + '</small></article>';
    box.innerHTML = '<div class="tpl-grid">' +
      card('إعادة طلب مخزون', r.action,
        '<div class="tpl-chart" role="img" aria-label="مخزون حالي ' + esc(fmt(r.currentStock)) + ' وحدة، نقطة إعادة طلب ' +
        esc(fmt(r.reorderPoint)) + '، مستهدف ' + esc(fmt(r.targetStock)) + ' وحدة">' +
        stockBar('مخزونك الحالي', r.currentStock, 'tpl-stock') +
        stockBar('نقطة إعادة الطلب', r.reorderPoint, 'tpl-risk') +
        stockBar('المستهدف (' + toArDigits(r.coverDaysTarget) + ' يومًا)', r.targetStock, 'tpl-ok') + '</div>' +
        '<p class="note">طلب يومي ' + numHtml(r.dailyDemand) + ' وحدة، أمان ' + numHtml(r.safetyStock) +
        ' وحدة، تغطيتك ' + numHtml(r.daysCover) + ' يومًا، وقيمة الطلب المقترح ' + money(r.orderValue) +
        (r.eoq != null ? '، وكمية الطلب الاقتصادية ' + numHtml(r.eoq) + ' وحدة' : '') +
        (r.cashAfterOrder != null ? '، ونقدك بعدها من رأس مالك ' + money(r.cashAfterOrder) : '') +
        (r.overCapital ? ' — <b>تنبيه: قيمة الطلب فوق رأس مالك المعلن.</b>' : '') + '.</p>',
        r.assumptions, r.limits) +
      card('تسعير موسمي', se.action,
        '<div class="tpl-months" role="img" aria-label="طلب شهري موسمي: ذروة الشهر ' + se.peak.month +
        ' بعامل ' + se.peak.factor + ' وركود الشهر ' + se.trough.month + ' بعامل ' + se.trough.factor + '">' + monthBars + '</div>' +
        '<p class="note">' + (se.flat ? 'كل الشهور بعامل واحد كما أدخلت الموسمية.' :
          'ذروة: سعر ' + money(se.bestPeak.price) + ' بصافي ' + money(se.bestPeak.net) + ' (مكسب ' + signedHtml(se.peakGain) +
          ' ج.م عن سعر اليوم). ركود: سعر ' + money(se.bestTrough.price) + ' بصافي ' + money(se.bestTrough.net) +
          ' (مكسب ' + signedHtml(se.troughGain) + ' ج.م).') + '</p>',
        se.assumptions, se.limits) +
      card('خصم كمية', b.action,
        '<div class="tpl-chart" role="img" aria-label="زيادة الطلب المطلوبة لتعويض كل درجة خصم كمية">' + tierRows + '</div>' +
        '<p class="note">ربح وحدتك الحالي ' + money(b.profitUnit) + ' على ' + numHtml(b.baseUnits) +
        ' وحدة شهريًا، وسعر التعادل ' + money(b.breakEven) + '، وحد الخصم قبله ' +
        (b.maxDiscountPercent == null ? 'غير محسوب' : arPctHtml(b.maxDiscountPercent)) + '.</p>',
        b.assumptions, b.limits) +
      '</div><p class="note">' + arRichText(t.note) + '</p>';
  }


  function renderChain(E, proj, plan) {
    const box = $('#intelChain'); if (!box || !E.decisionChain) return;
    lastChain = E.decisionChain(proj, plan, { summary: lastSummary, weeklyEntries: weekly() });
    const c = lastChain;
    if (!c.valid) {
      box.innerHTML = '<div class="empty-state"><b>لا سلسلة بعد</b><p>' + bidiRichText(c.note) + '</p></div>';
      return;
    }
    const money = n => '<span class="nowrap">' + numHtml(n) + ' ج.م</span>';
    const val = x => x == null || x.value == null ? '' :
      ' — <b>' + (x.unit === '%' ? arPctHtml(x.value)
        : '<bdi class="bidi-iso">' + numHtml(x.value) + (x.unit ? ' ' + esc(x.unit) : '') + '</bdi>') + '</b>';
    const cards = c.steps.map(x =>
      '<li class="chain-step"><div class="chain-head"><span class="chain-order" aria-hidden="true">' + numHtml(x.order) + '</span>' +
      '<div><h4>' + bidiRichText(x.title) + '</h4><small>مصدرها: ' + bidiRichText(x.source) +
      (x.dependsOn.length ? ' · تعتمد على: ' + esc(x.dependsOn.map(dep =>
        ({ reorder: 'المخزون', cash: 'النقد', seasonal: 'التسعير الموسمي', bundle: 'خصم الكمية', stress: 'بوابة الضغط' })[dep] || dep).join('، '))
        : ' · خطوة البداية') +
      ' · بموافقتك فقط</small></div></div>' +
      '<dl class="chain-rows">' +
      '<div><dt>شرط البدء</dt><dd>' + bidiRichText(x.trigger.label) + val(x.trigger) + '</dd></div>' +
      '<div><dt>الإجراء</dt><dd>' + bidiRichText(x.action) + '</dd></div>' +
      '<div><dt>الأثر المتوقع</dt><dd>' + bidiRichText(x.expectedEffect.label) + val(x.expectedEffect) +
      (x.expectedEffect.detail ? '<small>' + bidiRichText(x.expectedEffect.detail) + '</small>' : '') + '</dd></div>' +
      '<div><dt>المراقبة ' + esc(x.monitor.cadence) + '</dt><dd>' + bidiRichText(x.monitor.indicator) +
      ' — العتبة: ' + bidiRichText(x.monitor.thresholdLabel) + ' <b>' +
      (x.monitor.unit === '%' ? arPctHtml(x.monitor.thresholdValue)
        : '<bdi class="bidi-iso">' + numHtml(x.monitor.thresholdValue) + ' ' + esc(x.monitor.unit) + '</bdi>') + '</b></dd></div>' +
      '<div><dt>عند تجاوز العتبة</dt><dd>' + bidiRichText(x.deviationAction) + '</dd></div>' +
      '</dl></li>').join('');
    box.innerHTML =
      '<p class="note">سلسلة واحدة تربط مخزونك بنقدك بسعرك بخصمك ببوابة الضغط بمراجعتك الأسبوعية: نقد لازم ' +
      money(c.totalCashNeeded) + '، منها طلب مخزون ' + money(c.orderValue) + ' واحتياطي ضيق ' + money(c.reserveRecommended) +
      '، وصافي الأساس ' + money(c.baseNet) + ' مقابل صعب ' + money(c.bearNet) + ' وجيد ' + money(c.bullNet) + '.</p>' +
      '<ol class="chain-list">' + cards + '</ol>' +
      '<p class="note"><b>الافتراضات:</b> ' + bidiRichText(c.assumptions) + '</p>' +
      '<p class="note"><b>الحدود:</b> ' + bidiRichText(c.limits) + '</p>';
  }


  function renderCompare(E, proj, plan) {
    const box = $('#intelCompare'); if (!box || !E.supplierChannelCompare) return;
    const custom = load(ALT_KEY, []);
    lastCompare = E.supplierChannelCompare(proj, plan,
      { alternatives: Array.isArray(custom) ? custom : [] });
    const c = lastCompare;
    if (!c.valid) {
      box.innerHTML = '<div class="empty-state"><b>لا مقارنة بعد</b><p>' + bidiRichText(c.note) + '</p></div>';
      return;
    }
    const money = n => '<bdi class="bidi-iso">' + numHtml(n) + ' ج.م</bdi>';
    const maxAbs = Math.max(1, ...c.ranked.map(a => Math.abs(a.expectedNet)));
    const rows = c.ranked.map(a =>
      '<tr' + (a.rank === 1 ? ' class="intel-winner"' : '') + '><td><b>' + (a.rank === 1 ? '★ ' : '') + numHtml(a.rank) + ') ' + nameHtml(a.name) + '</b>' +
      '<small>' + esc(a.kind) + ' · ' + bidiRichText(a.source) + '</small></td>' +
      '<td>' + money(a.expectedNet) + '<small><span class="nowrap">فرق عن الحالي ' + signedHtml(a.deltaVsCurrent) + ' ج.م</span></small>' +
      '<span class="cmp-track" aria-hidden="true"><span class="cmp-bar' + (a.expectedNet < 0 ? ' cmp-neg' : '') +
      '" style="width:' + Math.max(2, Math.abs(a.expectedNet) / maxAbs * 100).toFixed(1) + '%"></span></span></td>' +
      '<td>' + money(a.medianNet) + '<small><span class="nowrap">أسوأ ٥٪ بمبلغ ' + money(a.worst5Net) + '</span></small></td>' +
      '<td><span class="nowrap">' + arPctHtml(a.lossProbability) + '</span><small><span class="nowrap">نقد سالب ' + arPctHtml(a.cashNegativeProbability) + '</span></small></td>' +
      '<td>' + money(a.productCost) + '<small><span class="nowrap">رسوم ' + arPctHtml(a.feePercent) + '</span> · ' +
      '<span class="nowrap">مهلة <bdi class="bidi-iso">' + numHtml(a.leadTimeDays) + ' يوم</bdi></span></small></td></tr>').join('');
    box.innerHTML =
      '<p class="note">' + bidiRichText(c.note) + ' الأعلى درجة: <b>' + nameHtml(c.bestByScore.name) + '</b> بصافي متوقع ' +
      money(c.bestByScore.expectedNet) + '، والأأمن نقدًا: <b>' + nameHtml(c.safest.name) + '</b> باحتمال نقد سالب ' +
      arPctHtml(c.safest.cashNegativeProbability) + '. كل بديل محاكى ' + numHtml(c.trials) + ' احتمالًا بنفس البذرة.</p>' +
      '<div class="intel-table-wrap" role="region" aria-label="مقارنة موردين وقنوات باحتمالات" tabindex="0">' +
      '<table class="intel-table cmp-table"><caption>بدائل موردين/قنوات مرتبة بالدرجة المعلنة: صافي متوقع ووسيط واحتمالات (ج.م شهريًا)</caption>' +
      '<thead><tr><th>البديل</th><th>صافي متوقع</th><th>وسيط المحاكاة</th><th>احتمال خسارة</th><th>تكلفة ورسوم ومهلة</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>' +
      '<form id="intelAltForm" class="cmp-form" novalidate><h4>أضف بديلك الحقيقي (اختياري، يبقى على جهازك)</h4>' +
      '<label class="cmp-name">الاسم<input name="altName" placeholder="مثال: مورد الجملة" autocomplete="off"></label>' +
      '<label>النوع<select name="altKind"><option>مورد</option><option>قناة</option></select></label>' +
      '<label>تكلفة المنتج (ج.م)<input name="altCost" type="number" inputmode="decimal" step="any" min="0"></label>' +
      '<label>رسوم ٪<input name="altFee" type="number" inputmode="decimal" step="any" min="0"></label>' +
      '<label>مهلة (يوم)<input name="altLead" type="number" inputmode="decimal" step="any" min="0"></label>' +
      '<label>تغير الطلب ٪<input name="altDemand" type="number" inputmode="decimal" step="any" placeholder="٠"></label>' +
      '<div class="actions"><button class="btn btn-primary btn-small" type="submit">قارن بديلي</button>' +
      (c.custom ? '<button class="btn btn-ghost btn-small" id="intelAltClear" type="button">ارجع للبدائل الافتراضية</button>' : '') +
      '</div><p class="note" id="intelAltStatus" role="status"></p></form>' +
      '<p class="note"><b>معيار الترتيب:</b> ' + bidiRichText(c.criteria) + '</p>' +
      '<p class="note"><b>الافتراضات:</b> ' + bidiRichText(c.assumptions) + '</p>' +
      '<p class="note"><b>الحدود:</b> ' + bidiRichText(c.limits) + '</p>';
    const form = $('#intelAltForm');
    if (form) form.addEventListener('submit', ev => {
      ev.preventDefault();
      const fd = new FormData(form);
      const val = k => { const v = fd.get(k); return v === '' || v == null ? null : Number(v); };
      const alt = { name: String(fd.get('altName') || '').trim() || 'بديلي',
        kind: String(fd.get('altKind') || 'مورد') };
      if (val('altCost') != null) alt.productCost = val('altCost');
      if (val('altFee') != null) alt.feePercent = val('altFee');
      if (val('altLead') != null) alt.leadTimeDays = val('altLead');
      if (val('altDemand') != null) alt.demandFactor = 1 + val('altDemand') / 100;
      save(ALT_KEY, [alt]);
      renderCompare(E, proj, plan);
      const st = $('#intelAltStatus');
      if (st) st.textContent = 'اتقارن بديلك «' + alt.name + '» بوضعك الحالي — محفوظ على جهازك فقط.';
    });
    const clear = $('#intelAltClear');
    if (clear) clear.addEventListener('click', () => { save(ALT_KEY, []); renderCompare(E, proj, plan); });
  }

  function renderStaffing(E, proj, plan) {
    const box = $('#intelStaffing'); if (!box || !E.staffingCapacity) return;
    const custom = load(HIRE_KEY, []);
    lastStaffing = E.staffingCapacity(proj, plan,
      { alternatives: Array.isArray(custom) ? custom : [] });
    const c = lastStaffing;
    if (!c.valid) {
      box.innerHTML = '<div class="empty-state"><b>لا مقارنة توظيف بعد</b><p>' + bidiRichText(c.note) + '</p></div>';
      return;
    }
    const money = n => '<bdi class="bidi-iso">' + numHtml(n) + ' ج.م</bdi>';
    const cc = c.currentCapacity;
    const maxAbs = Math.max(1, ...c.ranked.map(a => Math.abs(a.expectedNet)));
    const rows = c.ranked.map(a =>
      '<tr' + (a.rank === 1 ? ' class="intel-winner"' : '') + '><td><b>' + (a.rank === 1 ? '★ ' : '') + numHtml(a.rank) + ') ' + nameHtml(a.name) + '</b>' +
      '<small>' + bidiRichText(a.verdict) + '</small>' +
      '<small>' + bidiRichText(a.source) + '</small></td>' +
      '<td>' + money(a.expectedNet) + '<small><span class="nowrap">فرق عن الحالي ' + signedHtml(a.deltaVsCurrent) + ' ج.م</span></small>' +
      '<span class="cmp-track" aria-hidden="true"><span class="cmp-bar' + (a.expectedNet < 0 ? ' cmp-neg' : '') +
      '" style="width:' + Math.max(2, Math.abs(a.expectedNet) / maxAbs * 100).toFixed(1) + '%"></span></span></td>' +
      '<td>' + money(a.medianNet) + '<small><span class="nowrap">أسوأ ٥٪ بمبلغ ' + money(a.worst5Net) + '</span></small></td>' +
      '<td>' + arPctHtml(a.lossProbability) + '<small><span class="nowrap">نقد سالب ' + arPctHtml(a.cashNegativeProbability) + '</span></small></td>' +
      '<td><span class="nowrap">راتب ' + money(a.salaryMonthly) + '</span>' +
      '<small><span class="nowrap">طاقة +' + numHtml(a.extraCapacityMonthly) + ' وحدة/شهر</span> · ' +
      '<span class="nowrap">تدريب ' + money(a.trainingCost) + '</span></small>' +
      '<small><span class="wrap-ok">تعادل الراتب ' +
      (a.breakEvenOrdersMonthly == null ? 'غير محسوب'
        : '<span class="nowrap">' + numHtml(a.breakEvenOrdersMonthly) + ' طلب/شهر</span>') + '</span> · ' +
      '<span class="wrap-ok">استرداد ' +
      (a.paybackMonths == null ? '<span class="nowrap">لا يسترد</span> <span class="nowrap">بالطلب الحالي</span>'
        : '<span class="nowrap">' + numHtml(a.paybackMonths) + ' شهر</span>') + '</span></small></td></tr>').join('');
    box.innerHTML =
      '<p class="note">' + bidiRichText(c.note) + ' طاقتك الحالية <b>' + numHtml(cc.monthly) + ' وحدة/شهر</b> (' +
      numHtml(cc.daily) + ' طلب/يوم) مقابل طلب متوقع ' + numHtml(cc.expectedDemand) + ' وحدة/شهر — استخدام ' +
      arPctHtml(cc.utilizationPercent) + ' وغير مخدوم ' + numHtml(cc.unservedUnits) + ' وحدة. الأعلى درجة: <b>' +
      nameHtml(c.bestByScore.name) + '</b> بصافي متوقع ' + money(c.bestByScore.expectedNet) +
      '، والأأمن نقدًا: <b>' + nameHtml(c.safest.name) + '</b> باحتمال نقد سالب ' +
      arPctHtml(c.safest.cashNegativeProbability) + '. كل بديل محاكى ' + numHtml(c.trials) + ' احتمالًا بنفس البذرة.</p>' +
      '<div class="intel-table-wrap" role="region" aria-label="توظيف وطاقة باحتمالات" tabindex="0">' +
      '<table class="intel-table cmp-table"><caption>بدائل توظيف/طاقة مرتبة بالدرجة المعلنة: صافي متوقع ووسيط واحتمالات ونقطة تعادل راتب (ج.م شهريًا)</caption>' +
      '<thead><tr><th>البديل</th><th>صافي متوقع</th><th>وسيط المحاكاة</th><th>احتمال خسارة</th><th>راتب وطاقة وتدريب</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>' +
      '<form id="intelHireForm" class="cmp-form" novalidate><h4>أضف بديل توظيفك الحقيقي (اختياري، يبقى على جهازك)</h4>' +
      '<label class="cmp-name">الاسم<input name="hireName" placeholder="مثال: مساعد تجهيز" autocomplete="off"></label>' +
      '<label>راتب شهري (ج.م)<input name="hireSalary" type="number" inputmode="decimal" step="any" min="0"></label>' +
      '<label>طاقة إضافية (وحدة/شهر)<input name="hireExtra" type="number" inputmode="decimal" step="any" min="0"></label>' +
      '<label>تكلفة تدريب مرة واحدة (ج.م)<input name="hireTraining" type="number" inputmode="decimal" step="any" min="0"></label>' +
      '<div class="actions"><button class="btn btn-primary btn-small" type="submit">قارن بديلي</button>' +
      (c.custom ? '<button class="btn btn-ghost btn-small" id="intelHireClear" type="button">ارجع للبدائل الافتراضية</button>' : '') +
      '</div><p class="note" id="intelHireStatus" role="status"></p></form>' +
      '<p class="note"><b>معيار الترتيب:</b> ' + bidiRichText(c.criteria) + '</p>' +
      '<p class="note"><b>الافتراضات:</b> ' + bidiRichText(c.assumptions) + '</p>' +
      '<p class="note"><b>الحدود:</b> ' + bidiRichText(c.limits) + '</p>';
    const form = $('#intelHireForm');
    if (form) form.addEventListener('submit', ev => {
      ev.preventDefault();
      const fd = new FormData(form);
      const val = k => { const v = fd.get(k); return v === '' || v == null ? 0 : Number(v); };
      const alt = { name: String(fd.get('hireName') || '').trim() || 'بديل توظيفي',
        salaryMonthly: val('hireSalary'), extraCapacityMonthly: val('hireExtra'),
        trainingCost: val('hireTraining') };
      save(HIRE_KEY, [alt]);
      renderStaffing(E, proj, plan);
      const st = $('#intelHireStatus');
      if (st) st.textContent = 'اتقارن بديلك «' + alt.name + '» بطاقتك الحالية — محفوظ على جهازك فقط.';
    });
    const clear = $('#intelHireClear');
    if (clear) clear.addEventListener('click', () => { save(HIRE_KEY, []); renderStaffing(E, proj, plan); });
  }


  function renderExpansion(E, proj, plan) {
    const box = $('#intelExpansion'); if (!box || !E.expansionCompare) return;
    const custom = load(EXPANSION_KEY, []);
    lastExpansion = E.expansionCompare(proj, plan,
      { alternatives: Array.isArray(custom) ? custom : [] });
    const c = lastExpansion;
    if (!c.valid) {
      box.innerHTML = '<div class="empty-state"><b>لا مقارنة توسع بعد</b><p>' + bidiRichText(c.note) + '</p></div>';
      return;
    }
    const money = n => '<bdi class="bidi-iso">' + numHtml(n) + ' ج.م</bdi>';
    const cb = c.currentBase;
    const maxAbs = Math.max(1, ...c.ranked.map(a => Math.abs(a.expectedNet)));
    const rows = c.ranked.map(a =>
      '<tr' + (a.rank === 1 ? ' class="intel-winner"' : '') + '><td><b>' + (a.rank === 1 ? '★ ' : '') + numHtml(a.rank) + ') ' + nameHtml(a.name) + '</b>' +
      '<small>' + bidiRichText(a.verdict) + '</small>' +
      '<small>' + bidiRichText(a.source) + '</small></td>' +
      '<td>' + money(a.expectedNet) + '<small><span class="nowrap">صافي إضافي ' + signedHtml(a.incrementalNet) + ' ج.م</span></small>' +
      '<span class="cmp-track" aria-hidden="true"><span class="cmp-bar' + (a.expectedNet < 0 ? ' cmp-neg' : '') +
      '" style="width:' + Math.max(2, Math.abs(a.expectedNet) / maxAbs * 100).toFixed(1) + '%"></span></span></td>' +
      '<td>' + money(a.medianNet) + '<small><span class="nowrap">أسوأ ٥٪ بمبلغ ' + money(a.worst5Net) + '</span></small></td>' +
      '<td><span class="nowrap">' + arPctHtml(a.lossProbability) + '</span><small><span class="nowrap">نقد سالب ' + arPctHtml(a.cashNegativeProbability) + '</span></small></td>' +
      '<td><span class="wrap-ok">فتح ' + money(a.openingCost) + '</span>' +
      '<small><span class="wrap-ok">ثابت إضافي ' + money(a.extraFixedMonthly) + '</span> · ' +
      '<span class="wrap-ok">تسويق إضافي ' + money(a.extraMarketingMonthly) + '</span></small>' +
      '<small><span class="wrap-ok">طلب جديد ' + numHtml(a.newDemandUnits) + ' وحدة/شهر</span> · ' +
      '<span class="wrap-ok">أكل ' + arPctHtml(a.cannibalizationPercent) + '</span> · ' +
      '<span class="wrap-ok">صافي جديد ' + numHtml(a.netNewUnits) + ' وحدة</span></small>' +
      '<small><span class="wrap-ok">تعادل الطلبات ' +
      (a.breakEvenNewDemandUnits == null ? 'غير محسوب'
        : '<span class="nowrap">' + numHtml(a.breakEvenNewDemandUnits) + ' وحدة جديدة/شهر</span>') + '</span> · ' +
      '<span class="wrap-ok">استرداد الفتح ' +
      (a.paybackMonths == null ? '<span class="nowrap">لا يسترد</span> <span class="nowrap">بالطلب المتوقع</span>'
        : '<span class="nowrap">' + numHtml(a.paybackMonths) + ' شهر</span>') + '</span></small></td></tr>').join('');
    box.innerHTML =
      '<p class="note">' + bidiRichText(c.note) + ' قاعدتك الحالية: طلب متوقع <b>' + numHtml(cb.expectedDemand) +
      ' وحدة/شهر</b> وربح وحدة ' + money(cb.profitUnit) + ' ورأس مال معلن ' + money(cb.capital) +
      '. الأعلى درجة: <b>' + nameHtml(c.bestByScore.name) + '</b> بصافي متوقع ' + money(c.bestByScore.expectedNet) +
      '، والأأمن نقدًا: <b>' + nameHtml(c.safest.name) + '</b> باحتمال نقد سالب ' +
      arPctHtml(c.safest.cashNegativeProbability) + '. كل بديل محاكى ' + numHtml(c.trials) + ' احتمالًا بنفس البذرة.</p>' +
      '<div class="intel-table-wrap" role="region" aria-label="فرع ثان أو منتج جديد باحتمالات" tabindex="0">' +
      '<table class="intel-table cmp-table exp-table"><caption>بدائل فرع ثانٍ/منتج جديد مرتبة بالدرجة المعلنة: صافي إضافي بعد الأكل ووسيط واحتمالات وتعادل طلبات (ج.م شهريًا)</caption>' +
      '<thead><tr><th>البديل</th><th>صافي متوقع</th><th>وسيط المحاكاة</th><th>احتمال خسارة</th><th>فتح وثابت وطلب</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>' +
      '<form id="intelExpansionForm" class="cmp-form" novalidate><h4>أضف بديل توسعك الحقيقي (اختياري، يبقى على جهازك)</h4>' +
      '<label class="cmp-name">الاسم<input name="expName" placeholder="مثال: فرع مدينة نصر" autocomplete="off"></label>' +
      '<label>النوع<select name="expKind"><option>فرع ثانٍ</option><option>منتج جديد</option></select></label>' +
      '<label>تكلفة فتح مرة واحدة (ج.م)<input name="expOpening" type="number" inputmode="decimal" step="any" min="0"></label>' +
      '<label>ثابت إضافي شهري (ج.م)<input name="expFixed" type="number" inputmode="decimal" step="any" min="0"></label>' +
      '<label>تسويق إضافي شهري (ج.م)<input name="expMarketing" type="number" inputmode="decimal" step="any" min="0"></label>' +
      '<label>طلب جديد متوقع (وحدة/شهر)<input name="expDemand" type="number" inputmode="decimal" step="any" min="0"></label>' +
      '<label>أكل من الحالي ٪<input name="expCannibal" type="number" inputmode="decimal" step="any" min="0" max="100" placeholder="٠"></label>' +
      '<div class="actions"><button class="btn btn-primary btn-small" type="submit">قارن بديلي</button>' +
      (c.custom ? '<button class="btn btn-ghost btn-small" id="intelExpansionClear" type="button">ارجع للبدائل الافتراضية</button>' : '') +
      '</div><p class="note" id="intelExpansionStatus" role="status"></p></form>' +
      '<p class="note"><b>معيار الترتيب:</b> ' + bidiRichText(c.criteria) + '</p>' +
      '<p class="note"><b>الافتراضات:</b> ' + bidiRichText(c.assumptions) + '</p>' +
      '<p class="note"><b>الحدود:</b> ' + bidiRichText(c.limits) + '</p>';
    const form = $('#intelExpansionForm');
    if (form) form.addEventListener('submit', ev => {
      ev.preventDefault();
      const fd = new FormData(form);
      const val = k => { const v = fd.get(k); return v === '' || v == null ? 0 : Number(v); };
      const alt = { name: String(fd.get('expName') || '').trim() || 'بديل توسعي',
        kind: String(fd.get('expKind') || 'فرع ثانٍ'),
        openingCost: val('expOpening'), extraFixedMonthly: val('expFixed'),
        extraMarketingMonthly: val('expMarketing'), newDemandUnits: val('expDemand'),
        cannibalizationPercent: val('expCannibal') };
      save(EXPANSION_KEY, [alt]);
      renderExpansion(E, proj, plan);
      const st = $('#intelExpansionStatus');
      if (st) st.textContent = 'اتقارن بديلك «' + alt.name + '» بوضعك الحالي — محفوظ على جهازك فقط.';
    });
    const clear = $('#intelExpansionClear');
    if (clear) clear.addEventListener('click', () => { save(EXPANSION_KEY, []); renderExpansion(E, proj, plan); });
  }


  function renderProactiveAlerts(E, proj, plan) {
    const box = $('#intelProactiveAlerts'); if (!box || !E.proactiveAlerts) return;
    lastProactive = E.proactiveAlerts(proj, plan, { summary: lastSummary,
      weeklyEntries: weekly(), expansion: lastExpansion,
      today: new Date().toISOString().slice(0, 10) });
    const c = lastProactive;
    if (!c.valid) {
      box.innerHTML = '<div class="empty-state"><b>لا رصد بعد</b><p>' + bidiRichText(c.note) + '</p></div>';
      return;
    }
    const sevCls = a => a.severityRank === 3 ? 'pro-high' : a.severityRank === 2 ? 'pro-medium' : 'pro-low';
    const counts = [['عالٍ', c.counts.high, 'pro-high'], ['متوسط', c.counts.medium, 'pro-medium'],
      ['منخفض', c.counts.low, 'pro-low']];
    const maxCount = Math.max(1, c.counts.high, c.counts.medium, c.counts.low);
    const countBars = '<div class="pro-counts" role="img" aria-label="تنبيهات استباقية: ' +
      c.counts.high + ' عالٍ و' + c.counts.medium + ' متوسط و' + c.counts.low + ' منخفض">' +
      counts.map(([label, n, cls]) => '<span class="pro-count"><span class="pro-count-label nowrap">' + label +
        ' <b>' + numHtml(n) + '</b></span>' +
        '<span class="pro-track" aria-hidden="true"><span class="pro-bar ' + cls +
        '" style="width:' + Math.max(n ? 12 : 2, n / maxCount * 100).toFixed(1) + '%"></span></span></span>').join('') + '</div>';
    const cards = c.alerts.map(a =>
      '<article class="pro-alert ' + sevCls(a) + '">' +
      '<div class="pro-head"><span class="badge pro-badge ' + sevCls(a) + '">' + esc(a.severity) + '</span>' +
      '<h4>' + numHtml(a.rank) + ') ' + bidiRichText(a.title) + '</h4>' +
      '<small>' + esc(a.category) + ' · مصدره: ' + bidiRichText(a.source) + '</small></div>' +
      '<p>' + bidiRichText(a.reason) + '</p>' +
      '<p class="pro-meta"><span class="nowrap">المرصود: <b>' + numHtml(a.observed.value) + ' ' + esc(String(a.observed.unit).replace(/%/g, '٪')) + '</b></span> · ' +
      '<span class="nowrap">' + esc(a.threshold.label) + ': <b>' + numHtml(a.threshold.value) + ' ' + esc(String(a.threshold.unit).replace(/%/g, '٪')) + '</b></span></p>' +
      '<p><b>الإجراء المقترح بموافقتك:</b> ' + bidiRichText(a.action) + '</p>' +
      '<small>موعد المراجعة: ' + (a.reviewDate ? '<bdi class="bidi-iso" dir="ltr">' + esc(a.reviewDate) + '</bdi>'
        : '<span class="nowrap">خلال ' + numHtml(a.reviewInDays) + ' يوم</span>') +
      ' · <span class="nowrap">لا إرسال خارجي تلقائي</span> <span class="nowrap">ولا تنفيذ تلقائي</span></small></article>').join('');
    box.innerHTML =
      '<p class="note">' + bidiRichText(c.note) + ' العتبات معلنة: نقد سالب خطر فوق ' +
      arPctHtml(c.thresholds.cashNegativeHighPercent) + '، خسارة خطر فوق ' +
      arPctHtml(c.thresholds.lossHighPercent) + '، تحقق خطة تحت ' +
      arPctHtml(c.thresholds.attainmentWarnPercent) + '، إعادة طلب خلال ' +
      numHtml(c.thresholds.reorderSoonDays) + ' يوم.</p>' + countBars +
      (c.alerts.length ? '<div class="pro-list">' + cards + '</div>'
        : '<div class="empty-state"><b>لا تنبيهات فوق العتبات المعلنة</b><p>على مدخلاتك الحالية لا عتبة مرصودة متجاوزة — استمر في التسجيل الأسبوعي وأعد التحليل عند تغير رقم.</p></div>') +
      '<p class="note"><b>الافتراضات:</b> ' + bidiRichText(c.assumptions) + '</p>' +
      '<p class="note"><b>الحدود:</b> ' + bidiRichText(c.limits) + '</p>';
  }

  function renderTimedOffers(E, proj, plan) {
    const box = $('#intelTimedOffers'); if (!box || !E.timedOfferCompare) return;
    const custom = load(OFFERS_KEY, []);
    lastOffers = E.timedOfferCompare(proj, plan,
      { alternatives: Array.isArray(custom) ? custom : [] });
    const c = lastOffers;
    if (!c.valid) {
      box.innerHTML = '<div class="empty-state"><b>لا مقارنة عروض بعد</b><p>' + bidiRichText(c.note) + '</p></div>';
      return;
    }
    const money = n => '<bdi class="bidi-iso">' + numHtml(n) + ' ج.م</bdi>';
    const ob = c.currentBase;
    const maxAbs = Math.max(1, ...c.ranked.map(a => Math.abs(a.horizonNet)));
    const rows = c.ranked.map(a =>
      '<tr' + (a.rank === 1 ? ' class="intel-winner"' : '') + '><td><b>' + (a.rank === 1 ? '★ ' : '') + numHtml(a.rank) + ') ' + nameHtml(a.name) + '</b>' +
      '<small>' + bidiRichText(a.verdict) + '</small>' +
      '<small>' + bidiRichText(a.source) + '</small></td>' +
      '<td>' + money(a.offerMonthlyNet) + '<small><span class="nowrap">ما بعد العرض ' + money(a.postMonthlyNet) + '/شهر</span></small>' +
      '<span class="cmp-track" aria-hidden="true"><span class="cmp-bar' + (a.horizonNet < 0 ? ' cmp-neg' : '') +
      '" style="width:' + Math.max(2, Math.abs(a.horizonNet) / maxAbs * 100).toFixed(1) + '%"></span></span></td>' +
      '<td>' + money(a.horizonNet) + '<small><span class="nowrap">فرق عن الحالي ' + signedHtml(a.deltaVsCurrent) + ' ج.م</span></small>' +
      '<small><span class="wrap-ok">مكافئ شهري ' + money(a.monthlyEquivalentNet) + '</span> · ' +
      '<span class="wrap-ok">وسيط شهر العرض ' + money(a.medianNet) + '</span></small></td>' +
      '<td><span class="nowrap">' + arPctHtml(a.lossProbability) + '</span><small><span class="nowrap">نقد سالب ' + arPctHtml(a.cashNegativeProbability) + '</span></small></td>' +
      '<td><span class="wrap-ok">سعر العرض ' + money(a.offerPrice) + '</span> ' +
      '<span class="nowrap">(' + signedPctHtml(a.priceChangePercent) + ')</span>' +
      '<small><span class="nowrap">المدة ' + numHtml(a.durationDays) + ' يوم</span> · ' +
      '<span class="nowrap">طلب عرض ' + numHtml(a.offerDemandUnits) + ' وحدة/شهر</span> ' +
      '<span class="nowrap">(' + signedPctHtml(a.demandChangePercent) + ')</span></small>' +
      '<small><span class="wrap-ok">تعادل طلبات العرض ' +
      (a.breakEvenOfferUnits == null ? 'غير محسوب'
        : '<span class="nowrap">' + numHtml(a.breakEvenOfferUnits) + ' وحدة/شهر</span>') + '</span>' +
      (a.breakEvenOverCapacity ? ' <span class="nowrap">فوق طاقتك</span>' : '') + ' · ' +
      '<span class="wrap-ok">طلب ما بعد العرض ' + signedPctHtml(a.postDemandChangePercent) + '</span></small></td></tr>').join('');
    box.innerHTML =
      '<p class="note">' + bidiRichText(c.note) + ' قاعدتك الحالية: سعر <b>' + money(ob.sellPrice) +
      '</b> وطلب متوقع ' + numHtml(ob.expectedDemand) + ' وحدة/شهر وربح وحدة ' + money(ob.profitUnit) +
      ' ومرونة سعر معلنة <bdi class="bidi-iso">' + esc(toArDigits(String(ob.elasticity))) + '</bdi>، والأفق ' +
      numHtml(c.horizonDays) + ' يومًا. الأعلى درجة: <b>' + nameHtml(c.bestByScore.name) + '</b> بصافي أفق ' +
      money(c.bestByScore.horizonNet) + '، والأأمن نقدًا: <b>' + nameHtml(c.safest.name) +
      '</b> باحتمال نقد سالب ' + arPctHtml(c.safest.cashNegativeProbability) +
      '. كل بديل محاكى ' + numHtml(c.trials) + ' احتمالًا في شهر عرضه بنفس البذرة.</p>' +
      '<div class="intel-table-wrap" role="region" aria-label="مقارنة أسعار وعروض زمنية باحتمالات" tabindex="0">' +
      '<table class="intel-table cmp-table offer-table"><caption>بدائل سعر/عرض زمني مرتبة بالدرجة المعلنة على أفق ' +
      toArDigits(c.horizonDays) + ' يومًا: صافي أثناء العرض وبعده واحتمالات وتعادل طلبات (ج.م)</caption>' +
      '<thead><tr><th>البديل</th><th>صافي شهر العرض</th><th>صافي الأفق</th><th>احتمال خسارة</th><th>سعر ومدة وتعادل</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>' +
      '<form id="intelOfferForm" class="cmp-form" novalidate><h4>أضف عرضك الحقيقي (اختياري، يبقى على جهازك)</h4>' +
      '<label class="cmp-name">الاسم<input name="offerName" placeholder="مثال: خصم نهاية الشهر" autocomplete="off"></label>' +
      '<label>النوع<select name="offerKind"><option>خصم مؤقت</option><option>تجربة سعر</option><option>عرض زمني</option></select></label>' +
      '<label><span class="cmp-label">تغير السعر ٪</span><small>سالب لخصم</small><input name="offerPriceChange" type="number" inputmode="decimal" step="any" placeholder="-١٠"></label>' +
      '<label>المدة (يوم)<input name="offerDays" type="number" inputmode="decimal" step="any" min="1" placeholder="١٤"></label>' +
      '<label><span class="cmp-label">تسويق إضافي (ج.م)</span><small>مرة واحدة</small><input name="offerMarketing" type="number" inputmode="decimal" step="any" min="0"></label>' +
      '<label><span class="cmp-label">دفعة طلب إضافية ٪</span><input name="offerBoost" type="number" inputmode="decimal" step="any" placeholder="٠"></label>' +
      '<label><span class="cmp-label">طلب ما بعد العرض ٪</span><small>تغيره بعد انتهاء العرض</small><input name="offerPost" type="number" inputmode="decimal" step="any" placeholder="٠"></label>' +
      '<div class="actions"><button class="btn btn-primary btn-small" type="submit">قارن عرضي</button>' +
      (c.custom ? '<button class="btn btn-ghost btn-small" id="intelOfferClear" type="button">ارجع للبدائل الافتراضية</button>' : '') +
      '</div><p class="note" id="intelOfferStatus" role="status"></p></form>' +
      '<p class="note"><b>معيار الترتيب:</b> ' + bidiRichText(c.criteria) + '</p>' +
      '<p class="note"><b>الافتراضات:</b> ' + bidiRichText(c.assumptions) + '</p>' +
      '<p class="note"><b>الحدود:</b> ' + bidiRichText(c.limits) + '</p>';
    const form = $('#intelOfferForm');
    if (form) form.addEventListener('submit', ev => {
      ev.preventDefault();
      const fd = new FormData(form);
      const val = (k, fb) => { const v = fd.get(k); return v === '' || v == null ? fb : Number(v); };
      const alt = { name: String(fd.get('offerName') || '').trim() || 'عرضي',
        kind: String(fd.get('offerKind') || 'عرض زمني'),
        priceChangePercent: val('offerPriceChange', 0), durationDays: val('offerDays', 14),
        extraMarketingCost: val('offerMarketing', 0), demandBoostPercent: val('offerBoost', 0),
        postDemandChangePercent: val('offerPost', 0) };
      save(OFFERS_KEY, [alt]);
      renderTimedOffers(E, proj, plan);
      const st = $('#intelOfferStatus');
      if (st) st.textContent = 'اتقارن عرضك «' + alt.name + '» بسعرك الحالي — محفوظ على جهازك فقط.';
    });
    const clear = $('#intelOfferClear');
    if (clear) clear.addEventListener('click', () => { save(OFFERS_KEY, []); renderTimedOffers(E, proj, plan); });
  }

  function renderTimedChannels(E, proj, plan) {
    const box = $('#intelTimedChannels'); if (!box || !E.timedChannelCompare) return;
    const custom = load(CHANNELS_KEY, []);
    lastChannels = E.timedChannelCompare(proj, plan,
      { alternatives: Array.isArray(custom) ? custom : [] });
    const c = lastChannels;
    if (!c.valid) {
      box.innerHTML = '<div class="empty-state"><b>لا مقارنة قنوات بعد</b><p>' + bidiRichText(c.note) + '</p></div>';
      return;
    }
    const money = n => '<bdi class="bidi-iso">' + numHtml(n) + ' ج.م</bdi>';
    const cb = c.currentBase;
    const maxAbs = Math.max(1, ...c.ranked.map(a => Math.abs(a.horizonNet)));
    const rows = c.ranked.map(a =>
      '<tr' + (a.rank === 1 ? ' class="intel-winner"' : '') + '><td><b>' + (a.rank === 1 ? '★ ' : '') + numHtml(a.rank) + ') ' + nameHtml(a.name) + '</b>' +
      '<small>' + bidiRichText(a.verdict) + '</small>' +
      '<small>' + bidiRichText(a.source) + '</small></td>' +
      '<td>' + money(a.channelMonthlyNet) + '<small><span class="nowrap">ما بعدها ' + money(a.postMonthlyNet) + '/شهر</span></small>' +
      '<span class="cmp-track" aria-hidden="true"><span class="cmp-bar' + (a.horizonNet < 0 ? ' cmp-neg' : '') +
      '" style="width:' + Math.max(2, Math.abs(a.horizonNet) / maxAbs * 100).toFixed(1) + '%"></span></span></td>' +
      '<td>' + money(a.horizonNet) + '<small><span class="nowrap">فرق عن الحالي ' + signedHtml(a.deltaVsCurrent) + ' ج.م</span></small>' +
      '<small><span class="nowrap">مكافئ شهري ' + money(a.monthlyEquivalentNet) + '</span> · ' +
      '<span class="nowrap">وسيط شهر القناة ' + money(a.medianNet) + '</span></small></td>' +
      '<td><span class="nowrap">' + arPctHtml(a.lossProbability) + '</span><small><span class="nowrap">نقد سالب ' + arPctHtml(a.cashNegativeProbability) + '</span></small></td>' +
      '<td><span class="nowrap">عمولة ' + arPctHtml(a.commissionPercent) + '</span> ' +
      '<span class="nowrap">لمدة ' + numHtml(a.durationDays) + ' يوم</span> ' +
      '<span class="nowrap">ثم ' + arPctHtml(a.postCommissionPercent) + '</span>' +
      '<small><span class="nowrap">طلب قناة ' + numHtml(a.channelDemandUnits) + ' وحدة/شهر</span> ' +
      '<span class="nowrap">(' + signedPctHtml(a.demandChangePercent) + ')</span> · ' +
      '<span class="nowrap">رسوم ثابتة ' + money(a.feeFixedPerSale) + '/بيعة</span></small>' +
      '<small><span class="nowrap">إعداد ' + money(a.setupCost) + '</span> · ' +
      '<span class="nowrap">شهري إضافي ' + money(a.extraMonthlyCost) + '</span> · ' +
      '<span class="nowrap">تعادل طلبات القناة ' +
      (a.breakEvenChannelUnits == null ? 'غير محسوب'
        : numHtml(a.breakEvenChannelUnits) + ' وحدة/شهر') + '</span>' +
      (a.breakEvenOverCapacity ? ' <span class="nowrap">فوق طاقتك</span>' : '') + '</small></td></tr>').join('');
    box.innerHTML =
      '<p class="note">' + bidiRichText(c.note) + ' قاعدتك الحالية: سعر <b>' + money(cb.sellPrice) +
      '</b> وطلب متوقع ' + numHtml(cb.expectedDemand) + ' وحدة/شهر وربح وحدة ' + money(cb.profitUnit) +
      ' ورسوم حالية ' + arPctHtml(cb.feePercent) + '، والأفق ' +
      numHtml(c.horizonDays) + ' يومًا. الأعلى درجة: <b>' + nameHtml(c.bestByScore.name) + '</b> بصافي أفق ' +
      money(c.bestByScore.horizonNet) + '، والأأمن نقدًا: <b>' + nameHtml(c.safest.name) +
      '</b> باحتمال نقد سالب ' + arPctHtml(c.safest.cashNegativeProbability) +
      '. كل قناة محاكاة ' + numHtml(c.trials) + ' احتمالًا في شهر عمولتها الأولى بنفس البذرة.</p>' +
      '<div class="intel-table-wrap" role="region" aria-label="مقارنة قنوات بيع بعمولات زمنية باحتمالات" tabindex="0">' +
      '<table class="intel-table cmp-table channel-table"><caption>قنوات بيع مرتبة بالدرجة المعلنة على أفق ' +
      toArDigits(c.horizonDays) + ' يومًا: صافي أثناء العمولة وبعدها واحتمالات وتعادل طلبات (ج.م)</caption>' +
      '<thead><tr><th>القناة</th><th>صافي شهر القناة</th><th>صافي الأفق</th><th>احتمال خسارة</th><th>عمولة ومدة وتعادل</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>' +
      '<form id="intelChannelForm" class="cmp-form" novalidate><h4>أضف قناتك الحقيقية (اختياري، تبقى على جهازك)</h4>' +
      '<label class="cmp-name"><span class="cmp-label">الاسم</span><input name="channelName" placeholder="مثال: سوق إلكتروني" autocomplete="off"></label>' +
      '<label><span class="cmp-label">النوع</span><select name="channelKind"><option>عمولة زمنية</option><option>قناة مباشرة</option><option>سوق إلكتروني</option><option>قناة</option></select></label>' +
      '<label><span class="cmp-label">العمولة ٪</span><small>أثناء المدة</small><input name="channelCommission" type="number" inputmode="decimal" step="any" min="0" placeholder="١٠"></label>' +
      '<label><span class="cmp-label">عمولة ما بعدها ٪</span><small>بعد انتهاء المدة</small><input name="channelPostCommission" type="number" inputmode="decimal" step="any" min="0" placeholder="١٠"></label>' +
      '<label><span class="cmp-label">المدة (يوم)</span><input name="channelDays" type="number" inputmode="decimal" step="any" min="1" placeholder="٣٠"></label>' +
      '<label><span class="cmp-label">رسوم ثابتة/بيعة (ج.م)</span><input name="channelFeeFixed" type="number" inputmode="decimal" step="any" min="0"></label>' +
      '<label><span class="cmp-label">تغير الطلب ٪</span><small>أثناء المدة</small><input name="channelDemand" type="number" inputmode="decimal" step="any" placeholder="١٥"></label>' +
      '<label><span class="cmp-label">طلب ما بعدها ٪</span><small>تغيره بعد المدة</small><input name="channelPostDemand" type="number" inputmode="decimal" step="any" placeholder="١٠"></label>' +
      '<label><span class="cmp-label">تكلفة إعداد (ج.م)</span><small>مرة واحدة</small><input name="channelSetup" type="number" inputmode="decimal" step="any" min="0"></label>' +
      '<label><span class="cmp-label">شهري إضافي (ج.م)</span><input name="channelMonthly" type="number" inputmode="decimal" step="any" min="0"></label>' +
      '<div class="actions"><button class="btn btn-primary btn-small" type="submit">قارن قناتي</button>' +
      (c.custom ? '<button class="btn btn-ghost btn-small" id="intelChannelClear" type="button">ارجع للبدائل الافتراضية</button>' : '') +
      '</div><p class="note" id="intelChannelStatus" role="status"></p></form>' +
      '<p class="note"><b>معيار الترتيب:</b> ' + bidiRichText(c.criteria) + '</p>' +
      '<p class="note"><b>الافتراضات:</b> ' + bidiRichText(c.assumptions) + '</p>' +
      '<p class="note"><b>الحدود:</b> ' + bidiRichText(c.limits) + '</p>';
    const form = $('#intelChannelForm');
    if (form) form.addEventListener('submit', ev => {
      ev.preventDefault();
      const fd = new FormData(form);
      const val = (k, fb) => { const v = fd.get(k); return v === '' || v == null ? fb : Number(v); };
      const alt = { name: String(fd.get('channelName') || '').trim() || 'قناتي',
        kind: String(fd.get('channelKind') || 'قناة'),
        commissionPercent: val('channelCommission', cb.feePercent),
        postCommissionPercent: val('channelPostCommission', val('channelCommission', cb.feePercent)),
        durationDays: val('channelDays', 30), feeFixedPerSale: val('channelFeeFixed', cb.feeFixed),
        demandChangePercent: val('channelDemand', 0),
        postDemandChangePercent: val('channelPostDemand', val('channelDemand', 0)),
        setupCost: val('channelSetup', 0), extraMonthlyCost: val('channelMonthly', 0) };
      save(CHANNELS_KEY, [alt]);
      renderTimedChannels(E, proj, plan);
      const st = $('#intelChannelStatus');
      if (st) st.textContent = 'اتقارنت قناتك «' + alt.name + '» بقناتك الحالية — محفوظة على جهازك فقط.';
    });
    const clear = $('#intelChannelClear');
    if (clear) clear.addEventListener('click', () => { save(CHANNELS_KEY, []); renderTimedChannels(E, proj, plan); });
  }

  function renderSeasonalStock(E, proj, plan) {
    const box = $('#intelSeasonalStock'); if (!box || !E.seasonalInventoryPlan) return;
    const custom = load(SEASONAL_STOCK_KEY, []);
    lastSeasonalStock = E.seasonalInventoryPlan(proj, plan,
      { alternatives: undefined, policies: Array.isArray(custom) ? custom : [],
        startMonth: new Date().getMonth() + 1 });
    const c = lastSeasonalStock;
    if (!c.valid) {
      box.innerHTML = '<div class="empty-state"><b>لا خطة مخزون بعد</b><p>' + bidiRichText(c.note) + '</p></div>';
      return;
    }
    const money = n => '<bdi class="bidi-iso">' + numHtml(n) + ' ج.م</bdi>';
    const cb = c.currentBase;
    const maxAbs = Math.max(1, ...c.ranked.map(a => Math.abs(a.expectedContribution)));
    const rows = c.ranked.map(a =>
      '<tr' + (a.rank === 1 ? ' class="intel-winner"' : '') + '><td><b>' + (a.rank === 1 ? '★ ' : '') + numHtml(a.rank) + ') ' + nameHtml(a.name) + '</b>' +
      '<small>' + bidiRichText(a.verdict) + '</small>' +
      '<small>' + bidiRichText(a.source) + '</small></td>' +
      '<td>' + money(a.expectedContribution) +
      '<small><span class="nowrap">مساهمة حتمية ' + money(a.contribution) + '</span></small>' +
      '<span class="cmp-track" aria-hidden="true"><span class="cmp-bar' + (a.expectedContribution < 0 ? ' cmp-neg' : '') +
      '" style="width:' + Math.max(2, Math.abs(a.expectedContribution) / maxAbs * 100).toFixed(1) + '%"></span></span></td>' +
      '<td><span class="nowrap">' + arPctHtml(a.stockoutProbability) + '</span>' +
      '<small><span class="nowrap">ضائع متوقع ' + numHtml(a.expectedLostUnits) + ' وحدة</span></small>' +
      '<small><span class="nowrap">فائض ' + arPctHtml(a.surplusProbability) + '</span></small></td>' +
      '<td>' + money(a.totalPurchaseCash) +
      '<small><span class="nowrap">كمية طلب ' + numHtml(a.totalOrderQty) + ' وحدة</span> · ' +
      '<span class="nowrap">احتفاظ متوقع ' + money(a.expectedHoldingCost) + '</span></small>' +
      '<small><span class="nowrap">ذروة قيمة مخزون ' + money(a.peakStockValue) + '</span> · ' +
      '<span class="nowrap">مخزون ختامي ' + numHtml(a.endingStock) + ' وحدة</span></small></td>' +
      '<td>' + money(a.cashNeededP90) +
      '<small><span class="nowrap">تغطية إضافية ' + numHtml(a.coverDays) + ' يوم</span> · ' +
      '<span class="nowrap">خدمة ' + arPctHtml(a.serviceLevelPercent) + '</span></small>' +
      (a.overCapital ? '<small><span class="nowrap">فوق رأس مالك المعلن</span></small>' : '') +
      '</td></tr>').join('');
    const best = c.bestByScore;
    const monthRows = best.months.map(m =>
      '<tr><td><span class="nowrap">الشهر ' + numHtml(m.month) + '</span>' +
      '<small><span class="nowrap">عامل موسم ' + numHtml(m.factor) + '</span></small></td>' +
      '<td>' + numHtml(m.expectedDemandUnits) + ' وحدة</td>' +
      '<td>' + numHtml(m.openingStock) + ' وحدة</td>' +
      '<td>' + numHtml(m.orderQty) + ' وحدة<small>' + money(m.purchaseCash) + '</small></td>' +
      '<td>' + numHtml(m.salesUnits) + ' وحدة' +
      (m.lostUnits > 0 ? '<small><span class="nowrap">ضائع ' + numHtml(m.lostUnits) + ' وحدة</span></small>' : '') + '</td>' +
      '<td>' + numHtml(m.closingStock) + ' وحدة<small><span class="nowrap">أمان ' + numHtml(m.safetyStock) + ' وحدة</span></small></td></tr>').join('');
    box.innerHTML =
      '<p class="note">' + bidiRichText(c.note) + ' موسميتك «' + esc(c.seasonality) +
      '» على أفق ' + numHtml(c.monthsCount) + ' أشهر من الشهر ' + numHtml(c.startMonth) +
      '، وطلب أساسي ' + numHtml(cb.expectedDemand) + ' وحدة/شهر ومخزون حالي ' +
      numHtml(cb.currentStock) + ' وحدة ومهلة توريد ' + numHtml(cb.leadTimeDays) +
      ' يوم. الأعلى درجة: <b>' + nameHtml(best.name) + '</b> بمساهمة متوقعة ' +
      money(best.expectedContribution) + '، والأأمن من النفاد: <b>' + nameHtml(c.safest.name) +
      '</b> باحتمال نفاد ' + arPctHtml(c.safest.stockoutProbability) +
      '. كل سياسة محاكاة ' + numHtml(c.trials) + ' احتمالًا بنفس البذرة.</p>' +
      '<div class="intel-table-wrap" role="region" aria-label="خطة مخزون موسمية باحتمالات" tabindex="0">' +
      '<table class="intel-table cmp-table seasonal-stock-table"><caption>سياسات مخزون مرتبة بالدرجة المعلنة على أفق ' +
      toArDigits(c.monthsCount) + ' أشهر: مساهمة ونفاد وفائض ونقد لازم (ج.م)</caption>' +
      '<thead><tr><th>السياسة</th><th>مساهمة متوقعة</th><th>احتمال نفاد</th><th>شراء واحتفاظ</th><th>نقد لازم عند ٩٠٪</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>' +
      '<h4>خطة الأشهر للسياسة الأعلى درجة</h4>' +
      '<div class="intel-table-wrap" role="region" aria-label="خطة طلبات الأشهر للسياسة الأعلى درجة" tabindex="0">' +
      '<table class="intel-table cmp-table seasonal-months-table"><caption>طلبات شهرية حتمية للسياسة الأعلى درجة: طلب موسمي وكمية شراء ومبيعات ومخزون ختامي (وحدة)</caption>' +
      '<thead><tr><th>الشهر</th><th>طلب متوقع</th><th>مخزون أول</th><th>كمية طلب</th><th>مبيعات</th><th>مخزون ختامي</th></tr></thead>' +
      '<tbody>' + monthRows + '</tbody></table></div>' +
      '<form id="intelSeasonalStockForm" class="cmp-form" novalidate><h4>أضف سياسة مخزونك الحقيقية (اختياري، تبقى على جهازك)</h4>' +
      '<label class="cmp-name"><span class="cmp-label">الاسم</span><input name="stockName" placeholder="مثال: شراء قبل الموسم" autocomplete="off"></label>' +
      '<label><span class="cmp-label">تغطية إضافية (يوم)</span><small>بعد طلب الشهر</small><input name="stockCover" type="number" inputmode="decimal" step="any" min="0" placeholder="١٥"></label>' +
      '<label><span class="cmp-label">مستوى خدمة ٪</span><small>مخزون أمان أعلى</small><input name="stockService" type="number" inputmode="decimal" step="any" min="50" max="99" placeholder="٩٥"></label>' +
      '<div class="actions"><button class="btn btn-primary btn-small" type="submit">قارن سياستي</button>' +
      (c.custom ? '<button class="btn btn-ghost btn-small" id="intelSeasonalStockClear" type="button">ارجع للسياسات الافتراضية</button>' : '') +
      '</div><p class="note" id="intelSeasonalStockStatus" role="status"></p></form>' +
      '<p class="note"><b>معيار الترتيب:</b> ' + bidiRichText(c.criteria) + '</p>' +
      '<p class="note"><b>الافتراضات:</b> ' + bidiRichText(c.assumptions) + '</p>' +
      '<p class="note"><b>الحدود:</b> ' + bidiRichText(c.limits) + '</p>';
    const form = $('#intelSeasonalStockForm');
    if (form) form.addEventListener('submit', ev => {
      ev.preventDefault();
      const fd = new FormData(form);
      const val = (k, fb) => { const v = fd.get(k); return v === '' || v == null ? fb : Number(v); };
      const alt = { name: String(fd.get('stockName') || '').trim() || 'سياستي',
        coverDays: val('stockCover', 15), serviceLevelPercent: val('stockService', 95) };
      save(SEASONAL_STOCK_KEY, [alt]);
      renderSeasonalStock(E, proj, plan);
      const st = $('#intelSeasonalStockStatus');
      if (st) st.textContent = 'اتقارنت سياستك «' + alt.name + '» بالمتوازنة — محفوظة على جهازك فقط.';
    });
    const clear = $('#intelSeasonalStockClear');
    if (clear) clear.addEventListener('click', () => { save(SEASONAL_STOCK_KEY, []); renderSeasonalStock(E, proj, plan); });
  }

  function renderSeasonalMarketing(E, proj, plan) {
    const box = $('#intelSeasonalMarketing'); if (!box || !E.seasonalMarketingPlan) return;
    const custom = load(SEASONAL_MARKETING_KEY, []);
    lastSeasonalMarketing = E.seasonalMarketingPlan(proj, plan,
      { strategies: Array.isArray(custom) ? custom : [],
        startMonth: new Date().getMonth() + 1 });
    const c = lastSeasonalMarketing;
    if (!c.valid) {
      box.innerHTML = '<div class="empty-state"><b>لا خطة تسويق بعد</b><p>' + bidiRichText(c.note) + '</p></div>';
      return;
    }
    const money = n => '<bdi class="bidi-iso">' + numHtml(n) + ' ج.م</bdi>';
    const cb = c.currentBase;
    const maxAbs = Math.max(1, ...c.ranked.map(a => Math.abs(a.expectedNet)));
    const rows = c.ranked.map(a =>
      '<tr' + (a.rank === 1 ? ' class="intel-winner"' : '') + '><td><b>' + (a.rank === 1 ? '★ ' : '') + numHtml(a.rank) + ') ' + nameHtml(a.name) + '</b>' +
      '<small>' + bidiRichText(a.verdict) + '</small>' +
      '<small>' + bidiRichText(a.source) + '</small></td>' +
      '<td>' + money(a.expectedNet) +
      '<small><span class="nowrap">حتمي ' + money(a.horizonNet) + '</span></small>' +
      '<small><span class="nowrap">فرق ' + signedHtml(a.deltaVsEven) + ' ج.م</span></small>' +
      '<span class="cmp-track" aria-hidden="true"><span class="cmp-bar' + (a.expectedNet < 0 ? ' cmp-neg' : '') +
      '\" style="width:' + Math.max(2, Math.abs(a.expectedNet) / maxAbs * 100).toFixed(1) + '%"></span></span></td>' +
      '<td><span class="nowrap">' + numHtml(a.totalSalesUnits) + ' وحدة</span>' +
      '<small><span class="nowrap">طلب إضافي ' + signedHtml(a.extraUnitsVsEven) + ' وحدة</span></small>' +
      '<small><span class="nowrap">تعادل تسويق ' +
      (a.breakEvenExtraUnits == null ? 'غير محسوب' : numHtml(a.breakEvenExtraUnits) + ' وحدة') +
      '</span></small></td>' +
      '<td><span class="nowrap">خسارة ' + arPctHtml(a.lossProbability) + '</span>' +
      '<small><span class="nowrap">نقد سالب ' + arPctHtml(a.cashNegativeProbability) + '</span></small>' +
      '<small><span class="nowrap">أسوأ ٥٪ ' + money(a.worst5Net) + '</span></small></td>' +
      '<td>' + money(a.totalSpend) +
      (c.flat
        ? '<small><span class="timing-tag">توقيت لا يفرق</span></small>'
        : '<small><span class="nowrap">تركيز ذروة ' + arPctHtml(a.peakTiltPercent) + '</span></small>' +
          '<small><span class="nowrap">قبل الذروة ' + arPctHtml(a.prePeakPercent) + '</span></small>') +
      '<small><span class="nowrap">أشهر سالبة ' + numHtml(a.negativeMonths) + '</span></small>' +
      '</td></tr>').join('');
    const best = c.bestByScore;
    const monthRows = best.months.map(m =>
      '<tr><td><span class="nowrap">الشهر ' + numHtml(m.month) + '</span>' +
      '<small><span class="nowrap">عامل موسم ' + numHtml(m.factor) + '</span></small></td>' +
      '<td>' + money(m.spend) +
      '<small><span class="nowrap">وزن ' + numHtml(m.weight) + '</span></small></td>' +
      '<td>' + numHtml(m.baseDemandUnits) + ' وحدة</td>' +
      '<td>' + numHtml(m.demandUnits) + ' وحدة' +
      '<small><span class="nowrap">مبيعات ' + numHtml(m.salesUnits) + ' وحدة</span></small></td>' +
      '<td>' + money(m.net) + '</td></tr>').join('');
    box.innerHTML =
      '<p class="note">' + bidiRichText(c.note) + ' موسميتك «' + esc(c.seasonality) +
      '» على أفق ' + numHtml(c.monthsCount) + ' أشهر من الشهر ' + numHtml(c.startMonth) +
      '، وطلب أساسي ' + numHtml(cb.expectedDemand) + ' وحدة/شهر وميزانية تسويق شهرية ' +
      money(cb.marketingMonthly) + ' وإجمالي أفق ثابت ' + money(cb.totalBudget) +
      '. الأعلى درجة: <b>' + nameHtml(best.name) + '</b> بصافي متوقع ' +
      money(best.expectedNet) + '، والأأمن نقدًا: <b>' + nameHtml(c.safest.name) +
      '</b> باحتمال نقد سالب ' + arPctHtml(c.safest.cashNegativeProbability) +
      '. كل توزيع محاكاة ' + numHtml(c.trials) + ' احتمالًا بنفس البذرة.</p>' +
      '<div class="intel-table-wrap" role="region" aria-label="خطة تسويق موسمية باحتمالات" tabindex="0">' +
      '<table class="intel-table cmp-table seasonal-marketing-table"><caption>توزيعات تسويق مرتبة بالدرجة المعلنة على أفق ' +
      toArDigits(c.monthsCount) + ' أشهر بإجمالي ثابت: صافي وطلب إضافي وخسارة ونقد سالب (ج.م)</caption>' +
      '<thead><tr><th>التوزيع</th><th>صافي متوقع</th><th>مبيعات وطلب إضافي</th><th>احتمال خسارة</th><th>صرف وتوقيت</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>' +
      '<h4>خطة الأشهر للتوزيع الأعلى درجة</h4>' +
      '<div class="intel-table-wrap" role="region" aria-label="صرف وطلب أشهر التوزيع الأعلى درجة" tabindex="0">' +
      '<table class="intel-table cmp-table seasonal-marketing-months-table"><caption>صرف شهري حتمي للتوزيع الأعلى درجة: ميزانية وطلب موسمي وصافي (ج.م ووحدة)</caption>' +
      '<thead><tr><th>الشهر</th><th>صرف تسويق</th><th>طلب أساسي</th><th>طلب بعد التسويق</th><th>صافي الشهر</th></tr></thead>' +
      '<tbody>' + monthRows + '</tbody></table></div>' +
      '<form id="intelSeasonalMarketingForm" class="cmp-form" novalidate><h4>أضف توزيع تسويقك الحقيقي (اختياري، يبقى على جهازك)</h4>' +
      '<label class="cmp-name"><span class="cmp-label">الاسم</span><input name="mktName" placeholder="مثال: تركيز قبل الموسم" autocomplete="off"></label>' +
      '<label><span class="cmp-label">تركيز ذروة ٪</span><small>٠ متساوٍ، ١٠٠ بوزن الموسم</small><input name="mktTilt" type="number" inputmode="decimal" step="any" min="0" max="100" placeholder="٥٠"></label>' +
      '<label><span class="cmp-label">صرف قبل الذروة ٪</span><small>تقديم ميزانية الشهر التالي</small><input name="mktPre" type="number" inputmode="decimal" step="any" min="0" max="100" placeholder="٠"></label>' +
      '<div class="actions"><button class="btn btn-primary btn-small" type="submit">قارن توزيعي</button>' +
      (c.custom ? '<button class="btn btn-ghost btn-small" id="intelSeasonalMarketingClear" type="button">ارجع للتوزيعات الافتراضية</button>' : '') +
      '</div><p class="note" id="intelSeasonalMarketingStatus" role="status"></p></form>' +
      (c.cashExplanation ? '<p class="note"><b>تفسير النقد السالب:</b> ' + bidiRichText(c.cashExplanation) + '</p>' : '') +
      '<p class="note"><b>معيار الترتيب:</b> ' + bidiRichText(c.criteria) + '</p>' +
      '<p class="note"><b>الافتراضات:</b> ' + bidiRichText(c.assumptions) + '</p>' +
      '<p class="note"><b>الحدود:</b> ' + bidiRichText(c.limits) + '</p>';
    const form = $('#intelSeasonalMarketingForm');
    if (form) form.addEventListener('submit', ev => {
      ev.preventDefault();
      const fd = new FormData(form);
      const val = (k, fb) => { const v = fd.get(k); return v === '' || v == null ? fb : Number(v); };
      const alt = { name: String(fd.get('mktName') || '').trim() || 'توزيعي',
        peakTiltPercent: val('mktTilt', 50), prePeakPercent: val('mktPre', 0) };
      save(SEASONAL_MARKETING_KEY, [alt]);
      renderSeasonalMarketing(E, proj, plan);
      const st = $('#intelSeasonalMarketingStatus');
      if (st) st.textContent = 'اتقارن توزيعك «' + alt.name + '» بالمتساوي — محفوظ على جهازك فقط.';
    });
    const clear = $('#intelSeasonalMarketingClear');
    if (clear) clear.addEventListener('click', () => { save(SEASONAL_MARKETING_KEY, []); renderSeasonalMarketing(E, proj, plan); });
  }


  function renderCompetitors(E, proj, plan) {
    const box = $('#intelCompetitors'); if (!box || !E.competitorPriceCompare) return;
    const saved = load(COMPETITORS_KEY, []);
    const list = Array.isArray(saved) ? saved : [];
    lastCompetitors = E.competitorPriceCompare(proj, plan, { competitors: list });
    const c = lastCompetitors;
    const formHtml =
      '<form id="intelCompetitorsForm" class="cmp-form" novalidate><h4>أضف سعر منافس رأيته بنفسك (يبقى على جهازك)</h4>' +
      '<label class="cmp-name"><span class="cmp-label">اسم المنافس</span><input name="compName" placeholder="مثال: محل مجاور" autocomplete="off"></label>' +
      '<label><span class="cmp-label">سعره (ج.م)</span><small>لمنتج مطابق لمنتجك</small><input name="compPrice" type="number" inputmode="decimal" step="any" min="0" placeholder="٣٥٠" required></label>' +
      '<label><span class="cmp-label">ملحوظة (اختياري)</span><small>متى وأين رأيت السعر</small><input name="compNote" placeholder="مثال: رأيته هذا الأسبوع" autocomplete="off"></label>' +
      '<div class="actions"><button class="btn btn-primary btn-small" type="submit">قارن بسعر المنافس</button>' +
      (list.length ? '<button class="btn btn-ghost btn-small" id="intelCompetitorsClear" type="button">امسح كل المنافسين</button>' : '') +
      '</div><p class="note" id="intelCompetitorsStatus" role="status"></p></form>';
    const wire = () => {
      const form = $('#intelCompetitorsForm');
      if (form) form.addEventListener('submit', ev => {
        ev.preventDefault();
        const fd = new FormData(form);
        const price = Number(fd.get('compPrice'));
        const st = $('#intelCompetitorsStatus');
        if (!(price > 0)) { if (st) st.textContent = 'أدخل سعر منافس أكبر من صفر رأيته بنفسك.'; return; }
        const next = [...list, { name: String(fd.get('compName') || '').trim() || 'منافس',
          price, note: String(fd.get('compNote') || '').trim() }].slice(-6);
        save(COMPETITORS_KEY, next);
        renderCompetitors(E, proj, plan);
        const st2 = $('#intelCompetitorsStatus');
        if (st2) st2.textContent = 'اتقارن سعر المنافس بسعرك — محفوظ على جهازك فقط، ولم نجلب أي سعر من السوق.';
      });
      const clear = $('#intelCompetitorsClear');
      if (clear) clear.addEventListener('click', () => { save(COMPETITORS_KEY, []); renderCompetitors(E, proj, plan); });
      box.querySelectorAll('[data-del-comp]').forEach(b => b.addEventListener('click', () => {
        const next = list.filter((_, i) => i !== Number(b.dataset.delComp));
        save(COMPETITORS_KEY, next);
        renderCompetitors(E, proj, plan);
      }));
    };
    if (!c.valid) {
      box.innerHTML = '<div class="empty-state"><b>لا مقارنة منافسين بعد</b><p>' + bidiRichText(c.note) + '</p></div>' + formHtml;
      wire(); return;
    }
    const money = n => '<bdi class="bidi-iso">' + numHtml(n) + ' ج.م</bdi>';
    const cb = c.currentBase;
    if (!c.hasCompetitors) {
      box.innerHTML =
        '<div class="empty-state"><b>لا أسعار منافسين مدخلة بعد</b><p>' + bidiRichText(c.note) +
        ' سعرك الحالي ' + money(cb.sellPrice) + ' وطلبك المتوقع ' + numHtml(cb.expectedDemand) +
        ' وحدة/شهر وربح وحدتك ' + money(cb.profitUnit) + ' وصافيك الشهري الحتمي ' +
        money(c.current.net) + ' — هذا خط أساس التمييز بسعرك حتى تضيف منافسًا حقيقيًا.</p></div>' +
        formHtml +
        '<p class="note"><b>الافتراضات:</b> ' + bidiRichText(c.assumptions) + '</p>' +
        '<p class="note"><b>الحدود:</b> ' + bidiRichText(c.limits) + '</p>';
      wire(); return;
    }
    const maxAbs = Math.max(1, ...c.ranked.map(a => Math.abs(a.expectedNet)));
    const rows = c.ranked.map(a =>
      '<tr' + (a.rank === 1 ? ' class="intel-winner"' : '') + '><td><b>' + (a.rank === 1 ? '★ ' : '') +
      numHtml(a.rank) + ') ' + nameHtml(a.name) + '</b>' +
      '<small>' + bidiRichText(a.verdict) + '</small>' +
      '<small>' + bidiRichText(a.source) + '</small></td>' +
      '<td>' + money(a.expectedNet) +
      '<small><span class="nowrap">حتمي ' + money(a.net) + '</span></small>' +
      '<small><span class="nowrap">فرق عن الحالي ' + signedHtml(a.deltaVsCurrent) + ' ج.م</span></small>' +
      '<span class="cmp-track" aria-hidden="true"><span class="cmp-bar' + (a.expectedNet < 0 ? ' cmp-neg' : '') +
      '" style="width:' + Math.max(2, Math.abs(a.expectedNet) / maxAbs * 100).toFixed(1) + '%"></span></span></td>' +
      '<td><span class="nowrap">' + numHtml(a.demandUnits) + ' وحدة/شهر</span>' +
      '<small><span class="nowrap">تغير طلب ' + signedPctHtml(a.demandChangePercent) + '</span></small>' +
      '<small><span class="nowrap">ربح وحدة ' + money(a.profitUnit) + '</span></small>' +
      '<small><span class="nowrap">تعادل ' +
      (a.breakEvenUnits == null ? 'غير محسوب' : numHtml(a.breakEvenUnits) + ' وحدة/شهر') +
      (a.breakEvenOverCapacity ? ' (فوق طاقتك)' : '') + '</span></small></td>' +
      '<td><span class="nowrap">خسارة ' + arPctHtml(a.lossProbability) + '</span>' +
      '<small><span class="nowrap">نقد سالب ' + arPctHtml(a.cashNegativeProbability) + '</span></small>' +
      '<small><span class="nowrap">أسوأ ٥٪ ' + money(a.worst5Net) + '</span></small></td>' +
      '<td>' + money(a.price) +
      '<small><span class="nowrap">فجوة ' + signedHtml(a.priceGap) + ' ج.م (' +
      signedPctHtml(a.priceGapPercent) + ')</span></small>' +
      (a.kind === 'match'
        ? '<small><button type="button" class="btn btn-ghost btn-small" data-del-comp="' +
          c.competitors.findIndex(x => x.name === a.competitorName && x.price === a.price) +
          '">حذف هذا المنافس</button></small>' : '') +
      '</td></tr>').join('');
    const best = c.bestByScore;
    box.innerHTML =
      '<p class="note">' + bidiRichText(c.note) + ' سعرك الحالي ' + money(cb.sellPrice) +
      ' وطلب متوقع ' + numHtml(cb.expectedDemand) + ' وحدة/شهر ومرونة ' +
      '<span class="signed-num" dir="ltr">' + esc(toArDigits(String(cb.elasticity))) + '</span>' +
      ' (' + esc(cb.elasticitySource) + ')، ووسيط أسعار منافسيك المدخلة ' +
      money(c.medianCompetitorPrice) + ' (فجوة وسيط ' + signedPctHtml(c.medianGapPercent) +
      ' عن سعرك). الأعلى درجة: <b>' + nameHtml(best.name) + '</b> بصافي متوقع ' +
      money(best.expectedNet) + '، والأأمن نقدًا: <b>' + nameHtml(c.safest.name) +
      '</b> باحتمال نقد سالب ' + arPctHtml(c.safest.cashNegativeProbability) +
      '. كل بديل محاكاة ' + numHtml(c.trials) + ' احتمالًا بنفس البذرة.</p>' +
      '<div class="intel-table-wrap" role="region" aria-label="أسعار منافسين تدخلها باحتمالات" tabindex="0">' +
      '<table class="intel-table cmp-table competitor-table"><caption>تمييز بسعرك الحالي مقابل مجاراة كل منافس أدخلته، مرتبة بالدرجة المعلنة: صافي وطلب وخسارة ونقد سالب وفجوة سعر (ج.م ووحدة/شهر)</caption>' +
      '<thead><tr><th>البديل</th><th>صافي متوقع</th><th>طلب وربح وحدة</th><th>احتمال خسارة</th><th>سعر وفجوة</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>' +
      formHtml +
      (c.cashExplanation ? '<p class="note"><b>تفسير النقد السالب:</b> ' + bidiRichText(c.cashExplanation) + '</p>' : '') +
      '<p class="note"><b>معيار الترتيب:</b> ' + bidiRichText(c.criteria) + '</p>' +
      '<p class="note"><b>الافتراضات:</b> ' + bidiRichText(c.assumptions) + '</p>' +
      '<p class="note"><b>الحدود:</b> ' + bidiRichText(c.limits) + '</p>';
    wire();
  }

  function renderCalibration(E, proj, plan) {
    const box = $('#intelCalibration'); if (!box || !E.elasticityCalibration) return;
    lastCalibration = E.elasticityCalibration(proj, plan, { weeklyEntries: weekly() });
    const c = lastCalibration;
    if (!c.valid) {
      box.innerHTML = '<div class="empty-state"><b>لا معايرة بعد</b><p>' + bidiRichText(c.note) + '</p></div>';
      return;
    }
    const money = n => '<bdi class="bidi-iso">' + numHtml(n) + ' ج.م</bdi>';
    const cb = c.currentBase;
    const elastHtml = v => '<span class="signed-num" dir="ltr">' + esc(toArDigits(String(v))) + '</span>';
    const head = '<p class="note">' + bidiRichText(c.note) + ' طلبك الحالي ' +
      numHtml(cb.expectedDemand) + ' وحدة/شهر بسعر ' + money(cb.sellPrice) +
      ' ومرونة ' + elastHtml(cb.elasticity) + ' (' + esc(cb.elasticitySource) +
      ')، وأسابيع صالحة مسجلة ' + numHtml(c.weeks) +
      '. كل محاكاة ' + numHtml(c.trials) + ' احتمالًا بنفس البذرة.</p>';
    const foot = (c.cashExplanation ? '<p class="note"><b>تفسير النقد السالب:</b> ' + bidiRichText(c.cashExplanation) + '</p>' : '') +
      '<p class="note"><b>معيار الاقتراح:</b> ' + bidiRichText(c.criteria) + '</p>' +
      '<p class="note"><b>الافتراضات:</b> ' + bidiRichText(c.assumptions) + '</p>' +
      '<p class="note"><b>الحدود:</b> ' + bidiRichText(c.limits) + '</p>';
    if (!c.demand.ready) {
      box.innerHTML = head +
        '<div class="empty-state"><b>لا معايرة مختلقة بعد</b><p>سجّل ' +
        numHtml(c.thresholds.minDemandWeeks) +
        ' أسابيع على الأقل في التسجيل الأسبوعي (طلبات، وسعر الأسبوع إن تغيّر) وستظهر معايرة طلبك هنا؛ ولمرونة مقترحة يلزم ' +
        numHtml(c.thresholds.minElasticityWeeks) +
        ' أسابيع بسعر معروف ومدى سعر ٥٪ على الأقل.</p>' +
        '<div class="actions"><a class="btn btn-primary btn-small" href="#/weekly">سجّل أسبوعك</a></div></div>' + foot;
      return;
    }
    const simRow = (name, s, star) =>
      '<tr' + (star ? ' class="intel-winner"' : '') + '><td><b>' + (star ? '★ ' : '') +
      nameHtml(name) + '</b><small>' + (star
        ? 'اقتراح بموافقتك فقط — لم يُطبَّق على مدخلاتك'
        : 'مدخلاتك كما هي في نموذج مشروعك') + '</small></td>' +
      '<td>' + money(s.expectedNet) +
      '<small><span class="nowrap">حتمي ' + money(s.net) + '</span></small>' +
      (s.deltaVsCurrent != null
        ? '<small><span class="nowrap">فرق عن الحالي ' + signedHtml(s.deltaVsCurrent) + ' ج.م</span></small>' : '') +
      '</td>' +
      '<td><span class="nowrap">' + numHtml(s.demandUnits) + ' وحدة/شهر</span>' +
      '<small><span class="nowrap">وسيط ' + money(s.medianNet) + '</span></small></td>' +
      '<td><span class="nowrap">خسارة ' + arPctHtml(s.lossProbability) + '</span>' +
      '<small><span class="nowrap">نقد سالب ' + arPctHtml(s.cashNegativeProbability) + '</span></small>' +
      '<small><span class="nowrap">أسوأ ٥٪ ' + money(s.worst5Net) + '</span></small></td>' +
      '<td><span class="nowrap">طلب مشاهد ' + numHtml(c.demand.observedMonthlyMean) + ' وحدة/شهر</span>' +
      '<small><span class="nowrap">ثقة ٩٥٪ ' + numHtml(c.demand.ci95.low) + '–' +
      numHtml(c.demand.ci95.high) + '</span></small></td></tr>';
    const weekRows = c.rows.map(r =>
      '<tr><td>' + esc(r.week) + '</td>' +
      '<td><span class="nowrap">' + numHtml(r.orders) + ' طلب</span></td>' +
      '<td>' + (r.price == null ? 'بلا سعر' : money(r.price)) +
      '<small>' + esc(r.priceSource) + '</small></td>' +
      '<td><span class="nowrap">' + numHtml(r.monthlyDemand) + ' وحدة/شهر</span></td>' +
      '<td>' + money(r.sales) + '</td></tr>').join('');
    const elastBlock = c.elasticity.ready
      ? '<p class="note"><b>مرونة مشاهدة:</b> ميل انحدار لوغاريتمي ' +
        elastHtml(c.elasticity.regression.slope) + ' (ثقة ٩٥٪ ' +
        elastHtml(c.elasticity.regression.ciLow) + '–' + elastHtml(c.elasticity.regression.ciHigh) +
        ')، ومقترحة منكمشة نحو مرونتك: <b>' + elastHtml(c.elasticity.proposed) + '</b>. ' +
        c.priceSensitivity.map(s => 'عند سعر ' + money(s.price) + ' طلب بمرونتك الحالية ' +
          numHtml(s.demandPriorElasticity) + ' وحدة/شهر وبالمقترحة ' +
          numHtml(s.demandProposedElasticity) + ' وحدة/شهر').join('؛ ') + '.</p>'
      : '<p class="note"><b>مرونة لا تُقترح بعد:</b> ' +
        bidiRichText(c.elasticity.reasons.join('؛ ')) +
        ' — سجّل سعر كل أسبوع في التسجيل الأسبوعي خصوصًا حين تغيّره.</p>';
    box.innerHTML = head +
      '<div class="intel-table-wrap" role="region" aria-label="معايرة المرونة والطلب من فعليك الأسبوعي" tabindex="0">' +
      '<table class="intel-table cmp-table calibration-table"><caption>صافي بمدخلاتك الحالية مقابل الطلب المقترح من أسابيعك المسجلة: صافي وطلب وخسارة ونقد سالب (ج.م ووحدة/شهر)</caption>' +
      '<thead><tr><th>البديل</th><th>صافي متوقع</th><th>طلب ووسيط</th><th>احتمال خسارة</th><th>طلب مشاهد وثقة</th></tr></thead>' +
      '<tbody>' + simRow('مدخلاتك الحالية', c.current, false) +
      simRow('طلب مقترح من فعليّك', c.proposed, true) + '</tbody></table></div>' +
      elastBlock +
      '<p class="note ok"><b>اقتراح بموافقتك فقط:</b> ' + bidiRichText(c.proposal.instruction) + '</p>' +
      '<div class="intel-table-wrap" role="region" aria-label="أسابيعك المسجلة المستخدمة في المعايرة" tabindex="0">' +
      '<table class="intel-table cmp-table calibration-weeks-table"><caption>أسابيعك المسجلة المستخدمة في المعايرة: طلبات وسعر وطلب شهري مشاهد ومبيعات</caption>' +
      '<thead><tr><th>الأسبوع</th><th>طلبات</th><th>سعر الأسبوع</th><th>طلب شهري مشاهد</th><th>مبيعات</th></tr></thead>' +
      '<tbody>' + weekRows + '</tbody></table></div>' + foot;
  }

  function renderCostReturns(E, proj, plan) {
    const box = $('#intelCostReturns'); if (!box || !E.costReturnsSensitivity) return;
    lastCostReturns = E.costReturnsSensitivity(proj, plan, { weeklyEntries: weekly() });
    const c = lastCostReturns;
    if (!c.valid) {
      box.innerHTML = '<div class="empty-state"><b>لا حساسية بعد</b><p>' + bidiRichText(c.note) + '</p></div>';
      return;
    }
    const money = n => '<bdi class="bidi-iso">' + numHtml(n) + ' ج.م</bdi>';
    const cb = c.currentBase;
    const head = '<p class="note">' + bidiRichText(c.note) + ' تكلفتك الحالية ' +
      money(cb.productCost) + ' ومرتجعاتك ' + arPctHtml(cb.returnRatePercent) +
      ' وربح وحدتك ' + money(cb.profitUnit) + ' عند طلب ' +
      numHtml(cb.expectedDemand) + ' وحدة/شهر. كل سيناريو محاكاة ' +
      numHtml(c.trials) + ' احتمالًا بنفس البذرة.</p>';
    const foot = (c.cashExplanation ? '<p class="note"><b>تفسير النقد السالب:</b> ' + bidiRichText(c.cashExplanation) + '</p>' : '') +
      '<p class="note"><b>معيار الاقتراح:</b> ' + bidiRichText(c.criteria) + '</p>' +
      '<p class="note"><b>الافتراضات:</b> ' + bidiRichText(c.assumptions) + '</p>' +
      '<p class="note"><b>الحدود:</b> ' + bidiRichText(c.limits) + '</p>';
    const maxAbs = Math.max(1, ...c.scenarios.map(s => Math.abs(s.expectedNet || 0)));
    const rows = c.scenarios.map(s =>
      '<tr' + (s.id === 'proposed' ? ' class="intel-winner"' : '') + '><td><b>' +
      (s.id === 'proposed' ? '★ ' : '') + nameHtml(s.name) + '</b>' +
      '<small>' + bidiRichText(s.verdict) + '</small>' +
      '<small>' + bidiRichText(s.source) + '</small></td>' +
      '<td>' + (s.expectedNet == null ? 'غير محسوب' : money(s.expectedNet)) +
      (s.net == null ? '' : '<small><span class="nowrap">حتمي ' + money(s.net) + '</span></small>') +
      (s.deltaVsCurrent == null ? '' :
        '<small><span class="nowrap">فرق عن الحالي ' + signedHtml(s.deltaVsCurrent) + ' ج.م</span></small>') +
      (s.expectedNet == null ? '' :
        '<span class="cmp-track" aria-hidden="true"><span class="cmp-bar' +
        (s.expectedNet < 0 ? ' cmp-neg' : '') + '" style="width:' +
        Math.max(2, Math.abs(s.expectedNet) / maxAbs * 100).toFixed(1) + '%"></span></span>') +
      '</td>' +
      '<td><span class="nowrap">تكلفة ' + money(s.productCost) + '</span>' +
      '<small><span class="nowrap">مرتجعات ' + arPctHtml(s.returnRatePercent) + '</span></small>' +
      '<small><span class="nowrap">ربح وحدة ' +
      (s.profitUnit == null ? 'غير محسوب' : money(s.profitUnit)) + '</span></small></td>' +
      '<td>' + (s.lossProbability == null ? 'غير محسوب'
        : '<span class="nowrap">خسارة ' + arPctHtml(s.lossProbability) + '</span>' +
          '<small><span class="nowrap">نقد سالب ' + arPctHtml(s.cashNegativeProbability) + '</span></small>' +
          '<small><span class="nowrap">أسوأ ٥٪ ' + money(s.worst5Net) + '</span></small>') +
      '</td>' +
      '<td>' + (s.medianNet == null ? 'غير محسوب'
        : '<span class="nowrap">وسيط ' + money(s.medianNet) + '</span>') + '</td></tr>').join('');
    const dimLine = (label, dim, unit, deltaHtml) => '<p class="note"><b>' + label +
      ':</b> حالي ' + (unit === 'ج.م' ? money(dim.current) : arPctHtml(dim.current)) +
      '، أسابيع مسجلة ' + numHtml(dim.weeks) + ' من ' +
      numHtml(c.thresholds.minWeeks) + ' لازمة' +
      (dim.observedMean == null ? ' — لا مشاهدات بعد.'
        : '، مشاهد متوسط ' + (unit === 'ج.م' ? money(dim.observedMean) : arPctHtml(dim.observedMean)) +
          (dim.ci95 ? ' (ثقة ٩٥٪ ' +
            (unit === 'ج.م' ? money(dim.ci95.low) + '–' + money(dim.ci95.high)
              : arPctHtml(dim.ci95.low) + '–' + arPctHtml(dim.ci95.high)) + ')' : '') +
          (dim.proposed == null ? ' — لا اقتراح قبل اكتمال الأسابيع.'
            : '، ومقترح منكمش نحو مدخلاتك <b>' +
              (unit === 'ج.م' ? money(dim.proposed) : arPctHtml(dim.proposed)) +
              '</b> (' + deltaHtml + ').')) + '</p>';
    const flipLine = '<p class="note"><b>حدّا انقلاب الربح:</b> ' +
      (c.flip.costIncreasePercentToZeroProfit == null
        ? 'ربح وحدتك غير موجب أصلًا فلا حد انقلاب موجب. '
        : 'زيادة تكلفة ' + arPctHtml(c.flip.costIncreasePercentToZeroProfit) +
          ' أو مرتجعات +' + numHtml(c.flip.returnsIncreasePointsToZeroProfit) +
          ' نقطة تصفّر ربح وحدتك عند سعرك الحالي. ') +
      'كل جنيه تكلفة إضافي يخصم ' + money(Math.abs(c.flip.netPerCostPound)) +
      ' من صافيك الشهري، وكل نقطة مرتجعات إضافية تخصم ' +
      money(Math.abs(c.flip.netPerReturnsPoint)) + ' عند طلبك الحالي.</p>';
    const weekRows = c.rows.map(r =>
      '<tr><td>' + esc(r.week) + '</td>' +
      '<td><span class="nowrap">' + numHtml(r.orders) + ' طلب</span></td>' +
      '<td>' + (r.productCost == null ? 'بلا تكلفة مسجلة' : money(r.productCost)) + '</td>' +
      '<td>' + (r.returnRatePercent == null ? 'بلا مرتجعات مسجلة'
        : arPctHtml(r.returnRatePercent)) +
      '<small>' + esc(r.returnSource) + '</small></td></tr>').join('');
    box.innerHTML = head +
      (c.status === 'insufficient'
        ? '<div class="empty-state"><b>لا معايرة مختلقة بعد</b><p>سجّل تكلفة الوحدة ومرتجعات الأسبوع في التسجيل الأسبوعي — ' +
          numHtml(c.thresholds.minWeeks) +
          ' أسابيع لكل بُعد — وسيظهر مقترح من فعليّك هنا؛ سيناريوهات الحساسية حول مدخلاتك الحالية معروضة أسفل من الآن.</p>' +
          '<div class="actions"><a class="btn btn-primary btn-small" href="#/weekly">سجّل أسبوعك</a></div></div>'
        : '') +
      '<div class="intel-table-wrap" role="region" aria-label="حساسية التكلفة والمرتجعات من فعليك الأسبوعي" tabindex="0">' +
      '<table class="intel-table cmp-table cost-returns-table"><caption>صافي مدخلاتك الحالية مقابل حساسية تكلفة ±١٠٪ ومرتجعات ±٥ نقاط والمقترح من أسابيعك المسجلة: صافي وتكلفة ومرتجعات وخسارة ونقد سالب (ج.م)</caption>' +
      '<thead><tr><th>السيناريو</th><th>صافي متوقع</th><th>تكلفة ومرتجعات</th><th>احتمال خسارة</th><th>وسيط</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>' +
      dimLine('تكلفة الوحدة', c.cost, 'ج.م',
        c.cost.deltaPercent == null ? '' : 'فرق ' + signedPctHtml(c.cost.deltaPercent)) +
      dimLine('نسبة المرتجعات', c.returns, '٪',
        c.returns.deltaPoints == null ? '' :
          'فرق ' + signedHtml(c.returns.deltaPoints) + ' نقطة') +
      flipLine +
      (c.proposal
        ? '<p class="note ok"><b>اقتراح بموافقتك فقط:</b> ' +
          bidiRichText(c.proposal.instruction) + '</p>' : '') +
      (c.rows.length
        ? '<div class="intel-table-wrap" role="region" aria-label="أسابيعك المسجلة المستخدمة في حساسية التكلفة والمرتجعات" tabindex="0">' +
          '<table class="intel-table cmp-table cost-returns-weeks-table"><caption>أسابيعك المسجلة المستخدمة: طلبات وتكلفة وحدة ونسبة مرتجعات</caption>' +
          '<thead><tr><th>الأسبوع</th><th>طلبات</th><th>تكلفة وحدة</th><th>مرتجعات</th></tr></thead>' +
          '<tbody>' + weekRows + '</tbody></table></div>' : '') +
      foot;
  }

  function renderFeesShipping(E, proj, plan) {
    const box = $('#intelFeesShipping'); if (!box || !E.feesShippingSensitivity) return;
    lastFeesShipping = E.feesShippingSensitivity(proj, plan, { weeklyEntries: weekly() });
    const c = lastFeesShipping;
    if (!c.valid) {
      box.innerHTML = '<div class="empty-state"><b>لا حساسية بعد</b><p>' + bidiRichText(c.note) + '</p></div>';
      return;
    }
    const money = n => '<bdi class="bidi-iso">' + numHtml(n) + ' ج.م</bdi>';
    const cb = c.currentBase;
    const head = '<p class="note">' + bidiRichText(c.note) + ' رسومك النسبية الحالية ' +
      arPctHtml(cb.feePercent) + ' والثابتة ' + money(cb.feeFixed) +
      ' وشحنك ' + money(cb.shipping) + ' للبيعة وربح وحدتك ' + money(cb.profitUnit) +
      ' عند طلب ' + numHtml(cb.expectedDemand) + ' وحدة/شهر. كل سيناريو محاكاة ' +
      numHtml(c.trials) + ' احتمالًا بنفس البذرة.</p>';
    const foot = (c.cashExplanation ? '<p class="note"><b>تفسير النقد السالب:</b> ' + bidiRichText(c.cashExplanation) + '</p>' : '') +
      '<p class="note"><b>معيار الاقتراح:</b> ' + bidiRichText(c.criteria) + '</p>' +
      '<p class="note"><b>الافتراضات:</b> ' + bidiRichText(c.assumptions) + '</p>' +
      '<p class="note"><b>الحدود:</b> ' + bidiRichText(c.limits) + '</p>';
    const maxAbs = Math.max(1, ...c.scenarios.map(s => Math.abs(s.expectedNet || 0)));
    const rows = c.scenarios.map(s =>
      '<tr' + (s.id === 'proposed' ? ' class="intel-winner"' : '') + '><td><b>' +
      (s.id === 'proposed' ? '★ ' : '') + nameHtml(s.name) + '</b>' +
      '<small>' + bidiRichText(s.verdict) + '</small>' +
      '<small>' + bidiRichText(s.source) + '</small></td>' +
      '<td>' + (s.expectedNet == null ? 'غير محسوب' : money(s.expectedNet)) +
      (s.net == null ? '' : '<small><span class="nowrap">حتمي ' + money(s.net) + '</span></small>') +
      (s.deltaVsCurrent == null ? '' :
        '<small><span class="nowrap">فرق عن الحالي ' + signedHtml(s.deltaVsCurrent) + ' ج.م</span></small>') +
      (s.expectedNet == null ? '' :
        '<span class="cmp-track" aria-hidden="true"><span class="cmp-bar' +
        (s.expectedNet < 0 ? ' cmp-neg' : '') + '" style="width:' +
        Math.max(2, Math.abs(s.expectedNet) / maxAbs * 100).toFixed(1) + '%"></span></span>') +
      '</td>' +
      '<td><span class="nowrap">رسوم نسبية ' + arPctHtml(s.feePercent) + '</span>' +
      '<small><span class="nowrap">ثابتة ' + money(s.feeFixed) + '</span></small>' +
      '<small><span class="nowrap">شحن ' + money(s.shipping) + '</span></small>' +
      '<small><span class="nowrap">ربح وحدة ' +
      (s.profitUnit == null ? 'غير محسوب' : money(s.profitUnit)) + '</span></small></td>' +
      '<td>' + (s.lossProbability == null ? 'غير محسوب'
        : '<span class="nowrap">خسارة ' + arPctHtml(s.lossProbability) + '</span>' +
          '<small><span class="nowrap">نقد سالب ' + arPctHtml(s.cashNegativeProbability) + '</span></small>' +
          '<small><span class="nowrap">أسوأ ٥٪ ' + money(s.worst5Net) + '</span></small>') +
      '</td>' +
      '<td>' + (s.medianNet == null ? 'غير محسوب'
        : '<span class="nowrap">وسيط ' + money(s.medianNet) + '</span>') + '</td></tr>').join('');
    const dimLine = (label, dim, unit, deltaHtml) => '<p class="note"><b>' + label +
      ':</b> حالي ' + (unit === 'ج.م' ? money(dim.current) : arPctHtml(dim.current)) +
      '، أسابيع مسجلة ' + numHtml(dim.weeks) + ' من ' +
      numHtml(c.thresholds.minWeeks) + ' لازمة' +
      (dim.observedMean == null ? ' — لا مشاهدات بعد.'
        : '، مشاهد متوسط ' + (unit === 'ج.م' ? money(dim.observedMean) : arPctHtml(dim.observedMean)) +
          (dim.ci95 ? ' (ثقة ٩٥٪ ' +
            (unit === 'ج.م' ? money(dim.ci95.low) + '–' + money(dim.ci95.high)
              : arPctHtml(dim.ci95.low) + '–' + arPctHtml(dim.ci95.high)) + ')' : '') +
          (dim.proposed == null ? ' — لا اقتراح قبل اكتمال الأسابيع.'
            : '، ومقترح منكمش نحو مدخلاتك <b>' +
              (unit === 'ج.م' ? money(dim.proposed) : arPctHtml(dim.proposed)) +
              '</b> (' + deltaHtml + ').')) + '</p>';
    const flipLine = '<p class="note"><b>حدّا انقلاب الربح:</b> ' +
      (c.flip.feeIncreasePointsToZeroProfit == null
        ? 'ربح وحدتك غير موجب أصلًا فلا حد انقلاب موجب. '
        : 'زيادة رسوم نسبية +' + numHtml(c.flip.feeIncreasePointsToZeroProfit) +
          ' نقطة أو شحن +' + arPctHtml(c.flip.shippingIncreasePercentToZeroProfit) +
          ' تصفّر ربح وحدتك عند سعرك الحالي. ') +
      'كل نقطة رسوم إضافية تخصم ' + money(Math.abs(c.flip.netPerFeePoint)) +
      ' من صافيك الشهري، وكل جنيه شحن إضافي يخصم ' +
      money(Math.abs(c.flip.netPerShippingPound)) + ' عند طلبك الحالي.</p>';
    const weekRows = c.rows.map(r =>
      '<tr><td>' + esc(r.week) + '</td>' +
      '<td><span class="nowrap">' + numHtml(r.orders) + ' طلب</span></td>' +
      '<td>' + (r.feePercent == null ? 'بلا رسوم مسجلة' : arPctHtml(r.feePercent)) +
      '<small>' + esc(r.feeSource) + '</small></td>' +
      '<td>' + (r.feeFixed == null ? 'بلا ثابتة مسجلة' : money(r.feeFixed)) + '</td>' +
      '<td>' + (r.shipping == null ? 'بلا شحن مسجل' : money(r.shipping)) +
      '<small>' + esc(r.shippingSource) + '</small></td></tr>').join('');
    box.innerHTML = head +
      (c.status === 'insufficient'
        ? '<div class="empty-state"><b>لا معايرة مختلقة بعد</b><p>سجّل رسوم وشحن الأسبوع في التسجيل الأسبوعي — ' +
          numHtml(c.thresholds.minWeeks) +
          ' أسابيع لكل بُعد — وسيظهر مقترح من فعليّك هنا؛ سيناريوهات الحساسية حول مدخلاتك الحالية معروضة أسفل من الآن.</p>' +
          '<div class="actions"><a class="btn btn-primary btn-small" href="#/weekly">سجّل أسبوعك</a></div></div>'
        : '') +
      '<div class="intel-table-wrap" role="region" aria-label="حساسية الرسوم والشحن من فعليك الأسبوعي" tabindex="0">' +
      '<table class="intel-table cmp-table fees-shipping-table"><caption>صافي مدخلاتك الحالية مقابل حساسية رسوم نسبية ±٢ نقطة وشحن ±٢٥٪ والمقترح من أسابيعك المسجلة: صافي ورسوم وشحن وخسارة ونقد سالب (ج.م)</caption>' +
      '<thead><tr><th>السيناريو</th><th>صافي متوقع</th><th>رسوم وشحن</th><th>احتمال خسارة</th><th>وسيط</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>' +
      dimLine('الرسوم النسبية', c.feePercent, '٪',
        c.feePercent.deltaPoints == null ? '' :
          'فرق ' + signedHtml(c.feePercent.deltaPoints) + ' نقطة') +
      dimLine('الرسوم الثابتة للبيعة', c.feeFixed, 'ج.م',
        c.feeFixed.deltaPercent == null ? '' : 'فرق ' + signedPctHtml(c.feeFixed.deltaPercent)) +
      dimLine('الشحن للبيعة', c.shipping, 'ج.م',
        c.shipping.deltaPercent == null ? '' : 'فرق ' + signedPctHtml(c.shipping.deltaPercent)) +
      flipLine +
      (c.proposal
        ? '<p class="note ok"><b>اقتراح بموافقتك فقط:</b> ' +
          bidiRichText(c.proposal.instruction) + '</p>' : '') +
      (c.rows.length
        ? '<div class="intel-table-wrap" role="region" aria-label="أسابيعك المسجلة المستخدمة في حساسية الرسوم والشحن" tabindex="0">' +
          '<table class="intel-table cmp-table fees-shipping-weeks-table"><caption>أسابيعك المسجلة المستخدمة: طلبات ورسوم نسبية وثابتة وشحن للبيعة</caption>' +
          '<thead><tr><th>الأسبوع</th><th>طلبات</th><th>رسوم نسبية</th><th>رسوم ثابتة</th><th>شحن للبيعة</th></tr></thead>' +
          '<tbody>' + weekRows + '</tbody></table></div>' : '') +
      foot;
  }


  function renderPackagingAd(E, proj, plan) {
    const box = $('#intelPackagingAd'); if (!box || !E.packagingAdSensitivity) return;
    lastPackagingAd = E.packagingAdSensitivity(proj, plan, { weeklyEntries: weekly() });
    const c = lastPackagingAd;
    if (!c.valid) {
      box.innerHTML = '<div class="empty-state"><b>لا حساسية بعد</b><p>' + bidiRichText(c.note) + '</p></div>';
      return;
    }
    const money = n => '<bdi class="bidi-iso">' + numHtml(n) + ' ج.م</bdi>';
    const moneyExact = n => '<bdi class="bidi-iso">' + numExactHtml(n) + ' ج.م</bdi>';
    const cb = c.currentBase;
    const head = '<p class="note">' + bidiRichText(c.note) + ' تغليفك الحالي ' +
      moneyExact(cb.packaging) + ' وإعلانك ' + moneyExact(cb.adPerSale) +
      ' لكل بيعة وربح وحدتك ' + moneyExact(cb.profitUnit) +
      ' عند طلب ' + numHtml(cb.expectedDemand) + ' وحدة/شهر. كل سيناريو محاكاة ' +
      numHtml(c.trials) + ' احتمالًا بنفس البذرة.</p>';
    const foot = (c.cashExplanation ? '<p class="note"><b>تفسير النقد السالب:</b> ' + bidiRichText(c.cashExplanation) + '</p>' : '') +
      '<p class="note"><b>معيار الاقتراح:</b> ' + bidiRichText(c.criteria) + '</p>' +
      '<p class="note"><b>الافتراضات:</b> ' + bidiRichText(c.assumptions) + '</p>' +
      '<p class="note"><b>الحدود:</b> ' + bidiRichText(c.limits) + '</p>';
    const maxAbs = Math.max(1, ...c.scenarios.map(s => Math.abs(s.expectedNet || 0)));
    const rows = c.scenarios.map(s =>
      '<tr' + (s.id === 'proposed' ? ' class="intel-winner"' : '') + '><td><b>' +
      (s.id === 'proposed' ? '★ ' : '') + nameHtml(s.name) + '</b>' +
      '<small>' + bidiRichText(s.verdict) + '</small>' +
      '<small>' + bidiRichText(s.source) + '</small></td>' +
      '<td>' + (s.expectedNet == null ? 'غير محسوب' : money(s.expectedNet)) +
      (s.net == null ? '' : '<small><span class="nowrap">حتمي ' + money(s.net) + '</span></small>') +
      (s.deltaVsCurrent == null ? '' :
        '<small><span class="nowrap">فرق عن الحالي ' + signedHtml(s.deltaVsCurrent) + ' ج.م</span></small>') +
      (s.expectedNet == null ? '' :
        '<span class="cmp-track" aria-hidden="true"><span class="cmp-bar' +
        (s.expectedNet < 0 ? ' cmp-neg' : '') + '" style="width:' +
        Math.max(2, Math.abs(s.expectedNet) / maxAbs * 100).toFixed(1) + '%"></span></span>') +
      '</td>' +
      '<td><span class="nowrap">تغليف ' + moneyExact(s.packaging) + '</span>' +
      '<small><span class="nowrap">إعلان ' + moneyExact(s.adPerSale) + '</span></small>' +
      '<small><span class="nowrap">ربح وحدة ' +
      (s.profitUnit == null ? 'غير محسوب' : moneyExact(s.profitUnit)) + '</span></small></td>' +
      '<td>' + (s.lossProbability == null ? 'غير محسوب'
        : '<span class="nowrap">خسارة ' + arPctHtml(s.lossProbability) + '</span>' +
          '<small><span class="nowrap">نقد سالب ' + arPctHtml(s.cashNegativeProbability) + '</span></small>' +
          '<small><span class="nowrap">أسوأ ' + arPctHtml(5) + ' ' + money(s.worst5Net) + '</span></small>') +
      '</td>' +
      '<td>' + (s.medianNet == null ? 'غير محسوب'
        : '<span class="nowrap">وسيط ' + money(s.medianNet) + '</span>') + '</td></tr>').join('');
    const dimLine = (label, dim, deltaHtml) => '<p class="note"><b>' + label +
      ':</b> حالي ' + moneyExact(dim.current) +
      '، أسابيع مسجلة ' + numHtml(dim.weeks) + ' من ' +
      numHtml(c.thresholds.minWeeks) + ' لازمة' +
      (dim.observedMean == null ? ' — لا مشاهدات بعد.'
        : '، مشاهد متوسط ' + moneyExact(dim.observedMean) +
          (dim.ci95 ? ' (ثقة ' + arPctHtml(95) + ' ' +
            moneyExact(dim.ci95.low) + '–' + moneyExact(dim.ci95.high) + ')' : '') +
          (dim.proposed == null ? ' — لا اقتراح قبل اكتمال الأسابيع.'
            : '، ومقترح منكمش نحو مدخلاتك <b>' + moneyExact(dim.proposed) +
              '</b> (' + deltaHtml + ').')) + '</p>';
    const flipLine = '<p class="note"><b>حدّا انقلاب الربح:</b> ' +
      (c.flip.packagingIncreasePercentToZeroProfit == null &&
       c.flip.adIncreasePercentToZeroProfit == null
        ? 'ربح وحدتك غير موجب أصلًا أو التغليف والإعلان صفريان فلا حد انقلاب موجب. '
        : [c.flip.packagingIncreasePercentToZeroProfit == null ? null
             : 'زيادة تغليف +' + arPctHtml(c.flip.packagingIncreasePercentToZeroProfit),
           c.flip.adIncreasePercentToZeroProfit == null ? null
             : 'إعلان +' + arPctHtml(c.flip.adIncreasePercentToZeroProfit)]
            .filter(Boolean).join(' أو ') +
          ' تصفّر ربح وحدتك عند سعرك الحالي. ') +
      'كل جنيه تغليف إضافي يخصم ' + money(Math.abs(c.flip.netPerPackagingPound)) +
      ' من صافيك الشهري، وكل جنيه إعلان إضافي يخصم ' +
      money(Math.abs(c.flip.netPerAdPound)) + ' عند طلبك الحالي.</p>';
    const weekRows = c.rows.map(r =>
      '<tr><td>' + esc(r.week) + '</td>' +
      '<td><span class="nowrap">' + numHtml(r.orders) + ' طلب</span></td>' +
      '<td>' + (r.packaging == null ? 'بلا تغليف مسجل' : moneyExact(r.packaging)) +
      '<small>' + esc(r.packagingSource) + '</small></td>' +
      '<td>' + (r.adPerSale == null ? 'بلا إعلان مسجل' : moneyExact(r.adPerSale)) +
      '<small>' + esc(r.adSource) + '</small></td></tr>').join('');
    box.innerHTML = head +
      (c.status === 'insufficient'
        ? '<div class="empty-state"><b>لا معايرة مختلقة بعد</b><p>سجّل تغليف وإعلان الأسبوع في التسجيل الأسبوعي — ' +
          numHtml(c.thresholds.minWeeks) +
          ' أسابيع لكل بُعد — وسيظهر مقترح من فعليّك هنا؛ سيناريوهات الحساسية حول مدخلاتك الحالية معروضة أسفل من الآن.</p>' +
          '<div class="actions"><a class="btn btn-primary btn-small" href="#/weekly">سجّل أسبوعك</a></div></div>'
        : '') +
      '<div class="intel-table-wrap" role="region" aria-label="حساسية التغليف والإعلان لكل بيعة من فعليك الأسبوعي" tabindex="0">' +
      '<table class="intel-table cmp-table packaging-ad-table"><caption>صافي مدخلاتك الحالية مقابل حساسية تغليف ±٢٥٪ وإعلان لكل بيعة ±٢٥٪ والمقترح من أسابيعك المسجلة: صافي وتغليف وإعلان وخسارة ونقد سالب (ج.م)</caption>' +
      '<thead><tr><th>السيناريو</th><th>صافي متوقع</th><th>تغليف وإعلان</th><th>احتمال خسارة</th><th>وسيط</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>' +
      dimLine('التغليف للبيعة', c.packaging,
        c.packaging.deltaPercent == null ? '' : 'فرق ' + signedPctHtml(c.packaging.deltaPercent)) +
      dimLine('الإعلان لكل بيعة', c.adPerSale,
        c.adPerSale.deltaPercent == null ? '' : 'فرق ' + signedPctHtml(c.adPerSale.deltaPercent)) +
      flipLine +
      (c.proposal
        ? '<p class="note ok"><b>اقتراح بموافقتك فقط:</b> ' +
          bidiRichText(c.proposal.instruction) + '</p>' : '') +
      (c.rows.length
        ? '<div class="intel-table-wrap" role="region" aria-label="أسابيعك المسجلة المستخدمة في حساسية التغليف والإعلان" tabindex="0">' +
          '<table class="intel-table cmp-table packaging-ad-weeks-table"><caption>أسابيعك المسجلة المستخدمة: طلبات وتغليف وإعلان لكل بيعة</caption>' +
          '<thead><tr><th>الأسبوع</th><th>طلبات</th><th>تغليف للبيعة</th><th>إعلان لكل بيعة</th></tr></thead>' +
          '<tbody>' + weekRows + '</tbody></table></div>' : '') +
      foot;
  }


  function renderFixedMarketing(E, proj, plan) {
    const box = $('#intelFixedMarketing'); if (!box || !E.fixedMarketingSensitivity) return;
    lastFixedMarketing = E.fixedMarketingSensitivity(proj, plan, { weeklyEntries: weekly() });
    const c = lastFixedMarketing;
    if (!c.valid) {
      box.innerHTML = '<div class="empty-state"><b>لا حساسية بعد</b><p>' + bidiRichText(c.note) + '</p></div>';
      return;
    }
    const money = n => '<bdi class="bidi-iso">' + numHtml(n) + ' ج.م</bdi>';
    const moneyExact = n => '<bdi class="bidi-iso">' + numExactHtml(n) + ' ج.م</bdi>';
    const cb = c.currentBase;
    const head = '<p class="note">' + bidiRichText(c.note) + ' ثابتك الشهري الحالي ' +
      moneyExact(cb.fixedMonthly) + ' وتسويقك ' + moneyExact(cb.marketingBudget) +
      ' شهريًا وربح وحدتك ' + moneyExact(cb.profitUnit) +
      ' عند طلب ' + numHtml(cb.expectedDemand) + ' وحدة/شهر. كل سيناريو محاكاة ' +
      numHtml(c.trials) + ' احتمالًا بنفس البذرة.</p>';
    const foot = (c.cashExplanation ? '<p class="note"><b>تفسير النقد السالب:</b> ' + bidiRichText(c.cashExplanation) + '</p>' : '') +
      '<p class="note"><b>معيار الاقتراح:</b> ' + bidiRichText(c.criteria) + '</p>' +
      '<p class="note"><b>الافتراضات:</b> ' + bidiRichText(c.assumptions) + '</p>' +
      '<p class="note"><b>الحدود:</b> ' + bidiRichText(c.limits) + '</p>';
    const maxAbs = Math.max(1, ...c.scenarios.map(s => Math.abs(s.expectedNet || 0)));
    const rows = c.scenarios.map(s =>
      '<tr' + (s.id === 'proposed' ? ' class="intel-winner"' : '') + '><td><b>' +
      (s.id === 'proposed' ? '★ ' : '') + nameHtml(s.name) + '</b>' +
      '<small>' + bidiRichText(s.verdict) + '</small>' +
      '<small>' + bidiRichText(s.source) + '</small></td>' +
      '<td>' + money(s.expectedNet) +
      '<small><span class="nowrap">حتمي ' + money(s.net) + '</span></small>' +
      '<small><span class="nowrap">فرق عن الحالي ' + signedHtml(s.deltaVsCurrent) + ' ج.م</span></small>' +
      '<span class="cmp-track" aria-hidden="true"><span class="cmp-bar' +
      (s.expectedNet < 0 ? ' cmp-neg' : '') + '" style="width:' +
      Math.max(2, Math.abs(s.expectedNet) / maxAbs * 100).toFixed(1) + '%"></span></span>' +
      '</td>' +
      '<td><span class="nowrap">ثابت ' + moneyExact(s.fixedMonthly) + '</span>' +
      '<small><span class="nowrap">تسويق ' + moneyExact(s.marketingBudget) + '</span></small>' +
      '<small><span class="nowrap">طلب متوقع ' + numExactHtml(s.expectedDemand) + ' وحدة/شهر</span></small></td>' +
      '<td><span class="nowrap">خسارة ' + arPctHtml(s.lossProbability) + '</span>' +
      '<small><span class="nowrap">نقد سالب ' + arPctHtml(s.cashNegativeProbability) + '</span></small>' +
      '<small><span class="nowrap">أسوأ ' + arPctHtml(5) + ' ' + money(s.worst5Net) + '</span></small>' +
      '</td>' +
      '<td><span class="nowrap">وسيط ' + money(s.medianNet) + '</span></td></tr>').join('');
    const dimLine = (label, dim, deltaHtml) => '<p class="note"><b>' + label +
      ':</b> حالي ' + moneyExact(dim.current) +
      '، أسابيع مسجلة ' + numHtml(dim.weeks) + ' من ' +
      numHtml(c.thresholds.minWeeks) + ' لازمة' +
      (dim.observedMean == null ? ' — لا مشاهدات بعد.'
        : '، مشاهد متوسط شهري معادل ' + moneyExact(dim.observedMean) +
          (dim.ci95 ? ' (ثقة ' + arPctHtml(95) + ' ' +
            moneyExact(dim.ci95.low) + '–' + moneyExact(dim.ci95.high) + ')' : '') +
          (dim.proposed == null ? ' — لا اقتراح قبل اكتمال الأسابيع.'
            : '، ومقترح منكمش نحو مدخلاتك <b>' + moneyExact(dim.proposed) +
              '</b> (' + deltaHtml + ').')) + '</p>';
    const flipLine = '<p class="note"><b>حدّا انقلاب الصافي:</b> ' +
      (c.flip.fixedIncreasePercentToZeroNet == null
        ? 'لا حد ثابت موجب (صافي غير موجب أو ثابت صفري). '
        : 'زيادة ثابت +' + arPctHtml(c.flip.fixedIncreasePercentToZeroNet) +
          ' تصفّر صافيك الشهري. ') +
      (c.flip.marketingIncreasePercentToZeroNet == null
        ? 'زيادة تسويق لا تصفّر صافيك داخل حد الخطة المعلن (مضاعف تسويق حتى ' +
          numHtml(4) + ' أضعاف الأساس). '
        : 'زيادة تسويق +' + arPctHtml(c.flip.marketingIncreasePercentToZeroNet) +
          ' تصفّره بمنحنى الاستجابة المعلن. ') +
      'طلب التعادل ' + numExactHtml(c.flip.breakEvenDemand) +
      ' وحدة/شهر، وكل جنيه ثابت إضافي يخصم ' + money(1) +
      ' من صافيك، وأثر جنيه تسويق إضافي عند الحالي ' +
      signedExactHtml(c.flip.netPerMarketingPound) + ' ج.م بعد استجابة الطلب المعلنة.</p>';
    const weekRows = c.rows.map(r =>
      '<tr><td>' + esc(r.week) + '</td>' +
      '<td>' + (r.fixedMonthly == null ? 'بلا ثابت مسجل' : moneyExact(r.fixedMonthly)) +
      '<small>' + esc(r.fixedSource) + '</small></td>' +
      '<td>' + (r.marketingMonthly == null ? 'بلا تسويق مسجل' : moneyExact(r.marketingMonthly)) +
      '<small>' + esc(r.marketingSource) + '</small></td></tr>').join('');
    box.innerHTML = head +
      (c.status === 'insufficient'
        ? '<div class="empty-state"><b>لا معايرة مختلقة بعد</b><p>سجّل ثابت وتسويق الأسبوع في التسجيل الأسبوعي — ' +
          numHtml(c.thresholds.minWeeks) +
          ' أسابيع لكل بُعد — وسيظهر مقترح من فعليّك هنا؛ سيناريوهات الحساسية حول مدخلاتك الحالية معروضة أسفل من الآن.</p>' +
          '<div class="actions"><a class="btn btn-primary btn-small" href="#/weekly">سجّل أسبوعك</a></div></div>'
        : '') +
      '<div class="intel-table-wrap" role="region" aria-label="حساسية الثابت الشهري والتسويق من فعليك الأسبوعي" tabindex="0">' +
      '<table class="intel-table cmp-table fixed-marketing-table"><caption>صافي مدخلاتك الحالية مقابل حساسية ثابت ±٢٥٪ وتسويق ±٢٥٪ والمقترح من أسابيعك المسجلة: صافي وثابت وتسويق وطلب وخسارة ونقد سالب (ج.م)</caption>' +
      '<thead><tr><th>السيناريو</th><th>صافي متوقع</th><th>ثابت وتسويق</th><th>احتمال خسارة</th><th>وسيط</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>' +
      dimLine('الثابت الشهري', c.fixedMonthly,
        c.fixedMonthly.deltaPercent == null ? '' : 'فرق ' + signedPctHtml(c.fixedMonthly.deltaPercent)) +
      dimLine('التسويق الشهري', c.marketingBudget,
        c.marketingBudget.deltaPercent == null ? '' : 'فرق ' + signedPctHtml(c.marketingBudget.deltaPercent)) +
      flipLine +
      (c.proposal
        ? '<p class="note ok"><b>اقتراح بموافقتك فقط:</b> ' +
          bidiRichText(c.proposal.instruction) + '</p>' : '') +
      (c.rows.length
        ? '<div class="intel-table-wrap" role="region" aria-label="أسابيعك المسجلة المستخدمة في حساسية الثابت والتسويق" tabindex="0">' +
          '<table class="intel-table cmp-table fixed-marketing-weeks-table"><caption>أسابيعك المسجلة المستخدمة: ثابت وتسويق بمعادل شهري</caption>' +
          '<thead><tr><th>الأسبوع</th><th>ثابت شهري معادل</th><th>تسويق شهري معادل</th></tr></thead>' +
          '<tbody>' + weekRows + '</tbody></table></div>' : '') +
      foot;
  }

  function renderCapitalReserve(E, proj, plan) {
    const box = $('#intelCapitalReserve'); if (!box || !E.capitalReserveSensitivity) return;
    lastCapitalReserve = E.capitalReserveSensitivity(proj, plan, { weeklyEntries: weekly() });
    const c = lastCapitalReserve;
    if (!c.valid) {
      box.innerHTML = '<div class="empty-state"><b>لا حساسية بعد</b><p>' + bidiRichText(c.note) + '</p></div>';
      return;
    }
    const money = n => '<bdi class="bidi-iso">' + numHtml(n) + ' ج.م</bdi>';
    const moneyExact = n => '<bdi class="bidi-iso">' + numExactHtml(n) + ' ج.م</bdi>';
    const cb = c.currentBase;
    const head = '<p class="note">' + bidiRichText(c.note) + ' رأس مالك الحالي ' +
      moneyExact(cb.capital) + ' واحتياطيّك المعلن ' + moneyExact(cb.reserve) +
      ' وخروجك الشهري قبل الإيراد ' + moneyExact(cb.monthlyOutflow) +
      ' عند طلب ' + numHtml(cb.expectedDemand) + ' وحدة/شهر. الربح ثابت في كل السيناريوهات — رأس المال والاحتياطي يغيّران السيولة فقط. كل سيناريو محاكاة ' +
      numHtml(c.trials) + ' احتمالًا بنفس البذرة.</p>';
    const foot = (c.cashExplanation ? '<p class="note"><b>تفسير النقد السالب:</b> ' + bidiRichText(c.cashExplanation) + '</p>' : '') +
      '<p class="note"><b>معيار الاقتراح:</b> ' + bidiRichText(c.criteria) + '</p>' +
      '<p class="note"><b>الافتراضات:</b> ' + bidiRichText(c.assumptions) + '</p>' +
      '<p class="note"><b>الحدود:</b> ' + bidiRichText(c.limits) + '</p>';
    const maxCashNeg = Math.max(1, ...c.scenarios.map(s => s.cashNegativeProbability || 0));
    const rows = c.scenarios.map(s =>
      '<tr' + (s.id === 'proposed' ? ' class="intel-winner"' : '') + '><td><b>' +
      (s.id === 'proposed' ? '★ ' : '') + nameHtml(s.name) + '</b>' +
      '<small>' + bidiRichText(s.verdict) + '</small>' +
      '<small>' + bidiRichText(s.source) + '</small></td>' +
      '<td><span class="nowrap">نقد سالب ' + arPctHtml(s.cashNegativeProbability) + '</span>' +
      '<small><span class="nowrap">فرق عن الحالي ' + signedExactHtml(s.cashNegDeltaPoints) + ' نقطة</span></small>' +
      '<small><span class="nowrap">خسارة ' + arPctHtml(s.lossProbability) + '</span></small>' +
      '<span class="cmp-track" aria-hidden="true"><span class="cmp-bar cmp-neg" style="width:' +
      Math.max(2, s.cashNegativeProbability / maxCashNeg * 100).toFixed(1) + '%"></span></span>' +
      '</td>' +
      '<td><span class="nowrap">رأس مال ' + moneyExact(s.capital) + '</span>' +
      '<small><span class="nowrap">احتياطي ' + moneyExact(s.reserve) + '</span></small>' +
      '<small><span class="nowrap">متاح ' + moneyExact(s.available) + '</span></small></td>' +
      '<td><span class="nowrap">تغطية ' +
      (s.coverageMonths == null ? 'غير محسوبة' : numExactHtml(s.coverageMonths) + ' شهر') + '</span>' +
      '<small><span class="nowrap">عجز خروج ' + moneyExact(s.shortfall) + '</span></small>' +
      '<small><span class="nowrap">صافي ' + money(s.net) + '</span></small></td>' +
      '<td>أدنى نقد وسيط ' + money(s.medianMinCash) +
      '<small>أسوأ ' + arPctHtml(5) + ' ' + money(s.worst5MinCash) + '</small></td></tr>').join('');
    const dimLine = (label, dim, deltaHtml) => '<p class="note"><b>' + label +
      ':</b> حالي ' + moneyExact(dim.current) +
      '، أسابيع مسجلة ' + numHtml(dim.weeks) + ' من ' +
      numHtml(c.thresholds.minWeeks) + ' لازمة' +
      (dim.observedMean == null ? ' — لا مشاهدات بعد.'
        : '، مشاهد متوسط ' + moneyExact(dim.observedMean) +
          (dim.ci95 ? ' (ثقة ' + arPctHtml(95) + ' ' +
            moneyExact(dim.ci95.low) + '–' + moneyExact(dim.ci95.high) + ')' : '') +
          (dim.proposed == null ? ' — لا اقتراح قبل اكتمال الأسابيع.'
            : '، ومقترح منكمش نحو مدخلاتك <b>' + moneyExact(dim.proposed) +
              '</b>' + (deltaHtml ? ' (' + deltaHtml + ')' : '') + '.')) + '</p>';
    const flipLine = '<p class="note"><b>عتبات السيولة:</b> احتياطي يغطي خروج ما قبل الإيراد ' +
      moneyExact(c.flip.reserveToCoverOutflow) +
      ' فوق رأس مالك الحالي، ومتاح لاحتمال نقد سالب ' + arPctHtml(10) +
      ' أو أقل ' + moneyExact(c.flip.availableForCashNeg10) +
      ' (إضافي لازم ' + moneyExact(c.flip.extraForCashNeg10) + ')' +
      '، وتغطيتك الحالية ' +
      (c.flip.coverageMonthsCurrent == null ? 'غير محسوبة'
        : numExactHtml(c.flip.coverageMonthsCurrent) + ' شهر التزامات') +
      '، وطلب التعادل ' + numExactHtml(c.flip.breakEvenDemand) + ' وحدة/شهر.</p>';
    const weekRows = c.rows.map(r =>
      '<tr><td>' + esc(r.week) + '</td>' +
      '<td>' + (r.capital == null ? 'بلا رأس مال مسجل' : moneyExact(r.capital)) +
      '<small>' + esc(r.capitalSource) + '</small></td>' +
      '<td>' + (r.reserve == null ? 'بلا احتياطي مسجل' : moneyExact(r.reserve)) +
      '<small>' + esc(r.reserveSource) + '</small></td></tr>').join('');
    box.innerHTML = head +
      (c.status === 'insufficient'
        ? '<div class="empty-state"><b>لا معايرة مختلقة بعد</b><p>سجّل رأس مال/نقد واحتياطي الأسبوع في التسجيل الأسبوعي — ' +
          numHtml(c.thresholds.minWeeks) +
          ' أسابيع لكل بُعد — وسيظهر مقترح من فعليّك هنا؛ سيناريوهات الحساسية حول مدخلاتك الحالية معروضة أسفل من الآن.</p>' +
          '<div class="actions"><a class="btn btn-primary btn-small" href="#/weekly">سجّل أسبوعك</a></div></div>'
        : '') +
      '<div class="intel-table-wrap" role="region" aria-label="حساسية رأس المال والاحتياطي من فعليك الأسبوعي" tabindex="0">' +
      '<table class="intel-table cmp-table capital-reserve-table"><caption>سيولة مدخلاتك الحالية مقابل حساسية رأس مال ±٢٥٪ واحتياطي ±٢٥٪ والمقترح من أسابيعك المسجلة: نقد سالب ورأس مال واحتياطي وتغطية وأدنى نقد (ج.م)، والربح ثابت</caption>' +
      '<thead><tr><th>السيناريو</th><th>احتمال نقد سالب</th><th>رأس مال واحتياطي</th><th>تغطية</th><th>أدنى نقد</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>' +
      dimLine('رأس المال', c.capital,
        c.capital.deltaPercent == null ? '' : 'فرق ' + signedPctHtml(c.capital.deltaPercent)) +
      dimLine('الاحتياطي النقدي', c.reserve,
        c.reserve.deltaPercent == null ? '' : 'فرق ' + signedPctHtml(c.reserve.deltaPercent)) +
      flipLine +
      (c.proposal
        ? '<p class="note ok"><b>اقتراح بموافقتك فقط:</b> ' +
          bidiRichText(c.proposal.instruction) + '</p>' : '') +
      (c.rows.length
        ? '<div class="intel-table-wrap" role="region" aria-label="أسابيعك المسجلة المستخدمة في حساسية رأس المال والاحتياطي" tabindex="0">' +
          '<table class="intel-table cmp-table capital-reserve-weeks-table"><caption>أسابيعك المسجلة المستخدمة: رأس مال واحتياطي كما سجلتهما</caption>' +
          '<thead><tr><th>الأسبوع</th><th>رأس مال/نقد متاح</th><th>احتياطي منفصل</th></tr></thead>' +
          '<tbody>' + weekRows + '</tbody></table></div>' : '') +
      foot;
  }


  function renderStockLead(E, proj, plan) {
    const box = $('#intelStockLead'); if (!box || !E.stockLeadSensitivity) return;
    lastStockLead = E.stockLeadSensitivity(proj, plan, { weeklyEntries: weekly() });
    const c = lastStockLead;
    if (!c.valid) {
      box.innerHTML = '<div class="empty-state"><b>لا حساسية بعد</b><p>' + bidiRichText(c.note) + '</p></div>';
      return;
    }
    const money = n => '<bdi class="bidi-iso">' + numHtml(n) + ' ج.م</bdi>';
    const moneyExact = n => '<bdi class="bidi-iso">' + numExactHtml(n) + ' ج.م</bdi>';
    const cb = c.currentBase;
    const head = '<p class="note">' + bidiRichText(c.note) + ' مخزونك الحالي ' +
      numExactHtml(cb.stock) + ' وحدة ومهلتك ' + numExactHtml(cb.leadTimeDays) +
      ' يوم وربح وحدتك ' + moneyExact(cb.profitUnit) +
      ' عند طلب ' + numHtml(cb.expectedDemand) + ' وحدة/شهر. كل سيناريو محاكاة ' +
      numHtml(c.trials) + ' احتمالًا بنفس البذرة.</p>';
    const foot = (c.cashExplanation ? '<p class="note"><b>تفسير النقد السالب:</b> ' + bidiRichText(c.cashExplanation) + '</p>' : '') +
      '<p class="note"><b>معيار الاقتراح:</b> ' + bidiRichText(c.criteria) + '</p>' +
      '<p class="note"><b>الافتراضات:</b> ' + bidiRichText(c.assumptions) + '</p>' +
      '<p class="note"><b>الحدود:</b> ' + bidiRichText(c.limits) + '</p>';
    const maxAbs = Math.max(1, ...c.scenarios.map(s => Math.abs(s.expectedNet || 0)));
    const rows = c.scenarios.map(s =>
      '<tr' + (s.id === 'proposed' ? ' class="intel-winner"' : '') + '><td><b>' +
      (s.id === 'proposed' ? '★ ' : '') + nameHtml(s.name) + '</b>' +
      '<small>' + bidiRichText(s.verdict) + '</small>' +
      '<small>' + bidiRichText(s.source) + '</small></td>' +
      '<td>' + money(s.expectedNet) +
      '<small><span class="nowrap">حتمي ' + money(s.net) + '</span></small>' +
      '<small><span class="nowrap">فرق عن الحالي ' + signedHtml(s.deltaVsCurrent) + ' ج.م</span></small>' +
      '<span class="cmp-track" aria-hidden="true"><span class="cmp-bar' +
      (s.expectedNet < 0 ? ' cmp-neg' : '') + '" style="width:' +
      Math.max(2, Math.abs(s.expectedNet) / maxAbs * 100).toFixed(1) + '%"></span></span>' +
      '</td>' +
      '<td><span class="nowrap">مخزون ' + numExactHtml(s.stock) + ' وحدة</span>' +
      '<small><span class="nowrap">مهلة ' + numExactHtml(s.leadTimeDays) + ' يوم</span></small>' +
      '<small><span class="nowrap">تغطية ' +
      (s.daysCover == null ? 'غير محسوبة' : numExactHtml(s.daysCover) + ' يوم') + '</span></small>' +
      '<small><span class="nowrap">إعادة طلب ' + numHtml(s.reorderPoint) + ' وحدة</span></small></td>' +
      '<td><span class="nowrap">نفاد ' + arPctHtml(s.stockoutProbability) + '</span>' +
      '<small><span class="nowrap">عجز متوقع ' + numExactHtml(s.expectedShortage) + ' وحدة</span></small>' +
      '<small><span class="nowrap">خسارة ' + arPctHtml(s.lossProbability) + '</span></small>' +
      '<small><span class="nowrap">نقد سالب ' + arPctHtml(s.cashNegativeProbability) + '</span></small></td>' +
      '<td>وسيط ' + money(s.medianNet) +
      '<small>أسوأ ' + arPctHtml(5) + ' ' + money(s.worst5Net) + '</small></td></tr>').join('');
    const dimLine = (label, dim, unit, deltaHtml) => '<p class="note"><b>' + label +
      ':</b> حالي ' + numExactHtml(dim.current) + ' ' + unit +
      '، أسابيع مسجلة ' + numHtml(dim.weeks) + ' من ' +
      numHtml(c.thresholds.minWeeks) + ' لازمة' +
      (dim.observedMean == null ? ' — لا مشاهدات بعد.'
        : '، مشاهد متوسط ' + numExactHtml(dim.observedMean) + ' ' + unit +
          (dim.ci95 ? ' (ثقة ' + arPctHtml(95) + ' ' +
            numExactHtml(dim.ci95.low) + '–' + numExactHtml(dim.ci95.high) + ')' : '') +
          (dim.proposed == null ? ' — لا اقتراح قبل اكتمال الأسابيع.'
            : '، ومقترح منكمش نحو مدخلاتك <b>' + numExactHtml(dim.proposed) +
              ' ' + unit + '</b>' + (deltaHtml ? ' (' + deltaHtml + ')' : '') + '.')) + '</p>';
    const flipLine = '<p class="note"><b>عتبات الخدمة:</b> مخزون لازم لمستوى خدمة ' +
      arPctHtml(c.flip.serviceLevelPercent) + ' عند مهلتك الحالية ' +
      numHtml(c.flip.stockForService) + ' وحدة (إضافي لازم ' +
      numHtml(c.flip.extraStockForService) + ' وحدة)، وأطول مهلة يتحملها مخزونك الحالي ' +
      (c.flip.maxLeadForService == null ? 'غير محسوبة'
        : numExactHtml(c.flip.maxLeadForService) + ' يوم') +
      ' عند المستوى نفسه، ونقطة إعادة طلبك الحالية ' +
      numHtml(c.flip.reorderPointCurrent) + ' وحدة بعد ' +
      numExactHtml(c.flip.daysUntilReorderCurrent) +
      ' يوم بالطلب الحالي، وقيمة مخزونك المربوطة ' + moneyExact(c.flip.stockValueCurrent) + '.</p>';
    const weekRows = c.rows.map(r =>
      '<tr><td>' + esc(r.week) + '</td>' +
      '<td>' + (r.stock == null ? 'بلا مخزون مسجل' : numExactHtml(r.stock) + ' وحدة') +
      '<small>' + esc(r.stockSource) + '</small></td>' +
      '<td>' + (r.leadTimeDays == null ? 'بلا مهلة مسجلة' : numExactHtml(r.leadTimeDays) + ' يوم') +
      '<small>' + esc(r.leadSource) + '</small></td></tr>').join('');
    box.innerHTML = head +
      (c.status === 'insufficient'
        ? '<div class="empty-state"><b>لا معايرة مختلقة بعد</b><p>سجّل مخزون ومهلة الأسبوع في التسجيل الأسبوعي — ' +
          numHtml(c.thresholds.minWeeks) +
          ' أسابيع لكل بُعد — وسيظهر مقترح من فعليّك هنا؛ سيناريوهات الحساسية حول مدخلاتك الحالية معروضة أسفل من الآن.</p>' +
          '<div class="actions"><a class="btn btn-primary btn-small" href="#/weekly">سجّل أسبوعك</a></div></div>'
        : '') +
      '<div class="intel-table-wrap" role="region" aria-label="حساسية المخزون الحالي ومهلة التوريد من فعليك الأسبوعي" tabindex="0">' +
      '<table class="intel-table cmp-table stock-lead-table"><caption>صافي مدخلاتك الحالية مقابل حساسية مخزون ±٢٥٪ ومهلة توريد ±٢٥٪ والمقترح من أسابيعك المسجلة: صافي ومخزون ومهلة واحتمال نفاد ووسيط (ج.م ووحدة ويوم)</caption>' +
      '<thead><tr><th>السيناريو</th><th>صافي متوقع</th><th>مخزون ومهلة</th><th>احتمال نفاد</th><th>وسيط</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>' +
      dimLine('المخزون الحالي', c.stock, 'وحدة',
        c.stock.deltaPercent == null ? '' : 'فرق ' + signedPctHtml(c.stock.deltaPercent)) +
      dimLine('مهلة التوريد', c.leadTimeDays, 'يوم',
        c.leadTimeDays.deltaPercent == null ? '' : 'فرق ' + signedPctHtml(c.leadTimeDays.deltaPercent)) +
      flipLine +
      (c.proposal
        ? '<p class="note ok"><b>اقتراح بموافقتك فقط:</b> ' +
          bidiRichText(c.proposal.instruction) + '</p>' : '') +
      (c.rows.length
        ? '<div class="intel-table-wrap" role="region" aria-label="أسابيعك المسجلة المستخدمة في حساسية المخزون والمهلة" tabindex="0">' +
          '<table class="intel-table cmp-table stock-lead-weeks-table"><caption>أسابيعك المسجلة المستخدمة: مخزون ومهلة كما سجلتهما</caption>' +
          '<thead><tr><th>الأسبوع</th><th>مخزون حالي</th><th>مهلة توريد</th></tr></thead>' +
          '<tbody>' + weekRows + '</tbody></table></div>' : '') +
      foot;
  }


  function renderOnePager(E, proj, plan) {
    const box = $('#intelOnePager'); if (!box || !E.funderOnePager) return;
    lastOnePager = E.funderOnePager(proj, plan, { summary: lastSummary, weeklyEntries: weekly(),
      goalMonthlyNet: goalValue(), business: proj.business || proj.name || 'مشروعي' });
    const op = lastOnePager;
    if (!op.valid) {
      box.innerHTML = '<div class="empty-state"><b>لا عرض بعد</b><p>' + bidiRichText(op.note) + '</p></div>';
      return;
    }
    const money = n => '<span class="nowrap">' + numHtml(n) + ' ج.م</span>';
    const kpis = [
      ['صافي شهري متوقع', money(op.expectedNet)],
      ['إيراد شهري متوقع', money(op.revenue)],
      ['وسيط المحاكاة', money(op.summary.netP50)],
      ['احتياطي لازم', money(op.planActual.pinch.reserveRecommended)],
    ].map(([k, v]) => '<article class="onepager-kpi"><span>' + k + '</span><b>' + v + '</b></article>').join('');
    const pct2 = n => '<span class="signed-num" dir="ltr">' +
      esc(toArDigits(Number(n).toFixed(2))) + '٪</span>';
    const sections = op.sections.map(sec =>
      '<section class="onepager-sec"><h4>' + arRichText(sec.title) + '</h4><table class="onepager-table"><tbody>' +
      sec.rows.map(r => '<tr><th scope="row">' + arRichText(r.label) + '</th><td>' +
        (r.value == null ? 'لا يوجد' : r.unit === '%' ? pct2(r.value)
          : '<span class="nowrap">' + numHtml(r.value) + ' ' + esc(r.unit) + '</span>') +
        (r.detail ? '<small>' + arRichText(r.detail) + '</small>' : '') + '</td></tr>').join('') +
      '</tbody></table></section>').join('');
    box.innerHTML =
      '<div class="onepager-sheet" id="onePagerSheet">' +
      '<header class="onepager-head"><div><h4 class="onepager-print-title">عرض ممول — صفحة واحدة</h4><p>اسم المشروع كما أدخلته: <b>' + esc(op.business) + '</b>' +
      ' · كل الأرقام بالجنيه المصري ما لم تُذكر وحدة أخرى</p></div>' +
      '<span class="badge badge-gold">قراري Qarari</span></header>' +
      '<div class="onepager-kpis">' + kpis + '</div><div class="onepager-sections">' + sections + '</div>' +
      '<section class="onepager-sec"><h4>مخاطر معلنة</h4>' +
      (op.risks.length ? '<ul class="onepager-risks">' + op.risks.map(r => '<li>' + arRichText(r) + '</li>').join('') + '</ul>'
        : '<p class="note ok">لا مخاطر فوق العتبات المعلنة في هذا التحليل.</p>') + '</section>' +
      '<p class="note"><b>الافتراضات:</b> ' + arRichText(op.assumptions) + '</p>' +
      '<p class="note"><b>الحدود:</b> ' + arRichText(op.limits) + '</p></div>' +
      '<div class="actions onepager-actions">' +
      '<button class="btn btn-primary btn-small" id="onePagerPrintBtn" type="button">اطبع / احفظ PDF</button>' +
      '<button class="btn btn-ghost btn-small" id="onePagerCopyBtn" type="button">انسخ العرض نصًا</button></div>' +
      '<p class="note">' + bidiRichText(op.note) + '</p>';
    const printBtn = $('#onePagerPrintBtn');
    if (printBtn) printBtn.addEventListener('click', () => {
      document.body.classList.add('print-onepager');
      const done = () => { document.body.classList.remove('print-onepager'); window.removeEventListener('afterprint', done); };
      window.addEventListener('afterprint', done);
      window.print();
      setTimeout(done, 1000);
    });
    const copyBtn = $('#onePagerCopyBtn');
    if (copyBtn) copyBtn.addEventListener('click', async () => {
      const st = $('#intelStatus');
      try { await navigator.clipboard.writeText(onePagerText(lastOnePager)); if (st) st.textContent = 'اتنسخ العرض الممول نصًا — الصقه في مستند أو رسالة.'; }
      catch (_) { if (st) st.textContent = 'النسخ غير متاح هنا — استخدم الطباعة أو مذكرة القرار.'; }
    });
  }

  async function runIntel() {
    const status = $('#intelStatus'), out = $('#intelExplain'), tor = $('#intelTornado');
    if (!status || !out) return;
    status.textContent = 'جارٍ تشغيل المحاكاة على جهازك…';
    status.className = 'note intel-loading';
    const ok = await ensureSim();
    const p = project();
    if (!ok || !root.SimEngine || !num(p.sellPrice || p.price)) {
      status.className = 'note intel-error';
      status.textContent = !num(p.sellPrice || p.price)
        ? 'لا نموذج مشروع بعد: املأ تقرير المشروع أولًا ثم ارجع هنا — الشرح يحتاج أرقامك الحقيقية.'
        : 'تعذّر تحميل محرك المحاكاة — حدّث الصفحة وحاول مجددًا.';
      out.innerHTML = '<div class="empty-state"><b>لا نتيجة بعد</b><p>' + esc(status.textContent) + '</p><a class="btn btn-primary btn-small" href="#/report">افتح تقرير المشروع</a></div>';
      renderGuard(); renderAlerts(); renderScenarios(); renderPlan([]); renderGoal();
      return;
    }
    try {
      const E = root.SimEngine;
      const plan = E.currentPlan(p);
      const adv = E.advancedProbability(p, plan, null, { trials: 100000, weeklyEntries: weekly(), goalMonthlyNet: goalValue() });
      lastSummary = adv.summary;
      const known = Object.values(p).filter(v => v !== '' && v != null && v !== 'مش عارف').length;
      lastMeta = { trials: adv.trials, weeklyObservations: (adv.calibration.observations && adv.calibration.observations.weeks) || 0, knownFields: known, totalFields: Math.max(known, 12) };
      const exp = explainProbability(lastSummary, lastMeta);
      out.innerHTML = '<p class="intel-verdict">' + bidiRichText(exp.verdict) + '</p>' +
        '<div class="intel-confidence" role="img" aria-label="ثقة النموذج ' + exp.confidence.score + ' من 100"><span>ثقة النموذج: <b>' + esc(exp.confidence.grade) + ' (' + toArDigits(exp.confidence.score) + '/' + toArDigits(100) + ')</b></span><span class="intel-meter"><i style="width:' + exp.confidence.score + '%"></i></span><small>' + bidiRichText(exp.confidence.reasons.join('؛ ')) + '</small></div>' +
        '<ul class="intel-lines">' + exp.lines.map(x => '<li>' + bidiRichText(x) + '</li>').join('') + '</ul>';
      // حساسية ماذا-لو: صافي متوقع عند ±10% لكل عامل
      const base = E.expectedMonthlyNet(p, plan);
      const variants = [
        { id: 'price', label: 'السعر', f: k => Object.assign({}, plan, { priceFactor: (plan.priceFactor || 1) * k }) },
        { id: 'marketing', label: 'صرف التسويق', f: k => Object.assign({}, plan, { marketingMult: (plan.marketingMult || 1) * k }) },
        { id: 'stock', label: 'تغطية المخزون', f: k => Object.assign({}, plan, { coverDays: Math.max(1, (plan.coverDays || 30) * k) }) },
      ].map(v => ({ id: v.id, label: v.label,
        lowNet: E.expectedMonthlyNet(p, v.f(0.9)), highNet: E.expectedMonthlyNet(p, v.f(1.1)) })).filter(v => v.lowNet > -1e8 && v.highNet > -1e8);
      lastTornado = tornadoSensitivity(base, variants);
      if (tor) {
        const max = Math.max(1, ...lastTornado.rows.map(r => r.swing));
        const swingChart = root.PlatformCore && root.PlatformCore.chartBarsSvg
          ? '<figure class="chart-card">' + root.PlatformCore.chartBarsSvg(lastTornado.rows.map(r => ({ label: r.label, value: Math.round(r.swing), color: '#22d3ee' })), { title: 'مدى تأرجح الصافي عند ±١٠٪', unit: 'ج.م', legend: [{ label: 'مدى التأرجح', color: '#22d3ee' }] }) + '</figure>'
          : '';
        tor.innerHTML = '<p class="note">' + bidiRichText(lastTornado.note) + '</p>' + swingChart + lastTornado.rows.map(r =>
          '<div class="tornado-row"><span>' + esc(r.label) + '</span><span class="tornado-bar" aria-hidden="true"><i style="width:' + Math.round(r.swing / max * 100) + '%"></i></span><b>' + signedHtml(Math.min(r.lowDelta, r.highDelta)) + ' … ' + signedHtml(Math.max(r.lowDelta, r.highDelta)) + ' ج.م</b></div>').join('') +
          '<p class="note">الأثر على الصافي الشهري المتوقع عند تغيير العامل ±١٠٪ وحده، بقية العوامل ثابتة.</p>' +
          '<div class="intel-whatif"><h4>جرّب بنفسك — منزلقات ماذا لو</h4>' +
          [['price','السعر ٪'],['demand','الطلب ٪'],['cost','التكلفة ٪']].map(([id,label]) =>
            '<label class="intel-slider">' + label + ' <output id="intelWiOut-' + id + '">٠٪</output>' +
            '<input type="range" data-no-save id="intelWi-' + id + '" min="-30" max="30" step="1" value="0" aria-label="تغيير ' + label + '"></label>').join('') +
          '<p class="note" id="intelWiResult" aria-live="polite"></p></div>';
        const wiUpdate = () => {
          const v = id => num(($('#intelWi-' + id) || {}).value);
          ['price','demand','cost'].forEach(id => { const o = $('#intelWiOut-' + id); if (o) o.textContent = toArDigits((v(id) > 0 ? '+' : '') + v(id)) + '٪'; });
          const p2 = Object.assign({}, p, { monthlyDemand: num(p.monthlyDemand) * (1 + v('demand') / 100),
            productCost: num(p.productCost) * (1 + v('cost') / 100) });
          const plan2 = Object.assign({}, plan, { priceFactor: (plan.priceFactor || 1) * (1 + v('price') / 100) });
          const est = whatIfEstimate(lastSummary, base, E.expectedMonthlyNet(p2, plan2));
          const box = $('#intelWiResult');
          if (box) box.innerHTML = 'الصافي الشهري التقديري: <b>' + fmt(est.netEstimate) + ' ج.م</b> (' +
            signedHtml(est.delta) + ' عن الأساس)' +
            (est.lossEstimatePercent != null ? ' · احتمال خسارة تقديري ' + arPctHtml(est.lossEstimatePercent) : '') +
            '<br><small>' + bidiRichText(est.note) + '</small>';
        };
        ['price','demand','cost'].forEach(id => { const el = $('#intelWi-' + id); if (el) el.addEventListener('input', wiUpdate); });
        wiUpdate();
      }
      renderDecisionGrid(E, p, plan);
      renderWaterfall(E, p, plan);
      renderPlanActual(E, p, plan);
      renderTemplates(E, p, plan);
      renderChain(E, p, plan);
      renderCompare(E, p, plan);
      renderStaffing(E, p, plan);
      renderExpansion(E, p, plan);
      renderProactiveAlerts(E, p, plan);
      renderTimedOffers(E, p, plan);
      renderTimedChannels(E, p, plan);
      renderSeasonalStock(E, p, plan);
      renderSeasonalMarketing(E, p, plan);
      renderCompetitors(E, p, plan);
      renderCalibration(E, p, plan);
      renderCostReturns(E, p, plan);
      renderFeesShipping(E, p, plan);
      renderPackagingAd(E, p, plan);
      renderFixedMarketing(E, p, plan);
      renderCapitalReserve(E, p, plan);
      renderStockLead(E, p, plan);
      renderOnePager(E, p, plan);
      renderGuard(); const alerts = renderAlerts(); renderScenarios(); renderPlan(alerts); renderGoal();
      status.className = 'note ok';
      status.textContent = 'اكتمل التحليل: ' + fmt(adv.trials) + ' سيناريو احتمالي حُسب على جهازك.';
      const saveBtn = $('#intelSaveScenBtn'); if (saveBtn) saveBtn.disabled = false;
    } catch (e) {
      status.className = 'note intel-error';
      status.textContent = 'حدث خطأ أثناء التحليل — راجع أرقام نموذج المشروع وحاول مجددًا.';
    }
  }
  // v87: Save/Download/Copy before any analysis used to be silent or to
  // download an empty memo. A tester gets one plain explanation and the
  // focus moves to Analyze; nothing is saved, downloaded or copied.
  function needAnalysisFirst() {
    if (lastSummary) return false;
    const st = $('#intelStatus');
    if (st) { st.className = 'note err'; st.textContent = 'لا تحليل بعد — اضغط «حلّل قراري الآن» أولًا، وبعدها احفظ السيناريو أو نزّل المذكرة أو انسخها. لم يُحفظ ولم يُنزّل شيء.'; }
    const runBtn = $('#intelRunBtn'); if (runBtn) runBtn.focus();
    return true;
  }
  // v87: إرسال نموذج بديل برقم سالب/خارج الحد كان يوقفه المتصفح بصمت
  // (فقاعة أصلية لا تصل حالة النموذج) فيظن المجرب أن الزر لا يعمل.
  // الحارس يسمّي الحقل والحد، ولا يحفظ شيئًا، وينقل التركيز للحقل.
  function cmpFormGuard(ev) {
    const form = ev.target;
    if (!form || !form.classList || !form.classList.contains('cmp-form')) return;
    const bad = [];
    form.querySelectorAll('input').forEach(el => {
      el.removeAttribute('aria-invalid');
      const labelEl = el.closest('label');
      const label = labelEl ? ((labelEl.querySelector('.cmp-label') || {}).textContent ||
        (labelEl.childNodes[0] && labelEl.childNodes[0].textContent) || '').trim() : '';
      const v = el.value === '' ? null : Number(el.value);
      let why = null;
      if (el.required && el.value.trim() === '') why = label + ' مطلوب';
      else if (v != null && !Number.isFinite(v)) why = label + ' لازم يكون رقمًا';
      else if (v != null && el.min !== '' && v < Number(el.min)) why = label + ' لا يقبل أقل من ' + el.min;
      else if (v != null && el.max !== '' && v > Number(el.max)) why = label + ' لا يقبل أكثر من ' + el.max;
      if (why) { el.setAttribute('aria-invalid', 'true'); bad.push({ el, why }); }
    });
    if (!bad.length) return;
    ev.preventDefault(); ev.stopPropagation();
    const st = form.querySelector('[role="status"]');
    if (st) { st.className = 'note err'; st.textContent = 'راجع الحقل: ' + bad.map(b => b.why).join(' · ') +
      ' — لم يُحفظ شيء، عدّل الرقم ثم اضغط الزر مرة أخرى.'; }
    bad[0].el.focus();
  }
  function init() {
    document.addEventListener('submit', cmpFormGuard, true);
    const runBtn = $('#intelRunBtn'); if (!runBtn) return;
    runBtn.addEventListener('click', runIntel);
    const saveBtn = $('#intelSaveScenBtn');
    if (saveBtn) saveBtn.addEventListener('click', () => {
      if (needAnalysisFirst()) return;
      const nameEl = $('#intelScenName');
      const name = (nameEl && nameEl.value.trim()) || ('سيناريو ' + (load(SCEN_KEY, []).length + 1));
      const list = load(SCEN_KEY, []);
      list.push({ id: Date.now(), name, summary: lastSummary, at: new Date().toISOString() });
      save(SCEN_KEY, list.slice(-12));
      if (nameEl) nameEl.value = '';
      renderScenarios();
      const st = $('#intelStatus'); if (st) st.textContent = 'اتحفظ السيناريو «' + name + '» على جهازك.';
    });
    const memoBtn = $('#intelMemoBtn');
    if (memoBtn) memoBtn.addEventListener('click', () => {
      if (needAnalysisFirst()) return;
      const p = project();
      const memo = decisionMemo({ business: p.business || p.name || 'مشروعي', summary: lastSummary, meta: lastMeta,
        tornado: lastTornado, grid: lastGrid, stress: lastStress, waterfall: lastWaterfall, planActual: lastPlanActual, templates: lastTemplates, chain: lastChain, compare: lastCompare, staffing: lastStaffing, expansion: lastExpansion, proactive: lastProactive, offers: lastOffers, channels: lastChannels, seasonalStock: lastSeasonalStock, seasonalMarketing: lastSeasonalMarketing, competitors: lastCompetitors, calibration: lastCalibration, costReturns: lastCostReturns, feesShipping: lastFeesShipping, packagingAd: lastPackagingAd, fixedMarketing: lastFixedMarketing, capitalReserve: lastCapitalReserve, stockLead: lastStockLead, onePager: lastOnePager, current: { price: num(p.sellPrice || p.price) || null, marketing: num(p.marketingBudget || p.marketing) || null, fixedMonthly: num(p.fixedMonthly) || null },
        guard: inputGuard(p), alerts: JSON.parse(($('#intelPlan') || {}).dataset?.alerts || '[]') });
      const blob = new Blob([memo], { type: 'text/markdown;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'decision-memo.md'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      const st = $('#intelStatus'); if (st) st.textContent = 'نزلت مذكرة القرار ملفًا — شاركها أو اطبعها.';
    });
    const copyBtn = $('#intelMemoCopyBtn');
    if (copyBtn) copyBtn.addEventListener('click', async () => {
      if (needAnalysisFirst()) return;
      const p = project();
      const memo = decisionMemo({ business: p.business || p.name || 'مشروعي', summary: lastSummary, meta: lastMeta, tornado: lastTornado, grid: lastGrid, stress: lastStress, waterfall: lastWaterfall, planActual: lastPlanActual, templates: lastTemplates, chain: lastChain, compare: lastCompare, staffing: lastStaffing, expansion: lastExpansion, proactive: lastProactive, offers: lastOffers, channels: lastChannels, seasonalStock: lastSeasonalStock, seasonalMarketing: lastSeasonalMarketing, competitors: lastCompetitors, calibration: lastCalibration, costReturns: lastCostReturns, feesShipping: lastFeesShipping, packagingAd: lastPackagingAd, fixedMarketing: lastFixedMarketing, capitalReserve: lastCapitalReserve, stockLead: lastStockLead, onePager: lastOnePager,
        current: { price: num(p.sellPrice || p.price) || null, marketing: num(p.marketingBudget || p.marketing) || null, fixedMonthly: num(p.fixedMonthly) || null }, alerts: [] });
      try { await navigator.clipboard.writeText(memo); $('#intelStatus').textContent = 'اتنسخت مذكرة القرار — الصقها في واتساب أو مستند.'; }
      catch (_) { $('#intelStatus').textContent = 'النسخ غير متاح هنا — استخدم زر تنزيل المذكرة.'; }
    });
    const goalEl = $('#intelGoalInput');
    if (goalEl) {
      const savedGoal = load(GOAL_KEY, '');
      if (savedGoal !== '' && savedGoal != null) goalEl.value = savedGoal;
      let goalTimer = null;
      goalEl.addEventListener('change', () => {
        save(GOAL_KEY, goalEl.value);
        const st = $('#intelStatus');
        if (st) st.textContent = goalEl.value === '' ? 'اتمسح الهدف الشهري — جارٍ تحديث الأرقام…' : 'اتحفظ هدفك الشهري على جهازك — جارٍ حساب احتمال بلوغه…';
        clearTimeout(goalTimer);
        goalTimer = setTimeout(() => { const p = project(); if (num(p.sellPrice || p.price) > 0) runIntel(); }, 400);
      });
    }
    renderGuard(); renderAlerts(); renderScenarios(); renderPlan(renderAlerts()); renderGoal();
    // v87: no auto-run on entry — status and panels stay in the honest
    // "no analysis yet" state until the user presses Analyze.
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : globalThis);
