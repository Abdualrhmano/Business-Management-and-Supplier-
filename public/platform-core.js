// منصة تطوير الأعمال بالذكاء الاصطناعي — منطق الأدوات (قابل للاختبار دون متصفح)
(function (root) {
  'use strict';
  const TOOLS = [
    { id: 'plan', icon: '🧭', title: 'خطة عمل كاملة', desc: 'استراتيجية وتسويق وخارطة 90 يومًا لنشاطك', cta: 'أنشئ الخطة' },
    { id: 'swot', icon: '⚖️', title: 'تحليل فكرة وSWOT', desc: 'نقاط قوة وضعف وفرص وتهديدات وحكم عملي', cta: 'حلّل الفكرة' },
    { id: 'marketing', icon: '📣', title: 'خطة تسويق ومحتوى', desc: 'قنوات ورسائل وتقويم محتوى 30 يومًا', cta: 'ابنِ خطة التسويق' },
    { id: 'competitors', icon: '🎯', title: 'دراسة منافسين', desc: 'كيف تتميز وتسعّر وتكسب عميل المنافس', cta: 'ادرس المنافسين' },
    { id: 'pricing', icon: '💰', title: 'تسعير وهامش ربح', desc: 'سعر مقترح وسيناريوهات ونقطة تعادل', cta: 'احسب التسعير' },
    { id: 'messages', icon: '✉️', title: 'رسائل عملاء وموردين', desc: 'رسائل جاهزة للإرسال بلهجة مهنية', cta: 'اكتب الرسائل' },
    { id: 'ask', icon: '💬', title: 'مساعد أسئلة الأعمال', desc: 'اسأل أي سؤال عن تطوير شغلك', cta: 'اسأل المساعد' },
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
  function weeklyPlan(profile, focus) {
    const p = profile || {};
    const biz = s(p.business, 'نشاطي'), product = s(p.product, 'منتجك'), city = s(p.city, 'مدينتك'), channel = s(p.channel, 'واتساب');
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
    return `أهلًا، أنا ${s(p.business, 'صاحب نشاط صغير')} (${s(p.product, 'منتجات')}${p.city ? ' — ' + s(p.city) : ''}) وبستخدم «طوّر شغلك». مهتم بنسخة Pro التجريبية بسعر اختباري 99 ج.م/شهر لو فيها منتجات غير محدودة وبطاقات بهويتي وخطة أسبوعية. ابعتولي التفاصيل.`;
  }
  // ===== تقرير المشروع الكامل — محرك قرارات حتمي بالكود (روح مكوك مصغرة) =====
  // كل رقم هنا محسوب بقاعدة معلنة من مدخلات المستخدم، لا بتخمين نموذج لغوي.
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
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
    return { project: p, pricing, margin, profitUnit, dailyDemand: r2(dailyDemand), stockDays, safetyStock, reorderPoint, eoq, capacityUse, budgetPerUnit, readiness, readinessParts: parts, readinessLabel: readiness >= 75 ? 'جاهز للنمو بحذر' : readiness >= 50 ? 'جاهز للتنفيذ مع إصلاحات' : readiness >= 30 ? 'يحتاج تأسيسًا قبل التوسع' : 'غير جاهز — عالج الأساسيات أولًا', scenarios, channels, suppliers, decisions };
  }
  function searchLinks(input) {
    const p = normalizeProject(input);
    const q = encodeURIComponent;
    const g = query => 'https://www.google.com/search?q=' + q(query);
    const maps = query => 'https://www.google.com/maps/search/?api=1&query=' + q(query);
    const li = query => 'https://www.linkedin.com/search/results/all/?keywords=' + q(query);
    const base = `${p.product} ${p.industry}`;
    return [
      { type: 'موردون', links: [
        { label: 'بحث جوجل: موردون بالجملة', url: g(`مورد ${base} بالجملة ${p.city} ${p.country}`) },
        { label: 'خرائط: أسواق ومخازن جملة قريبة', url: maps(`سوق جملة ${p.industry} ${p.city}`) },
        { label: 'منصات B2B عالمية', url: g(`site:alibaba.com OR site:made-in-china.com ${p.product} supplier`) },
        { label: 'LinkedIn: مسؤولي مشتريات وموردين', url: li(`${p.industry} supplier ${p.country}`) },
      ]},
      { type: 'موزعون', links: [
        { label: 'بحث جوجل: موزعون معتمدون', url: g(`موزع ${base} ${p.country}`) },
        { label: 'خرائط: شركات توزيع', url: maps(`شركة توزيع ${p.industry} ${p.city}`) },
        { label: 'LinkedIn: مديرو توزيع ومبيعات', url: li(`distribution manager ${p.industry} ${p.country}`) },
      ]},
      { type: 'وكلاء', links: [
        { label: 'بحث جوجل: وكلاء تجاريون', url: g(`وكيل تجاري ${base} ${p.country}`) },
        { label: 'غرف تجارية ومعارض', url: g(`معرض ${p.industry} ${p.country} غرفة تجارية`) },
        { label: 'LinkedIn: وكلاء وممثلون تجاريون', url: li(`commercial agent ${p.industry} ${p.country}`) },
      ]},
      { type: 'عملاء', links: [
        { label: 'بحث جوجل: أين يبحث عميلك', url: g(`${p.audience} ${p.product} ${p.city}`) },
        { label: 'خرائط: أماكن تجمع جمهورك', url: maps(`${p.industry} ${p.city}`) },
        { label: 'LinkedIn: عملاء شركات محتملون', url: li(`${p.audience} ${p.country}`) },
      ]},
    ];
  }
  function buildProjectReport(input) {
    const d = decisionEngine(input), p = d.project, cur = p.currency;
    const money = n => n == null ? 'غير محسوب (بيانات ناقصة)' : `${Number(n).toLocaleString('ar-EG')} ${cur}`;
    const links = searchLinks(p);
    const weeks = [
      'تثبيت العرض والسعر فوق خط التعادل وكتابة وعد قيمة واحد', 'بناء قائمة 30 عميلًا محتملًا والتواصل الشخصي معهم',
      'محتوى قصير يومي: مشكلة/حل/دليل وسعر واضح', 'طلب عينات من 3 موردين ومقارنة موزونة',
      'عرض افتتاحي محدود وقياس تحويل الاستفسار لبيع', 'شراكتان مكملتان وتبادل ترشيحات',
      'مراجعة أرقام: هامش ومرتجعات وتكلفة عميل وتعديل قناة ضعيفة', 'تواصل مع 5 موزعين/وكلاء مرشحين بنموذج التواصل',
      'حملة إعادة استهداف لزوار/سائلين لم يشتروا', 'تحسين صفحة/كتالوج واتساب وسرعة الرد',
      'عرض للعملاء الحاليين وطلب ترشيحات وشهادات', 'تفاوض مورد على أجل دفع أو سعر كمية',
      'مراجعة 90 يومًا: ما نجح يضاعف، ما فشل يوقف، وتحديث التقرير',
    ];
    const L = [];
    L.push(`# تقرير مشروع كامل — ${p.business}`);
    L.push(`> تقرير قرارات حتمي من بياناتك أنت: كل رقم محسوب بالكود بقاعدة معلنة، والافتراضات موسومة. لا أسماء شركات أو أرقام سوق مختلقة؛ أماكن البحث روابط ومنهجية تتحقق منها بنفسك. ليست نصيحة قانونية أو ضريبية أو استثمارية.`);
    L.push(`\n## 1) ملخص تنفيذي`);
    L.push(`- النشاط: ${p.business} — ${p.industry}، المنتج: ${p.product}، المكان: ${p.city}، ${p.country}، المرحلة: ${p.stage}، الفريق: ${p.team}.`);
    L.push(`- **درجة الجاهزية: ${d.readiness}/100 — ${d.readinessLabel}.**`);
    L.push(`- هدف 90 يومًا كما كتبته: ${p.goal90}.`);
    if (d.pricing) L.push(`- سعر البيع ${money(p.sellPrice)}، خط التعادل ${money(d.pricing.breakEven)}، ربح البيعة ${money(d.profitUnit)}، الهامش ${d.margin}%.`);
    else L.push(`- التسعير غير محسوب: أدخل سعر بيع وتكلفة منتج أكبر من صفر ونسب رسوم/مرتجعات أقل من 100% مجتمعة.`);
    L.push(`- ميزانية التسويق الشهرية: ${money(p.marketingBudget)}${d.budgetPerUnit != null ? ` (حوالي ${money(d.budgetPerUnit)} لكل وحدة متوقعة)` : ''}. رأس المال المعلن: ${money(p.capital)}.`);
    L.push(`\n### أهم القرارات الآن`);
    d.decisions.forEach((x, i) => L.push(`${i + 1}. **${x.title}** — ${x.why}\n   - ترابط: ${x.linked}`));
    L.push(`\n## 2) تشخيص الجاهزية`);
    L.push(`| المكون | الدرجة | الحد |`); L.push(`|---|---:|---:|`);
    d.readinessParts.forEach(x => L.push(`| ${x.name} | ${x.score} | ${x.max} |`));
    L.push(`\n## 3) العميل المثالي: من هو وأين يوجد وكيف تصل إليه`);
    L.push(`- عميلك كما وصفته: **${p.audience}**. صِغه في جملة: شخص/جهة لديها مشكلة محددة، تدفع مقابل نتيجة، ويمكن الوصول إليها في مكان معروف.`);
    L.push(`- أين يوجد غالبًا (افتراض تتحقق منه): مجتمعات واتساب/فيسبوك المتخصصة، بحث جوجل وخرائط عند نية الشراء، أنشطة مكملة ترشحك، ومعارض/لقاءات القطاع إن كان عميلك شركة.`);
    L.push(`- كيف تصل: عرض بداية صغير منخفض المخاطرة، دليل نتيجة (قبل/بعد أو شهادة بإذن)، سعر واضح، رد خلال ساعة عمل، ومتابعة بعد 24 ساعة ثم 3 أيام دون إلحاح.`);
    L.push(`- قنواتك الحالية: ${p.channels || 'غير مذكورة — ابدأ بقناة واحدة تتقنها قبل التشتت.'}`);
    links.filter(x => x.type === 'عملاء').forEach(x => x.links.forEach(l => L.push(`- رابط بحث عميل: [${l.label}](${l.url})`)));
    L.push(`\n## 4) عرض القيمة والتميز`);
    L.push(`- وعد واحد: «${p.product} لـ${p.audience} بنتيجة واضحة وسعر معلن ومتابعة شخصية». لا تنافس بالسعر وحده؛ نافس بالسرعة أو الوضوح أو التخصص أو الضمان.`);
    L.push(`- منافسون كما ذكرتهم: ${p.competitors || 'غير مذكورين — ادرس 3 منافسين حقيقيين: سعرهم وسرعتهم ونقطة ضعفهم قبل أي ادعاء.'}`);
    L.push(`\n## 5) التسعير والهامش`);
    if (d.pricing) {
      L.push(`| السيناريو | السعر | ربح البيعة | الهامش |`); L.push(`|---|---:|---:|---:|`);
      ['سعر التعادل', 'سعرك الحالي', 'سعرك +15%'].forEach((n, i) => { const sc = d.pricing.scenarios[i]; L.push(`| ${n} | ${money(sc.price)} | ${money(sc.profit)} | ${sc.marginPercent}% |`); });
      L.push(`- قاعدة خصم: لا خصم ينزل بالسعر تحت ${money(d.pricing.breakEven)}، واربط الخصم بكمية أو دفع مقدم أو مدة.`);
    } else L.push(`- أكمل بيانات السعر والتكلفة والرسوم والمرتجعات لحساب خط التعادل.`);
    L.push(`\n## 6) خطة تسويق 90 يومًا والميزانية`);
    if (d.channels.length && p.marketingBudget > 0) {
      L.push(`| القناة | المبلغ شهريًا | النسبة | لماذا |`); L.push(`|---|---:|---:|---|`);
      d.channels.forEach(c => L.push(`| ${c.name} | ${money(c.amount)} | ${c.percent}% | ${c.why} |`));
      L.push(`> توزيع تقريبي بقيود حد أدنى/أقصى لكل قناة، يراجع كل أسبوعين حسب تكلفة العميل الفعلية.`);
    } else L.push(`- لا ميزانية تسويق معلنة: اعتمد على المحتوى والواتساب والشراكات حتى أول مبيعات، ثم خصص نسبة من الربح لا من رأس المال.`);
    L.push(`\n### أسبوعًا بأسبوع`);
    weeks.forEach((w, i) => L.push(`- **أسبوع ${i + 1}:** ${w}.`));
    L.push(`\n### محتوى يبيع لا يزحم`);
    L.push(`- 3 أعمدة محتوى: مشكلة العميل، إثبات نتيجة، خلف الكواليس/جودة. كل منشور ينتهي بدعوة واحدة: اطلب، اسأل، أو احجز.`);
    L.push(`\n## 7) المبيعات والمتابعة`);
    L.push(`- مسار بسيط: استفسار ← تأهيل بسؤالين ← عرض بسعر واضح ← متابعة 24 ساعة ← إغلاق أو موعد تذكير. سجّل كل استفسار ومصدره ونتيجته؛ بلا تسجيل لا تعرف قناتك الرابحة.`);
    L.push(`- مؤشرات أسبوعية: استفسارات، نسبة تحويل، متوسط طلب، مرتجعات، زمن الرد.`);
    L.push(`\n## 8) الموردون والموزعون والوكلاء: أين تبحث وكيف تختار`);
    L.push(`- موردون حاليون كما ذكرتهم: ${p.suppliers || 'غير مذكورين — لا تعتمد على مورد واحد؛ ابنِ قائمة 5 وقارن.'}`);
    L.push(`- أين تبحث (منهجية لا أسماء مختلقة): أسواق الجملة والمناطق الصناعية في ${p.city} والمدن الكبرى، معارض ${p.industry}، منصات B2B العالمية، الغرف التجارية، خرائط جوجل، وLinkedIn لمسؤولي المشتريات والتوزيع.`);
    links.filter(x => x.type !== 'عملاء').forEach(x => { L.push(`\n### روابط بحث ${x.type} جاهزة`); x.links.forEach(l => L.push(`- [${l.label}](${l.url})`)); });
    L.push(`\n### معايير اختيار وتقييم موزون`);
    L.push(`سعر 30%، جودة 25%، موثوقية 20%، مهلة توريد 15%، شروط دفع 10%. قيّم كل مرشح 1–5 بعد عينة، ولا طلب كبير قبل طلب صغير ناجح.`);
    if (d.suppliers.length) {
      L.push(`| المرشح | الدرجة/100 | الحكم |`); L.push(`|---|---:|---|`);
      d.suppliers.forEach(x => L.push(`| ${x.name} | ${x.score} | ${x.verdict} |`));
    }
    L.push(`\n### أسئلة تفاوض وعلامات خطر`);
    L.push(`- اسأل: سعر الكميات، حد أدنى للطلب، مهلة التسليم، سياسة عيوب/استرجاع، أجل دفع، ثبات السعر ومدته، ومراجع عملاء.`);
    L.push(`- علامات خطر: دفع كامل مقدمًا لجهة مجهولة، لا فاتورة/عقد، سعر أقل بكثير من السوق بلا تفسير، رفض عينة، ضغط «ادفع اليوم فقط».`);
    L.push(`\n### نموذج تواصل جاهز`);
    L.push(`> أهلًا، أنا من ${p.business} (${p.industry} — ${p.city}). نبحث عن مورد/موزع/وكيل لـ${p.product}. من فضلك أرسل: الأسعار حسب الكمية، الحد الأدنى، مهلة التسليم، شروط الدفع، وسياسة العيوب. سنبدأ بعينة/طلب صغير ونقارن بشفافية. شكرًا.`);
    L.push(`\n## 9) العمليات والمخزون`);
    if (d.reorderPoint != null) L.push(`- طلب متوقع ${p.monthlyDemand} وحدة/شهر (${d.dailyDemand}/يوم)، مخزون حالي ${p.currentStock} يكفي ${d.stockDays} يوم، نقطة إعادة طلب **${d.reorderPoint}** وحدة (مهلة ${p.leadTimeDays} يوم + أمان ${d.safetyStock}).`);
    else L.push(`- أدخل طلبًا شهريًا متوقعًا ومخزونًا حاليًا لحساب نقطة إعادة الطلب.`);
    if (d.eoq) L.push(`- كمية طلب اقتصادية تقريبية **${d.eoq}** وحدة بافتراض تكلفة طلب ${money(p.orderCost)} واحتفاظ ${p.holdingRatePercent}% سنويًا؛ راجعها مع السيولة والمساحة وصلاحية المنتج.`);
    if (d.capacityUse != null) L.push(`- استخدام الطاقة المتوقع ${d.capacityUse}% من ${p.capacity} وحدة/شهر.`);
    L.push(`- قرار مترابط: أي حملة ناجحة ترفع الطلب، فتقدّم موعد الطلب وتراجع السعر قبل نفاد المخزون لا بعده.`);
    L.push(`\n## 10) مالية وسيناريوهات`);
    L.push(`| السيناريو | وحدات/شهر | ربح إجمالي | صافي بعد تسويق وثابت |`); L.push(`|---|---:|---:|---:|`);
    d.scenarios.forEach(x => L.push(`| ${x.name} | ${x.units} | ${money(x.grossProfit)} | ${money(x.netMonthly)} |`));
    L.push(`> افتراضات السيناريوهات: طلب متحفظ 70% وأساسي 100% ومتفائل 140% من توقعك، بنفس ربح الوحدة. مصاريف ثابتة معلنة ${money(p.fixedMonthly)}/شهر.`);
    L.push(`\n## 11) مخاطر وقيود`);
    L.push(`- قيودك كما كتبتها: ${p.constraints || 'غير مذكورة — اكتب قيد السيولة والوقت والتوريد صراحة قبل التوسع.'}`);
    L.push(`- مخاطر عامة: تقلب تكلفة/عملة، اعتماد مورد واحد، مرتجعات أعلى من المتوقع، إعلان قبل هامش موجب، ونمو طلب بلا طاقة. لكل خطر: مؤشر إنذار مبكر وخطة بديلة مكتوبة.`);
    L.push(`\n## 12) خطة تنفيذ 30/60/90`);
    L.push(`- **30 يومًا (تأسيس وإثبات):** سعر فوق التعادل، قائمة عملاء وموردين، محتوى يومي، أول مبيعات موثقة. مسؤول: صاحب المشروع.`);
    L.push(`- **60 يومًا (تثبيت):** قناة رابحة واحدة تضاعف، مورد بديل مجرّب، متابعة مبيعات مسجلة، مراجعة هامش ومرتجعات.`);
    L.push(`- **90 يومًا (نمو محسوب):** موزع/وكيل مرشح أو شراكة، إعادة تسعير ببيانات فعلية، تحديث هذا التقرير وقرار توسع أو تثبيت.`);
    L.push(`\n---\nأُنشئ من بياناتك في «طوّر شغلك». حدّث البيانات كل شهر؛ القرار الجيد يتغير بتغير الأرقام.`);
    return L.join('\n');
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
  function buildProxyRequest({ proxyUrl, body }) {
    const url = proxyEndpoint(proxyUrl);
    if (!url) return null;
    return { url, body: { model: body && body.model, messages: body && body.messages, temperature: body && body.temperature, max_tokens: body && body.max_tokens } };
  }
  function parseProxyResponse(json) {
    const text = json && json.ok && json.text;
    if (!text || !String(text).trim()) throw new Error((json && json.error && json.error.message) || 'رد فارغ من الوسيط');
    return String(text).trim();
  }
  const api = { TOOLS, buildPrompt, templateResult, pricingMath, buildOpenRouterRequest, parseOpenRouterResponse, pricingCalc, MESSAGE_TEMPLATES, renderMessage, weeklyPlan, proInterestText, normalizeProject, allocateBudget, channelPlan, scoreSuppliers, decisionEngine, searchLinks, buildProjectReport, buildReportPolishRequest, proxyEndpoint, buildProxyRequest, parseProxyResponse };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PlatformCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
