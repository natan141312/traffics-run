// Addresses, shops and points of interest, from Photon (OpenStreetMap data, free, no key).
// Asked from here so the visitor's address never reaches it; only the typed text does.
const ISRAEL = "34.2,29.4,35.9,33.4";
// Stops and stations already come from the schedules.
const TRANSIT = new Set(["bus_stop", "platform", "tram_stop", "station", "halt", "stop_position", "bus_station", "subway_entrance"]);
const cache = new Map();

export function toPlaces(features = [], limit = 6) {
  const out = [], seen = new Set();
  for (const { properties: p = {}, geometry } of features) {
    const [lon, lat] = geometry?.coordinates ?? [];
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || (p.countrycode && p.countrycode !== "IL") || TRANSIT.has(p.osm_value)) continue;
    const address = [p.street, p.housenumber].filter(Boolean).join(" ");
    const name = p.name || address;
    if (!name) continue;
    const city = p.city || p.district || "";
    const detail = [p.name ? address : "", city].filter(Boolean).join(", ");
    const key = `${name}|${detail}`.replace(/[–-]/g, " ");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name, detail, lat, lon });
    if (out.length === limit) break;
  }
  return out;
}

export async function geocode(q, fetcher = fetch) {
  if (cache.has(q)) return cache.get(q);
  const res = await fetcher(`https://photon.komoot.io/api/?limit=12&bbox=${ISRAEL}&q=${encodeURIComponent(q)}`, {
    headers: { "User-Agent": "traffic-run-geocode/1.0" }, signal: AbortSignal.timeout(3000),
  });
  if (!res.ok) throw new Error(`geocoder ${res.status}`);
  const places = toPlaces((await res.json()).features);
  if (cache.size >= 500) cache.delete(cache.keys().next().value);
  cache.set(q, places);
  return places;
}
