// A walking route by streets, from the free OSRM server of FOSSGIS (OpenStreetMap data, no key, one request a second).
// Asked from here so the visitor's address never reaches it. Nothing is stored beyond a short cache of rounded points.
import { readFileSync } from "node:fs";
import { metres, stopsWithin } from "../engine/net.mjs";

// Where the numbered platforms of a train station lie: OpenStreetMap, made by tools/build_platforms.mjs.
const PLATFORMS = JSON.parse(readFileSync(new URL("../data/platforms.json", import.meta.url)));
export const platformsOf = (code) => (PLATFORMS[code] ?? []).map(([ref, lat, lon]) => ({ ref, lat, lon }));

const URL_ = "https://routing.openstreetmap.de/routed-foot/route/v1/foot";
const cache = new Map();
const TURN = { left: "פנו שמאלה", right: "פנו ימינה", "slight left": "היצמדו לשמאל", "slight right": "היצמדו לימין", "sharp left": "פנו חדה שמאלה", "sharp right": "פנו חדה ימינה", uturn: "הסתובבו לאחור", straight: "המשיכו ישר" };

export function toRoute(json) {
  const route = json?.routes?.[0];
  if (json?.code !== "Ok" || !route) throw new Error("walk route");
  let at = 0;
  const steps = route.legs.flatMap((l) => l.steps).map((s) => {
    const from = at;
    at += s.distance;
    const on = s.name ? ` ל${s.name}` : "", { type, modifier} = s.maneuver;
    const text = type === "arrive" ? "הגעתם לתחנה" : type === "depart" ? `התחילו ללכת${s.name ? ` ב${s.name}` : ""}` : `${TURN[modifier] ?? "המשיכו"}${on}`;
    return { text, type, at: Math.round(from) };
  });
  return { points: route.geometry.coordinates.map(([lon, lat]) => [lat, lon]), metres: Math.round(route.distance), seconds: Math.round(route.duration), steps };
}

let free = 0;
export async function walkRoute(from, to, { fetcher = fetch, now = Date.now() } = {}) {
  const spot = (p) => `${p.lon.toFixed(4)},${p.lat.toFixed(4)}`; // about 10 metres
  const key = `${spot(from)};${to.lon.toFixed(5)},${to.lat.toFixed(5)}`;
  if (cache.has(key)) return cache.get(key);
  const wait = Math.max(0, free - now);
  if (wait > 4000) throw new Error("walk busy");
  free = now + wait + 1000;
  if (wait) await new Promise((done) => setTimeout(done, wait));
  const res = await fetcher(`${URL_}/${key}?overview=full&geometries=geojson&steps=true`, { headers: { "User-Agent": "traffic-run-walk/1.0" }, signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`walk ${res.status}`);
  const route = toRoute(await res.json());
  if (cache.size >= 500) cache.delete(cache.keys().next().value);
  cache.set(key, route);
  return route;
}

// The numbered stops around the right one, so the app can tell when someone stands at another.
export function stopsAround(net, code, to) {
  return stopsWithin(net, to.lat, to.lon, 200).map(([s]) => ({ code: net.stops[s][3], name: net.stops[s][0], lat: +net.lat[s].toFixed(5), lon: +net.lon[s].toFixed(5) }))
    .filter((s) => s.code && s.code !== code && metres(s.lat, s.lon, to.lat, to.lon) > 12).slice(0, 12);
}
