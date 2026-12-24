// Addresses, shops and points of interest, from Photon (OpenStreetMap data, free, no key).
// Asked from here so the visitor's address never reaches it; only the typed text does.
const ISRAEL = "34.2,29.4,35.9,33.4";
// Stops and stations already come from the schedules.
const TRANSIT = new Set(["bus_stop", "platform", "tram_stop", "station", "halt", "stop_position", "bus_station", "subway_entrance"]);
const cache = new Map();

// Places keep a few fields for ranking; `geocode` hands out only name, detail, lat and lon.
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
    const kind = p.housenumber ? "house" : p.osm_key === "highway" || p.type === "street" ? "street" : "other";
    out.push({ name, detail, lat, lon, kind, number: p.housenumber ? String(p.housenumber).trim() : "", street: p.street || (kind === "street" ? name : ""), city });
    if (out.length === limit) break;
  }
  return out;
}

const QUOTES = /["'׳״]/g;
// "שד'" is how people shorten שדרות; "רחוב" / "רח'" is not part of street names on the map.
export function tidy(q) {
  return q.replace(/(^|\s)שד['׳]\s*/g, "$1שדרות ").replace(/(^|\s)(?:רחוב|רח['׳])\s*/g, "$1").replace(/\s+/g, " ").trim();
}
// The house number: digits, maybe with a letter (42, 42א), standing on their own.
export function houseNumber(q) {
  return tidy(q).split(/[\s,]+/).find((w) => /^\d{1,4}[א-ת]?$/.test(w)) ?? "";
}
const words = (q) => tidy(q).replace(QUOTES, "").split(/[\s,]+/).filter((w) => w && !/^\d+[א-ת]?$/.test(w));
const sameNumber = (a, b) => a && b && a.replace(/\s/g, "") === b.replace(/\s/g, "");

// Photon ignores words it cannot place (a town after a street), so results that carry more of the typed words go first,
// and an address with the typed house number before anything else.
export function rank(places, q) {
  const wanted = words(q), number = houseNumber(q);
  const score = (p) => wanted.filter((w) => `${p.name} ${p.detail}`.replace(QUOTES, "").includes(w)).length;
  return places
    .map((p) => {
      const n = score(p), house = Boolean(number) && sameNumber(p.number, number);
      return { p, all: n === wanted.length, house, n: n + (house ? wanted.length + 1 : 0) };
    })
    .sort((a, b) => b.n - a.n)
    .map(({ p, all, house }) => ({ p, all, house }));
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

// A neighbourhood or a street that shares the street's words hides the house: when no result carries the typed
// house number, find the street by its words, then ask for that street's house. If the map has no such house,
// offer the street itself with the number kept, marked as approximate. A street the map does not know at all
// can still come from `streets`: the bus stops, which are named after their streets.
const guessOf = (street, number) => ({ p: { name: `${street.name} ${number}`, detail: [street.city, "מיקום משוער לפי הרחוב"].filter(Boolean).join(" · "), lat: street.lat, lon: street.lon }, all: true, house: true });
async function findHouse(q, number, found, fetcher, streetsOf) {
  const wanted = words(q);
  if (!wanted.length) return [];
  const streets = rank(await ask(wanted.join(" "), fetcher).catch(() => []), q).filter((r) => r.all);
  const mapStreet = [...streets, ...found].map((r) => r.p).find((p) => p.kind === "street");
  let local = [];
  try { local = mapStreet ? [] : streetsOf?.(q) ?? []; } catch { local = []; }
  const street = mapStreet ?? local[0];
  if (!street) return streets;
  const houses = rank(await ask(`${street.name} ${number} ${street.city}`.trim(), fetcher).catch(() => []), q)
    .filter((r) => r.house && r.all);
  if (houses.length) return [...houses, ...streets];
  return [guessOf(street, number), ...local.slice(1).map((st) => guessOf(st, number)), ...streets];
}

export async function geocode(query, fetcher = fetch, { streets } = {}) {
  const q = tidy(query);
  if (cache.has(q)) return cache.get(q);
  let found = rank(await ask(q, fetcher), q);
  const number = houseNumber(q);
  if (number && !found.some((r) => r.house)) found = [...(await findHouse(q, number, found, fetcher, streets)), ...found];
  const places = [], seen = new Set();
  for (const { p } of found) {
    const key = `${p.name}|${p.detail}`;
    if (seen.has(key)) continue;
    seen.add(key);
    places.push({ name: p.name, detail: p.detail, lat: p.lat, lon: p.lon });
    if (places.length === 6) break;
  }
  if (cache.size >= 500) cache.delete(cache.keys().next().value);
  cache.set(q, places);
  return places;
}
