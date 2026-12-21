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
  const api = { TOOLS, buildPrompt, templateResult, pricingMath, buildOpenRouterRequest, parseOpenRouterResponse, pricingCalc, MESSAGE_TEMPLATES, renderMessage, weeklyPlan, proInterestText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PlatformCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
