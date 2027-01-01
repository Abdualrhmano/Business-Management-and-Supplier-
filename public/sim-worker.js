// عامل محاكاة الخلفية: ملايين الاحتمالات دون تجميد الواجهة، مع تقدم حقيقي وإلغاء ونتائج جزئية
importScripts('platform-core.js?v=v72', 'sim-engine.js?v=v72');
let job = null, kind = null, startedAt = 0, cancelled = false, lastSummaryAt = 0;

function postProgress(extra, forceSummary) {
  const now = Date.now();
  if (kind === 'simulate') {
    // ملخص جزئي مكلف: يُحسب كل ~600ms أو عند الإجبار، والتقدم الرقمي كل دفعة
    const partial = (forceSummary || now - lastSummaryAt >= 600) ? job.summary() : null;
    if (partial) lastSummaryAt = now;
    self.postMessage({ type: 'progress', kind, done: job.done, total: job.total, elapsedMs: now - startedAt, partial, ...extra });
  } else {
    const best = job.bestSoFar();
    self.postMessage({
      type: 'progress', kind, done: job.doneTrials, total: job.totalTrials, phase: job.phase,
      plansTested: job.plansTested, elapsedMs: now - startedAt,
      bestSoFar: best ? { label: best.plan.label, score: best.score, derived: best.derived, netP50: best.summary.netP50 } : null,
      ...extra,
    });
  }
}
function finish(wasCancelled) {
  const result = kind === 'simulate' ? job.summary() : job.result();
  self.postMessage({ type: 'result', kind, result, elapsedMs: Date.now() - startedAt, cancelled: wasCancelled });
  job = null;
}
function runChunks() {
  if (!job) return;
  try {
    if (cancelled) { job.cancel(); finish(true); return; }
    // دفعات زمنية قصيرة حتى تصل رسالة الإلغاء بينها
    const sliceStart = Date.now();
    while (!job.finished && Date.now() - sliceStart < 120) job.step(40000);
    postProgress(null, job.finished);
    if (job.finished) { finish(false); return; }
    setTimeout(runChunks, 0);
  } catch (err) {
    // خطأ أثناء التشغيل يصل للواجهة بدل تعليقها، وتبقى النتيجة الجزئية إن أمكن
    let partial = null;
    try { partial = kind === 'simulate' && job ? job.summary() : null; } catch (_) { partial = null; }
    self.postMessage({ type: 'error', kind, message: String(err && err.message || err), partial, elapsedMs: Date.now() - startedAt });
    job = null;
  }
}
self.onmessage = e => {
  const msg = e.data || {};
  if (msg.type === 'cancel') { cancelled = true; return; }
  if (msg.type !== 'simulate' && msg.type !== 'search') return;
  try {
    kind = msg.type; cancelled = false; startedAt = Date.now(); lastSummaryAt = 0;
    job = kind === 'simulate'
      ? SimEngine.createSimJob(msg.project, msg.plan, msg.opts)
      : SimEngine.createSearchJob(msg.project, msg.opts);
    postProgress(null, true);
    setTimeout(runChunks, 0);
  } catch (err) {
    self.postMessage({ type: 'error', kind: msg.type, message: String(err && err.message || err) });
    job = null;
  }
};
