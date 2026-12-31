// Loads the compact schedule file and prepares the lookups the planner and stop search need.
import { gunzipSync } from "node:zlib";

const TYPES = { f: Float32Array, B: Uint8Array, I: Uint32Array, H: Uint16Array };
export const WALK_RADIUS = 400;
export const KIND_NAMES = ["bus", "train", "lightrail", "cable", "taxi"];

export function parseNet(gz) {
  const raw = gunzipSync(gz);
  const buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
  const headLen = new DataView(buf).getUint32(0, true);
  const { arrays, ...net } = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, headLen)));
  for (const [name, [type, offset, length]] of Object.entries(arrays)) {
    net[name] = new TYPES[type](buf, 4 + headLen + offset, length);
  }
  return prepare(net);
}

export function metres(aLat, aLon, bLat, bLon) {
  const x = (bLon - aLon) * Math.cos(((aLat + bLat) / 2) * (Math.PI / 180));
  return Math.hypot(x, bLat - aLat) * 111195;
}

// Streets are longer than straight lines: 1.3 detour at 1.25 m/s.
export const walkSeconds = (m) => Math.round((m * 1.3) / 1.25);

const CELL = 0.005;
const cell = (deg) => Math.floor(deg / CELL);
const cellKey = (row, col) => row * 100000 + col;

export function prepare(net) {
  const n = net.stops.length;
  net.grid = new Map();
  for (let s = 0; s < n; s++) {
    const k = cellKey(cell(net.lat[s]), cell(net.lon[s]));
    if (!net.grid.has(k)) net.grid.set(k, []);
    net.grid.get(k).push(s);
  }

  // stop -> [line, position] pairs
  const count = new Uint32Array(n + 1);
  for (const s of net.lineStops) count[s + 1]++;
  for (let i = 0; i < n; i++) count[i + 1] += count[i];
  net.atOff = count.slice();
  net.atLine = new Uint32Array(net.lineStops.length);
  net.atPos = new Uint32Array(net.lineStops.length);
  const fill = count.slice();
  for (let l = 0; l < net.lines.length; l++) {
    for (let p = net.stopOff[l]; p < net.stopOff[l + 1]; p++) {
      const i = fill[net.lineStops[p]]++;
      net.atLine[i] = l;
      net.atPos[i] = p;
    }
  }

  net.places = new Map();
  net.placeOf = new Array(n);
  for (let s = 0; s < n; s++) {
    const [rawName, city] = net.stops[s];
    const name = rawName.startsWith("ת. מרכזית") ? rawName.split("/")[0] : rawName;
    const id = `${name}|${city}`;
    let place = net.places.get(id);
    if (!place) {
      place = { id, name, city, train: false, stops: [], weight: 0, search: ` ${normalize(`${name} ${city}`)}` };
      net.places.set(id, place);
    }
    place.stops.push(s);
    place.train ||= net.stopKind[s] === 1;
    place.weight += net.stopWeight[s];
    net.placeOf[s] = place;
  }
  net.footpaths = new Map();
  return net;
}

export function stopsWithin(net, lat, lon, radius) {
  const found = [];
  const dLat = Math.ceil(radius / 111195 / CELL);
  const dLon = Math.ceil(radius / (111195 * Math.cos((lat * Math.PI) / 180)) / CELL);
  for (let i = -dLat; i <= dLat; i++) {
    for (let j = -dLon; j <= dLon; j++) {
      for (const s of net.grid.get(cellKey(cell(lat) + i, cell(lon) + j)) ?? []) {
        const m = metres(lat, lon, net.lat[s], net.lon[s]);
        if (m <= radius) found.push([s, m]);
      }
    }
  }
  return found.sort((a, b) => a[1] - b[1]);
}

export function footpaths(net, s) {
  let paths = net.footpaths.get(s);
  if (!paths) {
    paths = stopsWithin(net, net.lat[s], net.lon[s], WALK_RADIUS)
      .filter(([t]) => t !== s)
      .map(([t, m]) => [t, walkSeconds(m)]);
    net.footpaths.set(s, paths);
  }
  return paths;
}

