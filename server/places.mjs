// Address and business search: our own places database first, the outside service only for what it lacks.
import { join } from "node:path";
import { geocode, houseNumber, tidy } from "./geocode.mjs";
import { openPlaces } from "./places-db.mjs";

const LIMIT = 6, GUESS = "מיקום משוער לפי הרחוב";
let db;
const own = (q) => (db ??= openPlaces(join(process.cwd(), "data", "places.sqlite"))).search(q, { limit: LIMIT });

const view = (p) => ({ name: p.name, detail: [p.detail, p.exact ? "" : GUESS].filter(Boolean).join(" · "), lat: p.lat, lon: p.lon });
const guessed = (p) => p.detail.includes("מיקום משוער");
const unique = (list) => {
  const seen = new Set();
  return list.filter((p) => { const key = `${p.name}|${p.detail}`; return !seen.has(key) && seen.add(key); }).slice(0, LIMIT);
};

export async function findPlaces(query, fetcher = fetch, { streets, search = own } = {}) {
  const q = tidy(query);
  let found = [];
  try { found = search(q); } catch (error) { console.error("places db:", error.message); }
  const local = found.map(view);
  const whole = found.length > 0 && !found[0].partial;
  if (whole && found[0].exact) return unique(local);
  // Not in the database, or its street is there without this house number.
  let outside;
  try { outside = await geocode(query, fetcher, { streets }); } catch (error) {
    if (!local.length) throw error;
    return unique(local);
  }
  if (!whole) return unique([...outside, ...local]);
  const number = houseNumber(q);
  const house = outside.filter((p) => !guessed(p) && number && `${p.name} ${p.detail}`.split(/[\s,]+/).includes(number));
  return unique([...house, ...local]);
}
