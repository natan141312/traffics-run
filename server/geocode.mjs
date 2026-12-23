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

// Photon ignores words it cannot place (a town after a street), so results that carry more of the typed words go first.
const words = (q) => q.replace(/["'׳״]/g, "").split(/[\s,]+/).filter((w) => w && !/^\d+$/.test(w));
export function rank(places, q) {
  const wanted = words(q);
  const score = (p) => wanted.filter((w) => `${p.name} ${p.detail}`.replace(/["'׳״]/g, "").includes(w)).length;
  return places.map((p) => [p, score(p)]).sort((a, b) => b[1] - a[1]).map(([p, n]) => ({ p, all: n === wanted.length }));
}

async function ask(q, fetcher) {
  const url = `https://photon.komoot.io/api/?limit=15&bbox=${ISRAEL}&q=${encodeURIComponent(q)}`;
  const options = () => ({ headers: { "User-Agent": "traffic-run-geocode/1.0" }, signal: AbortSignal.timeout(3000) });
  let res = await fetcher(url, options());
  // The free service answers 503 when asked too quickly: one more try shortly after.
  if (res.status === 503 || res.status === 429) {
    await new Promise((done) => setTimeout(done, 700));
    res = await fetcher(url, options());
  }
  if (!res.ok) throw new Error(`geocoder ${res.status}`);
  return toPlaces((await res.json()).features, 15);
}

export async function geocode(q, fetcher = fetch) {
  if (cache.has(q)) return cache.get(q);
  let found = rank(await ask(q, fetcher), q);
  // A house number the map does not have hides the street: look again without it.
  if (/\d/.test(q) && !found.some((r) => r.all)) {
    const extra = await ask(words(q).join(" "), fetcher).catch(() => []);
    found = [...rank(extra, q).filter((r) => r.all), ...found];
  }
  const places = found.map((r) => r.p).slice(0, 6);
  if (cache.size >= 500) cache.delete(cache.keys().next().value);
  cache.set(q, places);
  return places;
}