const FINALS = { ך: "כ", ם: "מ", ן: "נ", ף: "פ", ץ: "צ" };
export function normalize(text) {
  return text
    .toLowerCase()
    .replace(/["'׳״`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/(^| )(תחנה|תחנת|ת)(?= )/g, "$1ת")
    .replace(/(^| )ת ה?מרכזית/g, "$1ת מרכזית")
    .replace(/[ךםןףץ]/g, (c) => FINALS[c])
    .trim();
}

export function searchPlaces(net, q, { trainOnly = false, limit = 8 } = {}) {
  const words = normalize(q).split(" ").filter(Boolean);
  if (!words.length) return [];
  const hits = [];
  for (const place of net.places.values()) {
    if (trainOnly && !place.train) continue;
    if (!words.every((w) => place.search.includes(` ${w}`))) continue;
    const exact = normalize(place.name) === words.join(" ");
    const hub = place.name.startsWith("ת. מרכזית");
    // Stations and terminals first, then how busy the stop is.
    hits.push([place, (exact ? 5e5 : 0) + (place.train ? 1.2e6 : 0) + (hub ? 1e6 : 0) + place.weight]);
  }
  return hits.sort((a, b) => b[1] - a[1]).slice(0, limit).map(([p]) => publicPlace(p));
}

export function nearbyPlaces(net, lat, lon, { trainOnly = false, limit = 6 } = {}) {
  const seen = new Map();
  for (const [s, m] of stopsWithin(net, lat, lon, trainOnly ? 5000 : 800)) {
    const place = net.placeOf[s];
    if (trainOnly && !place.train) continue;
    if (!seen.has(place)) seen.set(place, Math.round(m));
    if (seen.size === limit) break;
  }
  return [...seen].map(([p, distance]) => ({ ...publicPlace(p), distance }));
}

const publicPlace = ({ id, name, city, train }) => ({ id, name, city, train });

// Streets, from the bus stop names ("street/cross street"), with the stops' positions.
// A fallback for addresses the free map does not know: every Israeli bus stop is named after its street.
const STREET_PREFIX = /^(שדרות|שד|רחוב|רח|דרך)\s+/;
const STREET_WORDS = new Set(["שדרות", "שד", "רחוב", "רח", "דרך"]);
const core = (name) => normalize(name).replace(STREET_PREFIX, "");
function streetIndex(net) {
  if (net.streets) return net.streets;
  net.streets = new Map();
  for (let s = 0; s < net.stops.length; s++) {
    const [rawName, city] = net.stops[s];
    if (!city || net.stopKind[s] === 1) continue;
    for (const part of rawName.split("/")) {
      const name = part.trim(), c = core(name);
      if (c.length < 2 || /\d/.test(c)) continue;
      const key = `${c}|${city}`;
      let st = net.streets.get(key);
      if (!st) net.streets.set(key, (st = { name, city, core: c, search: ` ${c} ${normalize(city)}`, points: [] }));
      // The longer spelling is the full one ("שדרות רובע יזרעאל" over "רובע יזרעאל").
      if (name.length > st.name.length) st.name = name;
      st.points.push(s);
    }
  }
  return net.streets;
}

// Streets whose name and town carry every typed word (house numbers left out), best first.
export function findStreets(net, q, limit = 3) {
  const words = normalize(q).split(" ").filter((w) => w && !/^\d+[א-ת]?$/.test(w) && !STREET_WORDS.has(w));
  if (!words.length) return [];
  const hits = [];
  for (const st of streetIndex(net).values()) {
    if (!words.every((w) => st.search.includes(` ${w}`))) continue;
    const typedStreet = words.filter((w) => !normalize(st.city).split(" ").includes(w)).join(" ");
    hits.push([st, (st.core === typedStreet ? 1000 : 0) + st.points.length]);
  }
  return hits.sort((a, b) => b[1] - a[1]).slice(0, limit).map(([st]) => {
    // The stop nearest the middle of the street's stops: a point that is on the street.
    const mLat = st.points.reduce((a, s) => a + net.lat[s], 0) / st.points.length;
    const mLon = st.points.reduce((a, s) => a + net.lon[s], 0) / st.points.length;
    const mid = st.points.reduce((best, s) => (metres(mLat, mLon, net.lat[s], net.lon[s]) < metres(mLat, mLon, net.lat[best], net.lon[best]) ? s : best));
    return { name: st.name, city: st.city, lat: +net.lat[mid].toFixed(5), lon: +net.lon[mid].toFixed(5) };
  });
}
