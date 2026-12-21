// عامل محاكاة الخلفية: ملايين الاحتمالات دون تجميد الواجهة، مع تقدم حقيقي وإلغاء ونتائج جزئية
importScripts('platform-core.js', 'sim-engine.js');
let job = null, kind = null, startedAt = 0, cancelled = false;

function postProgress(extra) {
  const now = Date.now();
  if (kind === 'simulate') {
    self.postMessage({ type: 'progress', kind, done: job.done, total: job.total, elapsedMs: now - startedAt, partial: job.summary(), ...extra });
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
function runChunks() {
  if (!job) return;
  if (cancelled) {
    job.cancel();
    const result = kind === 'simulate' ? job.summary() : job.result();
    self.postMessage({ type: 'result', kind, result, elapsedMs: Date.now() - startedAt, cancelled: true });
    job = null; return;
  }
  // دفعات زمنية قصيرة حتى تصل رسالة الإلغاء بينها
  const sliceStart = Date.now();
  while (!job.finished && Date.now() - sliceStart < 120) job.step(40000);
  postProgress();
  if (job.finished) {
    const result = kind === 'simulate' ? job.summary() : job.result();
    self.postMessage({ type: 'result', kind, result, elapsedMs: Date.now() - startedAt, cancelled: false });
    job = null; return;
  }
  setTimeout(runChunks, 0);
}
self.onmessage = e => {
  const msg = e.data || {};
  if (msg.type === 'cancel') { cancelled = true; return; }
  if (msg.type !== 'simulate' && msg.type !== 'search') return;
  try {
    kind = msg.type; cancelled = false; startedAt = Date.now();
    job = kind === 'simulate'
      ? SimEngine.createSimJob(msg.project, msg.plan, msg.opts)
      : SimEngine.createSearchJob(msg.project, msg.opts);
    postProgress();
    setTimeout(runChunks, 0);
  } catch (err) {
    self.postMessage({ type: 'error', kind: msg.type, message: String(err && err.message || err) });
    job = null;
  }
};
