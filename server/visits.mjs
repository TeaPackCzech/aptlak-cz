const dayMs = 86_400_000;
const shardCount = 4;
const pageSize = 50;
const pragueDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Prague', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function createVisitStore(open) {
  const shard = (date, index) => open(`visits/v1/${date}/${index}.json`, () => ({}));
  return {
    async record({id, startedAt, durationMs}) {
      const store = shard(pragueDate.format(startedAt), parseInt(id[0], 16) % shardCount);
      await store.mutate(visits => {
        const recorded = visits[id];
        if (recorded?.durationMs >= durationMs) return false;
        visits[id] = {startedAt: recorded?.startedAt ?? startedAt, durationMs};
      });
    },
    async report(date, requestedPage) {
      const days = await Promise.all(Array.from({length: shardCount}, (_, index) => shard(date, index).read()));
      const visits = days.flatMap(Object.values).sort((a, b) => b.startedAt - a.startedAt);
      const count = visits.length;
      const page = Math.min(requestedPage, Math.max(1, Math.ceil(count / pageSize)));
      const averageMs = count ? Math.round(visits.reduce((sum, visit) => sum + visit.durationMs, 0) / count) : 0;
      return {count, averageMs, page, pageSize, visits: visits.slice((page - 1) * pageSize, page * pageSize)};
    },
  };
}

export function getVisitQuery(params) {
  const date = params.get('date') ?? pragueDate.format(Date.now());
  const page = Number(params.get('page') ?? 1);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isSafeInteger(page) || page < 1) return null;
  const parsed = new Date(date);
  if (!Number.isFinite(+parsed) || parsed.toISOString().slice(0, 10) !== date) return null;
  return {date, page};
}

function empty(status, headers = {}) {
  return new Response(null, {status, headers: {'Cache-Control': 'no-store', ...headers}});
}

export async function handleVisit(request, store) {
  if (request.method !== 'POST') return empty(405, {Allow: 'POST'});
  if (request.headers.get('origin') !== new URL(request.url).origin) return empty(403);
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') ?? '')) return empty(415);

  const text = await request.text();
  if (Buffer.byteLength(text) > 512) return empty(413);
  let data;
  try { data = JSON.parse(text); } catch { return empty(400); }
  const {id, startedAt, durationMs} = data ?? {};
  const now = Date.now();
  const drift = 120_000;
  if (typeof id !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id) ||
      !Number.isSafeInteger(startedAt) || startedAt < now - dayMs - drift || startedAt > now + drift ||
      !Number.isSafeInteger(durationMs) || durationMs < 0 || durationMs > Math.min(dayMs, now - startedAt + drift)) {
    return empty(400);
  }
  try {
    await store.record({id, startedAt, durationMs});
    return empty(204);
  } catch (error) {
    console.error('Visit storage failed:', error.name);
    return empty(503);
  }
}
