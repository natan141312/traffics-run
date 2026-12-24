// Live arrivals at a stop from the Ministry of Transport's SIRI Stop Monitoring service.
// It needs a key and a source address that the Ministry approves, so it stays off until
// MOT_SIRI_KEY is set in Vercel. Without it every answer says "not live" and the app keeps the timetable.
const DEFAULT_URL = "http://moran.mot.gov.il:110/Channels/HTTPChannel/SmQuery/2.8/json";
const FRESH_MS = 20000;
const cache = new Map();

const list = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);
const time = (s) => { const t = Date.parse(s ?? ""); return Number.isFinite(t) ? t : null; };

// One row per vehicle on its way to the stop.
export function parseSiri(json) {
  const delivery = json?.Siri?.ServiceDelivery ?? json?.ServiceDelivery;
  const out = [];
  for (const d of list(delivery?.StopMonitoringDelivery)) {
    for (const v of list(d?.MonitoredStopVisit)) {
      const j = v?.MonitoredVehicleJourney ?? {};
      const call = j.MonitoredCall ?? {};
      const expected = time(call.ExpectedArrivalTime) ?? time(call.ExpectedDepartureTime);
      if (expected === null) continue;
      out.push({
        line: String(j.PublishedLineName ?? j.LineRef ?? "").trim(),
        operator: String(j.OperatorRef ?? ""),
        expected,
        aimed: time(call.AimedArrivalTime) ?? time(call.AimedDepartureTime),
        seen: time(v.RecordedAtTime),
      });
    }
  }
  return out.sort((a, b) => a.expected - b.expected);
}

export const isStop = (s) => /^\d{1,6}$/.test(String(s ?? ""));

export async function arrivals({ stop, line }, { env = process.env, fetcher = fetch, now = Date.now() } = {}) {
  if (!isStop(stop)) throw new Error("stop");
  if (!env.MOT_SIRI_KEY) return { live: false, reason: "not-connected" };
  const key = String(stop);
  let hit = cache.get(key);
  if (!hit || now - hit.at > FRESH_MS) {
    const url = new URL(env.MOT_SIRI_URL || DEFAULT_URL);
    url.searchParams.set("Key", env.MOT_SIRI_KEY);
    url.searchParams.set("MonitoringRef", key);
    url.searchParams.set("PreviewInterval", "PT60M");
    const res = await fetcher(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) throw new Error(`siri ${res.status}`);
    hit = { at: now, rows: parseSiri(await res.json()) };
    if (cache.size >= 2000) cache.delete(cache.keys().next().value);
    cache.set(key, hit);
  }
  const wanted = line ? String(line).trim() : "";
  const rows = hit.rows.filter((r) => r.expected >= now - 60000 && (!wanted || r.line === wanted)).slice(0, 6);
  return { live: true, at: hit.at, arrivals: rows.map((r) => ({ line: r.line, expected: r.expected, aimed: r.aimed, minutes: Math.max(0, Math.round((r.expected - now) / 60000)) })) };
}
