// When the next ride really reaches a stop. Two sources, in order of preference:
// 1. The Ministry of Transport's SIRI arrivals, once MOT_SIRI_KEY is set in Vercel (it also approves the caller's address).
// 2. Open Bus Stride by Hasadna (free, no key): where each bus was a couple of minutes ago. The delay there, added to
//    the timetable, gives the arrival. LIVE_STRIDE=off turns it off. How far behind it runs changes from day to day,
//    so every position is judged by its own time.
// Anything seen more than 6 minutes ago is not used: then the timetable stands.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { delayAt, findRides, midnight } from "./ride.mjs";

const SIRI_URL = "http://moran.mot.gov.il:110/Channels/HTTPChannel/SmQuery/2.8/json";
const STRIDE_URL = "https://open-bus-stride-api.hasadna.org.il";
const KEEP_MS = 30000;
const FRESH_MS = 360000;
const cache = new Map();

const list = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);
// Only times that carry their offset: the server's clock is UTC, so a bare time would be read wrong.
const time = (s) => {
  const text = String(s ?? "").trim();
  const t = /(Z|[+-]\d\d:?\d\d)$/.test(text) ? Date.parse(text) : NaN;
  return Number.isFinite(t) ? t : null;
};

// line, expected arrival, start = when the ride left its first stop, seen = when the prediction was made.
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
        expected,
        start: time(j.OriginAimedDepartureTime),
        seen: time(v.RecordedAtTime),
        vehicle: Boolean(j.VehicleRef || j.VehicleLocation),
      });
    }
  }
  return out.sort((a, b) => a.expected - b.expected);
}

export const isStop = (s) => /^\d{1,6}$/.test(String(s ?? ""));

// Keeps an answer, or the promise of one, so people waiting for one bus share a single question.
function kept(key, ms, now, make) {
  const hit = cache.get(key);
  if (hit && now - hit.at < ms) return hit.value;
  const value = make();
  if (cache.size >= 3000) cache.delete(cache.keys().next().value);
  cache.set(key, { at: now, value });
  return value;
}

async function get(url, fetcher, name) {
  const res = await fetcher(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`${name} ${res.status}`);
  return res.json();
}

async function fromMinistry({ stop, line }, { env, fetcher, now }) {
  const rows = await kept(`mot|${stop}`, KEEP_MS, now, async () => {
    const url = new URL(env.MOT_SIRI_URL || SIRI_URL);
    url.searchParams.set("Key", env.MOT_SIRI_KEY);
    url.searchParams.set("MonitoringRef", stop);
    url.searchParams.set("PreviewInterval", "PT60M");
    return parseSiri(await get(url, fetcher, "mot"));
  });
  return rows.filter((r) => r.vehicle && r.seen !== null && now - r.seen <= FRESH_MS && r.seen <= now + 60000 && r.expected >= now - 60000 && r.line === line)
    .slice(0, 6).map(({ expected, start, seen }) => ({ expected, start, seen }));
}

const ask = (path, query, fetcher) => get(new URL(`${path}?${new URLSearchParams(query)}`, STRIDE_URL), fetcher, "stride");
// Built by tools/build_refs.mjs.
let refs;
const lineRefs = (key) => (refs ??= JSON.parse(readFileSync(join(process.cwd(), "data", "refs.json"))))[key] ?? [];

async function fromPositions(trip, { fetcher, now, net }) {
  const start = midnight(trip.date) + trip.start * 1000, iso = (ms) => new Date(ms).toISOString();
  let found = null;
  for (const ride of findRides(net(), trip)) {
    for (const ref of lineRefs(ride.key)) {
      const [last] = await kept(`bus|${ref}|${start}`, KEEP_MS, now, () => ask("/siri_vehicle_locations/list", {
        siri_routes__line_ref: ref, siri_rides__scheduled_start_time_from: iso(start), siri_rides__scheduled_start_time_to: iso(start),
        recorded_at_time_from: iso(now - FRESH_MS), order_by: "recorded_at_time desc", limit: 1,
      }, fetcher));
      const seen = time(last?.recorded_at_time);
      if (seen === null || now - seen > FRESH_MS || seen > now + 60000) continue;
      const at = delayAt(ride.stops, ride.at, { lat: last.lat, lon: last.lon, at: (seen - midnight(trip.date)) / 1000 });
      if (at && (!found || seen > found.seen)) found = { expected: midnight(trip.date) + (ride.stops[ride.at].time + at.delay) * 1000, start, seen, passed: at.passed };
    }
  }
  return found ? [found] : [];
}

const SOURCES = [
  { name: "mot", on: (env) => Boolean(env.MOT_SIRI_KEY), rows: fromMinistry },
  { name: "position", on: (env) => env.LIVE_STRIDE !== "off", rows: fromPositions },
];

// trip: { stop, line, operator, start, date }, start being when the ride leaves its first stop, in seconds of that day.
export async function arrivals(trip, { env = process.env, fetcher = fetch, now = Date.now(), net }) {
  let reason = "not-connected";
  for (const source of SOURCES.filter((s) => s.on(env))) {
    try {
      const rows = await source.rows(trip, { env, fetcher, now, net });
      if (rows.length) return { live: true, source: source.name, arrivals: rows };
      reason = "no-report";
    } catch (error) {
      console.error(`live: ${error.name === "Error" ? error.message : error.name}`); // never the address: it may hold the key
      reason = "unavailable";
    }
  }
  return { live: false, reason };
}
export const forget = () => cache.clear();
