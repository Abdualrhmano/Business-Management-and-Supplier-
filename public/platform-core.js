// منصة تطوير الأعمال بالذكاء الاصطناعي — منطق الأدوات (قابل للاختبار دون متصفح)
(function (root) {
  'use strict';
  const TOOLS = [
    { id: 'plan', icon: 'ic-report', title: 'خطة عمل كاملة', desc: 'استراتيجية وتسويق وخارطة 90 يومًا لنشاطك', cta: 'أنشئ الخطة' },
    { id: 'swot', icon: 'ic-chart', title: 'تحليل فكرة وSWOT', desc: 'نقاط قوة وضعف وفرص وتهديدات وحكم عملي', cta: 'حلّل الفكرة' },
    { id: 'marketing', icon: 'ic-spark', title: 'خطة تسويق ومحتوى', desc: 'قنوات ورسائل وتقويم محتوى 30 يومًا', cta: 'ابنِ خطة التسويق' },
    { id: 'competitors', icon: 'ic-search', title: 'دراسة منافسين', desc: 'كيف تتميز وتسعّر وتكسب عميل المنافس', cta: 'ادرس المنافسين' },
    { id: 'pricing', icon: 'ic-calc', title: 'تسعير وهامش ربح', desc: 'سعر مقترح وسيناريوهات ونقطة تعادل', cta: 'احسب التسعير' },
    { id: 'messages', icon: 'ic-message', title: 'رسائل عملاء وموردين', desc: 'رسائل جاهزة للإرسال بلهجة مهنية', cta: 'اكتب الرسائل' },
    { id: 'ask', icon: 'ic-bot', title: 'مساعد أسئلة الأعمال', desc: 'اسأل أي سؤال عن تطوير شغلك', cta: 'اسأل المساعد' },
  ];
  const s = (v, d) => String(v == null ? '' : v).trim() || d || '';
  function ctx(f) {
    return {
      business: s(f.business, 'نشاطي'), industry: s(f.industry, 'قطاع عام'),
      audience: s(f.audience, 'عملاء محليون'), budget: s(f.budget, 'غير محددة'),
      goal: s(f.goal, 'نمو المبيعات'), details: s(f.details),
      cost: Number(f.cost) || 0, price: Number(f.price) || 0,
    };
  }
  function buildPrompt(toolId, fields) {
    const c = ctx(fields || {});
    const base = `أنت مستشار تطوير أعمال خبير للشركات الصغيرة في مصر والخليج. أجب بالعربية الواضحة، بخطوات عملية قابلة للتنفيذ وأرقام حيث أمكن، دون وعود مضمونة ودون نصائح قانونية أو ضريبية قطعية.\nالنشاط: ${c.business}\nالقطاع: ${c.industry}\nالجمهور: ${c.audience}\nالميزانية: ${c.budget}\nالهدف: ${c.goal}\nتفاصيل إضافية: ${c.details || 'لا يوجد'}\n`;
    const asks = {
      plan: 'أنشئ خطة عمل مختصرة تشمل: 1) عرض القيمة والعميل المثالي 2) استراتيجية التسويق وقنوات الأولوية 3) تحليل SWOT 4) خطوات تنفيذية 90 يومًا مقسمة شهريًا 5) مؤشرات قياس أسبوعية 6) أهم 3 مخاطر وكيف تخففها.',
      swot: 'حلّل هذه الفكرة/النشاط: تحليل SWOT مفصل، حجم فرصة تقريبي وكيف تتحقق منه، أهم افتراض يجب اختباره أولًا وتجربة رخيصة لاختباره خلال أسبوعين، وحكم نهائي: أكمل/عدّل/توقف ولماذا.',
      marketing: 'ابنِ خطة تسويق ومحتوى 30 يومًا: الرسالة الأساسية، 3 قنوات أولوية ولماذا، تقويم محتوى أسبوعي بأفكار منشورات محددة، عرض افتتاحي، وميزانية مقترحة ومؤشرات نجاح.',
      competitors: 'ادرس المنافسين في هذا القطاع: أنواع المنافسين ونقاط قوتهم وضعفهم المعتادة، فجوات السوق، زاوية تميز عملية، كيف تسعّر مقابلهم، و3 خطوات لكسب أول عملاء منهم دون حرب أسعار. نبّه أن الأسماء والأرقام تحتاج تحققًا محليًا.',
      pricing: `اقترح تسعيرًا عمليًا. التكلفة الحالية: ${c.cost || 'غير مذكورة'}، السعر الحالي: ${c.price || 'غير مذكور'}. احسب الهامش، واعرض 3 سيناريوهات (اقتصادي/قياسي/مميز)، نقطة التعادل التقريبية، وقواعد خصم لا تأكل الربح.`,
      messages: 'اكتب 4 رسائل جاهزة للإرسال: 1) تعريف بالنشاط لعميل جديد 2) متابعة عميل لم يرد 3) طلب عرض سعر من مورد 4) اعتذار واسترجاع عميل غاضب. كل رسالة قصيرة ومهنية مع مكان للاسم.',
      ask: `أجب عن سؤال صاحب النشاط التالي بخطوات عملية: ${c.details || c.goal}`,
    };
    return base + (asks[toolId] || asks.ask);
  }
  function pricingMath(cost, price) {
    if (!(cost > 0) || !(price > 0)) return null;
    const margin = ((price - cost) / price) * 100;
    const markup = ((price - cost) / cost) * 100;
    const forMargin = m => Math.round((cost / (1 - m / 100)) * 100) / 100;
    return { margin: Math.round(margin * 10) / 10, markup: Math.round(markup * 10) / 10, profit: Math.round((price - cost) * 100) / 100, price30: forMargin(30), price40: forMargin(40), price50: forMargin(50) };
  }
  // قوالب محلية تعمل فورًا دون مفتاح — نقطة بداية عملية، والذكاء الاصطناعي يعمّقها
  function templateResult(toolId, fields) {
    const c = ctx(fields || {});
    const head = `## ${TOOLS.find(t => t.id === toolId)?.title || 'نتيجة'} — ${c.business}\n> قالب محلي فوري دون مفتاح. أدخل مفتاح OpenRouter لتوليد نسخة مخصصة أعمق بالذكاء الاصطناعي.\n`;
    const pm = pricingMath(c.cost, c.price);
    const bodies = {
      plan: `### عرض القيمة\n${c.business} يخدم ${c.audience} في قطاع ${c.industry}. صِغ وعدًا واحدًا واضحًا: نتيجة محددة + وقت محدد + ضمان بسيط.\n### التسويق\n- قناة أولى: محتوى قصير يوضح النتيجة قبل/بعد.\n- قناة ثانية: شراكات مع أنشطة مكملة لجمهورك.\n- عرض افتتاحي محدود بوقت لقياس الطلب الحقيقي.\n### SWOT سريع\n- قوة: قربك من العميل وسرعة قرارك.\n- ضعف: ميزانية ${c.budget} ووقت محدود.\n- فرصة: جمهور ${c.audience} يبحث عن بديل أسرع/أوضح.\n- تهديد: منافس أكبر أو حرب أسعار.\n### 90 يومًا\n- شهر 1: تحقق من العرض مع 10 عملاء محتملين وبع نسخة أولى.\n- شهر 2: ثبّت قناة تسويق واحدة وكرر ما نجح.\n- شهر 3: حسّن السعر والاحتفاظ بالعميل واطلب ترشيحات.\n### قياس أسبوعي\nعدد الاستفسارات، نسبة التحويل، متوسط قيمة الطلب، تكلفة الحصول على عميل.\nالهدف الذي تعمل عليه: ${c.goal}.`,
      swot: `### SWOT — ${c.business}\n- **قوة:** تخصص في ${c.industry} وقرب من ${c.audience}.\n- **ضعف:** موارد محدودة (${c.budget}) واعتماد على شخص واحد غالبًا.\n- **فرصة:** فجوة خدمة أو سرعة عند المنافسين.\n- **تهديد:** تقليد سريع وضغط أسعار.\n### أهم افتراض تختبره أولًا\nأن ${c.audience} مستعد للدفع مقابل عرضك بالسعر المستهدف.\n### تجربة أسبوعين رخيصة\nاعرض نسخة أولية على 10 أشخاص من جمهورك، واطلب دفعًا فعليًا أو عربونًا لا رأيًا فقط. 3 مبيعات فأكثر إشارة إيجابية.\n### الحكم\nلا توسّع قبل إشارة دفع حقيقية؛ عدّل العرض أو الجمهور إن لم يشترِ أحد.`,
      marketing: `### الرسالة الأساسية\n${c.business}: نتيجة واضحة لـ${c.audience} دون تعقيد.\n### 3 قنوات أولوية\n1) فيديو قصير يومي: مشكلة → حل → دعوة.\n2) واتساب/مجتمع محلي: عروض ومتابعة شخصية.\n3) شراكات مكملة: تبادل ترشيحات.\n### تقويم 30 يومًا\n- أسبوع 1: تعريف وقصص عملاء وأسئلة شائعة.\n- أسبوع 2: عروض ومقارنات قبل/بعد.\n- أسبوع 3: محتوى تعليمي يبني ثقة.\n- أسبوع 4: عرض محدود وشهادات وترشيحات.\n### قياس\nاستفسارات أسبوعية وتكلفة كل استفسار ونسبة تحويله لبيع. الهدف: ${c.goal}.`,
      competitors: `### أنواع المنافسين في ${c.industry}\n- الكبار: ثقة وانتشار، لكن بطء وخدمة عامة.\n- الصغار مثلك: سرعة وقرب، لكن تسويق ضعيف.\n- البديل المجاني/الذاتي: أرخص، لكنه يكلف العميل وقتًا.\n### فجوتك المحتملة\nخدمة أسرع أو أوضح لشريحة محددة من ${c.audience} بدل منافسة الجميع.\n### 3 خطوات لكسب عملاء\n1) عرض بداية صغير منخفض المخاطرة.\n2) ضمان أو تجربة تلغي خوف التجربة.\n3) متابعة شخصية خلال 24 ساعة من الاستفسار.\n> تحقق محليًا من أسماء المنافسين وأسعارهم قبل أي قرار.`,
      pricing: pm
        ? `### حسابك الحالي\n- التكلفة: ${c.cost} — السعر: ${c.price}\n- ربح الوحدة: ${pm.profit}\n- هامش الربح: ${pm.margin}% — نسبة الإضافة على التكلفة: ${pm.markup}%\n### سيناريوهات سعر\n- هامش 30%: ${pm.price30}\n- هامش 40%: ${pm.price40}\n- هامش 50%: ${pm.price50}\n### قواعد خصم\nلا خصم يتجاوز نصف هامشك، واربط أي خصم بكمية أو دفع مقدم أو مدة. نقطة التعادل = مصاريفك الثابتة الشهرية ÷ ربح الوحدة.`
        : `أدخل التكلفة والسعر الحالي في الحقول لحساب الهامش فورًا.\n### قواعد عامة\n- السعر = التكلفة ÷ (1 − الهامش المستهدف).\n- هامش 30–50% بداية شائعة للخدمات والمنتجات الصغيرة حسب القطاع.\n- اعرض 3 باقات: اقتصادي وقياسي ومميز، واجعل القياسي الأوضح قيمة.\n- نقطة التعادل = المصاريف الثابتة ÷ ربح الوحدة.`,
      messages: `### 1) تعريف لعميل جديد\nأهلًا [الاسم]، أنا من ${c.business}. نساعد ${c.audience} على تحقيق نتيجة واضحة في ${c.industry}. هل يناسبك عرض بداية قصير هذا الأسبوع؟\n### 2) متابعة دون رد\nأهلًا [الاسم]، أتابع معك بخصوص طلبك. هل ما زال مناسبًا أن نبدأ، أم تفضل وقتًا آخر؟\n### 3) طلب عرض سعر من مورد\nأهلًا، نحن ${c.business} ونبحث عن مورد موثوق. من فضلك أرسل أسعار الكميات وشروط الدفع والتسليم، وسنقارن ونرد خلال أيام.\n### 4) استرجاع عميل غاضب\nأعتذر عن التجربة يا [الاسم]، هذا ليس مستوانا. سأصلح الأمر بـ[الحل] اليوم، وأتابع معك شخصيًا حتى ترضى.`,
      ask: `سؤالك: ${c.details || c.goal}\n### إطار إجابة عملي\n1) حدّد النتيجة الرقمية المطلوبة وموعدها.\n2) اعرف أكبر عائق واحد الآن وركّز عليه أسبوعين.\n3) جرّب أصغر خطوة قابلة للقياس قبل أي إنفاق كبير.\n4) راجع النتيجة أسبوعيًا وكرر ما نجح.\nأدخل مفتاح OpenRouter لإجابة مخصصة أعمق على سؤالك.`,
    };
    return head + '\n' + (bodies[toolId] || bodies.ask);
  }
  function buildOpenRouterRequest({ model, toolId, fields }) {
    return {
      url: 'https://openrouter.ai/api/v1/chat/completions',
      body: {
        model: s(model, 'meta-llama/llama-3.3-70b-instruct:free'),
        messages: [
          { role: 'system', content: 'أنت مستشار تطوير أعمال عربي عملي. أجب بتنظيم Markdown وعناوين واضحة.' },
          { role: 'user', content: buildPrompt(toolId, fields) },
        ],
        temperature: 0.7, max_tokens: 1600,
      },
    };
  }
  function parseOpenRouterResponse(json) {
    const text = json && json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
    if (!text || !String(text).trim()) throw new Error('رد فارغ من النموذج');
    return String(text).trim();
  }
  // ===== حاسبة التسعير والهامش — حساب بالكود فقط، لا نموذج ذكاء =====
  const num = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };
  const r2 = n => Math.round(n * 100) / 100;
  function pricingCalc(input) {
    const i = input || {};
    // قيمة سالبة في تكلفة/سعر/نسبة خطأ إدخال لا صفر صامت: ارفض بدل ابتلاعها
    for (const k of ['productCost', 'packaging', 'shipping', 'feeFixed', 'adPerSale', 'sellPrice', 'feePercent', 'returnRatePercent'])
      if (Number(i[k]) < 0) return null;
    const productCost = num(i.productCost), packaging = num(i.packaging), shipping = num(i.shipping);
    const feeFixed = num(i.feeFixed), adPerSale = num(i.adPerSale), sellPrice = num(i.sellPrice);
    const feeRate = Math.min(num(i.feePercent), 99) / 100;
    const returnRate = Math.min(num(i.returnRatePercent), 99) / 100;
    const fixedCosts = productCost + packaging + shipping + feeFixed + adPerSale;
    const keepRate = 1 - feeRate - returnRate; // ما يتبقى من كل جنيه سعر بعد الرسوم النسبية والمرتجعات المتوقعة
    if (!(sellPrice > 0) || fixedCosts <= 0 || keepRate <= 0) return null;
    const profitAt = price => r2(price * keepRate - fixedCosts);
    const breakEven = r2(fixedCosts / keepRate);
    const profit = profitAt(sellPrice);
    const changePct = Number(i.costChangePercent) || 0;
    const newFixed = fixedCosts + productCost * changePct / 100;
    const newBreakEven = r2(newFixed / keepRate);
    return {
      fixedCosts: r2(fixedCosts), keepRate: r2(keepRate * 1000) / 1000,
      breakEven, profit, marginPercent: r2(profit / sellPrice * 100),
      losing: profit < 0,
      scenarios: [breakEven, sellPrice, r2(sellPrice * 1.15)].map(price => ({
        price: r2(price), profit: profitAt(price), marginPercent: price > 0 ? r2(profitAt(price) / price * 100) : 0,
      })),
      reprice: {
        costChangePercent: changePct, newFixedCosts: r2(newFixed), newBreakEven,
        priceForSameProfit: r2((newFixed + profit) / keepRate),
        priceForSameMargin: (keepRate - profit / sellPrice) > 0 ? r2(newFixed / (keepRate - profit / sellPrice)) : null,
      },
    };
  }
  // ===== 10 قوالب رسائل واتساب بالعربي المصري =====
  const MESSAGE_TEMPLATES = [
    { id: 'supplier-negotiate', title: 'تفاوض مع مورد', body: 'أهلًا {name}، أنا من {business}. بنطلب {product} بانتظام وعايزين نوصل لسعر أحسن لو زوّدنا الكمية أو دفعنا مقدم. آخر سعر تقدر تعملهولنا إيه؟ ولو فيه خصم على كمية أكبر قولي تفاصيله.' },
    { id: 'payment-reminder', title: 'تذكير دفع', body: 'أهلًا {name}، تذكير بسيط من {business}: لسه فيه مبلغ {amount} مستحق عن طلبك. تقدر تحوّله النهاردة؟ ولو فيه أي مشكلة قولي ونظبطها سوا. شكرًا ليك.' },
    { id: 'price-increase', title: 'رفع سعر', body: 'أهلًا {name}، حابب أبلغك إن سعر {product} هيبقى {price} من {date} بسبب زيادة التكلفة علينا. طلبك الحالي بالسعر القديم زي ما هو، ولو عايز تطلب قبل الزيادة أنا جاهز.' },
    { id: 'delay-apology', title: 'اعتذار عن تأخير', body: 'أهلًا {name}، بعتذرلك عن تأخير طلبك من {business}، ده مش مستوانا. الطلب هيوصلك {date} بالكتير، ولو حابب تلغي وتسترد فلوسك كاملة ده حقك. شكرًا لصبرك.' },
    { id: 'order-confirm', title: 'تأكيد طلب', body: 'أهلًا {name}، تم تأكيد طلبك من {business}: {product} بإجمالي {amount}. التوصيل لـ{city} وهيوصلك {date} إن شاء الله. لو عايز تعدّل أي حاجة رد عليّا هنا.' },
    { id: 'follow-up', title: 'متابعة عميل', body: 'أهلًا {name}، أنا من {business}. كنت سألت عن {product} وحبيت أطمن: لسه مهتم؟ أقدر أبعتلك التفاصيل والصور، وفيه عرض شغال لحد {date}.' },
    { id: 'offer', title: 'عرض خاص', body: 'أهلًا {name}، عندنا في {business} عرض على {product} بسعر {price} لفترة محدودة لحد {date}. الكمية محدودة، لو حابب تحجز رد عليّا وأنا أجهزهولك.' },
    { id: 'win-back', title: 'استرجاع عميل', body: 'أهلًا {name}، وحشتنا في {business}. من آخر مرة طلبت فيها ضفنا حاجات جديدة، وحابب أعملك خصم خاص على طلبك الجاي. تحب أبعتلك الجديد؟' },
    { id: 'thanks', title: 'شكر بعد الشراء', body: 'شكرًا يا {name} إنك طلبت من {business}. يهمنا رأيك في {product}، ولو عجبك شاركه مع حد بيحبه. أي ملاحظة أنا سامعك هنا على طول.' },
    { id: 'price-inquiry', title: 'رد استفسار سعر', body: 'أهلًا {name}، سعر {product} عندنا في {business} هو {price}، والتوصيل داخل {city} بيتحسب حسب المنطقة. تحب أأكدلك الإجمالي بالشحن وأجهز الطلب؟' },
  ];
  function renderMessage(templateId, vars) {
    const t = MESSAGE_TEMPLATES.find(x => x.id === templateId) || MESSAGE_TEMPLATES[0];
    const v = vars || {};
    const fallback = { name: 'حضرتك', business: 'نشاطي', product: 'المنتج', city: 'مدينتك', channel: 'واتساب', price: '—', amount: '—', date: 'قريبًا' };
    return t.body.replace(/\{(\w+)\}/g, (_, k) => s(v[k], fallback[k] || ''));
  }
  function cleanChannel(v) {
    // قناة البيع اسم قناة لا رقم هاتف: لو كتب المستخدم رقمًا مكانها لا يتسرب للخطة
    const raw = s(v, 'واتساب');
    const digits = (raw.match(/\d/g) || []).length;
    const letters = (raw.match(/[\p{L}]/gu) || []).length;
    if (digits >= 7 && letters < 3) return 'واتساب';
    return raw.replace(/[\d+][\d\s-]{6,}\d/g, '').replace(/\s{2,}/g, ' ').trim() || 'واتساب';
  }
  function weeklyPlan(profile, focus) {
    const p = profile || {};
    const biz = s(p.business, 'نشاطي'), product = s(p.product, 'منتجك'), city = s(p.city, 'مدينتك'), channel = cleanChannel(p.channel);
    const f = s(focus, 'زيادة المبيعات');
    return [
      `## خطة أسبوع ${biz} — الهدف: ${f}`,
      `- **السبت:** راجع هامش ${product} بالحاسبة، وحدد سعرًا لا تنزل عنه.`,
      `- **الأحد:** انشر محتوى قصيرًا على ${channel}: مشكلة العميل ثم الحل ثم السعر بوضوح.`,
      `- **الاثنين:** تابع 5 عملاء سألوا ولم يشتروا برسالة متابعة جاهزة.`,
      `- **الثلاثاء:** تفاوض مع مورد واحد على سعر أو أجل دفع أفضل.`,
      `- **الأربعاء:** عرض محدود بوقت لعملاء ${city} مع موعد انتهاء واضح.`,
      `- **الخميس:** اجمع آراء آخر عملاء واطلب ترشيحًا من عميل راضٍ.`,
      `- **الجمعة:** راجع أرقام الأسبوع: مبيعات، هامش، مرتجعات، وأفضل منشور — وكرر ما نجح.`,
    ].join('\n');
  }
  function proInterestText(profile) {
    const p = profile || {};
    return `أهلًا، أنا ${s(p.business, 'صاحب نشاط صغير')} (${s(p.product, 'منتجات')}${p.city ? ' — ' + s(p.city) : ''}) وبستخدم «قراري». مهتم بنسخة Pro التجريبية بسعر اختباري 99 ج.م/شهر لو فيها منتجات غير محدودة وبطاقات بهويتي وخطة أسبوعية. ابعتولي التفاصيل.`;
  }
  // ===== تقرير المشروع الكامل — محرك قرارات حتمي بالكود (روح مكوك مصغرة) =====
  // كل رقم هنا محسوب بقاعدة معلنة من مدخلات المستخدم، لا بتخمين نموذج لغوي.
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

  // ===== حزم قطاعية JSON: قواعد إرشادية للاختبار، لا حقائق سوق ولا أسماء مختلقة =====
  const SECTOR_PACKS = {
    online: { id:'online', label:'بيع أونلاين', keywords:['اونلاين','أونلاين','متجر','انستجرام','إنستجرام','فيسبوك','واتساب','تجارة إلكترونية'],
      assumptions:{returnRatePercent:10,feePercent:2.5,holdingRatePercent:25,leadTimeDays:7,conversionRatePercent:10,elasticity:-1.2},
      monthlyFactors:[.95,.95,1,1.05,1.1,1.05,1,1,1.05,1.1,1.2,1.15],
      customerSegments:['مشترون عبر السوشيال يبحثون عن سعر واضح ورد سريع','عملاء متكررون عبر واتساب','باحثون على جوجل/خرائط بنية شراء'],
      supplierCategories:['موردو جملة للمنتج','مصانع/ورش تعبئة وتغليف','شركات شحن ودفع عند الاستلام'],
      distributorTypes:['مسوّقون بالعمولة','صفحات/متاجر مكملة','موزعو مناطق عند ثبوت الطلب'],
      searchTemplates:{customers:['{audience} {product} {city}','مجتمع {industry} {city}'],suppliers:['مورد {product} بالجملة {city} {country}','تغليف {product} {city}'],distributors:['مسوق بالعمولة {industry} {country}','موزع {product} {country}']},
      seasons:['رمضان والأعياد ومواسم التسوق قد ترفع الطلب لبعض المنتجات — قِس من مبيعاتك'], risks:['مرتجعات ورفض استلام','اعتماد منصة/حساب واحد','تكلفة إعلان متقلبة'] },
    food: { id:'food', label:'أغذية', keywords:['طعام','أغذية','اكل','أكل','مخبز','حلويات','مطعم','قهوة','بهارات','عسل'],
      assumptions:{returnRatePercent:3,feePercent:2,holdingRatePercent:35,leadTimeDays:3,conversionRatePercent:20,elasticity:-0.8},
      monthlyFactors:[.95,.95,1.05,1.15,1.1,1,1,1,1.05,1,1,1.1],
      customerSegments:['أسر قريبة تطلب أسبوعيًا','مكاتب وشركات بطلبات جماعية','مناسبات وضيافة'],
      supplierCategories:['موردو خامات غذائية','تغليف غذائي آمن','تبريد ونقل مبرد عند الحاجة'],
      distributorTypes:['محلات بقالة/سوبر ماركت صغيرة','كافيهات ومطاعم','موزعو أحياء'],
      searchTemplates:{customers:['{audience} {product} {city}','طلبات شركات {product} {city}'],suppliers:['مورد خامات {industry} {city} {country}','تغليف غذائي {city}'],distributors:['موزع مواد غذائية {city}','سوبر ماركت {city} جملة']},
      seasons:['رمضان والأعياد غالبًا موسمان مهمان لبعض الأغذية — تحقق بمنتجك','الصلاحية تحكم كمية الطلب أكثر من EOQ'], risks:['تلف وصلاحية','سلامة غذاء وتخزين','تقلب خامات'] },
    beauty: { id:'beauty', label:'تجميل وعناية', keywords:['تجميل','عطور','مكياج','عناية','بشرة','شعر','كوزمتك','صابون'],
      assumptions:{returnRatePercent:8,feePercent:2.5,holdingRatePercent:25,leadTimeDays:10,conversionRatePercent:8,elasticity:-1.4},
      monthlyFactors:[.95,1.05,1.05,1.1,1.05,1,1,1,1,1.05,1.15,1.1],
      customerSegments:['عميلات يبحثن عن نتيجة/روتين واضح','صالونات ومراكز عناية','هدايا ومناسبات'],
      supplierCategories:['موردو خامات/منتجات عناية موثقة','تغليف تجميلي','مختبرات/جهات فحص عند التصنيع'],
      distributorTypes:['صالونات','صيدليات/محلات عناية','مسوّقات محتوى بعمولة'],
      searchTemplates:{customers:['{audience} {product} {city}','صالونات {city}'],suppliers:['مورد {product} جملة {country}','خامات تجميل {city}'],distributors:['موزع مستحضرات تجميل {country}','صالون تجميل {city}']},
      seasons:['قبل الأعياد والمناسبات قد يرتفع طلب الهدايا والعناية — قِس'], risks:['ادعاءات علاجية غير مثبتة','تقليد/مصدر غير موثق','حساسية ومرتجعات'] },
    clothing: { id:'clothing', label:'ملابس', keywords:['ملابس','فستان','عباية','قميص','أزياء','بوتيك','حجاب'],
      assumptions:{returnRatePercent:15,feePercent:2.5,holdingRatePercent:30,leadTimeDays:14,conversionRatePercent:8,elasticity:-1.5},
      monthlyFactors:[.9,.95,1.05,1.1,1.05,1.15,1.2,1.1,1.1,1,1.05,1],
      customerSegments:['مشتريات مقاس/ذوق محدد عبر سوشيال','عملاء موسم ومدارس/أعياد','محلات صغيرة بالجملة'],
      supplierCategories:['ورش خياطة','موردو قماش وإكسسوار','مصانع ملابس بحد أدنى'],
      distributorTypes:['بوتيكات','مسوّقات بالعمولة','موزعو مدن'],
      searchTemplates:{customers:['{audience} {product} {city}','بوتيك {industry} {city}'],suppliers:['ورشة خياطة {city}','مورد قماش {city} {country}'],distributors:['موزع ملابس {country}','بوتيك ملابس {city}']},
      seasons:['موسما صيف/شتاء وقبل الأعياد نقاط قياس أساسية','المقاسات الراكدة تخفي ربح الموديل الناجح'], risks:['مقاسات وألوان راكدة','مرتجعات قياس','تأخر ورشة عن الموسم'] },
    craft: { id:'craft', label:'حرفي/تصنيع خفيف', keywords:['حرف','يدوي','تصنيع','ورشة','خشب','جلد','شمع','هدايا','طباعة'],
      assumptions:{returnRatePercent:5,feePercent:2,holdingRatePercent:25,leadTimeDays:10,conversionRatePercent:12,elasticity:-1.1},
      monthlyFactors:[.95,.95,1,1.05,1,1,1,1,1.05,1.1,1.15,1.2],
      customerSegments:['هدايا شخصية وشركات','ديكور ومناسبات','محلات هدايا'],
      supplierCategories:['خامات حرفية','أدوات وقطع غيار','تغليف هدايا'],
      distributorTypes:['محلات هدايا/ديكور','منظمو فعاليات','شركات هدايا مؤسسية'],
      searchTemplates:{customers:['هدايا شركات {city}','{audience} {product} {city}'],suppliers:['خامات {industry} {city}','مورد {product} {country}'],distributors:['محل هدايا {city}','موزع {industry} {country}']},
      seasons:['مواسم هدايا وأعياد ونهاية سنة شركات نقاط قياس'], risks:['طاقة يدوية محدودة','تفاوت جودة','طلبات مخصصة تستهلك وقتًا'] },
    services: { id:'services', label:'خدمات', keywords:['خدمة','خدمات','استشارات','تدريب','تصميم','تسويق','صيانة','تنظيف','تعليم'],
      assumptions:{returnRatePercent:2,feePercent:2,holdingRatePercent:10,leadTimeDays:2,conversionRatePercent:15,elasticity:-1},
      monthlyFactors:[1,1,1,1,1,.95,.95,1,1.1,1.1,1.05,1],
      customerSegments:['أفراد بمشكلة عاجلة','شركات صغيرة تحتاج نتيجة دورية','ترشيحات عملاء سابقين'],
      supplierCategories:['أدوات وبرامج تشغيل','متعاقدون مساعدون','مساحات/معدات عند الحاجة'],
      distributorTypes:['شركاء مكملون','وكالات ترشيح','مجتمعات مهنية'],
      searchTemplates:{customers:['{audience} {industry} {city}','شركات صغيرة {city} {industry}'],suppliers:['أدوات {industry} {country}','متعاقد {industry} {city}'],distributors:['شريك {industry} {city}','وكالة {industry} {country}']},
      seasons:['بدايات فصول/سنوات مالية لبعض الخدمات — قِس من حجوزاتك'], risks:['بيع وقتك بسعر لا يغطي التسليم','اعتماد عميل كبير','تأخر تحصيل'] },
  };
  function sectorPackFor(input) {
    const p = normalizeProject(input);
    if (p.sectorPack && SECTOR_PACKS[p.sectorPack]) return { ...SECTOR_PACKS[p.sectorPack], matchedBy:'اختيارك' };
    const text = (p.industry + ' ' + p.product + ' ' + p.channels).toLowerCase();
    for (const pack of Object.values(SECTOR_PACKS)) if (pack.keywords.some(k => text.includes(k))) return { ...pack, matchedBy:'مطابقة كلمات القطاع/المنتج' };
    return { ...SECTOR_PACKS.online, matchedBy:'افتراضي منخفض الثقة — اختر حزمتك من المعالج' };
  }
  const WIZARD_DEPTHS = {
    quick:{id:'quick',label:'سريع',minutes:'نحو 10–12 دقيقة',adds:'الأساسيات: نشاط وقطاع وسعر وتكلفة وطلب وهدف'},
    standard:{id:'standard',label:'قياسي',minutes:'نحو 20–25 دقيقة',adds:'يضيف: سوقًا ومنافسين ومبيعات سابقة ومرونة وموردين وموسمية هجرية'},
    full:{id:'full',label:'كامل',minutes:'45+ دقيقة',adds:'يضيف: صنع أم شراء بجودة ومخاطرة وقيودًا تفصيلية'},
  };
  function wizardDepthPlan(depth) { return WIZARD_DEPTHS[depth] || WIZARD_DEPTHS.standard; }
  // موسمية هجرية: أم القرى عبر Intl، وبديل تقويم جدولي موثق عند غيابها
  function tabularHijriMonth(date) {
    // تحويل جدولي (حسابي) — قد يختلف يومًا عن أم القرى/الرؤية، لذا بديل فقط
    const jd = Math.floor((date.getTime() / 86400000) + 2440587.5);
    const l = jd - 1948440 + 10632;
    const n = Math.floor((l - 1) / 10631);
    let rem = l - 10631 * n + 354;
    const j = Math.floor((10985 - rem) / 5316) * Math.floor((50 * rem) / 17719) + Math.floor(rem / 5670) * Math.floor((43 * rem) / 15238);
    rem = rem - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) - Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
    const month = Math.floor((24 * rem) / 709);
    const year = 30 * n + j - 30;
    return { year, month: clamp(month, 1, 12) };
  }
  function hijriMonthOf(date) {
    try {
      const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { month:'numeric', year:'numeric', timeZone:'UTC' }).formatToParts(date);
      const month = Number((parts.find(x => x.type === 'month') || {}).value);
      const year = Number((parts.find(x => x.type === 'year') || {}).value);
      if (month >= 1 && month <= 12 && year > 1300) return { year, month, source:'تقويم أم القرى عبر Intl' };
    } catch (_) {}
    return { ...tabularHijriMonth(date), source:'تقويم هجري جدولي حسابي (بديل — قد يختلف يومًا عن أم القرى)' };
  }
  const HIJRI_MONTHS = ['محرم','صفر','ربيع الأول','ربيع الآخر','جمادى الأولى','جمادى الآخرة','رجب','شعبان','رمضان','شوال','ذو القعدة','ذو الحجة'];
  function hijriSeasonality(input, startDate) {
    const p = normalizeProject(input);
    let start = startDate ? new Date(startDate) : null;
    if (!start || isNaN(start)) {
      if (p.forecastStart) { const [y,m] = p.forecastStart.split('-').map(Number); start = new Date(Date.UTC(y, m - 1, 15)); }
      else { const now = new Date(); start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 15)); }
    }
    const ramadan = clamp(Number(p.ramadanBoostPercent) || 0, -80, 300) / 100;
    const eid = clamp(Number(p.eidBoostPercent) || 0, -80, 300) / 100;
    const rows = [];
    for (let i = 0; i < 12; i++) {
      const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 15));
      const h = hijriMonthOf(d);
      let factor = 1, event = '';
      if (h.month === 9) { factor = 1 + ramadan; event = 'رمضان'; }
      else if (h.month === 8) { factor = 1 + ramadan / 2; event = 'قبل رمضان (نصف الأثر افتراضًا)'; }
      else if (h.month === 10) { factor = 1 + eid; event = 'عيد الفطر/شوال'; }
      else if (h.month === 12) { factor = 1 + eid; event = 'عيد الأضحى/ذو الحجة'; }
      rows.push({ month:i+1, gregorian:d.toISOString().slice(0,7), hijriYear:h.year, hijriMonth:h.month,
        hijriName:HIJRI_MONTHS[h.month-1], event, factor:r2(Math.max(0.05, factor)), source:h.source });
    }
    return { rows, source:rows[0].source, ramadanBoostPercent:Math.round(ramadan*100), eidBoostPercent:Math.round(eid*100),
      note:'عوامل منتصف الشهر الميلادي مقابل شهره الهجري الغالب تقريبًا؛ أثر رمضان/العيدين بنسبتك المدخلة (صفر = لا أثر مفترض)، وليست حقيقة سوق.' };
  }
  function makeVsBuy(input) {
    const p = normalizeProject(input);
    const makeUnit = p.makeUnitCost > 0 ? p.makeUnitCost : 0;
    const buyUnit = p.buyUnitCost > 0 ? p.buyUnitCost : p.productCost;
    if (!(makeUnit > 0) && !(buyUnit > 0)) return null;
    const eff = (unit, defect) => unit > 0 ? r2(unit / Math.max(0.05, 1 - clamp(defect,0,95)/100)) : null;
    const makeEff = eff(makeUnit, p.makeDefectPercent), buyEff = eff(buyUnit, p.buyDefectPercent);
    const demand = Math.max(0, p.monthlyDemand);
    const makeTotal = makeEff == null ? null : r2(makeEff * demand + p.makeFixedMonthly);
    const buyTotal = buyEff == null ? null : r2(buyEff * demand + p.buyFixedMonthly);
    let breakEvenUnits = null;
    if (makeEff != null && buyEff != null && Math.abs(buyEff - makeEff) > 0.001)
      breakEvenUnits = Math.max(0, Math.ceil((p.makeFixedMonthly - p.buyFixedMonthly) / (buyEff - makeEff)));
    const capacityOk = !(p.makeCapacity > 0) || demand <= p.makeCapacity;
    const score = (quality, risk) => r2(clamp(quality,0,5)/5*60 + (5-clamp(risk,0,5))/5*40);
    const makeScore = score(p.makeQualityScore, p.makeRiskScore), buyScore = score(p.buyQualityScore, p.buyRiskScore);
    let recommendation = 'بيانات غير كافية للمقارنة الكاملة — أدخل تكلفة صنع وتكلفة شراء.';
    if (makeTotal != null && buyTotal != null) {
      if (!capacityOk) recommendation = 'الشراء أو صنع جزئي: طلبك فوق طاقة الصنع المعلنة، فلا تعتمد على الصنع وحده.';
      else if (makeTotal < buyTotal) recommendation = `الصنع أرخص شهريًا على أرقامك بفارق ${r2(buyTotal-makeTotal)} ${p.currency} عند طلب ${demand} وحدة — بشرط ثبات الجودة والطاقة.`;
      else if (buyTotal < makeTotal) recommendation = `الشراء أرخص شهريًا على أرقامك بفارق ${r2(makeTotal-buyTotal)} ${p.currency} عند طلب ${demand} وحدة — راجع جودة/مهلة المورد.`;
      else recommendation = 'تعادل تقريبي: قرر بالجودة والمخاطرة والسيولة لا بالتكلفة وحدها.';
    }
    return { demand, makeUnit, buyUnit, makeEff, buyEff, makeFixed:p.makeFixedMonthly, buyFixed:p.buyFixedMonthly,
      makeTotal, buyTotal, breakEvenUnits, makeCapacity:p.makeCapacity, capacityOk,
      makeQuality:p.makeQualityScore, buyQuality:p.buyQualityScore, makeRisk:p.makeRiskScore, buyRisk:p.buyRiskScore,
      makeScore, buyScore, recommendation,
      note:'تكلفة فعالة = تكلفة وحدة ÷ (1 − نسبة عيوب). نقطة تعادل الحجم حيث تتساوى التكلفة الشهرية الكلية. درجات جودة/مخاطرة من تقييمك 0–5 ووزنها 60/40 معلن.' };
  }

  function normalizeProject(input) {
    const p = input || {};
    const txt = (k, d) => s(p[k], d || '');
    return {
      business: txt('business', 'مشروعي'), industry: txt('industry', 'قطاع عام'),
      product: txt('product', 'المنتج الأساسي'), city: txt('city', 'مدينتي'),
      country: txt('country', 'مصر'), stage: txt('stage', 'بداية'),
      team: Math.max(1, Math.round(num(p.team)) || 1),
      capital: num(p.capital), marketingBudget: num(p.marketingBudget),
      sellPrice: num(p.sellPrice), productCost: num(p.productCost),
      packaging: num(p.packaging), shipping: num(p.shipping), adPerSale: num(p.adPerSale),
      feePercent: num(p.feePercent), feeFixed: num(p.feeFixed), returnRatePercent: num(p.returnRatePercent),
      monthlyDemand: num(p.monthlyDemand), currentStock: num(p.currentStock),
      capacity: num(p.capacity), leadTimeDays: num(p.leadTimeDays) || 7,
      orderCost: num(p.orderCost), holdingRatePercent: num(p.holdingRatePercent) || 25,
      fixedMonthly: num(p.fixedMonthly),
      channels: txt('channels'), audience: txt('audience', 'عملاء محليون'),
      competitors: txt('competitors'), suppliers: txt('suppliers'),
      goal90: txt('goal90', 'نمو المبيعات'), constraints: txt('constraints'),
      currency: txt('currency', 'ج.م'),
      supplierCandidates: Array.isArray(p.supplierCandidates) ? p.supplierCandidates.slice(0, 5) : [],
      products: (Array.isArray(p.products) ? p.products.slice(0, 30) : []).filter(x => x && (s(x.name) || num(x.price) > 0)).map(x => ({
        name: s(x.name, 'منتج'), price: num(x.price), cost: num(x.cost), units: num(x.units), stock: num(x.stock),
      })),
      unknownFields: Array.isArray(p.unknownFields) ? p.unknownFields.map(String) : [],
      conversionRatePercent: num(p.conversionRatePercent), repeatOrders: num(p.repeatOrders),
      goalUnits: num(p.goalUnits), seasonality: txt('seasonality', 'ثابتة'),
      salesHistory: (Array.isArray(p.salesHistory) ? p.salesHistory : String(p.salesHistory || '').split(/[,،\s]+/)).map(Number).filter(x => Number.isFinite(x) && x >= 0).slice(-24),
      elasticity: Number(p.elasticity) || 0, serviceLevelPercent: num(p.serviceLevelPercent) || 95,
      inventoryBudget: num(p.inventoryBudget),
      depth: ['quick','standard','full'].includes(p.depth) ? p.depth : 'standard',
      sectorPack: txt('sectorPack', 'auto'),
      hijriEnabled: p.hijriEnabled === true || p.hijriEnabled === 'on' || p.hijriEnabled === 'true',
      forecastStart: /^\d{4}-\d{2}$/.test(txt('forecastStart')) ? txt('forecastStart') : '',
      ramadanBoostPercent: Number(p.ramadanBoostPercent) || 0,
      eidBoostPercent: Number(p.eidBoostPercent) || 0,
      makeUnitCost: num(p.makeUnitCost), buyUnitCost: num(p.buyUnitCost),
      makeFixedMonthly: num(p.makeFixedMonthly), buyFixedMonthly: num(p.buyFixedMonthly),
      makeCapacity: num(p.makeCapacity), makeDefectPercent: num(p.makeDefectPercent), buyDefectPercent: num(p.buyDefectPercent),
      makeQualityScore: clamp(Number(p.makeQualityScore) || 0, 0, 5), buyQualityScore: clamp(Number(p.buyQualityScore) || 0, 0, 5),
      makeRiskScore: clamp(Number(p.makeRiskScore) || 0, 0, 5), buyRiskScore: clamp(Number(p.buyRiskScore) || 0, 0, 5),
    };
  }
  // توزيع ميزانية بقيود: حد أدنى وأقصى لكل قناة، توزيع تناسبي مع إعادة توزيع الفائض (water-filling)
  function allocateBudget(budget, channels) {
    if (!(budget > 0) || !channels.length) return channels.map(c => ({ ...c, amount: 0, percent: 0 }));
    const totalWeight = channels.reduce((a, c) => a + c.weight, 0) || 1;
    let alloc = channels.map(c => ({ ...c, amount: budget * c.weight / totalWeight }));
    for (let iter = 0; iter < 12; iter++) {
      let excess = 0, freeWeight = 0;
      alloc.forEach(c => {
        const min = budget * c.minPct / 100, max = budget * c.maxPct / 100;
        if (c.amount < min) { excess -= (min - c.amount); c.amount = min; c.fixed = true; }
        else if (c.amount > max) { excess += (c.amount - max); c.amount = max; c.fixed = true; }
        else { c.fixed = false; freeWeight += c.weight; }
      });
      if (Math.abs(excess) < 0.01 || freeWeight <= 0) break;
      alloc.forEach(c => { if (!c.fixed) c.amount += excess * c.weight / freeWeight; });
    }
    // تقريب لوحدات كاملة مع الحفاظ على المجموع
    alloc.forEach(c => { c.amount = Math.floor(c.amount); });
    let rest = Math.round(budget) - alloc.reduce((a, c) => a + c.amount, 0);
    const byWeight = [...alloc].sort((a, b) => b.weight - a.weight);
    for (let i = 0; rest > 0 && byWeight.length; i = (i + 1) % byWeight.length) { byWeight[i].amount++; rest--; }
    alloc.forEach(c => { c.percent = r2(c.amount / budget * 100); delete c.fixed; });
    return alloc.sort((a, b) => b.amount - a.amount);
  }
  function channelPlan(p) {
    const text = (p.channels + ' ' + p.audience + ' ' + p.industry).toLowerCase();
    const has = words => words.some(w => text.includes(w));
    const online = has(['واتساب', 'انستجرام', 'إنستجرام', 'فيسبوك', 'اونلاين', 'أونلاين', 'متجر', 'سوشيال']);
    const b2b = has(['شركات', 'موزع', 'جملة', 'مصنع', 'مكاتب', 'مطاعم', 'فنادق', 'عيادات']);
    const local = has(['حي', 'محلي', 'مدينة', 'منطقة', 'قريب']);
    const channels = [
      { id: 'content', name: 'محتوى وفيديو قصير', weight: online ? 30 : 20, minPct: 10, maxPct: 40, why: 'أرخص قناة لبناء طلب متكرر وإثبات النتيجة قبل/بعد.' },
      { id: 'ads', name: 'إعلانات ممولة موجهة', weight: p.marketingBudget >= 3000 ? 26 : 14, minPct: 0, maxPct: 40, why: 'تسرّع اختبار العرض، لكنها لا تصلح قبل هامش موجب.' },
      { id: 'whatsapp', name: 'واتساب ومجتمعات', weight: online ? 20 : 14, minPct: 5, maxPct: 30, why: 'قناة الإغلاق والمتابعة في السوق العربي، تكلفة شبه صفر.' },
      { id: 'partners', name: 'شراكات وترشيحات', weight: b2b ? 24 : 14, minPct: 5, maxPct: 35, why: b2b ? 'عميل الشركات يأتي بالعلاقات والموزعين أكثر من الإعلان.' : 'أنشطة مكملة ترشحك لجمهور جاهز.' },
      { id: 'search', name: 'بحث جوجل وخرائط', weight: local ? 16 : 10, minPct: 5, maxPct: 25, why: 'يلتقط نية شراء موجودة أصلًا قربك.' },
      { id: 'events', name: 'معارض وفعاليات ولقاءات', weight: b2b ? 14 : 6, minPct: 0, maxPct: 20, why: 'مفيدة للموردين والموزعين والوكلاء وجهًا لوجه.' },
    ];
    return allocateBudget(p.marketingBudget, channels);
  }
  function scoreSuppliers(candidates) {
    const weights = { price: 30, quality: 25, leadTime: 15, reliability: 20, payment: 10 };
    return (candidates || []).filter(c => c && s(c.name)).map(c => {
      let score = 0; const detail = {};
      for (const [k, w] of Object.entries(weights)) {
        const v = clamp(Number(c[k]) || 0, 0, 5);
        detail[k] = v; score += v / 5 * w;
      }
      return { name: s(c.name), score: r2(score), detail, verdict: score >= 75 ? 'مرشح قوي — ابدأ بعينة وطلب صغير' : score >= 55 ? 'مقبول بشروط — قارن واطلب ضمانات' : 'ضعيف — لا تعتمد عليه وحده' };
    }).sort((a, b) => b.score - a.score);
  }

  const CORE_NUMERIC = ['capital','marketingBudget','sellPrice','productCost','packaging','shipping','adPerSale','fixedMonthly','feePercent','feeFixed','returnRatePercent','monthlyDemand','currentStock','capacity','leadTimeDays','orderCost','holdingRatePercent'];
  const FIELD_LABELS = {capital:'رأس المال',marketingBudget:'ميزانية التسويق',sellPrice:'سعر البيع',productCost:'تكلفة المنتج',packaging:'التغليف',shipping:'الشحن',adPerSale:'الإعلان لكل بيعة',fixedMonthly:'المصاريف الثابتة',feePercent:'الرسوم النسبية',feeFixed:'الرسوم الثابتة',returnRatePercent:'نسبة المرتجعات',monthlyDemand:'الطلب الشهري',currentStock:'المخزون الحالي',capacity:'الطاقة الشهرية',leadTimeDays:'مهلة التوريد',orderCost:'تكلفة الطلب',holdingRatePercent:'تكلفة الاحتفاظ'};
  function dataConfidence(p) {
    const unknown = new Set(p.unknownFields || []);
    const rows = CORE_NUMERIC.map(k => ({ field:k, label:FIELD_LABELS[k], state: unknown.has(k) ? 'مجهول' : (p[k] > 0 ? 'معروف' : 'مقدر') }));
    const known = rows.filter(r=>r.state==='معروف').length, estimated = rows.filter(r=>r.state==='مقدر').length, unknownCount = rows.filter(r=>r.state==='مجهول').length;
    const completeness = Math.round((known + estimated*0.5) / rows.length * 100);
    const assumptions = rows.filter(r=>r.state!=='معروف').map(r=>`${r.label}: ${r.state==='مجهول'?'علّمتَه «مش عارف» فاستُخدمت القيمة المدخلة/الافتراضية بحذر':'غير مدخل، عومل كصفر أو افتراض معلن'} (ثقة منخفضة)`);
    return { rows, known, estimated, unknown: unknownCount, completeness, assumptions };
  }
  function consistencyWarnings(p, pricing) {
    const w=[]; const unknown=new Set(p.unknownFields||[]);
    if (p.sellPrice>0 && p.productCost>=p.sellPrice) w.push('تكلفة المنتج تساوي سعر البيع أو تتجاوزه قبل أي مصروف آخر.');
    if (p.capacity>0 && p.monthlyDemand>p.capacity) w.push('الطلب المتوقع أكبر من الطاقة الشهرية المعلنة.');
    if (p.marketingBudget>0 && p.capital>0 && p.marketingBudget>p.capital) w.push('ميزانية تسويق شهر واحد أكبر من رأس المال المعلن.');
    if (p.currentStock>0 && p.monthlyDemand>0 && p.currentStock>p.monthlyDemand*6) w.push('المخزون الحالي يكفي أكثر من 6 أشهر بالطلب المتوقع — راجع الراكد والسيولة.');
    if (p.feePercent+p.returnRatePercent>=60) w.push('الرسوم والمرتجعات معًا 60% فأكثر من السعر — تحقق من الإدخال.');
    if (pricing && pricing.losing) w.push('السعر الحالي تحت خط التعادل على أرقامك.');
    if (unknown.has('sellPrice')||unknown.has('productCost')) w.push('السعر أو التكلفة مجهول: قرارات التسعير مؤقتة حتى تدخل رقمًا فعليًا.');
    if (pricing && p.adPerSale > 0 && pricing.profit > 0 && p.adPerSale > pricing.profit) w.push('شذوذ: إعلان كل بيعة أكبر من ربح البيعة نفسه.');
    if (p.fixedMonthly > 0 && p.capital > 0 && p.fixedMonthly > p.capital) w.push('شذوذ: ثابت شهر واحد أكبر من رأس المال.');
    if (p.conversionRatePercent > 60) w.push('شذوذ: نسبة تحويل فوق 60% غير معتادة — تحقق من تعريفها.');
    if (p.repeatOrders > 20) w.push('شذوذ: متوسط طلبات عميل فوق 20 يضخم قيمة العميل — تحقق.');
    if (p.goalUnits > 0 && p.capacity > 0 && p.goalUnits > p.capacity * 3) w.push('هدف 90 يومًا أكبر من طاقة 3 أشهر المعلنة.');
    if (p.monthlyDemand > 0 && p.currentStock === 0) w.push('طلب متوقع مع مخزون صفر — نفاد فوري ما لم يكن إنتاجًا عند الطلب.');
    if (p.elasticity > 0) w.push('مرونة سعر موجبة مدخلة؛ المعتاد سالبة (سعر أعلى = طلب أقل).');
    if (Array.isArray(p.salesHistory) && p.salesHistory.length >= 4) { const h=p.salesHistory, mean=h.reduce((a,b)=>a+b,0)/h.length, sd=Math.sqrt(h.reduce((a,b)=>a+(b-mean)**2,0)/h.length);
      if (sd > 0 && h.some(x => Math.abs(x - mean) > 2.5 * sd)) w.push('شذوذ في سلسلة المبيعات: قيمة بعيدة عن المتوسط بأكثر من 2.5 انحراف — راجعها قبل التوقع.'); }
    if ((p.products||[]).some(x => x.price > 0 && p.sellPrice > 0 && Math.abs(x.price - p.sellPrice) / p.sellPrice > 1)) w.push('سعر منتج في القائمة يبتعد أكثر من 100% عن السعر الأساسي — تحقق من الإدخال.');
    return w;
  }
  function productEconomics(p, pricing) {
    const keep = pricing ? pricing.keepRate : Math.max(0, 1-(p.feePercent+p.returnRatePercent)/100);
    const shared = p.packaging+p.shipping+p.feeFixed+p.adPerSale;
    const list = (p.products && p.products.length ? p.products : [{name:p.product,price:p.sellPrice,cost:p.productCost,units:p.monthlyDemand,stock:p.currentStock}])
      .map(x=>{ const profit=r2(x.price*keep-(x.cost+shared)); return {...x, profit, marginPercent:x.price>0?r2(profit/x.price*100):null, revenue:r2(x.price*x.units), contribution:r2(profit*x.units), stockDays:x.units>0?r2(x.stock/(x.units/30)):null}; })
      .sort((a,b)=>b.contribution-a.contribution);
    const totalContribution = list.reduce((a,x)=>a+Math.max(0,x.contribution),0)||1; let cum=0;
    list.forEach(x=>{ const before=cum; cum+=Math.max(0,x.contribution)/totalContribution*100; x.abc = x.contribution<=0?'خاسر':before<70?'A':before<90?'B':'C'; x.sharePercent=r2(Math.max(0,x.contribution)/totalContribution*100); });
    return list;
  }
  function healthScores(p, d) {
    const band=v=>v>=75?'قوي':v>=55?'مقبول':v>=35?'ضعيف':'خطر';
    const mk=(name,score,driver)=>({name,score:Math.round(clamp(score,0,100)),band:band(clamp(score,0,100)),driver});
    const cashMonths = (p.marketingBudget+p.fixedMonthly)>0 ? p.capital/(p.marketingBudget+p.fixedMonthly) : 0;
    return [
      mk('التسعير والهامش', d.margin==null?10:clamp(d.margin*2.5,0,100), d.margin==null?'بيانات سعر/تكلفة ناقصة':`هامش ${d.margin}%`),
      mk('السيولة', clamp(cashMonths*18,0,100), `رأس المال يغطي ${r2(cashMonths)} شهر من التسويق والثابت المعلن`),
      mk('الطلب', p.monthlyDemand>0?65:15, p.monthlyDemand>0?`طلب متوقع ${p.monthlyDemand}/شهر`:'لا توقع طلب'),
      mk('المخزون', d.stockDays==null?30:d.stockDays>=p.leadTimeDays*2&&d.stockDays<=90?85:d.stockDays>=p.leadTimeDays?60:30, d.stockDays==null?'تغطية غير محسوبة':`تغطية ${d.stockDays} يوم`),
      mk('القنوات', p.channels?70:25, p.channels?'قنوات قائمة مذكورة':'لا قنوات مذكورة'),
      mk('الموردون', d.suppliers.length?75:p.suppliers?55:20, d.suppliers.length?'مرشحون مقيّمون':p.suppliers?'موردون مذكورون دون تقييم':'لا موردون مذكورون'),
      mk('العمليات والفريق', (p.capacity>0?55:30)+(p.team>=2?25:10), `فريق ${p.team}، طاقة ${p.capacity||'غير مذكورة'}`),
      mk('ثقة البيانات', d.confidence.completeness, `اكتمال ${d.confidence.completeness}%`),
    ];
  }
  function demandForecast(p) {
    const presets={'ثابتة':[1,1,1,1,1,1,1,1,1,1,1,1],'صيفية':[.9,.9,1,1.05,1.15,1.25,1.3,1.2,1.05,.95,.9,.9],'شتوية':[1.2,1.1,.95,.9,.85,.8,.8,.85,.95,1.05,1.15,1.25],'رمضانية/مواسم':[.95,.95,1,1.3,1.15,.9,.95,1,1,1.05,1.1,1.2]};
    let f;
    if (p.hijriEnabled || p.seasonality === 'هجرية (رمضان/عيدان)' || p.seasonality === 'رمضانية/مواسم')
      f = hijriSeasonality(p).rows.map(r => r.factor);
    else if (p.seasonality === 'قطاعية') f = sectorPackFor(p).monthlyFactors;
    else f = presets[p.seasonality]||presets['ثابتة'];
    return f.map((factor,i)=>{ const base=Math.round(p.monthlyDemand*factor*Math.pow(1.02,i)); return {month:i+1,factor,base,low:Math.round(base*.75),high:Math.round(base*1.3)}; });
  }
  function cashflow12(p,d,forecast) {
    let cash=p.capital, stock=p.currentStock; const keep=d.pricing?d.pricing.keepRate:1;
    return forecast.map(m=>{ const revenue=r2(m.base*p.sellPrice*keep); const buyUnits=Math.max(0,m.base-stock); const purchases=r2(buyUnits*(p.productCost+p.packaging)); stock=Math.max(0,stock+buyUnits-m.base);
      const out=r2(purchases+p.marketingBudget+p.fixedMonthly+m.base*(p.shipping+p.feeFixed+p.adPerSale)); const net=r2(revenue-out); cash=r2(cash+net);
      return {month:m.month,units:m.base,revenue,purchases,marketing:p.marketingBudget,fixed:p.fixedMonthly,net,cash,stock:Math.round(stock)}; });
  }
  function sensitivity(p,d) {
    const base=d.scenarios[1].netMonthly;
    const mk=(label,units,profit,marketing)=>{ const net=profit==null?null:r2(units*profit-marketing-p.fixedMonthly); return {label,net,delta:net==null||base==null?null:r2(net-base)}; };
    const priceUp=pricingCalc({...p,sellPrice:p.sellPrice*1.1}), priceDown=pricingCalc({...p,sellPrice:p.sellPrice*.9});
    const costUp=pricingCalc({...p,productCost:p.productCost*1.1}), costDown=pricingCalc({...p,productCost:p.productCost*.9});
    return [mk('سعر +10%',p.monthlyDemand,priceUp&&priceUp.profit,p.marketingBudget),mk('سعر −10%',p.monthlyDemand,priceDown&&priceDown.profit,p.marketingBudget),
      mk('تكلفة +10%',p.monthlyDemand,costUp&&costUp.profit,p.marketingBudget),mk('تكلفة −10%',p.monthlyDemand,costDown&&costDown.profit,p.marketingBudget),
      mk('طلب +10%',p.monthlyDemand*1.1,d.profitUnit,p.marketingBudget),mk('طلب −10%',p.monthlyDemand*.9,d.profitUnit,p.marketingBudget),
      mk('تسويق +10%',p.monthlyDemand,d.profitUnit,p.marketingBudget*1.1),mk('تسويق −10%',p.monthlyDemand,d.profitUnit,p.marketingBudget*.9)];
  }
  function importShopData(state) {
    const st=state||{}; const products=(Array.isArray(st.products)?st.products:[]).slice(0,30).map(x=>({name:s(x.name,'منتج'),price:num(x.price),cost:num(x.cost),units:0,stock:num(x.stock)}));
    const suppliers=(Array.isArray(st.suppliers)?st.suppliers:[]).map(x=>s(x.company||x.name)).filter(Boolean);
    return { business:s(st.settings&&st.settings.shopName), products, suppliersText:suppliers.join('، '),
      currentStock:products.reduce((a,x)=>a+x.stock,0), sellPrice:products[0]?products[0].price:0, productCost:products[0]?products[0].cost:0,
      product:products[0]?products[0].name:'', isDemo:st.dataMode==='demo' };
  }
  function extractNumbers(text) {
    const norm=String(text||'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g,'.').replace(/٬/g,'');
    return (norm.match(/-?\d+(?:\.\d+)?/g)||[]).map(x=>String(Number(x)));
  }
  function validatePolishedReport(original, polished) {
    const allowed=new Map(); extractNumbers(original).forEach(n=>allowed.set(n,(allowed.get(n)||0)+1));
    const newNumbers=[];
    extractNumbers(polished).forEach(n=>{ const c=allowed.get(n)||0; if(c>0) allowed.set(n,c-1); else newNumbers.push(n); });
    const origLinks=(String(original).match(/https?:\/\/[^\s)]+/g)||[]); const newLinks=(String(polished).match(/https?:\/\/[^\s)]+/g)||[]).filter(u=>!origLinks.includes(u));
    return { ok:newNumbers.length===0&&newLinks.length===0, newNumbers:[...new Set(newNumbers)], newLinks };
  }
  function compareReportVersions(prev,current) {
    if(!prev||!current) return null;
    const diff=k=>(prev[k]==null||current[k]==null)?null:r2(current[k]-prev[k]);
    return { readiness:diff('readiness'), breakEven:diff('breakEven'), margin:diff('margin'), netMonthly:diff('netMonthly') };
  }
  function decisionEngine(input) {
    const p = normalizeProject(input);
    const pricing = pricingCalc(p);
    const margin = pricing ? pricing.marginPercent : null;
    const profitUnit = pricing ? pricing.profit : null;
    const dailyDemand = p.monthlyDemand > 0 ? p.monthlyDemand / 30 : 0;
    const stockDays = dailyDemand > 0 ? r2(p.currentStock / dailyDemand) : null;
    const safetyStock = Math.ceil(dailyDemand * p.leadTimeDays * 0.5);
    const reorderPoint = dailyDemand > 0 ? Math.ceil(dailyDemand * p.leadTimeDays + safetyStock) : null;
    const holdingPerUnitYear = p.productCost * p.holdingRatePercent / 100;
    const eoq = (p.monthlyDemand > 0 && p.orderCost > 0 && holdingPerUnitYear > 0)
      ? Math.max(1, Math.round(Math.sqrt(2 * p.monthlyDemand * 12 * p.orderCost / holdingPerUnitYear))) : null;
    const capacityUse = p.capacity > 0 && p.monthlyDemand > 0 ? r2(p.monthlyDemand / p.capacity * 100) : null;
    const budgetPerUnit = p.monthlyDemand > 0 ? r2(p.marketingBudget / p.monthlyDemand) : null;
    // درجة جاهزية: مكونات معلنة الأوزان
    const parts = [];
    const completenessFields = ['business', 'industry', 'product', 'city', 'audience', 'channels', 'competitors', 'suppliers', 'goal90'];
    const filled = completenessFields.filter(k => p[k] && !['مشروعي', 'قطاع عام', 'المنتج الأساسي', 'مدينتي', 'عملاء محليون', 'نمو المبيعات'].includes(p[k])).length;
    parts.push({ name: 'اكتمال البيانات', score: r2(filled / completenessFields.length * 20), max: 20 });
    parts.push({ name: 'هامش الربح', score: margin == null ? 0 : r2(clamp(margin, 0, 40) / 40 * 25), max: 25 });
    parts.push({ name: 'ميزانية تسويق كافية', score: p.marketingBudget > 0 ? (budgetPerUnit != null && profitUnit > 0 && budgetPerUnit < profitUnit ? 15 : 9) : 0, max: 15 });
    parts.push({ name: 'تغطية مخزون', score: stockDays == null ? 5 : stockDays >= p.leadTimeDays * 2 ? 15 : stockDays >= p.leadTimeDays ? 10 : 4, max: 15 });
    parts.push({ name: 'قنوات بيع قائمة', score: p.channels ? 15 : 5, max: 15 });
    parts.push({ name: 'هدف 90 يومًا واضح', score: p.goal90 && p.goal90 !== 'نمو المبيعات' ? 10 : 4, max: 10 });
    const readiness = Math.round(parts.reduce((a, x) => a + x.score, 0));
    const scenarios = [['متحفظ', 0.7], ['أساسي', 1], ['متفائل', 1.4]].map(([name, factor]) => {
      const units = Math.round(p.monthlyDemand * factor);
      const gross = profitUnit != null ? r2(units * profitUnit) : null;
      const net = gross != null ? r2(gross - p.marketingBudget - p.fixedMonthly) : null;
      return { name, factor, units, grossProfit: gross, netMonthly: net };
    });
    const channels = channelPlan(p);
    const suppliers = scoreSuppliers(p.supplierCandidates);
    const decisions = [];
    if (pricing && pricing.losing) decisions.push({ title: 'أوقف البيع بالسعر الحالي أو ارفعه فورًا', why: `سعرك ${p.sellPrice} تحت سعر التعادل ${pricing.breakEven} ${p.currency}، فكل بيعة تخسر ${Math.abs(pricing.profit)} ${p.currency}. لا إعلان يصلح هامشًا سالبًا.`, linked: 'السعر ← التسويق: جمّد الإعلانات حتى يصبح الهامش موجبًا.' });
    else if (pricing) decisions.push({ title: `لا تنزل تحت ${pricing.breakEven} ${p.currency}`, why: `هذا خط التعادل على أرقامك؛ هامشك الحالي ${margin}% وربح البيعة ${profitUnit} ${p.currency}.`, linked: 'السعر ← الخصم: أي خصم يجب أن يبقى فوق خط التعادل.' });
    if (reorderPoint != null) decisions.push({ title: p.currentStock <= reorderPoint ? 'اطلب مخزونًا الآن' : `اطلب عند وصول المخزون إلى ${reorderPoint} وحدة`, why: `طلب متوقع ${p.monthlyDemand}/شهر ومهلة توريد ${p.leadTimeDays} يوم ومخزون أمان ${safetyStock} وحدة؛ مخزونك الحالي يكفي ${stockDays} يوم تقريبًا.`, linked: 'الطلب المتوقع ← المخزون: زيادة التسويق الناجحة تعني تقديم موعد الطلب.' });
    if (eoq) decisions.push({ title: `كمية طلب اقتصادية تقريبية: ${eoq} وحدة`, why: `توازن تكلفة الطلب (${p.orderCost} ${p.currency}/طلب) مع تكلفة الاحتفاظ (${p.holdingRatePercent}% سنويًا من تكلفة الوحدة). افتراض تقريبي يراجع مع سيولة ومساحة تخزين.`, linked: 'المخزون ← السيولة: كمية أكبر تخفض تكلفة الطلب لكنها تجمّد رأس مال.' });
    if (channels.length && p.marketingBudget > 0) decisions.push({ title: `ركّز الميزانية على: ${channels[0].name}`, why: `${channels[0].amount} ${p.currency} (${channels[0].percent}%) من ميزانية ${p.marketingBudget} ${p.currency}، بقيود حد أدنى/أقصى لكل قناة حتى لا تراهن على قناة واحدة.`, linked: 'التسويق ← المخزون والسعر: لا توسّع قناة ناجحة قبل تأمين مخزون وهامش.' });
    if (capacityUse != null && capacityUse > 85) decisions.push({ title: 'طاقتك قريبة من الامتلاء', why: `الطلب المتوقع يستخدم ${capacityUse}% من طاقتك الشهرية؛ أي نمو تسويقي يحتاج طاقة أو موردًا بديلًا أولًا.`, linked: 'التسويق ← العمليات: الطلب الزائد بلا طاقة يتحول تأخيرًا ومرتجعات.' });
    if (suppliers.length) decisions.push({ title: `أفضل مورد مرشح بتقييمك: ${suppliers[0].name} (${suppliers[0].score}/100)`, why: 'تقييم موزون: سعر 30%، جودة 25%، موثوقية 20%، مهلة 15%، شروط دفع 10% — على درجاتك أنت، فتحقق بعينة وطلب صغير.', linked: 'المورد ← السعر والمخزون: مهلة أقصر تخفض مخزون الأمان المطلوب.' });
    const confidence = dataConfidence(p);
    const partial = { margin, stockDays, suppliers, confidence };
    const products = productEconomics(p, pricing);
    const forecast = demandForecast(p);
    const cashflow = cashflow12(p, { pricing }, forecast);
    const priceBands = pricing ? { floor: pricing.breakEven, target: (pricing.keepRate-0.25)>0?r2(pricing.fixedCosts/(pricing.keepRate-0.25)):null, ceiling: r2(Math.max(p.sellPrice*1.3, pricing.breakEven*1.45)) } : null;
    const goalUnits = p.goalUnits>0?p.goalUnits:Math.round(p.monthlyDemand*3);
    const conv = p.conversionRatePercent>0?p.conversionRatePercent:10;
    const funnel = { goalUnits, conversionRatePercent:conv, conversionAssumed:!(p.conversionRatePercent>0), leadsNeeded:goalUnits>0?Math.ceil(goalUnits/(conv/100)):null, clicksNeeded:goalUnits>0?Math.ceil(goalUnits/(conv/100)/0.02):null };
    const cac = goalUnits>0&&p.marketingBudget>0?r2(p.marketingBudget*3/goalUnits):null;
    const ltv = profitUnit!=null?r2(profitUnit*(p.repeatOrders>0?p.repeatOrders:1)):null;
    const channelEconomics = channels.map(c=>{ const units=p.monthlyDemand>0?Math.round(p.monthlyDemand*c.percent/100):0; return {...c, expectedUnits:units, cac:units>0?r2(c.amount/units):null, contribution:units>0&&profitUnit!=null?r2(units*profitUnit-c.amount):null}; });
    const risks=[]; const addRisk=(risk,signal,mitigation)=>risks.push({risk,signal,mitigation});
    if(pricing&&pricing.losing)addRisk('بيع بخسارة','سعر تحت التعادل','ارفع السعر أو اخفض التكلفة قبل الإعلان');
    if(stockDays!=null&&stockDays<p.leadTimeDays)addRisk('نفاد مخزون','تغطية أقل من مهلة التوريد','اطلب الآن وابنِ موردًا بديلًا');
    if(capacityUse!=null&&capacityUse>85)addRisk('اختناق طاقة','استخدام فوق 85%','طاقة إضافية أو حد للطلبات');
    if(cashflow.some(m=>m.cash<0))addRisk('سيولة سالبة','شهر نقدي تحت الصفر في التوقع','قلل كمية الطلب أو أجل دفع/تسويق');
    if(confidence.completeness<60)addRisk('قرارات على بيانات ناقصة','اكتمال أقل من 60%','استبدل المجهول بأرقام فعلية');
    if(!suppliers.length)addRisk('اعتماد مورد غير مقيّم','لا مرشحين مقيمين','قيّم 3 موردين بعينات');
    const sens = sensitivity(p,{scenarios,profitUnit});
    const reverseStress = { demandDropToZeroPercent:(profitUnit>0&&p.monthlyDemand>0)?r2(clamp((1-(p.marketingBudget+p.fixedMonthly)/(p.monthlyDemand*profitUnit))*100,-100,100)):null };
    const health = healthScores(p,{margin,stockDays,suppliers,confidence});
    const smoothing = exponentialSmoothingForecast(p.salesHistory, 6);
    const monte = monteCarlo(p, { trials: 2000, seed: 42 });
    const mix = productMixOptimization(products, p.capacity, p.inventoryBudget);
    const elasticityTest = priceElasticityTest(p, p.elasticity);
    const reorderSL = reorderServiceLevel(p, smoothing ? smoothing.cvPercent : 0);
    const restock = restockPriority(products, p.inventoryBudget > 0 ? p.inventoryBudget : p.capital * 0.3);
    const diminishing = diminishingReturnsAllocation(p.marketingBudget, channels, p.monthlyDemand);
    return { sector: sectorPackFor(p), depth: wizardDepthPlan(p.depth), hijri: hijriSeasonality(p), makeBuy: makeVsBuy(p), monteCarlo: monte, mix, elasticityTest, smoothing, reorderSL, restock, diminishing, confidence, warnings: consistencyWarnings(p,pricing), products, forecast, cashflow, priceBands, funnel, cac, ltv, paybackOrders:(cac!=null&&profitUnit>0)?r2(cac/profitUnit):null, channelEconomics, risks, sensitivity:sens, reverseStress, health, project: p, pricing, margin, profitUnit, dailyDemand: r2(dailyDemand), stockDays, safetyStock, reorderPoint, eoq, capacityUse, budgetPerUnit, readiness, readinessParts: parts, readinessLabel: readiness >= 75 ? 'جاهز للنمو بحذر' : readiness >= 50 ? 'جاهز للتنفيذ مع إصلاحات' : readiness >= 30 ? 'يحتاج تأسيسًا قبل التوسع' : 'غير جاهز — عالج الأساسيات أولًا', scenarios, channels, suppliers, decisions };
  }
  function searchLinks(input) {
    const p = normalizeProject(input);
    const q = encodeURIComponent;
    const g = query => 'https://www.google.com/search?q=' + q(query);
    const maps = query => 'https://www.google.com/maps/search/?api=1&query=' + q(query);
    const li = query => 'https://www.linkedin.com/search/results/all/?keywords=' + q(query);
    const base = `${p.product} ${p.industry}`;
    const pack = sectorPackFor(p);
    const fill = tpl => tpl.replace('{product}', p.product).replace('{industry}', p.industry).replace('{city}', p.city).replace('{country}', p.country).replace('{audience}', p.audience);
    const sectorLinks = kind => (pack.searchTemplates[kind] || []).map(tpl => ({ label:'قالب قطاع ' + pack.label + ': ' + fill(tpl), url:g(fill(tpl)) }));
    return [
      { type: 'موردون', links: [
        { label: 'بحث جوجل: موردون بالجملة', url: g(`مورد ${base} بالجملة ${p.city} ${p.country}`) },
        { label: 'خرائط: أسواق ومخازن جملة قريبة', url: maps(`سوق جملة ${p.industry} ${p.city}`) },
        { label: 'منصات B2B عالمية', url: g(`site:alibaba.com OR site:made-in-china.com ${p.product} supplier`) },
        { label: 'LinkedIn: مسؤولي مشتريات وموردين', url: li(`${p.industry} supplier ${p.country}`) }, ...sectorLinks('suppliers'),
      ]},
      { type: 'موزعون', links: [
        { label: 'بحث جوجل: موزعون معتمدون', url: g(`موزع ${base} ${p.country}`) },
        { label: 'خرائط: شركات توزيع', url: maps(`شركة توزيع ${p.industry} ${p.city}`) },
        { label: 'LinkedIn: مديرو توزيع ومبيعات', url: li(`distribution manager ${p.industry} ${p.country}`) }, ...sectorLinks('distributors'),
      ]},
      { type: 'وكلاء', links: [
        { label: 'بحث جوجل: وكلاء تجاريون', url: g(`وكيل تجاري ${base} ${p.country}`) },
        { label: 'غرف تجارية ومعارض', url: g(`معرض ${p.industry} ${p.country} غرفة تجارية`) },
        { label: 'LinkedIn: وكلاء وممثلون تجاريون', url: li(`commercial agent ${p.industry} ${p.country}`) },
      ]},
      { type: 'عملاء', links: [
        { label: 'بحث جوجل: أين يبحث عميلك', url: g(`${p.audience} ${p.product} ${p.city}`) },
        { label: 'خرائط: أماكن تجمع جمهورك', url: maps(`${p.industry} ${p.city}`) },
        { label: 'LinkedIn: عملاء شركات محتملون', url: li(`${p.audience} ${p.country}`) }, ...sectorLinks('customers'),
      ]},
    ];
  }
  function buildProjectReport(input) {
    const d = decisionEngine(input), p = d.project, cur = p.currency;
    const money = n => n == null ? 'غير محسوب (بيانات ناقصة)' : `${(Number(n) === 0 ? 0 : Number(n)).toLocaleString('ar-EG-u-nu-latn')} ${cur}`;
    const links = searchLinks(p);
    const linkLines = type => links.filter(x => x.type === type).flatMap(x => x.links.map(l => `- [${l.label}](${l.url})`));
    const weeks = ['تثبيت العرض والسعر فوق خط التعادل وكتابة وعد قيمة واحد','بناء قائمة 30 عميلًا محتملًا والتواصل الشخصي معهم','محتوى قصير يومي: مشكلة/حل/دليل وسعر واضح','طلب عينات من 3 موردين ومقارنة موزونة','عرض افتتاحي محدود وقياس تحويل الاستفسار لبيع','شراكتان مكملتان وتبادل ترشيحات','مراجعة أرقام: هامش ومرتجعات وتكلفة عميل وتعديل قناة ضعيفة','تواصل مع 5 موزعين/وكلاء مرشحين بنموذج التواصل','حملة إعادة استهداف لزوار/سائلين لم يشتروا','تحسين صفحة/كتالوج واتساب وسرعة الرد','عرض للعملاء الحاليين وطلب ترشيحات وشهادات','تفاوض مورد على أجل دفع أو سعر كمية','مراجعة 90 يومًا: ما نجح يضاعف، ما فشل يوقف، وتحديث التقرير'];
    const L = [];
    L.push(`# تقرير مشروع كامل — ${p.business}`);
    L.push(`> تقرير قرارات حتمي من بياناتك أنت: كل رقم محسوب بالكود بقاعدة معلنة، والافتراضات موسومة. لا أسماء شركات أو أرقام سوق مختلقة؛ أماكن البحث روابط ومنهجية تتحقق منها بنفسك. ليست نصيحة قانونية أو ضريبية أو استثمارية.`);
    // 1 قرارات أولًا
    L.push(`\n## 1) صفحة القرارات أولًا — ملخص تنفيذي`);
    L.push(`- **درجة الجاهزية: ${d.readiness}/100 — ${d.readinessLabel}.** اكتمال البيانات ${d.confidence.completeness}%.`);
    const cashVals = d.cashflow.map(m=>m.cash);
    L.push(`- مدى نقدي متوقع خلال 12 شهرًا (افتراضات معلنة أدناه): من ${money(Math.min(...cashVals))} إلى ${money(Math.max(...cashVals))}، بدءًا من رأس مال ${money(p.capital)}.`);
    L.push(`### أهم القرارات الآن (3–5)`);
    d.decisions.slice(0,5).forEach((x,i)=>L.push(`${i+1}. **${x.title}** — ${x.why}\n   - ترابط: ${x.linked}`));
    L.push(`### أكبر المخاطر`);
    (d.risks.length?d.risks:[{risk:'لا أعلام خطر حادة من المحرك',signal:'—',mitigation:'استمر في القياس الأسبوعي'}]).slice(0,4).forEach(r=>L.push(`- **${r.risk}**: ${r.signal}. التخفيف: ${r.mitigation}.`));
    L.push(`### أكبر الروافع`);
    L.push(`- السعر فوق التعادل، قناة التسويق الأولى (${d.channels[0]?d.channels[0].name:'غير محددة'})، وتأمين مخزون قبل أي توسع طلب.`);
    // 2 ثقة
    L.push(`\n## 2) ثقة البيانات والافتراضات`);
    L.push(`- اكتمال البيانات **${d.confidence.completeness}%**: معروف ${d.confidence.known}، مقدر/غير مدخل ${d.confidence.estimated}، مجهول «مش عارف» ${d.confidence.unknown} من ${d.confidence.rows.length} حقلًا رقميًا أساسيًا.`);
    L.push(`| الحقل | الحالة |`); L.push(`|---|---|`);
    d.confidence.rows.forEach(r=>L.push(`| ${r.label} | ${r.state} |`));
    if(d.confidence.assumptions.length){ L.push(`\nافتراضات منخفضة الثقة:`); d.confidence.assumptions.forEach(a=>L.push(`- ${a}`)); }
    if(d.warnings.length){ L.push(`\nتحذيرات اتساق (لا تمنع التقرير):`); d.warnings.forEach(w=>L.push(`- تنبيه: ${w}`)); }
    L.push(`- عمق المعالج: **${d.depth.label}** (${d.depth.minutes} تقريبًا) — ${d.depth.adds}. الأعمق يضيف حقولًا فقط ولا يمسح بياناتك.`);
    L.push(`- حزمة قطاع: **${d.sector.label}** (${d.sector.matchedBy}). افتراضات إرشادية منخفضة الثقة للاختبار لا حقائق سوق: مرتجعات ${d.sector.assumptions.returnRatePercent}%، رسوم ${d.sector.assumptions.feePercent}%، احتفاظ ${d.sector.assumptions.holdingRatePercent}%، مهلة ${d.sector.assumptions.leadTimeDays} يوم، تحويل ${d.sector.assumptions.conversionRatePercent}%، مرونة ${d.sector.assumptions.elasticity}. لم تُستبدل أرقامك بها؛ قارن واستبدل بفعليك.`);
    L.push(`- المحاكاة العميقة بملايين الاحتمالات (أسفل وجهة التقرير) تخفض خطأ المعاينة وتقيس التقارب بفاصل ثقة، لكنها لا تصحح مدخلًا مجهولًا أو افتراضًا خاطئًا: دقة التقرير الحقيقية على قد اكتمال البيانات هنا.`);
    // 3 صحة
    L.push(`\n## 3) درجات الصحة (8)`);
    L.push(`| المجال | الدرجة | النطاق | المحرك |`); L.push(`|---|---:|---|---|`);
    d.health.forEach(h=>L.push(`| ${h.name} | ${h.score}/100 | ${h.band} | ${h.driver} |`));
    L.push(`> درجات قواعد معلنة للاختبار لا حقائق سوق؛ راجع المحرك لا الرقم وحده.`);
    L.push(`\n### مكونات الجاهزية`);
    L.push(`| المكون | الدرجة | الحد |`); L.push(`|---|---:|---:|`);
    d.readinessParts.forEach(x=>L.push(`| ${x.name} | ${x.score} | ${x.max} |`));
    // 4 لقطة
    L.push(`\n## 4) لقطة النشاط للتأكيد`);
    L.push(`- النشاط: ${p.business} — ${p.industry}، المنتج الأساسي: ${p.product}، المكان: ${p.city}، ${p.country}، المرحلة: ${p.stage}، الفريق: ${p.team}.`);
    L.push(`- حزمة القطاع: ${d.sector.label}، عمق المعالج: ${d.depth.label}، منتجات مدخلة: ${d.products.length} (الحد 30).`);
    L.push(`- عميلك: ${p.audience}. قنواتك: ${p.channels||'غير مذكورة'}. هدف 90 يومًا: ${p.goal90}.`);
    L.push(`- رأس مال ${money(p.capital)}، تسويق ${money(p.marketingBudget)}/شهر، ثابت ${money(p.fixedMonthly)}/شهر، طلب متوقع ${p.monthlyDemand} وحدة/شهر، مخزون ${p.currentStock}، طاقة ${p.capacity||'غير مذكورة'}.`);
    L.push(`> إن وجدت خطأ في اللقطة، صحّح المدخلات وأعد التوليد؛ كل الأقسام تتغير معها.`);
    // 5 منتجات
    L.push(`\n## 5) اقتصاديات الوحدة ومحفظة المنتجات`);
    L.push(`| المنتج | سعر | تكلفة | وحدات/شهر | ربح وحدة | هامش | مساهمة شهرية | ABC | مخزون/أيام |`);
    L.push(`|---|---:|---:|---:|---:|---:|---:|---|---:|`);
    d.products.forEach(x=>L.push(`| ${x.name} | ${money(x.price)} | ${money(x.cost)} | ${x.units} | ${money(x.profit)} | ${x.marginPercent==null?'—':x.marginPercent+'%'} | ${money(x.contribution)} | ${x.abc} | ${x.stock} / ${x.stockDays==null?'—':x.stockDays} |`));
    const losers=d.products.filter(x=>x.profit<=0);
    L.push(losers.length?`- تنبيه: منتجات خاسرة على أرقامك: ${losers.map(x=>x.name).join('، ')} — ارفع سعرها أو اخفض تكلفتها أو أوقفها؛ لا تعوّضها بحجم أكبر.`:'- لا منتج خاسر في القائمة المدخلة.');
    L.push(`- توصية مزيج: ركّز تسويقًا ومخزونًا على A، حسّن B بسعر/تكلفة، وراجع C/الخاسر قبل إعادة طلبه. ABC هنا بالمساهمة الشهرية لا بالإيراد.`);
    if(d.mix){ L.push(`\n### مزيج منتجات مقيد (LP)`); L.push(`| المنتج | وحدات مقترحة/شهر | مساهمة | إنفاق مخزون |`); L.push(`|---|---:|---:|---:|`);
      d.mix.plan.forEach(x=>L.push(`| ${x.name} | ${x.units} | ${money(x.contribution)} | ${money(x.spend)} |`));
      L.push(`- إجمالي مساهمة المزيج ${money(d.mix.totalContribution)} بوحدات ${d.mix.totalUnits}${d.mix.capacityUsed!=null?` (${d.mix.capacityUsed}% من الطاقة)`:''} وإنفاق ${money(d.mix.totalSpend)}. ${d.mix.note}`);
      if(d.mix.shadowPrices.length) L.push(`- أسعار ظل: ${d.mix.shadowPrices.map(x=>x.constraint+' ≈ '+money(x.shadowPrice)+' لكل وحدة تخفيف').join('، ')}.`); }
    if(d.restock){ L.push(`\n### أولوية إعادة تموين بميزانية ${money(d.restock.budget)}`); L.push(`| المنتج | احتياج | اشترِ | إنفاق | مساهمة متوقعة |`); L.push(`|---|---:|---:|---:|---:|`);
      d.restock.plan.forEach(x=>L.push(`| ${x.name} | ${x.need} | ${x.buy} | ${money(x.spend)} | ${money(x.expectedContribution)} |`));
      L.push(`- ${d.restock.note}`); }
    // 6 تسعير
    L.push(`\n## 6) التسعير والهامش`);
    if(d.pricing&&d.priceBands){
      L.push(`- **أرضية سعر (تعادل): ${money(d.priceBands.floor)}** — تحتها تخسر. **هدف (هامش 25%): ${money(d.priceBands.target)}**. **سقف اختبار مقترح: ${money(d.priceBands.ceiling)}** (افتراض اختبار لا سعر سوق). سعرك الحالي ${money(p.sellPrice)}، ربح البيعة ${money(d.profitUnit)}، الهامش ${d.margin}%.`);
      L.push(`| السيناريو | السعر | ربح البيعة | الهامش |`); L.push(`|---|---:|---:|---:|`);
      ['سعر التعادل','سعرك الحالي','سعرك +15%'].forEach((n,i)=>{const sc=d.pricing.scenarios[i];L.push(`| ${n} | ${money(sc.price)} | ${money(sc.profit)} | ${sc.marginPercent}% |`);});
      L.push(`- خطة اختبار سعر: أسبوع بسعرك الحالي، أسبوع بسعر الهدف على شريحة/قناة واحدة، قارن تحويلًا وربحًا إجماليًا لا مبيعات فقط؛ ثبّت الأعلى ربحًا إن لم تنهار نسبة التحويل.`);
      L.push(`- قاعدة خصم: لا خصم تحت الأرضية، واربطه بكمية أو دفع مقدم أو مدة.`);
    } else L.push(`- التسعير غير محسوب: أدخل سعر بيع وتكلفة أكبر من صفر ونسب رسوم/مرتجعات أقل من 100% مجتمعة.`);
    if(d.elasticityTest){ const et=d.elasticityTest; L.push(`\n### اختبار أسعار بمرونة طلب (${et.elasticity}${et.assumed?' افتراضية':''})`);
      L.push(`| السعر | وحدات متوقعة | نطاق وحدات | إيراد | ربح إجمالي |`); L.push(`|---:|---:|---|---:|---:|`);
      et.rows.forEach(r=>L.push(`| ${money(r.price)} | ${r.units} | ${r.unitsLow}–${r.unitsHigh} | ${money(r.revenue)} | ${money(r.totalProfit)} |`));
      L.push(`- مرشح اختبار أول: ${money(et.bestTestPrice)}. ${et.note}`); }
    // 7 طلب
    L.push(`\n## 7) توقع الطلب والمبيعات 12 شهرًا`);
    L.push(`> افتراض معلن: طلب أساسي ${p.monthlyDemand}/شهر، موسمية «${p.seasonality}» بعوامل بسيطة، نمو 2% شهريًا، نطاق منخفض −25% ومرتفع +30%. عدّل الموسمية من خبرتك.`);
    L.push(`| شهر | عامل موسمية | منخفض | أساسي | مرتفع |`); L.push(`|---:|---:|---:|---:|---:|`);
    d.forecast.forEach(m=>L.push(`| ${m.month} | ${m.factor} | ${m.low} | ${m.base} | ${m.high} |`));
    L.push(`\n### موسمية هجرية (رمضان/عيدان)`);
    L.push(`| شهر توقع | ميلادي | هجري | مناسبة | عامل |`); L.push(`|---:|---|---|---|---:|`);
    d.hijri.rows.forEach(r=>L.push(`| ${r.month} | ${r.gregorian} | ${r.hijriName} ${r.hijriYear} | ${r.event||'—'} | ${r.factor} |`));
    L.push(`- مصدر التقويم: ${d.hijri.source}. أثر رمضان المدخل ${d.hijri.ramadanBoostPercent}% والعيدين ${d.hijri.eidBoostPercent}%${(p.hijriEnabled||p.seasonality.includes('هجرية')||p.seasonality.includes('رمضانية'))?' — مطبق في عوامل التوقع أعلاه.':' — غير مطبق في التوقع حتى تفعّله أو تختار موسمية هجرية.'} ${d.hijri.note}`);
    if(d.smoothing){ const sm=d.smoothing; L.push(`\n### توقع من مبيعاتك الفعلية (تمهيد أسي)`);
      L.push(`- من ${sm.points} شهرًا مدخلًا: ألفا ${sm.alpha}، متوسط خطأ ${sm.mae} وحدة (${sm.mapePercent}% من المتوسط)، معامل اختلاف ${sm.cvPercent}%. توقع الشهر القادم ${sm.forecast[0].units} وحدة بنطاق ${sm.forecast[0].low}–${sm.forecast[0].high}. ${sm.note}`); }
    else L.push(`- أدخل مبيعات شهرية فعلية (3 أشهر فأكثر) في المعالج لتفعيل توقع التمهيد الأسي ومعايرة تقلب الطلب.`);
    // 8 عملاء
    L.push(`\n## 8) العملاء: من وأين وكيف`);
    L.push(`- عميلك كما وصفته: **${p.audience}**. صِغه: جهة لديها مشكلة محددة وتدفع مقابل نتيجة ويمكن الوصول إليها في مكان معروف.`);
    L.push(`- أين يوجد غالبًا (افتراض تتحقق منه): مجتمعات واتساب/فيسبوك المتخصصة، بحث جوجل وخرائط عند نية الشراء، أنشطة مكملة ترشحك، ومعارض/لقاءات القطاع إن كان عميلك شركة.`);
    L.push(`- شرائح قطاع ${d.sector.label} المقترحة للاختبار: ${d.sector.customerSegments.join('؛ ')}.`);
    L.push(`- مواسم قطاع للقياس: ${d.sector.seasons.join('؛ ')}.`);
    L.push(`- كيف تصل: عرض بداية صغير، دليل نتيجة بإذن، سعر واضح، رد خلال ساعة عمل، متابعة بعد 24 ساعة ثم 3 أيام دون إلحاح.`);
    linkLines('عملاء').forEach(l=>L.push(l.replace('- ','- رابط بحث عميل: ')));
    L.push(`- عرض القيمة: «${p.product} لـ${p.audience} بنتيجة واضحة وسعر معلن ومتابعة شخصية». منافسون كما ذكرتهم: ${p.competitors||'غير مذكورين — ادرس 3 حقيقيين قبل أي ادعاء.'}`);
    // 9 قنوات
    L.push(`\n## 9) القنوات وربحيتها`);
    if(d.channelEconomics.length&&p.marketingBudget>0){
      L.push(`| القناة | ميزانية | نسبة | وحدات متوقعة* | CAC تقريبي | مساهمة بعد الميزانية | لماذا |`);
      L.push(`|---|---:|---:|---:|---:|---:|---|`);
      d.channelEconomics.forEach(c=>L.push(`| ${c.name} | ${money(c.amount)} | ${c.percent}% | ${c.expectedUnits} | ${money(c.cac)} | ${money(c.contribution)} | ${c.why} |`));
      L.push(`> *افتراض توزيع الوحدات بنسبة الميزانية للبدء فقط؛ استبدله بتحويل فعلي لكل قناة بعد أسبوعين.`);
    } else L.push(`- لا ميزانية معلنة: محتوى وواتساب وشراكات حتى أول مبيعات، ثم نسبة من الربح.`);
    if(d.diminishing){ L.push(`\n### تخصيص بعوائد متناقصة (بديل محسوب)`);
      L.push(`| القناة | ميزانية | وحدات متوقعة | CAC | CAC حدي |`); L.push(`|---|---:|---:|---:|---:|`);
      d.diminishing.rows.forEach(r=>L.push(`| ${r.name} | ${money(r.amount)} | ${r.expectedUnits} | ${money(r.cac)} | ${money(r.marginalCac)} |`));
      L.push(`- ${d.diminishing.note}`); }
    // 10 تسويق
    L.push(`\n## 10) خطة التسويق 90 يومًا وقمع عكسي`);
    L.push(`- هدف وحدات 90 يومًا المستخدم في القمع: ${d.funnel.goalUnits} وحدة. نسبة تحويل ${d.funnel.conversionRatePercent}%${d.funnel.conversionAssumed?' (افتراض — أدخل نسبتك)':''} تعني حاجة تقريبية إلى ${d.funnel.leadsNeeded??'—'} عميل محتمل و${d.funnel.clicksNeeded??'—'} نقرة/وصول عند افتراض نقر 2%.`);
    L.push(`- CAC تقريبي لهدف 90 يومًا: ${money(d.cac)}، قيمة عميل بربح وحدة × ${p.repeatOrders>0?p.repeatOrders:1} طلب: ${money(d.ltv)}${d.paybackOrders!=null?`، واسترداد CAC بعد حوالي ${d.paybackOrders} طلب`:''}.`);
    L.push(`\n### أسبوعًا بأسبوع`);
    weeks.forEach((w,i)=>L.push(`- **أسبوع ${i+1}:** ${w}.`));
    L.push(`- محتوى: مشكلة العميل، إثبات نتيجة، خلف الكواليس/جودة؛ كل منشور دعوة واحدة.`);
    // 11 مبيعات
    L.push(`\n## 11) المبيعات والمتابعة`);
    L.push(`- مسار: استفسار ← تأهيل بسؤالين ← عرض واضح ← متابعة 24 ساعة ← إغلاق/تذكير. سجّل المصدر والنتيجة لكل استفسار.`);
    L.push(`- مؤشرات أسبوعية: استفسارات، تحويل، متوسط طلب، مرتجعات، زمن رد، CAC فعلي.`);
    // 12 عمليات
    L.push(`\n## 12) العمليات والطاقة`);
    if(d.capacityUse!=null)L.push(`- استخدام طاقة متوقع ${d.capacityUse}% من ${p.capacity} وحدة/شهر${d.capacityUse>85?' — عنق زجاجة قريب: لا توسع تسويق قبل طاقة/مورد بديل.':'.'}`);
    else L.push(`- أدخل طاقة شهرية لمعرفة عنق الزجاجة قبل التوسع.`);
    if(d.makeBuy){ const mb=d.makeBuy; L.push(`\n### صنع أم شراء`);
      L.push(`| خيار | تكلفة وحدة فعالة | ثابت شهري | تكلفة شهرية عند ${mb.demand} وحدة | جودة/5 | مخاطرة/5 | درجة جودة-مخاطرة |`); L.push(`|---|---:|---:|---:|---:|---:|---:|`);
      L.push(`| صنع | ${money(mb.makeEff)} | ${money(mb.makeFixed)} | ${money(mb.makeTotal)} | ${mb.makeQuality} | ${mb.makeRisk} | ${mb.makeScore} |`);
      L.push(`| شراء | ${money(mb.buyEff)} | ${money(mb.buyFixed)} | ${money(mb.buyTotal)} | ${mb.buyQuality} | ${mb.buyRisk} | ${mb.buyScore} |`);
      L.push(`- نقطة تعادل حجم: ${mb.breakEvenUnits==null?'غير محسوبة (تكلفة وحدة متقاربة/ناقصة)':mb.breakEvenUnits+' وحدة/شهر'}. طاقة صنع معلنة: ${mb.makeCapacity||'غير مذكورة'}${mb.capacityOk?'':' — طلبك فوقها!'}`);
      L.push(`- **توصية:** ${mb.recommendation} ${mb.note}`); }
    else L.push(`- صنع أم شراء: أدخل تكلفة صنع وحدة وتكلفة شراء في العمق الكامل لتفعيل مقارنة تعادل الحجم والجودة والمخاطرة.`);
    L.push(`- فريق ${p.team}: وزّع مسؤوليات بيع ومتابعة ومخزون وتسويق بأسماء، لا «الكل يعمل كل شيء».`);
    // 13 مخزون
    L.push(`\n## 13) المخزون وإعادة الطلب`);
    if(d.reorderPoint!=null)L.push(`- طلب ${p.monthlyDemand}/شهر (${d.dailyDemand}/يوم)، مخزون ${p.currentStock} يكفي ${d.stockDays} يوم، نقطة إعادة طلب **${d.reorderPoint}** (مهلة ${p.leadTimeDays} يوم + أمان ${d.safetyStock}).`);
    else L.push(`- أدخل طلبًا ومخزونًا لحساب نقطة إعادة الطلب.`);
    if(d.eoq)L.push(`- كمية طلب اقتصادية تقريبية **${d.eoq}** بافتراض تكلفة طلب ${money(p.orderCost)} واحتفاظ ${p.holdingRatePercent}% سنويًا؛ راجع السيولة والمساحة والصلاحية.`);
    L.push(`- راكد محتمل: أي منتج تغطيته فوق 90 يومًا في جدول المنتجات راجعه بسعر/عرض قبل طلب جديد.`);
    if(d.reorderSL){ const rl=d.reorderSL; L.push(`\n### إعادة طلب بمستوى خدمة واحتمال نفاد`);
      L.push(`| مستوى خدمة | مخزون أمان | نقطة إعادة طلب |`); L.push(`|---:|---:|---:|`);
      rl.levels.forEach(x=>L.push(`| ${x.serviceLevel}% | ${x.safetyStock} | ${x.reorderPoint} |`));
      L.push(`- احتمال نفاد المخزون الحالي خلال مهلة التوريد تقريبًا **${rl.stockoutProbability}%**. ${rl.note}`); }
    // 14 موردون
    L.push(`\n## 14) الموردون: أين وكيف تختار`);
    L.push(`- حاليون كما ذكرتهم: ${p.suppliers||'غير مذكورين — لا تعتمد على واحد؛ ابنِ قائمة 5 وقارن.'}`);
    L.push(`- فئات موردي قطاع ${d.sector.label} للبحث: ${d.sector.supplierCategories.join('؛ ')}.`);
    L.push(`- أين تبحث: أسواق جملة ومناطق صناعية في ${p.city} والمدن الكبرى، معارض ${p.industry}، منصات B2B، غرف تجارية، خرائط، LinkedIn.`);
    linkLines('موردون').forEach(l=>L.push(l));
    L.push(`- تقييم موزون: سعر 30%، جودة 25%، موثوقية 20%، مهلة 15%، دفع 10%؛ عينة ثم طلب صغير قبل الكبير.`);
    if(d.suppliers.length){L.push(`| المرشح | الدرجة/100 | الحكم |`);L.push(`|---|---:|---|`);d.suppliers.forEach(x=>L.push(`| ${x.name} | ${x.score} | ${x.verdict} |`));}
    L.push(`- اسأل: أسعار كميات، حد أدنى، مهلة، عيوب/استرجاع، أجل دفع، ثبات سعر، مراجع.`);
    // 15 موزعون وكلاء
    L.push(`\n## 15) الموزعون والوكلاء`);
    L.push(`- أنواع موزعي/شركاء قطاع ${d.sector.label} للاختبار: ${d.sector.distributorTypes.join('؛ ')}.`);
    L.push(`- لا تمنح حصرية قبل مبيعات مثبتة؛ ابدأ منطقة/مدة تجريبية وهدفًا رقميًا وشرط إنهاء مكتوبًا (ليست مشورة قانونية).`);
    L.push(`- سلسلة هامش: سعرك للموزع يجب أن يترك له هامشًا ويبقيك فوق أرضية التعادل ${d.priceBands?money(d.priceBands.floor):'غير محسوبة'} بعد عمولات وشحن.`);
    linkLines('موزعون').forEach(l=>L.push(l));
    linkLines('وكلاء').forEach(l=>L.push(l));
    L.push(`\n### نموذج تواصل جاهز`);
    L.push(`> أهلًا، أنا من ${p.business} (${p.industry} — ${p.city}). نبحث عن مورد/موزع/وكيل لـ${p.product}. من فضلك أرسل: الأسعار حسب الكمية، الحد الأدنى، مهلة التسليم، شروط الدفع، وسياسة العيوب. سنبدأ بعينة/طلب صغير ونقارن بشفافية. شكرًا.`);
    // 16 لوجستيات
    L.push(`\n## 16) اللوجستيات والتوصيل`);
    L.push(`- شحن تتحمله حاليًا ${money(p.shipping)}/وحدة وتغليف ${money(p.packaging)}؛ قارن شركتين على الأقل بسعر ومهلة ونسبة تلف/مرتجع، وحدد مناطق تخدمها بسعر واضح ومناطق بسعر أعلى أو لا تخدمها.`);
    L.push(`- مرتجعات متوقعة ${p.returnRatePercent}%: سياسة مكتوبة وسبب مرتجع يسجل لكل حالة.`);
    // 17 مالية
    L.push(`\n## 17) المالية والتدفق النقدي 12 شهرًا`);
    L.push(`| شهر | وحدات | إيراد بعد رسوم/مرتجعات* | مشتريات | صافي شهر | نقد متراكم | مخزون آخر شهر |`);
    L.push(`|---:|---:|---:|---:|---:|---:|---:|`);
    d.cashflow.forEach(m=>L.push(`| ${m.month} | ${m.units} | ${money(m.revenue)} | ${money(m.purchases)} | ${money(m.net)} | ${money(m.cash)} | ${m.stock} |`));
    L.push(`> *افتراضات: إيراد = وحدات × سعر × نسبة بقاء بعد رسوم/مرتجعات؛ مشتريات تغطي طلب الشهر بعد مخزون أوله بتكلفة منتج+تغليف؛ يخصم تسويق وثابت وشحن/رسوم/إعلان للوحدة. لا ضرائب أو آجل عملاء/موردين ما لم تدخلها في الثابت.`);
    // 18 فريق
    L.push(`\n## 18) الفريق والمسؤوليات`);
    L.push(`- فريق ${p.team}: عيّن مالكًا لكل من المبيعات/المتابعة، المخزون/الموردين، المحتوى/الإعلان، والأرقام الأسبوعية. أول توظيف عند اختناق متكرر موثق لا عند انشغال عابر.`);
    // 19 سيناريوهات
    L.push(`\n## 19) السيناريوهات والحساسية واختبار الضغط`);
    L.push(`| السيناريو | وحدات/شهر | ربح إجمالي | صافي بعد تسويق وثابت |`); L.push(`|---|---:|---:|---:|`);
    d.scenarios.forEach(x=>L.push(`| ${x.name} | ${x.units} | ${money(x.grossProfit)} | ${money(x.netMonthly)} |`));
    L.push(`> طلب متحفظ 70% وأساسي 100% ومتفائل 140% بنفس ربح الوحدة.`);
    L.push(`\n| حساسية ±10% | صافي شهري | فرق عن الأساسي |`); L.push(`|---|---:|---:|`);
    d.sensitivity.forEach(x=>L.push(`| ${x.label} | ${money(x.net)} | ${money(x.delta)} |`));
    if(d.reverseStress.demandDropToZeroPercent!=null)L.push(`- اختبار ضغط عكسي: يتحمل صافيك الشهري انخفاض طلب حتى حوالي ${d.reverseStress.demandDropToZeroPercent}% قبل الصفر على الافتراضات الحالية${d.reverseStress.demandDropToZeroPercent<0?' — أي أنك تحت الصفر أصلًا في الأساسي':''}.`);
    if(d.monteCarlo){ const mc=d.monteCarlo; L.push(`\n### مونت كارلو — توزيع النتائج (${mc.trials} محاولة، بذرة ${mc.seed})`);
      L.push(`| مقياس | P10 متشائم | P50 وسيط | P90 متفائل |`); L.push(`|---|---:|---:|---:|`);
      L.push(`| صافي شهري متوسط | ${money(mc.netP10)} | ${money(mc.netP50)} | ${money(mc.netP90)} |`);
      L.push(`| نقد بعد 12 شهرًا | ${money(mc.cashP10)} | ${money(mc.cashP50)} | ${money(mc.cashP90)} |`);
      L.push(`- احتمال شهر خاسر في المتوسط **${mc.lossProbability}%**، واحتمال نقد سالب بعد سنة **${mc.cashNegativeProbability}%**. ${mc.assumptions}`); }
    L.push(`- هذه محاكاة فورية مختصرة داخل التقرير. للمحاكاة العميقة بملايين الاحتمالات وبحث أفضل خطة بين آلاف الخطط (سعر وتسويق ومخزون ومزيج) استخدم لوحة «محاكاة ملايين الاحتمالات» أسفل وجهة التقرير: مستويات 50 ألفًا ومليون و5 ملايين في الخلفية مع تقدم وإلغاء ونتائج جزئية، ونتيجتها تُلحق بهذا القسم.`);
    // 20 مخاطر
    L.push(`\n## 20) سجل المخاطر`);
    if(d.risks.length){L.push(`| خطر | إشارة إنذار | تخفيف |`);L.push(`|---|---|---|`);d.risks.forEach(r=>L.push(`| ${r.risk} | ${r.signal} | ${r.mitigation} |`));}
    else L.push(`- لا أعلام حادة؛ راقب تقلب التكلفة والمرتجعات واعتماد مورد واحد.`);
    L.push(`- مخاطر قطاع ${d.sector.label} للمراقبة: ${d.sector.risks.join('؛ ')}.`);
    L.push(`- قيودك كما كتبتها: ${p.constraints||'غير مذكورة — اكتب سيولة ووقت وتوريد صراحة.'}`);
    // 21 مؤشرات
    L.push(`\n## 21) مؤشرات بأهداف من خط أساسك`);
    L.push(`| مؤشر | خط أساس من بياناتك | هدف مراجعة | إيقاع |`); L.push(`|---|---|---|---|`);
    L.push(`| هامش | ${d.margin==null?'غير محسوب':d.margin+'%'} | لا ينزل تحت 15% دون قرار سعر | أسبوعي |`);
    L.push(`| وحدات/شهر | ${p.monthlyDemand} | توقع الشهر من قسم الطلب | أسبوعي/شهري |`);
    L.push(`| CAC | ${money(d.cac)} | أقل من ربح وحدة ${money(d.profitUnit)} | أسبوعي |`);
    L.push(`| تغطية مخزون | ${d.stockDays==null?'غير محسوبة':d.stockDays+' يوم'} | بين مهلة التوريد و90 يومًا | أسبوعي |`);
    L.push(`| مرتجعات | ${p.returnRatePercent}% متوقعة | لا تتجاوز المتوقع دون تحقيق سبب | أسبوعي |`);
    L.push(`| نقد | ${money(p.capital)} | لا شهر سالب في التوقع | شهري |`);
    // 22 خطة
    L.push(`\n## 22) خطة تنفيذ 7/30/60/90 و12 شهرًا`);
    L.push(`- سجّل أسبوعيًا في وجهة «التسجيل الأسبوعي» (مبيعات/طلبات/نقد/إنفاق) وقارن خطة بفعلي؛ حدّث التقرير عند انحراف مستمر.`);
    L.push(`- **7 أيام:** سعر فوق الأرضية، قائمة 30 عميلًا و5 موردين، محتوى يومي، تسجيل كل استفسار.`);
    L.push(`- **30 يومًا:** أول مبيعات موثقة، عينات موردين، قناة أولى تقاس بـCAC.`);
    L.push(`- **60 يومًا:** قناة رابحة تضاعف، مورد بديل مجرب، اختبار سعر الهدف.`);
    L.push(`- **90 يومًا:** موزع/وكيل تجريبي أو شراكة، إعادة تسعير ببيانات فعلية، تحديث التقرير.`);
    L.push(`- **12 شهرًا:** راجع التوقع والتدفق شهريًا؛ توسع فقط إن بقي الهامش موجبًا والنقد غير سالب والطاقة غير مختنقة.`);
    // 23 تحقق
    L.push(`\n## 23) تحقق قبل أن تدفع لأي أحد وإخلاء مسؤولية`);
    L.push(`- تحقق من هوية الجهة وسجلها/عنوانها بوسيلة مستقلة، واطلب فاتورة/عقدًا مكتوبًا قبل دفع كبير.`);
    L.push(`- عينة وطلب صغير أولًا؛ لا دفع كامل مقدمًا لجهة مجهولة؛ احذر سعرًا أقل بكثير من السوق وضغط «ادفع اليوم فقط» ورفض العينة.`);
    L.push(`- ادفع بوسيلة قابلة للتتبع، ووثّق الكمية والجودة والمهلة وسياسة العيوب كتابة.`);
    L.push(`- هذا التقرير أداة قرار من بياناتك وافتراضات معلنة، لا ضمان ربح ولا مشورة قانونية/ضريبية/استثمارية. تحقق من أي اسم أو سعر خارجي قبل الالتزام.`);
    L.push(`\n---\nأُنشئ من بياناتك في «قراري». حدّث البيانات كل شهر؛ القرار الجيد يتغير بتغير الأرقام.`);
    return L.join('\n');
  }
  // ===== خوارزميات متقدمة: كل نموذج بافتراض معلن، لا أمثلية مطلقة ولا أرقام سوق =====
  function seededRng(seed) { let a = (Number(seed) >>> 0) || 42; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function normalSample(rng) { let u = 0, v = 0; while (!u) u = rng(); while (!v) v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  const pctile = (arr, q) => { if (!arr.length) return null; const srt = [...arr].sort((a, b) => a - b); return r2(srt[Math.min(srt.length - 1, Math.max(0, Math.floor(q * srt.length)))]); };
  // مونت كارلو ثابت البذرة: صدمات طلب/سعر/تكلفة/مرتجعات طبيعية مقصوصة، افتراضات معلنة
  function monteCarlo(p, opts) {
    const o = opts || {}, trials = clamp(Math.round(o.trials) || 2000, 100, 20000), seed = o.seed == null ? 42 : o.seed;
    if (!(p.monthlyDemand > 0) || !pricingCalc(p)) return null;
    const rng = seededRng(seed), nets = [], cashes = []; let losses = 0, cashNeg = 0;
    for (let t = 0; t < trials; t++) {
      let cash = p.capital, netSum = 0;
      const persistent = clamp(1 + normalSample(rng) * 0.15, 0.3, 2); // صدمة طلب مستمرة للسنة
      for (let m = 0; m < 12; m++) {
        const demand = Math.max(0, p.monthlyDemand * persistent * clamp(1 + normalSample(rng) * 0.2, 0.2, 2.2));
        const trial = { ...p, sellPrice: p.sellPrice * clamp(1 + normalSample(rng) * 0.03, 0.85, 1.15),
          productCost: p.productCost * clamp(1 + normalSample(rng) * 0.06, 0.8, 1.3),
          returnRatePercent: clamp(p.returnRatePercent + normalSample(rng) * 3, 0, 60) };
        const pc = pricingCalc(trial); const profit = pc ? pc.profit : -trial.productCost;
        const net = demand * profit - p.marketingBudget - p.fixedMonthly;
        netSum += net; cash += net;
      }
      const avgNet = netSum / 12; nets.push(avgNet); cashes.push(cash);
      if (avgNet < 0) losses++; if (cash < 0) cashNeg++;
    }
    return { trials, seed, lossProbability: r2(losses / trials * 100), cashNegativeProbability: r2(cashNeg / trials * 100),
      netP10: pctile(nets, 0.1), netP50: pctile(nets, 0.5), netP90: pctile(nets, 0.9),
      cashP10: pctile(cashes, 0.1), cashP50: pctile(cashes, 0.5), cashP90: pctile(cashes, 0.9),
      assumptions: 'طلب: صدمة مستمرة ±15% وشهرية ±20% (انحراف معياري)، سعر ±3%، تكلفة ±6%، مرتجعات ±3 نقاط — توزيع طبيعي مقصوص، بذرة ثابتة قابلة لإعادة الإنتاج. ليست تنبؤًا.' };
  }
  // LP صغير بالسمبلكس: تعظيم مساهمة بقيود طاقة وميزانية مخزون وسقف طلب لكل منتج + أسعار ظل
  function productMixOptimization(products, capacity, inventoryBudget) {
    const items = (products || []).filter(x => x && x.profit > 0 && x.cost >= 0);
    if (!items.length) return null;
    const n = items.length, cons = [];
    if (capacity > 0) cons.push({ coeffs: items.map(() => 1), rhs: capacity, name: 'طاقة' });
    if (inventoryBudget > 0) cons.push({ coeffs: items.map(x => x.cost), rhs: inventoryBudget, name: 'ميزانية مخزون' });
    items.forEach((x, i) => { const cap = x.units > 0 ? x.units : (capacity > 0 ? capacity : 100000); const c = items.map((_, j) => j === i ? 1 : 0); cons.push({ coeffs: c, rhs: cap, name: 'طلب ' + x.name }); });
    const m = cons.length, N = n + m;
    // جدول: صف هدف + قيود، متغيرات قرار ثم راكدة
    const T = [ [...items.map(x => -x.profit), ...Array(m).fill(0), 0] ];
    cons.forEach((c, i) => { const row = [...c.coeffs, ...Array(m).fill(0), c.rhs]; row[n + i] = 1; T.push(row); });
    const basis = cons.map((_, i) => n + i);
    for (let iter = 0; iter < 500; iter++) {
      let col = -1, best = -1e-9;
      for (let j = 0; j < N; j++) if (T[0][j] < best) { best = T[0][j]; col = j; }
      if (col < 0) break;
      let row = -1, ratio = Infinity;
      for (let i = 1; i <= m; i++) if (T[i][col] > 1e-9) { const r = T[i][N] / T[i][col]; if (r < ratio - 1e-9) { ratio = r; row = i; } }
      if (row < 0) return null; // غير محدود — لا يحدث مع سقوف الطلب
      const piv = T[row][col];
      for (let j = 0; j <= N; j++) T[row][j] /= piv;
      for (let i = 0; i <= m; i++) { if (i === row) continue; const f = T[i][col]; if (f) for (let j = 0; j <= N; j++) T[i][j] -= f * T[row][j]; }
      basis[row - 1] = col;
    }
    const qty = Array(n).fill(0);
    basis.forEach((b, i) => { if (b < n) qty[b] = Math.max(0, T[i + 1][N]); });
    const shadow = cons.map((c, i) => ({ constraint: c.name, shadowPrice: r2(Math.max(0, T[0][n + i])) }));
    return { plan: items.map((x, i) => ({ name: x.name, units: r2(qty[i]), profitUnit: x.profit, contribution: r2(qty[i] * x.profit), spend: r2(qty[i] * x.cost) })),
      totalContribution: r2(items.reduce((a, x, i) => a + qty[i] * x.profit, 0)),
      totalUnits: r2(qty.reduce((a, b) => a + b, 0)), totalSpend: r2(items.reduce((a, x, i) => a + qty[i] * x.cost, 0)),
      capacityUsed: capacity > 0 ? r2(qty.reduce((a, b) => a + b, 0) / capacity * 100) : null,
      shadowPrices: shadow.filter(x => x.shadowPrice > 0),
      note: 'حل LP دقيق داخل قيودك المعلنة (طاقة/ميزانية/سقف طلب=وحداتك المتوقعة) وربح وحدة ثابت — ليس أمثل في السوق الحقيقي. سعر الظل: قيمة تخفيف القيد بوحدة واحدة تقريبًا.' };
  }
  // مرونة سعر: طلب = أساسي × (سعر/أساسي)^مرونة، نطاق بمرونة ±0.4
  function priceElasticityTest(p, elasticity) {
    const e = Number(elasticity) || -1.2;
    if (!(p.sellPrice > 0) || !(p.monthlyDemand > 0) || !pricingCalc(p)) return null;
    const rows = [0.85, 0.9, 0.95, 1, 1.05, 1.1, 1.15, 1.25].map(f => {
      const price = r2(p.sellPrice * f), pc = pricingCalc({ ...p, sellPrice: price });
      const unitsAt = ee => Math.round(p.monthlyDemand * Math.pow(f, ee));
      const units = unitsAt(e);
      return { price, factor: f, units, unitsLow: Math.min(unitsAt(e - 0.4), unitsAt(e + 0.4)), unitsHigh: Math.max(unitsAt(e - 0.4), unitsAt(e + 0.4)),
        revenue: r2(price * units), profitUnit: pc ? pc.profit : null, totalProfit: pc ? r2(pc.profit * units) : null };
    });
    const best = rows.filter(r => r.totalProfit != null).sort((a, b) => b.totalProfit - a.totalProfit)[0];
    return { elasticity: e, assumed: !(Number(elasticity) < 0), rows, bestTestPrice: best ? best.price : null,
      note: 'مرونة افتراضية −1.2 إن لم تدخل مرونتك من اختبار فعلي؛ النطاق بمرونة ±0.4. أفضل سعر هنا مرشح اختبار لا سعر أمثل مثبت.' };
  }
  // تمهيد أسي بسيط مع اختيار ألفا ببحث شبكي على خطأ خطوة واحدة
  function exponentialSmoothingForecast(history, horizon) {
    const h = (history || []).map(Number).filter(x => Number.isFinite(x) && x >= 0);
    if (h.length < 3) return null;
    let best = null;
    for (let a = 0.1; a <= 0.91; a += 0.1) {
      let level = h[0], sse = 0, sae = 0, cnt = 0;
      for (let i = 1; i < h.length; i++) { const err = h[i] - level; sse += err * err; sae += Math.abs(err); cnt++; level = a * h[i] + (1 - a) * level; }
      if (!best || sse < best.sse) best = { alpha: r2(a), level, sse, mae: r2(sae / cnt) };
    }
    const mean = h.reduce((x, y) => x + y, 0) / h.length;
    const sd = Math.sqrt(h.reduce((x, y) => x + (y - mean) ** 2, 0) / h.length);
    return { points: h.length, alpha: best.alpha, mae: best.mae, mapePercent: mean > 0 ? r2(best.mae / mean * 100) : null,
      cvPercent: mean > 0 ? r2(sd / mean * 100) : null, mean: r2(mean),
      forecast: Array.from({ length: horizon || 6 }, (_, i) => ({ month: i + 1, units: Math.round(best.level), low: Math.max(0, Math.round(best.level - best.mae)), high: Math.round(best.level + best.mae) })),
      note: 'تمهيد أسي بسيط (مستوى فقط، لا اتجاه/موسمية)؛ النطاق ± متوسط الخطأ المطلق التاريخي.' };
  }
  const normCdf = z => 0.5 * (1 + Math.tanh(0.7978845608 * z * (1 + 0.044715 * z * z))); // تقريب
  function invNorm(p) { // Acklam
    const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
    const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
    const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
    const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
    const plow = 0.02425, phigh = 1 - plow; let q, r;
    if (p < plow) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1); }
    if (p > phigh) { q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1); }
    q = p - 0.5; r = q * q;
    return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5]) * q / (((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);
  }
  // إعادة طلب بمستوى خدمة واحتمال نفاد (طلب مهلة طبيعي التقريب)
  function reorderServiceLevel(p, cvPercent) {
    if (!(p.monthlyDemand > 0)) return null;
    const daily = p.monthlyDemand / 30, cv = (cvPercent > 0 ? cvPercent : 30) / 100;
    const sigmaLead = daily * cv * Math.sqrt(p.leadTimeDays), meanLead = daily * p.leadTimeDays;
    const levels = [85, 90, 95, 99].map(sl => { const z = invNorm(sl / 100); const safety = Math.ceil(z * sigmaLead);
      return { serviceLevel: sl, z: r2(z), safetyStock: safety, reorderPoint: Math.ceil(meanLead + safety) }; });
    const zStock = sigmaLead > 0 ? (p.currentStock - meanLead) / sigmaLead : 3;
    return { dailyDemand: r2(daily), cvPercent: Math.round(cv * 100), cvAssumed: !(cvPercent > 0),
      meanLeadDemand: r2(meanLead), sigmaLead: r2(sigmaLead), levels,
      stockoutProbability: r2(clamp((1 - normCdf(zStock)) * 100, 0, 100)),
      note: 'طلب يومي طبيعي التقريب بمعامل اختلاف ' + Math.round(cv * 100) + '%' + (cvPercent > 0 ? ' من سلسلة مبيعاتك' : ' افتراضي — أدخل مبيعات شهرية فعلية لمعايرته') + '؛ مستوى خدمة أعلى = مخزون أمان وسيولة مجمدة أكبر.' };
  }
  // أولوية إعادة تموين بميزانية محدودة: وحدات صحيحة بأعلى ربح/تكلفة (تقريب موثق)
  function restockPriority(products, budget) {
    const items = (products || []).filter(x => x && x.profit > 0 && x.cost > 0)
      .map(x => ({ name: x.name, need: Math.max(0, Math.round((x.units || 0) - (x.stock || 0))), profit: x.profit, cost: x.cost, ratio: x.profit / x.cost }))
      .filter(x => x.need > 0).sort((a, b) => b.ratio - a.ratio);
    if (!items.length || !(budget > 0)) return null;
    let left = budget; const plan = items.map(x => { const units = Math.min(x.need, Math.floor(left / x.cost)); left -= units * x.cost;
      return { name: x.name, need: x.need, buy: units, spend: r2(units * x.cost), expectedContribution: r2(units * x.profit), profitPerCost: r2(x.ratio) }; });
    return { budget, spent: r2(budget - left), left: r2(left), plan,
      totalContribution: r2(plan.reduce((a, x) => a + x.expectedContribution, 0)),
      note: 'ترتيب وحدات صحيحة بأعلى ربح لكل جنيه تكلفة (knapsack تقريبي)؛ يفترض بيع ما يُشترى وربح وحدة ثابتًا.' };
  }
  // تخصيص تسويق بعوائد متناقصة: استجابة مشبعة لكل قناة وتوزيع جشع بالعائد الحدي
  function diminishingReturnsAllocation(budget, channels, monthlyDemand) {
    if (!(budget > 0) || !channels || !channels.length) return null;
    const totalW = channels.reduce((a, c) => a + c.weight, 0) || 1;
    const state = channels.map(c => ({ ...c, amount: budget * c.minPct / 100,
      capUnits: (monthlyDemand > 0 ? monthlyDemand : 100) * (c.weight / totalW) * 2.2, // سقف استجابة افتراضي معلن
      scale: Math.max(1, budget * 0.35 * (c.weight / totalW) * channels.length / 3) }));
    const unitsAt = (c, amt) => c.capUnits * (1 - Math.exp(-amt / c.scale));
    let remaining = budget - state.reduce((a, c) => a + c.amount, 0);
    const step = Math.max(1, budget / 200);
    while (remaining > 0.5) {
      let bestC = null, bestGain = -1;
      for (const c of state) { if (c.amount + step > budget * c.maxPct / 100 + step) continue;
        const gain = (unitsAt(c, c.amount + step) - unitsAt(c, c.amount)) / step;
        if (gain > bestGain) { bestGain = gain; bestC = c; } }
      if (!bestC) break;
      const add = Math.min(step, remaining); bestC.amount += add; remaining -= add;
    }
    const rawUnits = state.map(c => unitsAt(c, c.amount)), rawTotal = rawUnits.reduce((a, b) => a + b, 0) || 1;
    const rows = state.map((c, i) => { const units = monthlyDemand > 0 ? Math.round(monthlyDemand * rawUnits[i] / rawTotal) : Math.round(rawUnits[i]);
      return { id: c.id, name: c.name, amount: Math.round(c.amount), percent: r2(c.amount / budget * 100),
        expectedUnits: units, cac: units > 0 ? r2(c.amount / units) : null,
        marginalCac: r2(1 / Math.max(1e-9, (unitsAt(c, c.amount + step) - unitsAt(c, c.amount)) / step)) }; })
      .sort((a, b) => b.amount - a.amount);
    return { rows, total: rows.reduce((a, r) => a + r.amount, 0),
      note: 'استجابة مشبعة افتراضية لكل قناة (سقف متناسب مع وزنها) وتوزيع بالعائد الحدي مع حدود دنيا/قصوى؛ عايرها بتحويل فعلي لكل قناة بعد أسبوعين. CAC الحدي = تكلفة الوحدة الإضافية التالية تقريبًا.' };
  }
  // لوحة تسجيل أسبوعي: خطة/فعلي وانحراف واتجاه
  function analyzeWeeklyLog(entries, plan) {
    // v87: نفس الأسبوع المسجل مرتين (تصحيح أُدخل كأسبوع جديد) يُحسب مرة
    // واحدة بأحدث أرقامه، لا مرتين في المتوسط والاتجاه.
    const byWeek = new Map();
    (entries || []).filter(e => e && (Number(e.orders) > 0 || Number(e.sales) > 0))
      .forEach(e => byWeek.set(String(e.week || 'أسبوع').trim(),
        { week: s(e.week, 'أسبوع'), sales: num(e.sales), orders: num(e.orders), cash: Number(e.cash) || 0, spend: num(e.spend) }));
    const list = [...byWeek.values()];
    if (!list.length) return null;
    const totals = list.reduce((a, e) => ({ sales: a.sales + e.sales, orders: a.orders + e.orders, spend: a.spend + e.spend }), { sales: 0, orders: 0, spend: 0 });
    const weeks = list.length, avgOrders = totals.orders / weeks, avgSales = totals.sales / weeks;
    const planOrders = plan && plan.weeklyOrders > 0 ? plan.weeklyOrders : null;
    const planSales = plan && plan.weeklySales > 0 ? plan.weeklySales : null;
    let slope = null;
    if (weeks >= 3) { const xm = (weeks - 1) / 2, ym = avgOrders; let numS = 0, den = 0;
      list.forEach((e, i) => { numS += (i - xm) * (e.orders - ym); den += (i - xm) ** 2; }); slope = den ? r2(numS / den) : null; }
    const alerts = [];
    if (planOrders && avgOrders < planOrders * 0.7) alerts.push('متوسط الطلبات أقل من 70% من الخطة — راجع قناة/عرض/سعر قبل زيادة إنفاق.');
    if (slope != null && slope < 0) alerts.push('اتجاه الطلبات هابط عبر الأسابيع المسجلة.');
    if (totals.spend > 0 && totals.orders > 0 && plan && plan.profitUnit > 0 && totals.spend / totals.orders > plan.profitUnit) alerts.push('تكلفة الحصول على طلب فعليًا أكبر من ربح الوحدة — الإعلان يخسر على أرقامك.');
    return { weeks, entries: list, totals: { sales: r2(totals.sales), orders: totals.orders, spend: r2(totals.spend) },
      avgOrders: r2(avgOrders), avgSales: r2(avgSales), avgOrderValue: totals.orders ? r2(totals.sales / totals.orders) : null,
      cacActual: totals.orders && totals.spend ? r2(totals.spend / totals.orders) : null,
      ordersVsPlanPercent: planOrders ? r2(avgOrders / planOrders * 100) : null,
      salesVsPlanPercent: planSales ? r2(avgSales / planSales * 100) : null,
      trendOrdersPerWeek: slope, alerts };
  }
  function splitReportSections(markdown) {
    const text = String(markdown || ''); const parts = text.split(/\n(?=## )/).filter(x => x.trim());
    return parts.map((part, i) => { const m = part.match(/^#{1,2}\s*(.+)/);
      return { index: i, title: m ? m[1].trim() : 'قسم ' + (i + 1), body: part.trim() }; });
  }
  function buildReportPolishRequest({ model, report }) {
    return {
      url: 'https://openrouter.ai/api/v1/chat/completions',
      body: {
        model: s(model, 'meta-llama/llama-3.3-70b-instruct:free'),
        messages: [
          { role: 'system', content: 'أنت محرر تقارير أعمال عربي. حسّن الصياغة والوضوح فقط.' },
          { role: 'user', content: 'أعد صياغة التقرير التالي بالعربية الواضحة مع الحفاظ على كل الأرقام والروابط والعناوين كما هي تمامًا دون تغيير أي رقم أو إضافة أسماء شركات أو أرقام سوق:\n\n' + String(report || '') },
        ],
        temperature: 0.3, max_tokens: 4000,
      },
    };
  }
  // وسيط خلفي: الواجهة تنادي الخادم فقط، والمفتاح سر مشفر على الخادم لا في المتصفح
  function proxyEndpoint(proxyUrl) {
    const u = s(proxyUrl).replace(/\/+$/, '');
    if (!u) return '';
    if (!/^https:\/\//i.test(u) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(u)) return '';
    return /\/api\/ai$/i.test(u) ? u : u + '/api/ai';
  }
  function buildProxyRequest({ proxyUrl, body, provider, model }) {
    const url = proxyEndpoint(proxyUrl);
    if (!url) return null;
    const prov = provider === 'claude' || provider === 'anthropic' ? 'anthropic' : 'openrouter';
    return { url, body: { provider: prov, model: model || (body && body.model), messages: body && body.messages, temperature: body && body.temperature, max_tokens: body && body.max_tokens } };
  }
  // ===== مسارات النموذج: خاص متوافق OpenAI / Claude وOpenRouter عبر الوسيط / قالب محلي =====
  const OPENROUTER_MODELS = [
    'meta-llama/llama-3.3-70b-instruct:free',
    'openrouter/free',
    'qwen/qwen3-coder:free',
  ];
  const OPENROUTER_DEFAULT_MODEL = OPENROUTER_MODELS[0];
  const MODEL_PROVIDERS = [
    { id: 'openrouter', label: 'OpenRouter (الافتراضي)', desc: 'الافتراضي: عبر الوسيط الخلفي المشفر للإنتاج، أو بمفتاحك المحلي للتجربة الفورية.' },
    { id: 'profile', label: 'ملف ربط نموذج (أي مزود)', desc: 'أي نموذج عبر واجهة متوافقة مع OpenAI: مزود جاهز بضغطة أو عنوان مخصص، بملفات متعددة محفوظة على جهازك.' },
    { id: 'own', label: 'نموذجي الخاص', desc: 'أي خادم متوافق OpenAI: Ollama أو LM Studio أو vLLM أو خادمك.' },
    { id: 'claude', label: 'Claude عبر الوسيط الخلفي', desc: 'المفتاح سر على خادم الوسيط فقط، لا في متصفحك.' },
    { id: 'local', label: 'قالب محلي بلا نموذج', desc: 'يعمل فورًا دون اتصال أو مفتاح، وهو البديل عند أي فشل.' },
  ];
  const CLAUDE_MODEL_SUGGESTIONS = ['claude-sonnet-4-5', 'claude-haiku-4-5', 'claude-opus-4-5'];
  const OWN_MODEL_SUGGESTIONS = ['qwen2.5:3b', 'qwen2.5-coder:1.5b'];
  // ===== موصّل أي نموذج v34: مزودون جاهزون بنقاط رسمية متحقق منها 2026-12-31 + مخصص =====
  // كلها واجهة متوافقة مع OpenAI: POST {base}/chat/completions وGET {base}/models غالبًا.
  // Claude/Anthropic يبقى عبر الوسيط الخلفي فقط (طبقة توافقه الرسمية للاختبار لا للإنتاج،
  // والمباشر من المتصفح يحتاج هيدرًا خطيرًا صريحًا) فلا يُعرض هنا كربط مباشر.
  const AI_PROVIDERS = [
    { id: 'openrouter', label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', needsKey: true, modelHint: 'meta-llama/llama-3.3-70b-instruct:free' },
    { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', needsKey: true, modelHint: '' },
    { id: 'gemini', label: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', needsKey: true, modelHint: '', note: 'نقطة التوافق مع OpenAI عند Google ما تزال beta.' },
    { id: 'groq', label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', needsKey: true, modelHint: '' },
    { id: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com', needsKey: true, modelHint: 'deepseek-chat', note: 'عنوانه الرسمي بلا /v1.' },
    { id: 'mistral', label: 'Mistral', baseUrl: 'https://api.mistral.ai/openai/v1', needsKey: true, modelHint: '', note: 'نقطة التوافق الصارم مع OpenAI عند Mistral معاينة عامة؛ إن لم ترجع قائمة نماذج اكتب الاسم يدويًا.' },
    { id: 'together', label: 'Together AI', baseUrl: 'https://api.together.ai/v1', needsKey: true, modelHint: '' },
    { id: 'xai', label: 'xAI (Grok)', baseUrl: 'https://api.x.ai/v1', needsKey: true, modelHint: '' },
    { id: 'ollama', label: 'Ollama (محلي)', baseUrl: 'http://localhost:11434/v1', needsKey: false, modelHint: 'qwen2.5:3b', local: true, note: 'فعّل CORS لأصل المنصة: OLLAMA_ORIGINS ثم أعد تشغيل Ollama.' },
    { id: 'lmstudio', label: 'LM Studio (محلي)', baseUrl: 'http://localhost:1234/v1', needsKey: false, modelHint: '', local: true, note: 'فعّل Enable CORS من إعدادات خادم LM Studio.' },
    { id: 'custom', label: 'مزود مخصص', baseUrl: '', needsKey: false, modelHint: '', note: 'أي خادم متوافق مع OpenAI: ضع عنوانه الأساسي كما في وثائقه (غالبًا ينتهي بـ /v1).' },
  ];
  function aiProviderById(id) { return AI_PROVIDERS.find(p => p.id === id) || AI_PROVIDERS[AI_PROVIDERS.length - 1]; }
  // تحقق العنوان: https فقط إلا localhost/127.0.0.1/[::1]، ورفض بيانات اعتماد مضمنة واستعلام/جزء
  function validateAiBaseUrl(input) {
    const raw = s(input).replace(/\/+$/, '');
    if (!raw) return { ok: false, url: '', error: 'ضع العنوان الأساسي للمزود (Base URL) كما في وثائقه.' };
    let u;
    try { u = new URL(raw); } catch (_) { return { ok: false, url: '', error: 'العنوان غير صالح — مثال: https://api.example.com/v1' }; }
    if (u.username || u.password) return { ok: false, url: '', error: 'مرفوض: لا تضع اسم مستخدم أو كلمة سر داخل الرابط؛ المفتاح له حقله الخاص.' };
    if (u.search || u.hash) return { ok: false, url: '', error: 'مرفوض: العنوان الأساسي بلا علامة استعلام أو جزء (#) — فقط أصل المزود ومساره مثل /v1.' };
    const host = u.hostname.toLowerCase();
    const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
    if (u.protocol === 'http:' && !isLocal) return { ok: false, url: '', error: 'مرفوض: http العادي لغير localhost غير آمن ومحجوب غالبًا من صفحة HTTPS — استخدم عنوان https الرسمي للمزود.' };
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return { ok: false, url: '', error: 'مرفوض: البروتوكول يجب أن يكون https (أو http لـlocalhost فقط).' };
    let path = u.pathname.replace(/\/+$/, '');
    if (/\/chat\/completions$/i.test(path)) path = path.replace(/\/chat\/completions$/i, '');
    if (/\/models$/i.test(path)) path = path.replace(/\/models$/i, '');
    return { ok: true, url: u.origin + path, error: '' };
  }
  function aiEndpoint(baseUrl, kind) {
    const v = validateAiBaseUrl(baseUrl);
    if (!v.ok) return '';
    return v.url + (kind === 'models' ? '/models' : '/chat/completions');
  }
  // ملف ربط واحد: بلا مفتاح أبدًا داخل الملف (المفاتيح في مخزن منفصل مستبعد من النسخ)
  function normalizeAiProfile(input) {
    const i = input || {};
    const provider = aiProviderById(s(i.provider, 'custom')).id;
    const preset = aiProviderById(provider);
    const v = validateAiBaseUrl(s(i.baseUrl, preset.baseUrl));
    return {
      id: s(i.id) || ('p-' + Math.random().toString(36).slice(2, 10)),
      name: s(i.name, preset.label),
      provider,
      baseUrl: v.ok ? v.url : s(i.baseUrl, preset.baseUrl),
      model: s(i.model, preset.modelHint),
    };
  }
  function normalizeAiProfiles(store) {
    const st = store || {};
    const profiles = (Array.isArray(st.profiles) ? st.profiles : []).map(normalizeAiProfile)
      .filter((p, idx, arr) => arr.findIndex(x => x.id === p.id) === idx);
    const activeId = profiles.some(p => p.id === st.activeId) ? st.activeId : (profiles[0] ? profiles[0].id : '');
    return { version: 1, activeId, profiles };
  }
  function activeAiProfile(store) {
    const st = normalizeAiProfiles(store);
    return st.profiles.find(p => p.id === st.activeId) || null;
  }
  // ترحيل الإعداد الحالي دون فقدانه: ملف OpenRouter بمديله ومفتاحه، وملف النموذج الخاص بعنوانه ومفتاحه
  function migrateAiProfiles(existingStore, settings, legacyKeys) {
    const st = normalizeAiProfiles(existingStore);
    if (st.profiles.length) return { store: st, keys: {}, migrated: false };
    const set = normalizeModelSettings(settings || {});
    const keys = {};
    const orProfile = normalizeAiProfile({ id: 'legacy-openrouter', name: 'OpenRouter (إعدادي الحالي)', provider: 'openrouter', baseUrl: 'https://openrouter.ai/api/v1', model: set.openrouterModel });
    const ownProfile = normalizeAiProfile({ id: 'legacy-own', name: 'نموذجي الخاص (إعدادي الحالي)', provider: 'custom', baseUrl: set.ownBaseUrl, model: set.ownModel });
    const lk = legacyKeys || {};
    if (s(lk.openrouterKey)) keys[orProfile.id] = s(lk.openrouterKey);
    if (s(lk.ownKey)) keys[ownProfile.id] = s(lk.ownKey);
    const profiles = [orProfile, ownProfile];
    const activeId = set.provider === 'own' ? ownProfile.id : orProfile.id;
    return { store: { version: 1, activeId, profiles }, keys, migrated: true };
  }
  // مصدر حقيقة واحد للمسار النشط v35: settings.provider هو الحكم، وactiveId يختار الملف
  // داخل مسار الملفات فقط. مصالحة مرة واحدة لحالة v34: الترحيل فعّل ملفًا مكافئًا للمسار
  // القديم دون نقل provider، فظهر «المفعّل الآن» مع راديو قديم محدد. إن كان الملف النشط هو
  // المكافئ المرحّل نفسه (OpenRouter بلا وسيط، أو النموذج الخاص) يصبح المسار «profile»؛
  // وأي اختيار صريح لاحق يحمل pathVersion=35 فلا يُفرض عليه شيء بعدها.
  function reconcileAiPath(settings, store) {
    const set = normalizeModelSettings(settings || {});
    const st = normalizeAiProfiles(store);
    if (set.pathVersion >= 35 || !st.profiles.length) return { settings: set, changed: false };
    const active = activeAiProfile(st);
    const equivalent = active && (
      (set.provider === 'openrouter' && active.id === 'legacy-openrouter' && !set.proxyUrl && set.openrouterMode !== 'proxy') ||
      (set.provider === 'own' && active.id === 'legacy-own'));
    if (equivalent) set.provider = 'profile';
    set.pathVersion = 35;
    return { settings: set, changed: true };
  }
  function buildAiProfileRequest({ profile, body }) {
    const p = normalizeAiProfile(profile || {});
    const url = aiEndpoint(p.baseUrl, 'chat');
    if (!url || !p.model) return null;
    return { url, body: { model: p.model, messages: body && body.messages,
      temperature: body && body.temperature, max_tokens: body && body.max_tokens, stream: false } };
  }
  function aiHttpErrorHint(status, providerLabel) {
    const who = s(providerLabel, 'المزود');
    if (status === 401 || status === 403) return who + ' رفض المفتاح (HTTP ' + status + '): تأكد أنك لصقت مفتاحك كاملًا من حسابك عند المزود نفسه، وأنه لم يُلغَ أو تنتهِ صلاحيته. القالب المحلي جاهز بديلًا.';
    if (status === 402) return who + ' يقول إن الرصيد لا يكفي (HTTP 402): اختر نموذجًا مجانيًا إن وُجد أو اشحن حسابك عند المزود. القالب المحلي جاهز بديلًا.';
    if (status === 404) return who + ' لم يجد النموذج أو المسار (HTTP 404): راجع اسم النموذج حرفيًا (اجلب قائمة النماذج واختر منها) والعنوان الأساسي كما في وثائق المزود. القالب المحلي جاهز بديلًا.';
    if (status === 429) return who + ' عند حد المعدل (HTTP 429): استنى دقيقة وجرّب تاني أو بدّل لملف ربط آخر. القالب المحلي جاهز بديلًا.';
    if (status >= 500) return who + ' رد بخطأ خادم (HTTP ' + status + '): جرّب بعد قليل. القالب المحلي جاهز بديلًا.';
    return who + ' رد بخطأ HTTP ' + status + ' — راجع المفتاح واسم النموذج والعنوان. القالب المحلي جاهز بديلًا.';
  }
  function normalizeModelSettings(input) {
    const i = input || {};
    const provider = MODEL_PROVIDERS.some(x => x.id === i.provider) ? i.provider : 'openrouter';
    return {
      provider,
      openrouterMode: ['auto', 'proxy', 'direct'].includes(i.openrouterMode) ? i.openrouterMode : 'auto',
      openrouterDefaultApplied: i.openrouterDefaultApplied === true,
      ownBaseUrl: s(i.ownBaseUrl, 'http://localhost:11434/v1'),
      ownModel: s(i.ownModel, 'qwen2.5:3b'),
      proxyUrl: s(i.proxyUrl),
      claudeModel: s(i.claudeModel, CLAUDE_MODEL_SUGGESTIONS[0]),
      openrouterModel: s(i.openrouterModel, OPENROUTER_DEFAULT_MODEL),
      pathVersion: Number(i.pathVersion) || 0,
    };
  }
  // ترحيل مرة واحدة بأمر المستخدم «استخدم OpenRouter»: إعدادات قديمة بلا علم الترحيل تصبح OpenRouter،
  // وأي اختيار صريح لاحق يُحفظ مع العلم فلا يُفرض عليه شيء بعدها.
  function applyOpenRouterDefault(saved) {
    const clean = normalizeModelSettings(saved || {});
    if (!clean.openrouterDefaultApplied) { clean.provider = 'openrouter'; clean.openrouterDefaultApplied = true; }
    return clean;
  }
  // ترتيب محاولة النماذج المجانية: المختار أولًا ثم البدائل المسموحة عند حد المعدل
  function openrouterModelChain(model) {
    const first = s(model, OPENROUTER_DEFAULT_MODEL);
    return [first, ...OPENROUTER_MODELS.filter(m => m !== first)];
  }
  function openrouterErrorHint(status) {
    if (status === 401 || status === 403) return 'مفتاح OpenRouter مرفوض (HTTP ' + status + '): تأكد أنك نسخت المفتاح الجديد كاملًا وأنك ألغيت القديم المكشوف ولم تعد تستخدمه. القالب المحلي جاهز بديلًا.';
    if (status === 402) return 'رصيد OpenRouter لا يكفي لهذا النموذج (HTTP 402): اختر نموذجًا مجانيًا من القائمة أو اشحن حسابك. القالب المحلي جاهز بديلًا.';
    if (status === 404) return 'النموذج غير متاح على OpenRouter الآن (HTTP 404): جرّب بديلًا مجانيًا من القائمة. القالب المحلي جاهز بديلًا.';
    if (status === 429) return 'حد معدل OpenRouter (HTTP 429): جرّبنا البدائل المجانية المسموحة وما زال مزدحمًا — استنى دقيقة وجرّب تاني، والقالب المحلي جاهز بديلًا.';
    if (status >= 500) return 'OpenRouter رد بخطأ خادم (HTTP ' + status + '): جرّب بعد قليل، والقالب المحلي جاهز بديلًا.';
    return 'OpenRouter رد بخطأ HTTP ' + status + ' — راجع المفتاح واسم النموذج في وجهة «نموذجي». القالب المحلي جاهز بديلًا.';
  }
  function ownModelEndpoint(baseUrl, kind) {
    let u = s(baseUrl).replace(/\/+$/, '');
    if (!/^https?:\/\/[^\s]+$/i.test(u)) return '';
    const path = kind === 'models' ? 'models' : 'chat/completions';
    if (/\/chat\/completions$/i.test(u)) u = u.replace(/\/chat\/completions$/i, '');
    if (/\/models$/i.test(u)) u = u.replace(/\/models$/i, '');
    if (!/\/v1$/i.test(u)) u += '/v1';
    return u + '/' + path;
  }
  function buildOwnModelRequest({ baseUrl, model, body }) {
    const url = ownModelEndpoint(baseUrl, 'chat');
    if (!url) return null;
    return { url, body: { model: s(model, 'qwen2.5:3b'), messages: body && body.messages,
      temperature: body && body.temperature, max_tokens: body && body.max_tokens, stream: false } };
  }
  function parseModelList(json) {
    const list = json && Array.isArray(json.data) ? json.data : (json && Array.isArray(json.models) ? json.models : []);
    return list.map(x => s(x && (x.id || x.name))).filter(Boolean).slice(0, 100);
  }
  function modelErrorHint(error, baseUrl, pageProtocol) {
    const msg = String((error && error.message) || error || '');
    if (/abort|timeout|timed out|مهلة/i.test(msg)) return 'انتهت المهلة: النموذج بطيء أو الخادم لا يرد. جرّب نموذجًا أصغر أو ارفع المهلة من إعدادات خادمك، والقالب المحلي جاهز بديلًا.';
    const isLocal = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])/i.test(s(baseUrl));
    if (pageProtocol === 'https:' && /^http:/i.test(s(baseUrl)) && !isLocal)
      return 'محتوى مختلط: صفحة HTTPS لا تستطيع مناداة خادم HTTP عادي في أغلب المتصفحات. استخدم نفق HTTPS لخادمك أو شغّل المنصة محليًا، والقالب المحلي جاهز بديلًا.';
    if (/failed to fetch|network|cors|load failed/i.test(msg))
      return isLocal
        ? 'تعذر الوصول لنموذجك المحلي (انقطاع أو CORS): تأكد أنه يعمل، وفعّل CORS لأصل المنصة في خادمك (Ollama: OLLAMA_ORIGINS ثم إعادة تشغيل؛ LM Studio: Enable CORS من إعدادات الخادم)، ولاحظ أن صفحة HTTPS قد تُحجب عن localhost في بعض المتصفحات — الحل تشغيل المنصة محليًا أو نفق HTTPS أو الوسيط الخلفي. القالب المحلي جاهز بديلًا.'
        : 'تعذر الوصول للمزود (انقطاع شبكة أو CORS): تأكد من العنوان الأساسي، ولاحظ أن بعض المزودين لا يسمحون بالنداء المباشر من المتصفح (CORS) — عندها استخدم الوسيط الخلفي أو مزودًا يسمح. القالب المحلي جاهز بديلًا.';
    return msg || 'تعذر الاتصال بالنموذج، والقالب المحلي جاهز بديلًا.';
  }
  function parseProxyResponse(json) {
    const text = json && json.ok && json.text;
    if (!text || !String(text).trim()) throw new Error((json && json.error && json.error.message) || 'رد فارغ من الوسيط');
    return String(text).trim();
  }

  // ===== نسخ احتياطي مشفر محلي: AES-GCM + PBKDF2، كلمة السر لا تُخزن ولا تُرسل =====
  const BACKUP_FORMAT = 'tawwar-encrypted-backup-v1';
  function bytesToB64(bytes) { let s=''; const arr=new Uint8Array(bytes); for(let i=0;i<arr.length;i+=0x8000) s+=String.fromCharCode.apply(null, arr.subarray(i,i+0x8000)); return btoa(s); }
  function b64ToBytes(b64) { const s=atob(String(b64||'')); const arr=new Uint8Array(s.length); for(let i=0;i<s.length;i++) arr[i]=s.charCodeAt(i); return arr; }
  async function backupKey(password, salt, iterations) {
    const subtle = (root.crypto || globalThis.crypto || {}).subtle;
    if (!subtle) throw new Error('WebCrypto غير متاح في هذا المتصفح');
    const material = await subtle.importKey('raw', new TextEncoder().encode(String(password||'')), 'PBKDF2', false, ['deriveKey']);
    return subtle.deriveKey({name:'PBKDF2',salt,iterations,hash:'SHA-256'}, material, {name:'AES-GCM',length:256}, false, ['encrypt','decrypt']);
  }
  async function encryptBackup(data, password) {
    if (!password || String(password).length < 8) throw new Error('كلمة سر النسخة 8 أحرف فأكثر');
    const subtle = (root.crypto || globalThis.crypto || {}).subtle;
    if (!subtle) throw new Error('WebCrypto غير متاح في هذا المتصفح');
    const salt = (root.crypto || globalThis.crypto).getRandomValues(new Uint8Array(16));
    const iv = (root.crypto || globalThis.crypto).getRandomValues(new Uint8Array(12));
    const iterations = 210000;
    const key = await backupKey(password, salt, iterations);
    const plain = new TextEncoder().encode(JSON.stringify(data));
    const cipher = await subtle.encrypt({name:'AES-GCM',iv}, key, plain);
    return { format:BACKUP_FORMAT, kdf:'PBKDF2-SHA256', iterations, cipher:'AES-GCM-256',
      salt:bytesToB64(salt), iv:bytesToB64(iv), data:bytesToB64(cipher), createdAt:new Date().toISOString() };
  }
  async function decryptBackup(payload, password) {
    if (!payload || payload.format !== BACKUP_FORMAT) throw new Error('ليست نسخة مشفرة صالحة من «قراري»');
    const subtle = (root.crypto || globalThis.crypto || {}).subtle;
    if (!subtle) throw new Error('WebCrypto غير متاح في هذا المتصفح');
    const iterations = clamp(Math.round(Number(payload.iterations)||0), 10000, 2000000);
    const key = await backupKey(password, b64ToBytes(payload.salt), iterations);
    let plain;
    try { plain = await subtle.decrypt({name:'AES-GCM',iv:b64ToBytes(payload.iv)}, key, b64ToBytes(payload.data)); }
    catch (_) { throw new Error('كلمة السر خاطئة أو الملف تالف — لم يتغير أي شيء'); }
    return JSON.parse(new TextDecoder().decode(plain));
  }

  // ===== استيراد جداول حقيقي: CSV/TSV/لصق Excel، ربط أعمدة عربي/إنجليزي =====
  const IMPORT_FIELDS = {
    products: { name:['name','product','product name','item','item name','المنتج','اسم المنتج','الاسم','صنف','الصنف','اسم الصنف','المنتجات','السلعة'], price:['price','sell price','selling price','sale price','unit price','سعر','سعر البيع','السعر','سعر الوحدة','ثمن البيع','السعر للوحدة'], cost:['cost','unit cost','purchase price','تكلفة','تكلفة الوحدة','التكلفة','سعر الشراء','سعر التكلفة','ثمن الشراء'], units:['units','monthly units','units per month','quantity sold','monthly sales','وحدات','وحدات شهرية','مبيعات شهرية','الكمية المباعة','الكمية الشهرية','طلب شهري','الطلب الشهري'], stock:['stock','inventory','quantity','qty','inventory quantity','مخزون','المخزون','الرصيد','الكمية','كمية المخزون','رصيد المخزون','المتاح'] },
    sales: { week:['week','date','الأسبوع','الاسبوع','التاريخ','الفترة'], sales:['sales','revenue','مبيعات','المبيعات','إيرادات','الايرادات'], orders:['orders','units','طلبات','الطلبات','وحدات','عدد الطلبات'], cash:['cash','نقد','النقد','الخزينة','رصيد النقد'], spend:['spend','marketing spend','إنفاق','انفاق','إنفاق تسويقي','تسويق'] },
    expenses: { label:['label','expense','name','البيان','المصروف','البند','الاسم','الوصف'], amount:['amount','value','المبلغ','القيمة','التكلفة'], date:['date','التاريخ','الشهر'], category:['category','type','التصنيف','الفئة','النوع'] }
  };
  function normHeader(h){ return String(h||'').trim().toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g,'')
    .replace(/[إأآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/ؤ/g,'و').replace(/ئ/g,'ي')
    .replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' '); }
  function detectDelimiter(text){
    const first=String(text||'').split(/\r?\n/).find(l=>l.trim())||'';
    const counts={',':(first.match(/,/g)||[]).length,'،':(first.match(/،/g)||[]).length,'\t':(first.match(/\t/g)||[]).length,';':(first.match(/;/g)||[]).length,'؛':(first.match(/؛/g)||[]).length,'|':(first.match(/\|/g)||[]).length};
    return Object.entries(counts).sort((a,b)=>b[1]-a[1])[0][1]>0?Object.entries(counts).sort((a,b)=>b[1]-a[1])[0][0]:',';
  }
  function parseDelimited(text){
    const src=String(text||'').replace(/^\uFEFF/,'');
    const delimiter=detectDelimiter(src), rows=[]; let row=[],cell='',quoted=false;
    for(let i=0;i<src.length;i++){ const ch=src[i];
      if(quoted){ if(ch==='"'){ if(src[i+1]==='"'){cell+='"';i++;} else quoted=false; } else cell+=ch; }
      else if(ch==='"'&&cell==='') quoted=true;
      else if(ch===delimiter){ row.push(cell.trim()); cell=''; }
      else if(ch==='\n'||ch==='\r'){ if(ch==='\r'&&src[i+1]==='\n')i++; row.push(cell.trim()); cell=''; if(row.some(c=>c!==''))rows.push(row); row=[]; }
      else cell+=ch;
    }
    row.push(cell.trim()); if(row.some(c=>c!==''))rows.push(row);
    const warnings=[]; if(quoted)warnings.push({row:rows.length+1,message:'علامة اقتباس غير مغلقة في نهاية النص'});
    if(!rows.length)return {delimiter,headers:[],rows:[],warnings:[{row:0,message:'النص فارغ'}]};
    const headers=rows[0].map((h,i)=>h||('عمود '+(i+1)));
    const body=rows.slice(1);
    body.forEach((r,i)=>{ if(r.length!==headers.length)warnings.push({row:i+2,message:'عدد الخلايا '+r.length+' لا يساوي عدد الأعمدة '+headers.length}); });
    return {delimiter,headers,rows:body,warnings};
  }
  function mapImportColumns(headers,kind){
    const spec=IMPORT_FIELDS[kind]||{}, mapping={}, used=new Set();
    const norm=(headers||[]).map(normHeader);
    // تطابق تام أولًا لكل الحقول حتى لا يسرق حقل عمود حقل آخر بمطابقة جزئية (quantity مقابل quantity sold)
    for(const [field,aliases] of Object.entries(spec)){
      const wanted=aliases.map(normHeader);
      const idx=norm.findIndex((h,i)=>!used.has(i)&&wanted.includes(h));
      if(idx>=0){mapping[field]=idx;used.add(idx);}
    }
    for(const [field,aliases] of Object.entries(spec)){
      if(mapping[field]!=null)continue;
      const wanted=aliases.map(normHeader).filter(a=>a.length>=3);
      const idx=norm.findIndex((h,i)=>!used.has(i)&&wanted.some(a=>h.includes(a)));
      if(idx>=0){mapping[field]=idx;used.add(idx);}
    }
    return mapping;
  }
  function parseImportNumber(v){
    if(v==null||String(v).trim()==='')return null;
    const t=String(v).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g,'.').replace(/[٬,\s]/g,'').replace(/ج\.?م|ر\.?س|د\.?إ|\$|%/g,'');
    const n=Number(t); return Number.isFinite(n)?n:NaN;
  }
  function importFields(kind){
    const labels={name:'اسم المنتج',price:'سعر البيع',cost:'التكلفة',units:'وحدات شهرية',stock:'المخزون',week:'الأسبوع/الفترة',sales:'المبيعات',orders:'الطلبات',cash:'النقد',spend:'الإنفاق التسويقي',label:'البند',amount:'المبلغ',date:'التاريخ',category:'التصنيف'};
    const required={products:['name','price'],sales:['week','sales'],expenses:['label','amount']}[kind]||[];
    return Object.keys(IMPORT_FIELDS[kind]||{}).map(field=>({field,label:labels[field]||field,required:required.includes(field)}));
  }
  function importTable(text,kind,manualMapping){
    const parsed=parseDelimited(text);
    let mapping=mapImportColumns(parsed.headers,kind);
    const manualWarnings=[];
    if(manualMapping&&typeof manualMapping==='object'&&Object.keys(IMPORT_FIELDS[kind]||{}).some(f=>f in manualMapping)){
      mapping={}; const used=new Map();
      for(const field of Object.keys(IMPORT_FIELDS[kind]||{})){
        const raw=manualMapping[field];
        if(raw==null||raw===''||Number(raw)<0) continue;
        const idx=Number(raw);
        if(!Number.isInteger(idx)||idx>=parsed.headers.length){manualWarnings.push({row:1,message:'ربط يدوي غير صالح لحقل '+field});continue;}
        if(used.has(idx)){manualWarnings.push({row:1,message:'العمود «'+parsed.headers[idx]+'» مربوط بأكثر من حقل؛ بقي للحقل '+used.get(idx)+' وتجاهلنا '+field});continue;}
        mapping[field]=idx; used.set(idx,field);
      }
    }
    const warnings=[...parsed.warnings,...manualWarnings], records=[];
    const required={products:['name'],sales:['week'],expenses:['label','amount']}[kind]||[];
    required.forEach(f=>{ if(mapping[f]==null)warnings.push({row:1,message:'عمود مطلوب غير معروف: '+f+' — راجع أسماء الأعمدة أو اربطها يدويًا من المعاينة'}); });
    const numeric={products:['price','cost','units','stock'],sales:['sales','orders','cash','spend'],expenses:['amount']}[kind]||[];
    parsed.rows.forEach((cells,i)=>{
      const rec={}, rowNo=i+2; let bad=false;
      for(const field of Object.keys(IMPORT_FIELDS[kind]||{})){
        const idx=mapping[field]; const raw=idx==null?'':(cells[idx]||'');
        if(numeric.includes(field)){ const n=parseImportNumber(raw);
          if(Number.isNaN(n)){warnings.push({row:rowNo,message:'قيمة غير رقمية في '+field+': '+raw});bad=true;}
          rec[field]=n==null?0:n;
        } else rec[field]=String(raw||'').trim();
      }
      required.forEach(f=>{ if(rec[f]===''||rec[f]==null||(f==='amount'&&!(rec[f]>0))){warnings.push({row:rowNo,message:'صف ناقص: '+f+' مطلوب'});bad=true;} });
      if(kind==='sales'&&(mapping.sales==null||String(cells[mapping.sales]||'').trim()==='')){warnings.push({row:rowNo,message:'صف ناقص: مبيعات الأسبوع مطلوبة'});bad=true;}
      if(kind==='products'&&!(rec.price>0)){warnings.push({row:rowNo,message:'سعر بيع مطلوب وأكبر من صفر'});bad=true;}
      if(!bad)records.push(rec);
    });
    return {kind,records,warnings,mapping,headers:parsed.headers,delimiter:parsed.delimiter,totalRows:parsed.rows.length};
  }
  // v39: اكتشاف نوع الاستيراد من العناوين فلا يختار المستخدم يدويًا كل مرة
  function detectImportKind(text){
    const parsed=parseDelimited(text); let best=null;
    for(const kind of Object.keys(IMPORT_FIELDS)){
      const m=mapImportColumns(parsed.headers,kind);
      const required={products:['name','price'],sales:['week','sales'],expenses:['label','amount']}[kind];
      const score=Object.keys(m).length+(required.every(f=>m[f]!=null)?3:0);
      if(!best||score>best.score)best={kind,score,mapped:Object.keys(m).length};
    }
    return best&&best.mapped>=2?best:{kind:null,score:0,mapped:0};
  }
  // v39: كشف تكرار قبل التطبيق — مكرر داخل الملف أو مقابل المسجل فعلًا
  function dedupeImportRecords(records,kind,existing){
    const keyOf=r=>kind==='products'?normHeader(r.name)+'|'+(Number(r.price)||0)
      :kind==='sales'?normHeader(r.week)+'|'+(Number(r.sales)||0)
      :normHeader(r.label)+'|'+(Number(r.amount)||0)+'|'+String(r.date||'');
    const seen=new Map((existing||[]).map(r=>[keyOf(r),'مسجل سابقًا']));
    const fresh=[],duplicates=[];
    (records||[]).forEach((r,i)=>{ const k=keyOf(r);
      if(seen.has(k))duplicates.push({index:i,reason:seen.get(k),record:r});
      else {seen.set(k,'مكرر داخل الملف');fresh.push(r);} });
    return {fresh,duplicates};
  }
  // v40: تاريخ الفاتورة يعرض يوم/شهر/سنة بدل mm/dd/yyyy المفروضة من حقل date الأصلي
  function invoiceDateDisplay(iso){
    const m=String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m?m[3]+'/'+m[2]+'/'+m[1]:'';
  }
  function parseInvoiceDateInput(value){
    const src=String(value||'').trim().replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d));
    if(!src)return '';
    let y,mo,d;
    let m=src.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if(m){y=+m[1];mo=+m[2];d=+m[3];}
    else{ m=src.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/); if(!m)return null; d=+m[1];mo=+m[2];y=+m[3]; }
    const dt=new Date(Date.UTC(y,mo-1,d));
    if(dt.getUTCFullYear()!==y||dt.getUTCMonth()!==mo-1||dt.getUTCDate()!==d)return null;
    return y+'-'+String(mo).padStart(2,'0')+'-'+String(d).padStart(2,'0');
  }
  // v39: استخراج حقول فاتورة من نص (لصق أو OCR أو PDF) — مسودة للمراجعة لا اعتماد صامت
  function parseInvoiceText(text){
    const src=String(text||'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d));
    const lines=src.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
    const num=s=>{ const m=String(s||'').replace(/[٬,\s]/g,'').match(/-?\d+(?:\.\d+)?/); return m?Number(m[0]):null; };
    const findLine=re=>lines.find(l=>re.test(l))||'';
    const afterLabel=(line,re)=>{ const m=line.match(re); return m?line.slice(m.index+m[0].length).replace(/^[:：\-\s]+/,'').trim():''; };
    const totalLine=findLine(/(الإجمالي|الاجمالي|المجموع الكلي|المبلغ المستحق|total|grand total|amount due)/i);
    const taxLine=findLine(/(ضريبة|vat|tax)/i);
    const dateLine=findLine(/(التاريخ|date)/i);
    const supplierLine=findLine(/(المورد|الشركة|البائع|supplier|vendor|from)/i);
    const dateMatch=(dateLine||src).match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})|(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    let date='';
    if(dateMatch){ date=dateMatch[1]?dateMatch[1]+'-'+String(dateMatch[2]).padStart(2,'0')+'-'+String(dateMatch[3]).padStart(2,'0')
      :dateMatch[6]+'-'+String(dateMatch[5]).padStart(2,'0')+'-'+String(dateMatch[4]).padStart(2,'0'); }
    const items=[];
    for(const l of lines){
      if(/(الإجمالي|الاجمالي|المجموع|ضريبة|التاريخ|المورد|total|vat|tax|date|supplier)/i.test(l))continue;
      const m=l.match(/^(.{2,60}?)[\s:：]+(\d+(?:\.\d+)?)\s*(?:ج\.?م|egp|ر\.?س)?$/i);
      if(m&&Number(m[2])>0)items.push({label:m[1].trim(),amount:Number(m[2])});
    }
    const total=num(afterLabel(totalLine,/(الإجمالي|الاجمالي|المجموع الكلي|المبلغ المستحق|total|grand total|amount due)/i))??num(totalLine);
    const tax=num(afterLabel(taxLine,/(ضريبة(?: القيمة المضافة)?|vat|tax)/i))??num(taxLine);
    const supplier=afterLabel(supplierLine,/(المورد|الشركة|البائع|supplier|vendor|from)/i);
    const warnings=[];
    if(total==null)warnings.push('لم يُعثر على إجمالي واضح — أدخله يدويًا في المراجعة');
    if(!date)warnings.push('لم يُعثر على تاريخ واضح');
    if(!supplier)warnings.push('لم يُعثر على اسم مورد/شركة واضح');
    if(total!=null&&items.length&&Math.abs(items.reduce((a,i)=>a+i.amount,0)+(tax||0)-total)>Math.max(1,total*0.02)&&Math.abs(items.reduce((a,i)=>a+i.amount,0)-total)>Math.max(1,total*0.02))
      warnings.push('مجموع البنود المستخرجة لا يطابق الإجمالي — راجع الأرقام قبل الاعتماد');
    const confidence=[total!=null,date,supplier,items.length>0].filter(Boolean).length/4;
    return {supplier,date,total,tax,items,warnings,confidence,lines:lines.length};
  }
  // v39: قالب مصروف متكرر من آخر مصروف مشابه (إيجار/إنترنت) بتاريخ الشهر الحالي
  function recurringExpenseFrom(expenses,label,todayIso){
    const list=(expenses||[]).filter(e=>e&&Number(e.amount)>0);
    const src=label?[...list].reverse().find(e=>normHeader(e.label)===normHeader(label)):list[list.length-1];
    if(!src)return null;
    const today=todayIso||new Date().toISOString().slice(0,10);
    return {label:src.label,amount:Number(src.amount),date:today,category:src.category||'ثابت',recurringFrom:src.date||''};
  }
  function csvEscape(v){ const t=v==null?'':String(v); return /[",\n\r]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t; }
  function toCsv(rows){ return (rows||[]).map(r=>(Array.isArray(r)?r:Object.values(r)).map(csvEscape).join(',')).join('\n'); }
  function productsCsvRows(products){ return [['name','price','cost','units','stock'],...(products||[]).map(p=>[p.name||'',p.price??'',p.cost??'',p.units??'',p.stock??''])]; }
  function weeklyCsvRows(entries){ return [['week','sales','orders','cash','spend'],...(entries||[]).map(e=>[e.week||'',e.sales??'',e.orders??'',e.cash??'',e.spend??''])]; }
  function reportCsvRows(report){
    if(report&&typeof report==='object'){
      const rows=[['section','content']];
      const walk=(prefix,obj)=>{ for(const [k,v] of Object.entries(obj||{})){
        if(v&&typeof v==='object'&&!Array.isArray(v))walk(prefix+k+'.',v);
        else if(Array.isArray(v))rows.push([prefix+k,v.map(x=>x&&typeof x==='object'?Object.values(x).join(' — '):x).join(' | ')]);
        else if(v!=null&&v!=='')rows.push([prefix+k,v]);
      } };
      walk('',report); return rows;
    }
    const rows=[['section','content']]; let title='مقدمة',buf=[];
    const flush=()=>{ if(buf.join('').trim())rows.push([title,buf.join('\n').trim()]); buf=[]; };
    String(report||'').split('\n').forEach(line=>{ const m=line.match(/^#{1,3}\s+(.*)/); if(m){flush();title=m[1].trim();} else buf.push(line); });
    flush(); return rows;
  }
  // ===== لوحة قرارات تنفيذية: مهام من قرارات التقرير =====
  function taskId(text){ let h=5381; const t=String(text||''); for(let i=0;i<t.length;i++)h=((h<<5)+h+t.charCodeAt(i))>>>0; return 'task-'+h.toString(36); }
  function addDaysISO(iso,days){ const d=new Date(String(iso||new Date().toISOString()).slice(0,10)+'T12:00:00Z'); d.setUTCDate(d.getUTCDate()+days); return d.toISOString().slice(0,10); }
  function tasksFromDecisions(decisions,baseDateISO){
    const offsets=[1,3,7,14,21,30], priorities=['عالية','عالية','متوسطة','متوسطة','منخفضة','منخفضة'];
    return (decisions||[]).slice(0,6).map((d,i)=>({ id:taskId((d.title||'')+'|'+i), title:String(d.title||'قرار'), why:String(d.why||''), linked:String(d.linked||''),
      priority:priorities[i]||'منخفضة', due:addDaysISO(baseDateISO,offsets[i]||30), owner:'أنا', status:'todo', source:'report', createdAt:String(baseDateISO||new Date().toISOString()).slice(0,10) }));
  }
  function taskAlerts(tasks,todayISO){
    const today=String(todayISO||new Date().toISOString()).slice(0,10), soon=addDaysISO(today,3);
    const list=Array.isArray(tasks)?tasks:[];
    return { total:list.length, done:list.filter(t=>t.status==='done').length,
      overdue:list.filter(t=>t.status!=='done'&&t.due&&t.due<today),
      dueSoon:list.filter(t=>t.status!=='done'&&t.due&&t.due>=today&&t.due<=soon),
      completionPercent:list.length?Math.round(list.filter(t=>t.status==='done').length/list.length*100):0 };
  }
  // ===== رسوم SVG خفيفة داخل الإطار مع بديل نصي =====
  function escHtml(v){ return String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function chartScale(values){ let min=Math.min(0,...values),max=Math.max(0,...values); if(min===max){max=min+1;} const pad=(max-min)*0.08; return {min:min<0?min-pad:0,max:max>0?max+pad:0}; }
  function chartHeadHtml(o){
    const legend=(o.legend||[]).map(g=>'<span class="chart-legend-item"><i style="background:'+escHtml(g.color)+'"></i>'+escHtml(g.label)+'</span>').join('');
    return '<div class="chart-head"><span class="chart-title">'+escHtml((o.title||'')+(o.unit?' ('+o.unit+')':''))+'</span>'
      +(legend?'<span class="chart-legend" aria-label="وسيلة الإيضاح">'+legend+'</span>':'')+'</div>';
  }
  function chartLineSvg(points,opts){
    const o=opts||{}, pts=(points||[]).map((p,i)=>({label:String(p.label??(i+1)),value:Number(p.value)||0}));
    const W=400,H=280,L=68,R=14,T=26,B=44, sc=chartScale(pts.map(p=>p.value));
    const x=i=>pts.length<=1?(L+W-R)/2:L+i*(W-L-R)/(pts.length-1), y=v=>T+(sc.max-v)/(sc.max-sc.min)*(H-T-B);
    const line=pts.map((p,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(p.value).toFixed(1)).join(' ');
    const zeroY=y(0), fmtV=v=>(Number(v)===0?0:Number(v)).toLocaleString('ar-EG-u-nu-latn',{maximumFractionDigits:0}), desc=pts.map(p=>p.label+': '+fmtV(p.value)+(o.unit?' '+o.unit:'')).join('، ');
    const grid=[sc.min,(sc.min+sc.max)/2,sc.max].map(v=>'<line x1="'+L+'" y1="'+y(v).toFixed(1)+'" x2="'+(W-R)+'" y2="'+y(v).toFixed(1)+'" stroke="currentColor" opacity=".14"/><text x="'+(L-8)+'" y="'+(y(v)+5).toFixed(1)+'" text-anchor="end" font-size="14" fill="currentColor" opacity=".8">'+fmtV(v)+'</text>').join('');
    const dots=pts.map((p,i)=>'<circle cx="'+x(i).toFixed(1)+'" cy="'+y(p.value).toFixed(1)+'" r="4" fill="#22d3ee"><title>'+escHtml(p.label)+': '+escHtml(p.value)+'</title></circle>').join('');
    const labels=pts.filter((_,i)=>pts.length<=9||i%2===0).map(p=>'<text x="'+x(pts.indexOf(p)).toFixed(1)+'" y="'+(H-14)+'" text-anchor="middle" font-size="13.5" fill="currentColor">'+escHtml(p.label)+'</text>').join('');
    return chartHeadHtml(o)+'<svg class="chart-svg" direction="ltr" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+escHtml(o.title||'رسم بياني')+'" preserveAspectRatio="xMidYMid meet"><desc>'+escHtml(desc)+'</desc>'
      +grid+'<line x1="'+L+'" y1="'+zeroY.toFixed(1)+'" x2="'+(W-R)+'" y2="'+zeroY.toFixed(1)+'" stroke="currentColor" opacity=".35"/>'
      +(pts.length?'<path d="'+line+'" fill="none" stroke="#22d3ee" stroke-width="3" stroke-linejoin="round"/>':'')
      +dots+labels+'</svg>'
      +'<p class="chart-alt">'+escHtml(desc||'لا بيانات للرسم بعد')+'</p>';
  }
  function chartBarsSvg(items,opts){
    const o=opts||{}, list=(items||[]).map(x=>({label:String(x.label||''),value:Number(x.value)||0,color:x.color}));
    const W=400,H=300,L=68,R=14,T=30,B=56, sc=chartScale(list.map(x=>x.value)), zeroY=T+(sc.max-0)/(sc.max-sc.min)*(H-T-B);
    const slot=list.length?(W-L-R)/list.length:0, bw=Math.max(6,Math.min(56,slot*0.6));
    const fmtV=v=>(Number(v)===0?0:Number(v)).toLocaleString('ar-EG-u-nu-latn',{maximumFractionDigits:0});
    const desc=list.map(x=>x.label+': '+fmtV(x.value)+(o.unit?' '+o.unit:'')).join('، ');
    const yv=v=>T+(sc.max-v)/(sc.max-sc.min)*(H-T-B);
    const grid=[sc.min,(sc.min+sc.max)/2,sc.max].map(v=>'<line x1="'+L+'" y1="'+yv(v).toFixed(1)+'" x2="'+(W-R)+'" y2="'+yv(v).toFixed(1)+'" stroke="currentColor" opacity=".14"/><text x="'+(L-8)+'" y="'+(yv(v)+5).toFixed(1)+'" text-anchor="end" font-size="14" fill="currentColor" opacity=".8">'+fmtV(v)+'</text>').join('');
    const bars=list.map((x,i)=>{ const cx=L+slot*i+slot/2, vy=T+(sc.max-x.value)/(sc.max-sc.min)*(H-T-B);
      const top=Math.min(vy,zeroY), h=Math.max(2,Math.abs(zeroY-vy));
      return '<rect x="'+(cx-bw/2).toFixed(1)+'" y="'+top.toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+h.toFixed(1)+'" rx="4" fill="'+(x.color||(x.value<0?'#fb7185':'#a78bfa'))+'"><title>'+escHtml(x.label)+': '+escHtml(x.value)+'</title></rect>'
        +'<text x="'+cx.toFixed(1)+'" y="'+(H-30)+'" text-anchor="middle" font-size="13.5" fill="currentColor">'+escHtml(x.label.slice(0,18))+'</text>'
        +'<text class="chart-value" x="'+cx.toFixed(1)+'" y="'+(x.value<0?Math.min(H-44,top+h+17):Math.max(16,top-7)).toFixed(1)+'" text-anchor="middle" font-size="14.5" fill="currentColor">'+fmtV(x.value)+'</text>'; }).join('');
    return chartHeadHtml(o)+'<svg class="chart-svg" direction="ltr" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+escHtml(o.title||'رسم أعمدة')+'" preserveAspectRatio="xMidYMid meet"><desc>'+escHtml(desc)+'</desc>'
      +'<line x1="'+L+'" y1="'+zeroY.toFixed(1)+'" x2="'+(W-R)+'" y2="'+zeroY.toFixed(1)+'" stroke="currentColor" opacity=".35"/>'+grid+bars+'</svg>'
      +'<p class="chart-alt">'+escHtml(desc||'لا بيانات للرسم بعد')+'</p>';
  }
  // ===== تجربة بائع موجهة وملاحظات بلا إرسال =====
  function trialSteps(){ return [
    {id:'pricing',title:'احسب سعر منتجك',minutes:1,route:'#/pricing',hint:'عدّل تكلفة وسعر منتج حقيقي وشوف خط التعادل.'},
    {id:'message',title:'جهّز رسالة واتساب',minutes:1,route:'#/messages',hint:'اختر قالبًا وانسخه أو افتح واتساب.'},
    {id:'report',title:'اعمل تقرير مشروعك',minutes:2,route:'#/report',hint:'املأ الأساسي فقط؛ «مش عارف» لا يمنعك.'},
    {id:'decision',title:'اختر قرارًا واحدًا',minutes:0.5,route:'#/decisions',hint:'حوّل أول قرار لمهمة بموعد ومسؤول.'},
    {id:'weekly',title:'سجّل أسبوعك',minutes:0.5,route:'#/weekly',hint:'مبيعات وطلبات أسبوع واحد تكفي للبداية.'}
  ]; }
  function trialExample(){ return { business:'مثال: بوتيك ملابس من البيت', industry:'ملابس حريمي', product:'عباية كاجوال', city:'القاهرة', audience:'سيدات 25-40 يطلبن واتساب', channels:'واتساب وإنستجرام', sellPrice:399, productCost:180, packaging:15, shipping:40, adPerSale:25, feeFixed:5, feePercent:2.5, returnRatePercent:10, monthlyDemand:120, currentStock:80, marketingBudget:6000, fixedMonthly:3000, capital:40000, currency:'ج.م', example:true, note:'مثال مصري توضيحي للتجربة فقط — استبدله بأرقامك قبل أي قرار.' }; }
  function frictionSummary(events){
    const list=Array.isArray(events)?events:[], byStep={};
    list.forEach(e=>{ const ev=typeof e==='string'?{step:e}:e; const id=String(ev&&ev.step||'unknown'); byStep[id]=byStep[id]||{started:0,done:0,stuck:0,count:0}; byStep[id].count++; if(ev.type==='start')byStep[id].started++; if(ev.type==='done')byStep[id].done++; if(ev.type==='stuck')byStep[id].stuck++; });
    return { total:list.length, byStep, completionPercent:trialSteps().length?Math.round(Object.values(byStep).filter(x=>x.done>0).length/trialSteps().length*100):0 };
  }
  function feedbackText(input){
    const o=input||{}, done=Array.isArray(o.stepsDone)?o.stepsDone:(Number.isFinite(Number(o.stepsDone))&&o.stepsDone!=null?[String(o.stepsDone)+' خطوات']:[]);
    return ['ملاحظات تجربة «قراري»','خطوات اكتملت: '+(done.length?done.join('، '):'لا شيء بعد'),
      'تقييم سهولة الاستخدام: '+(o.rating||'—')+'/5','أصعب خطوة: '+(o.hardest||'—'),'ملاحظاتي: '+(o.notes||'—'),
      '(نص جهّزته المنصة محليًا ولم يُرسل تلقائيًا؛ لا يحتوي مفاتيح أو بيانات مالية تفصيلية)'].join('\n');
  }

  // ===== شكل وتطوير: بحث فوري، تنبيهات أذكى، بطاقة قرار، اختصارات =====
  function normalizeSearchText(v){
    return String(v||'').toLowerCase().replace(/[إأآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي')
      .replace(/[\u064B-\u065F\u0670]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
      .split(' ').map(w=>{ let x=w; if(x.length>4&&x.startsWith('ال'))x=x.slice(2); if(x.length>5&&/(ين|ون)$/.test(x))x=x.slice(0,-2); return x; }).join(' ');
  }
  const SEARCH_DESTINATIONS=[
    {type:'وجهة',title:'لوحة الأدمن — تفاصيل المشروع',route:'#/admin',keywords:'admin owner أدمن مالك تفاصيل مشروع بيانات محلية نسخ احتياطي حالة'},
    {type:'وجهة',title:'الرئيسية — قراري Qarari',route:'#/',keywords:'قراري qarari طوّر شغلك طور شغلك بداية كل الأدوات وجهات'},
    {type:'وجهة',title:'تسعير — احسب سعرك وهامشك',route:'#/pricing',priority:40,keywords:'تسعير حاسبة سعر تعادل هامش ربح خسارة تكلفة منتج خصم كوبون شحن مرتجعات توصيل'},
    {type:'وجهة',title:'رسائل واتساب',route:'#/messages',keywords:'رسالة عميل عملاء مورد تفاوض تذكير دفع اعتذار قالب قوالب فيسبوك انستجرام عرض متابعة'},
    {type:'وجهة',title:'خطة الأسبوع',route:'#/week',keywords:'خطة سبعة أيام أسبوع تسويق اعلان إعلان موسم رمضان محتوى مهام'},
    {type:'وجهة',title:'نموذج المشروع — قيود وأهداف وصدمات',route:'#/project-model',keywords:'نموذج مشروع قيود أهداف صدمات صدمة ارتباط خط أنابيب قرار قيمة معلومات مكوك ميزانية موسم رمضان'},
    {type:'وجهة',title:'تقرير المشروع الكامل',route:'#/report',keywords:'تقرير 23 قسم قرارات محاكاة ملايين أفضل خطة مورد موردون موزع موزعون وكيل وكلاء جملة قطاعي توزيع قناة قنوات طباعة pdf'},
    {type:'وجهة',title:'التسجيل الأسبوعي — خطة مقابل فعلي',route:'#/weekly',keywords:'مبيعات طلبات نقد كاش تحصيل انحراف أسبوعي فعلي'},
    {type:'وجهة',title:'أدوات التطوير',route:'#/tools',keywords:'خطة عمل swot تسويق منافسون مساعد أدوات فكرة'},
    {type:'وجهة',title:'ملف نشاطي',route:'#/profile',keywords:'بيانات نشاط مدينة عملة ملفي هاتف واتساب رقم تواصل اسم'},
    {type:'وجهة',title:'نموذجي وOpenRouter',route:'#/model',keywords:'ذكاء نموذج openrouter claude مفتاح وسيط ollama ربط مزود مزودين gemini groq deepseek mistral openai lm studio ملفات ربط'},
    {type:'وجهة',title:'بياناتي — استيراد وتصدير',route:'#/data',keywords:'csv excel اكسل استيراد تصدير منتجات مصروفات ربط أعمدة فاتورة فواتير صورة pdf استخراج حسابات ملفات جدول لصق مصروف ثابت تكرار ocr tsv xlsx'},
    {type:'وجهة',title:'لوحة قراراتي ومهامي',route:'#/decisions',keywords:'مهمة مهام قرارات أولوية موعد مسؤول تنبيه بطاقة قرار تراجع'},
    {type:'وجهة',title:'ذكاء القرار',route:'#/intelligence',priority:40,keywords:'قراري qarari ذكاء قرار احتمالات ثقة ماذا لو حساسية خطة عمل سيناريوهات مذكرة حارس مدخلات سيولة احتياطي نقد سالب خطر هدف استرداد رأس مال تتابع أسوأ شهر خطة مقابل فعلي انحراف تحقق نقطة ضيق نقد أضعف شهر قوالب قرار إعادة طلب مخزون أمان خصم كمية اشتري عرض ممول صفحة واحدة تمويل احتياطي ممول سلاسل قرار سلسلة قرار خطة تنفيذ مراقبة انحراف عتبة انحراف خطوات تنفيذ مقارنة موردين مورد بدائل ترتيب بديل توظيف طاقة عامل وردية راتب مساعد موظف نقطة تعادل راتب فرع ثان فرع منتج جديد توسع افتتاح تكلفة فتح أكل من الحالي صافي إضافي استرداد فتح تنبيهات استباقية تنبيه استباقي عتبة خطورة رصد قبل الضيق موعد مراجعة إجراء مقترح عروض زمنية عرض مؤقت خصم مؤقت مدة العرض سعر مؤقت تجربة سعر أثر ما بعد العرض تعادل طلبات العرض مرونة سعر قنوات بيع عمولات زمنية سوق إلكتروني عمولة ترويجية تعادل طلبات القنوات خطة مخزون شراء قبل الذروة احتمال نفاد فائض مخزون تكلفة احتفاظ نقد لازم سياسة مخزون تغطية إضافية خطة تسويق تركيز ذروة صرف قبل الذروة طلب إضافي تعادل تسويق توقيت صرف أسعار منافسين سعر منافس مجاراة تمييز فجوة سعر منافسين مدخلة معايرة مرونة معايرة طلب فعلي أسبوعي مرونة مشاهدة اقتراح معايرة حدود صدق حساسية تكلفة مرتجعات فعلية تكلفة وحدة فعلية نسبة مرتجعات حد انقلاب الربح مقترح تكلفة مقترح مرتجعات حساسية رسوم شحن فعلي رسوم نسبية فعلية رسوم ثابتة شحن للبيعة مقترح رسوم مقترح شحن حد انقلاب الرسوم حساسية تغليف فعلي تغليف للبيعة مقترح تغليف حد انقلاب التغليف حساسية ثابت شهري تسويق فعلي ثابت أسبوعي تسويق أسبوعي مقترح ثابت مقترح تسويق حد انقلاب الثابت طلب التعادل منحنى استجابة التسويق حساسية رأس مال احتياطي فعلي رأس مال فعلي احتياطي نقدي مقترح رأس مال مقترح احتياطي عتبة سيولة تغطية التزامات أدنى نقد حساسية مخزون مهلة توريد فعلي مخزون حالي فعلي مهلة فعلية مقترح مخزون مقترح مهلة احتمال نفاد نقطة إعادة طلب تغطية مخزون عتبة خدمة اكتساب عميل'},
    {type:'وجهة',title:'تجربة 5 دقائق',route:'#/trial',keywords:'تجربة بائع مثال ملاحظات مجاني مجانا بداية'},
    {type:'وجهة',title:'متقدم وPro والنسخ الاحتياطي',route:'#/advanced',keywords:'نسخة احتياطية مشفرة تشفير تثبيت pwa pro اشتراك إعدادات طباعة تراجع حذف بيانات'},
    {type:'إعدادات',title:'سهولة الاستخدام — خط وتباين ووضع سهل',route:'#a11y',keywords:'سهولة استخدام خط تباين حركة أهداف لمس وضع سهل إتاحة'},
    {type:'وجهة',title:'إدارة المحل',route:'shop.html',keywords:'محل متجر اونلاين مخزون فواتير موردون عملاء خزينة كاش بيع شراء جملة قطاعي'},
    {type:'صفحة',title:'الدليل والمساعدة',route:'guide.html',keywords:'مساعدة دليل شرح كيف ابدأ أسئلة'},
    {type:'صفحة',title:'سياسة الخصوصية',route:'privacy.html',keywords:'خصوصية بياناتي أمان'},
    {type:'صفحة',title:'الشروط والأحكام',route:'terms.html',keywords:'شروط أحكام استخدام'}
  ];
  const TOOL_SEARCH_KEYWORDS={plan:'ميزانية هدف استراتيجية',swot:'فكرة تحليل',marketing:'قناة قنوات اعلان إعلان فيسبوك انستجرام تيك توك محتوى موسم رمضان',competitors:'عميل عملاء منافس منافسون تميز',pricing:'خصم كوبون سعر هامش تعادل',messages:'قالب قوالب عميل مورد رسالة',ask:'مساعدة سؤال أسئلة مساعد'};
  const REPORT_SEARCH_SECTIONS=['صفحة القرارات أولًا','ثقة البيانات والافتراضات','درجات الصحة','لقطة النشاط','اقتصاديات الوحدة ومحفظة المنتجات','التسعير والهامش','توقع الطلب والمبيعات 12 شهرًا','العملاء: من وأين وكيف','القنوات وربحيتها','خطة التسويق 90 يومًا','المبيعات والمتابعة','العمليات والطاقة','المخزون وإعادة الطلب','الموردون: أين وكيف تختار','الموزعون والوكلاء','اللوجستيات والتوصيل','المالية والتدفق النقدي 12 شهرًا','الفريق والمسؤوليات','السيناريوهات والحساسية واختبار الضغط','سجل المخاطر','مؤشرات بأهداف من خط أساسك','خطة تنفيذ 7/30/60/90 و12 شهرًا','تحقق قبل أن تدفع لأي أحد'];
  const SEARCH_EN_ALIASES={price:'سعر',pricing:'تسعير',cost:'تكلفة',profit:'ربح',margin:'هامش',report:'تقرير',project:'مشروع',model:'نموذج',message:'رسالة',messages:'رسائل',whatsapp:'واتساب',week:'أسبوع',weekly:'أسبوعي',plan:'خطة',marketing:'تسويق',ads:'إعلان',advertising:'إعلان',stock:'مخزون',inventory:'مخزون',supplier:'مورد',suppliers:'موردين',cash:'نقد',capital:'رأس مال',reserve:'احتياطي',risk:'مخاطرة',decision:'قرار',decisions:'قرارات',intelligence:'ذكاء',probability:'احتمال',probabilities:'احتمالات',scenario:'سيناريو',scenarios:'سيناريوهات',customer:'عميل',customers:'عملاء',discount:'خصم',shipping:'شحن',returns:'مرتجعات',packaging:'تغليف',data:'بيانات',backup:'نسخة احتياطية',import:'استيراد',export:'تصدير',tools:'أدوات',tool:'أداة',profile:'ملفي',home:'الرئيسية',beginner:'مبتدئ',start:'بداية',help:'مساعدة',accessibility:'سهولة',competitor:'منافس',competitors:'منافسين',hiring:'توظيف',branch:'فرع',expansion:'توسع',seasonal:'موسمي',elasticity:'مرونة',demand:'طلب',lead:'مهلة',offer:'عرض',channel:'قناة',alerts:'تنبيهات',task:'مهمة',tasks:'مهام'};
  function searchPlatform(query,context){
    const q=normalizeSearchText(query).split(' ').map(w=>normalizeSearchText(SEARCH_EN_ALIASES[w]||w)).join(' '), ctx=context||{};
    const items=[...SEARCH_DESTINATIONS,
      ...TOOLS.map(tool=>({type:'أداة',title:tool.title,route:'#/tool/'+tool.id,keywords:tool.desc+' '+tool.id+' '+(TOOL_SEARCH_KEYWORDS[tool.id]||'')})),
      ...REPORT_SEARCH_SECTIONS.map((title,i)=>({type:'قسم تقرير',title:(i+1)+') '+title,route:'#/report/'+(i+1),sectionIndex:i+1,keywords:'تقرير مشروع '+title})),
      ...(Array.isArray(ctx.tasks)?ctx.tasks:[]).map(task=>({type:'مهمة',title:String(task.title||'مهمة'),route:'#/decisions',taskId:task.id,keywords:[task.why,task.priority,task.owner,task.due,task.status].filter(Boolean).join(' ')}))
    ];
    if(!q)return items.slice(0,12);
    const words=q.split(' ').filter(Boolean);
    return items.map(item=>{
      const title=normalizeSearchText(item.title), hay=normalizeSearchText(item.title+' '+item.type+' '+(item.keywords||''));
      let score=0;
      if(title===q)score+=100; else if(title.startsWith(q))score+=70; else if(title.includes(q))score+=50;
      words.forEach(w=>{ if(title.includes(w))score+=18; else if(hay.includes(w))score+=7; });
      if(words.every(w=>hay.includes(w)))score+=12;
      if(score>0)score+=item.priority||0;
      return {...item,score};
    }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.title.localeCompare(b.title,'ar')).slice(0,20);
  }
  function keyboardShortcuts(){ return [
    {keys:'Ctrl/⌘ + K',action:'فتح البحث الفوري'},
    {keys:'/',action:'فتح البحث الفوري (خارج حقول الكتابة)'},
    {keys:'↑ / ↓ ثم Enter',action:'التنقل في نتائج البحث وفتح النتيجة'},
    {keys:'Esc',action:'إغلاق البحث أو النوافذ'},
    {keys:'Alt + 1 … 5',action:'الرئيسية، التقرير، التسعير، الرسائل، قراراتي'},
    {keys:'Alt + T',action:'تبديل الوضع الفاتح/الداكن'},
    {keys:'Ctrl/⌘ + Z',action:'التراجع عن آخر إجراء مدمر (خارج حقول الكتابة)'}
  ]; }
  function smartTaskAlerts(tasks,todayISO){
    const base=taskAlerts(tasks,todayISO), today=String(todayISO||new Date().toISOString()).slice(0,10);
    const list=(Array.isArray(tasks)?tasks:[]).filter(t=>t.status!=='done');
    const rank=p=>p==='عالية'?0:p==='متوسطة'?1:2;
    const sorted=[...list].sort((a,b)=>String(a.due||'9999-12-31').localeCompare(String(b.due||'9999-12-31'))||rank(a.priority)-rank(b.priority));
    const dueToday=list.filter(t=>t.due===today);
    const highPriority=list.filter(t=>t.priority==='عالية');
    const nextAction=sorted[0]||null;
    const parts=[];
    if(base.overdue.length)parts.push(base.overdue.length+' متأخرة');
    if(dueToday.length)parts.push(dueToday.length+' تستحق اليوم');
    else if(base.dueSoon.length)parts.push(base.dueSoon.length+' تستحق خلال 3 أيام');
    if(highPriority.length)parts.push(highPriority.length+' عالية الأولوية');
    return {...base,today,dueToday,highPriority,nextAction,
      message:parts.length?('تنبيه مهام: '+parts.join('، ')+(nextAction?'. ابدأ بـ«'+nextAction.title+'»'+(nextAction.due?' (موعدها '+nextAction.due+')':'')+'.':'.')):''};
  }
  function decisionCardData(tasks,decisions){
    const list=Array.isArray(tasks)?tasks:[], a=smartTaskAlerts(list);
    const open=list.filter(t=>t.status!=='done');
    const rank=p=>p==='عالية'?0:p==='متوسطة'?1:2;
    const top=[...open].sort((x,y)=>rank(x.priority)-rank(y.priority)||String(x.due||'9999').localeCompare(String(y.due||'9999'))).slice(0,4);
    const fallback=(Array.isArray(decisions)?decisions:[]).slice(0,4).map(d=>({title:String(d.title||d),priority:'—',due:'',owner:'أنا'}));
    return {title:'قراراتي القادمة',subtitle:'من «قراري» — خطة صغيرة قابلة للتنفيذ',
      progress:a.total?('أنجزت '+a.done+' من '+a.total+' ('+a.completionPercent+'%)'):'لا مهام مسجلة بعد',
      alert:a.message,items:(top.length?top:fallback).map(t=>({title:String(t.title||'قرار'),meta:['أولوية '+(t.priority||'—'),t.due?'موعد '+t.due:'',t.owner?'مسؤول '+t.owner:''].filter(Boolean).join(' · ')}))};
  }


  // ===== لوحة مؤشرات الرئيسية من البيانات المحلية فقط =====
  function dashboardSummary(input){
    const o=input||{}, project=o.project||{}, versions=Array.isArray(o.versions)?o.versions:[],
      tasks=Array.isArray(o.tasks)?o.tasks:[], weekly=Array.isArray(o.weekly)?o.weekly:[];
    const pricing=pricingCalc(project);
    const latest=versions[0]||null;
    const alerts=smartTaskAlerts(tasks,o.today);
    const monthly=Number(project.monthlyDemand)||0, price=Number(project.sellPrice)||0;
    const plan={weeklyOrders:monthly?monthly/4.33:0,weeklySales:monthly&&price?monthly*price/4.33:0,
      profitUnit:pricing?pricing.profit:null};
    const week=analyzeWeeklyLog(weekly,plan);
    const cur=project.currency||'ج.م';
    const hasProject=!!pricing, hasReport=!!(latest&&latest.readiness!=null),
      hasTasks=tasks.length>0, hasWeekly=!!week;
    const cards=[
      {id:'readiness',label:'جاهزية المشروع',value:hasReport?latest.readiness:null,unit:'/100',
       sub:hasReport?('من آخر تقرير '+String(latest.at||'').slice(0,10)):'اعمل تقريرك الكامل أولًا',
       state:hasReport?(latest.readiness>=75?'ok':latest.readiness>=50?'warn':'bad'):'empty',route:'#/report'},
      {id:'margin',label:'هامش البيع الحالي',value:pricing?pricing.marginPercent:null,unit:'%',
       sub:pricing?('خط التعادل '+pricing.breakEven+' '+cur+(pricing.losing?' — سعرك تحته!':'')):'أدخل سعرًا وتكاليف في التقرير أو الحاسبة',
       state:pricing?(pricing.losing?'bad':pricing.marginPercent<10?'warn':'ok'):'empty',route:'#/pricing'},
      {id:'tasks',label:'مهام متأخرة',value:hasTasks?alerts.overdue.length:null,unit:'',
       sub:hasTasks?('منجز '+alerts.done+' من '+alerts.total+(alerts.dueToday.length?' · تستحق اليوم '+alerts.dueToday.length:'')):'ولّد مهام من قرارات تقريرك',
       state:hasTasks?(alerts.overdue.length?'bad':alerts.dueToday.length?'warn':'ok'):'empty',route:'#/decisions'},
      {id:'weekly',label:'متوسط طلبات الأسبوع',value:week?week.avgOrders:null,unit:'طلب',
       sub:week?(week.ordersVsPlanPercent!=null?('مقابل الخطة '+week.ordersVsPlanPercent+'% · '+week.weeks+' أسابيع مسجلة'):week.weeks+' أسابيع مسجلة — لا خطة بعد للمقارنة'):'سجّل أول أسبوع لترى خطة/فعلي',
       state:week?(week.ordersVsPlanPercent!=null&&week.ordersVsPlanPercent<70?'warn':'ok'):'empty',route:'#/weekly'}
    ];
    let nextAction;
    if(alerts.overdue.length)nextAction={title:'ابدأ بالمهمة المتأخرة',why:alerts.message,route:'#/decisions'};
    else if(pricing&&pricing.losing)nextAction={title:'سعرك تحت خط التعادل',why:'كل بيعة تخسر '+Math.abs(pricing.profit)+' '+cur+' على أرقامك — راجع السعر أو التكلفة قبل أي إعلان.',route:'#/pricing'};
    else if(!hasReport)nextAction={title:'اعمل تقرير مشروعك الكامل',why:'منه تظهر الجاهزية والقرارات والمهام هنا بدل حالات فارغة.',route:'#/report'};
    else if(!hasWeekly)nextAction={title:'سجّل أول أسبوع',why:'طلبات ومبيعات ونقد أسبوع واحد تكفي لبدء مقارنة خطة/فعلي.',route:'#/weekly'};
    else if(!hasTasks)nextAction={title:'حوّل قرارات التقرير لمهام',why:'قرارات بلا موعد ومسؤول لا تتنفذ.',route:'#/decisions'};
    else nextAction={title:'راجع قراراتك القادمة',why:alerts.message||'لا تنبيهات حادة من بياناتك الحالية.',route:'#/decisions'};
    return {cards,hasAnyData:hasProject||hasReport||hasTasks||hasWeekly,
      example:project.example===true,currency:cur,nextAction,
      overdue:alerts.overdue.length,dueToday:alerts.dueToday.length};
  }
  // ===== مقارنة سيناريوهات محفوظة جنبًا لجنب (حتى 4 إصدارات تقرير) =====
  function compareScenarios(versions,limit){
    const max=Math.max(1,Math.min(4,Number(limit)||4));
    const list=(Array.isArray(versions)?versions:[]).filter(v=>v&&typeof v==='object').slice(0,max);
    const metrics=[
      {key:'readiness',label:'الجاهزية',unit:'/100',better:'high'},
      {key:'breakEven',label:'خط التعادل',unit:'',better:'low'},
      {key:'margin',label:'الهامش %',unit:'%',better:'high'},
      {key:'netMonthly',label:'الصافي الشهري الأساسي',unit:'',better:'high'}
    ];
    const columns=list.map((v,i)=>({at:v.at||null,label:i===0?'الأحدث':('إصدار '+(i+1)),
      date:String(v.at||'').slice(0,10)}));
    const wins=list.map(()=>0);
    const rows=metrics.map(m=>{
      const values=list.map(v=>v[m.key]==null||!Number.isFinite(Number(v[m.key]))?null:r2(Number(v[m.key])));
      const present=values.map((v,i)=>[v,i]).filter(x=>x[0]!=null);
      let bestIndex=null;
      if(present.length>1){
        const best=m.better==='high'?Math.max(...present.map(x=>x[0])):Math.min(...present.map(x=>x[0]));
        const winners=present.filter(x=>x[0]===best);
        if(winners.length===1){bestIndex=winners[0][1];wins[bestIndex]++;}
      }
      const deltas=values.map((v,i)=>i===0||v==null||values[i-1]==null?null:r2(v-values[i-1]));
      return {...m,values,bestIndex,deltas};
    });
    let verdict=null;
    if(list.length>=2){
      const top=Math.max(...wins);
      verdict=top>0&&wins.filter(w=>w===top).length===1
        ?('الأقوى على مؤشراتك المحفوظة: '+columns[wins.indexOf(top)].label+' ('+top+' من '+rows.length+' مؤشرات) — قارن الأرقام نفسها قبل القرار.')
        :'لا فائز واضح على المؤشرات الأربعة — راجع الفروق صفًا صفًا.';
    }
    return {count:list.length,enough:list.length>=2,columns,rows,wins,verdict,
      emptyMessage:list.length===0?'لا إصدارات تقرير محفوظة بعد — اعمل تقريرك وسيُحفظ إصداره هنا للمقارنة.'
        :list.length===1?'عندك إصدار واحد محفوظ — غيّر رقمًا وأعد توليد التقرير لتقارن سيناريوهين جنبًا لجنب.':''};
  }
  // ===== تنبيه ذكي عند تغير تكلفة/سعر يعيد حساب التعادل =====
  const PRICE_FIELDS=[['productCost','تكلفة المنتج'],['packaging','التغليف'],['shipping','الشحن'],
    ['adPerSale','إعلان لكل بيعة'],['feeFixed','رسوم ثابتة'],['feePercent','رسوم %'],
    ['returnRatePercent','مرتجعات %'],['sellPrice','سعر البيع']];
  function breakEvenAlert(prevInput,nextInput){
    const prev=prevInput||{}, next=nextInput||{};
    const changed=PRICE_FIELDS.filter(([k])=>Number(prev[k]||0)!==Number(next[k]||0))
      .map(([k,label])=>({field:k,label,from:Number(prev[k]||0),to:Number(next[k]||0)}));
    if(!changed.length)return null;
    const before=pricingCalc(prev), after=pricingCalc(next);
    const cur=next.currency||prev.currency||'ج.م';
    const changedText=changed.map(c=>c.label+' '+c.from+' ← '+c.to).join('، ');
    if(!before||!after)return {level:'warn',changed,changedText,before,after,
      message:'تغيّر: '+changedText+'. الأرقام الحالية لا تكفي لحساب تعادل صحيح (سعر وتكاليف أكبر من صفر ورسوم+مرتجعات أقل من 100%) — صححها لترى الأثر.'};
    const deltaBreakEven=r2(after.breakEven-before.breakEven);
    const deltaMargin=r2(after.marginPercent-before.marginPercent);
    const crossedToLoss=!before.losing&&after.losing;
    const recovered=before.losing&&!after.losing;
    const restoreMarginDenom=after.keepRate-before.marginPercent/100;
    const priceForSameMargin=restoreMarginDenom>0?r2(after.fixedCosts/restoreMarginDenom):null;
    const priceForSameProfit=r2((after.fixedCosts+before.profit)/after.keepRate);
    const level=crossedToLoss||after.losing?'danger':deltaBreakEven>0||deltaMargin<0?'warn':'ok';
    const parts=['تغيّر: '+changedText+'.',
      'خط التعادل '+before.breakEven+' ← '+after.breakEven+' '+cur+' ('+(deltaBreakEven>=0?'+':'')+deltaBreakEven+')،',
      'الهامش '+before.marginPercent+'% ← '+after.marginPercent+'%.'];
    if(crossedToLoss)parts.push('تنبيه: سعرك صار تحت التعادل: كل بيعة تخسر '+Math.abs(after.profit)+' '+cur+'.');
    else if(recovered)parts.push('✓ خرجت من الخسارة: ربح البيعة الآن '+after.profit+' '+cur+'.');
    else if(after.losing)parts.push('تنبيه: ما زلت تحت التعادل بخسارة '+Math.abs(after.profit)+' '+cur+' للبيعة.');
    if(priceForSameMargin&&priceForSameMargin!==Number(next.sellPrice))
      parts.push('لاستعادة هامشك السابق سعّر حول '+priceForSameMargin+' '+cur+' (أو '+priceForSameProfit+' '+cur+' لنفس ربح البيعة) — جرّب تدريجيًا وقِس الطلب.');
    return {level,changed,changedText,before,after,deltaBreakEven,deltaMargin,
      crossedToLoss,recovered,priceForSameMargin,priceForSameProfit,message:parts.join(' ')};
  }

  const api = { TOOLS, buildPrompt, templateResult, pricingMath, buildOpenRouterRequest, parseOpenRouterResponse, pricingCalc, MESSAGE_TEMPLATES, renderMessage, weeklyPlan, proInterestText, normalizeProject, allocateBudget, channelPlan, scoreSuppliers, decisionEngine, searchLinks, buildProjectReport, buildReportPolishRequest, dataConfidence, consistencyWarnings, productEconomics, healthScores, demandForecast, cashflow12, sensitivity, importShopData, validatePolishedReport, compareReportVersions, monteCarlo, productMixOptimization, priceElasticityTest, exponentialSmoothingForecast, reorderServiceLevel, restockPriority, diminishingReturnsAllocation, analyzeWeeklyLog, splitReportSections, seededRng, invNorm, proxyEndpoint, buildProxyRequest, parseProxyResponse, MODEL_PROVIDERS, CLAUDE_MODEL_SUGGESTIONS, OWN_MODEL_SUGGESTIONS, OPENROUTER_MODELS, OPENROUTER_DEFAULT_MODEL, normalizeModelSettings, applyOpenRouterDefault, openrouterModelChain, openrouterErrorHint, ownModelEndpoint, buildOwnModelRequest, parseModelList, modelErrorHint, AI_PROVIDERS, aiProviderById, validateAiBaseUrl, aiEndpoint, normalizeAiProfile, normalizeAiProfiles, activeAiProfile, migrateAiProfiles, reconcileAiPath, buildAiProfileRequest, aiHttpErrorHint, SECTOR_PACKS, sectorPackFor, WIZARD_DEPTHS, wizardDepthPlan, hijriSeasonality, hijriMonthOf, makeVsBuy, encryptBackup, decryptBackup, BACKUP_FORMAT, parseDelimited, mapImportColumns, importFields, importTable, detectImportKind, dedupeImportRecords, parseInvoiceText, invoiceDateDisplay, parseInvoiceDateInput, recurringExpenseFrom, toCsv, productsCsvRows, weeklyCsvRows, reportCsvRows, tasksFromDecisions, taskAlerts, chartLineSvg, chartBarsSvg, trialSteps, trialExample, frictionSummary, feedbackText, normalizeSearchText, searchPlatform, keyboardShortcuts, cleanChannel, smartTaskAlerts, decisionCardData, dashboardSummary, compareScenarios, breakEvenAlert, SEARCH_DESTINATIONS, REPORT_SEARCH_SECTIONS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PlatformCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
