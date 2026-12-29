type Visit = {id: string; startedAt: number; durationMs: number; savedAt: number};

const storageKey = 'aptlak-visit';
const checkpointMs = 30_000;
const inactivityMs = 30 * 60_000;
const maxVisitMs = 24 * 60 * 60_000;
let visit: Visit | undefined;
let visibleSince: number | undefined;
let timer: number | undefined;

function previousVisit(): Visit | undefined {
  try {
    return JSON.parse(sessionStorage.getItem(storageKey) ?? 'null') ?? visit;
  } catch {
    return visit;
  }
}

function saveVisit(current: Visit) {
  try { sessionStorage.setItem(storageKey, JSON.stringify(current)); } catch {}
}

function report(current: Visit) {
  saveVisit(current);
  const {id, startedAt, durationMs} = current;
  void fetch('/api/visits', {
    method: 'POST',
    credentials: 'omit',
    keepalive: true,
    referrerPolicy: 'no-referrer',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({id, startedAt, durationMs}),
  }).catch(() => {});
}

function checkpoint() {
  if (visibleSince === undefined || !visit) return;
  const now = performance.now();
  // A suspended device may skip visibility events and several timer callbacks.
  const elapsed = Math.min(now - visibleSince, checkpointMs * 2);
  visibleSince = now;
  visit.durationMs = Math.min(visit.durationMs + Math.round(elapsed), maxVisitMs);
  visit.savedAt = Date.now();
  report(visit);
}

function pause() {
  if (visibleSince === undefined) return;
  checkpoint();
  visibleSince = undefined;
  window.clearInterval(timer);
}

function resume() {
  if (document.visibilityState !== 'visible' || visibleSince !== undefined) return;
  const now = Date.now();
  const saved = previousVisit();
  const continuing = saved && now - saved.savedAt < inactivityMs && now - saved.startedAt < maxVisitMs;
  visit = continuing ? saved : {id: crypto.randomUUID(), startedAt: now, durationMs: 0, savedAt: now};
  visit.savedAt = now;
  visibleSince = performance.now();
  report(visit);
  timer = window.setInterval(() => {
    if (visit && Date.now() - visit.startedAt >= maxVisitMs) {
      pause();
      resume();
    } else {
      checkpoint();
    }
  }, checkpointMs);
}

if (window.top === window) {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') resume();
    else pause();
  });
  window.addEventListener('pagehide', pause);
  window.addEventListener('pageshow', resume);
  resume();
}
