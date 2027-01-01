// v28: حارس جودة المدخلات — تناقضات قبل المحاكاة، درجة تماسك، ربط الواجهة والمذكرة
const assert = require('assert');
const fs = require('fs');
const I = require('../public/intelligence.js');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log(name + ': ناجح'); }

const sane = { sellPrice: 500, productCost: 200, packaging: 20, shipping: 40, feeFixed: 5, adPerSale: 30,
  feePercent: 3, returnRatePercent: 5, monthlyDemand: 300, capacity: 500, marketingBudget: 15000,
  fixedMonthly: 8000, capital: 200000, currentStock: 200, leadTimeDays: 14, elasticity: -1.2 };

check('مدخلات متماسكة = 100 بلا مشاكل', () => {
  const g = I.inputGuard(sane);
  assert.strictEqual(g.score, 100); assert.strictEqual(g.issues.length, 0); assert.strictEqual(g.blockers, 0);
});
check('بيعة خاسرة = مانع unit-loss', () => {
  const g = I.inputGuard({ ...sane, sellPrice: 250 });
  assert.ok(g.issues.some(i => i.id === 'unit-loss' && i.level === 'مانع')); assert.ok(g.score <= 65);
});
check('رسوم+مرتجعات ≥100 = مانع keep-negative', () => {
  const g = I.inputGuard({ ...sane, feePercent: 60, returnRatePercent: 45 });
  assert.ok(g.issues.some(i => i.id === 'keep-negative'));
});
check('تسويق فوق الإيراد = مانع، وفوق 35% = تحذير', () => {
  assert.ok(I.inputGuard({ ...sane, marketingBudget: 200000 }).issues.some(i => i.id === 'marketing-over-revenue'));
  const w = I.inputGuard({ ...sane, marketingBudget: 60000 });
  assert.ok(w.issues.some(i => i.id === 'marketing-heavy' && i.level === 'تحذير'));
});
check('طلب فوق طاقة + ثابت فوق هامش + مخزون فوق رأس مال', () => {
  const g = I.inputGuard({ ...sane, monthlyDemand: 900, fixedMonthly: 999999, currentStock: 5000 });
  for (const id of ['demand-over-capacity', 'fixed-over-gross', 'stock-over-capital'])
    assert.ok(g.issues.some(i => i.id === id), id);
});
check('مرونة موجبة ومهلة طويلة ومرتجعات عالية تُرصد', () => {
  const g = I.inputGuard({ ...sane, elasticity: 1.5, leadTimeDays: 120, returnRatePercent: 45 });
  for (const id of ['elasticity-sign', 'lead-long', 'high-returns'])
    assert.ok(g.issues.some(i => i.id === id), id);
});
check('كل مشكلة لها إصلاح مقترح ودرجة ضمن 0..100', () => {
  const g = I.inputGuard({ sellPrice: 10, productCost: 100, feePercent: 90, returnRatePercent: 90, marketingBudget: 99999, monthlyDemand: 1 });
  assert.ok(g.issues.length >= 3 && g.issues.every(i => i.fix && i.detail));
  assert.ok(g.score >= 0 && g.score <= 100);
});
check('بلا نموذج لا انهيار ورسالة واضحة', () => {
  const g = I.inputGuard({});
  assert.ok(g.verdict.includes('لا نموذج')); assert.strictEqual(g.blockers, 0);
});
check('الواجهة والمذكرة والختم v28', () => {
  const html = fs.readFileSync('public/index.html', 'utf8');
  const js = fs.readFileSync('public/intelligence.js', 'utf8');
  const sw = fs.readFileSync('public/sw.js', 'utf8');
  assert.ok(html.includes('id="intelGuard"') && html.includes('حارس جودة المدخلات') && html.includes('>v59<'));
  assert.ok(js.includes('renderGuard()') && js.includes('guard: inputGuard(p)'));
  assert.ok(sw.includes('qarari-shell-v59') && !html.includes('<script defer src="intelligence.js'));
  const memo = I.decisionMemo({ business: 'اختبار', guard: I.inputGuard({ ...sane, sellPrice: 100 }) });
  assert.ok(memo.includes('حارس جودة المدخلات') && memo.includes('كل بيعة تخسر'));
});
console.log('input-guard v28: ' + passed + '/' + passed + ' ناجح');
