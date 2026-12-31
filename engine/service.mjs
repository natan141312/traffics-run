// Request handling shared by the Vercel functions and the local dev server.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { findStreets, nearbyPlaces, parseNet, searchPlaces } from "./net.mjs";
import { findLines, lineInfo, stationBoard } from "./board.mjs";
import { MODES, beatsWalk, dayIndex, plan, walkOnly } from "./plan.mjs";
import { clientIp, limiter } from "../server/limit.mjs";

let cached;
export const loadNet = () => (cached ??= parseNet(readFileSync(join(process.cwd(), "data", "net.bin.gz"))));

export class BadRequest extends Error {}

// Streets named by bus stops, for addresses the free map does not know.
export const streets = (q, net = loadNet()) => findStreets(net, q);

export function israelNow(now = new Date()) {
  const [date, clock] = now.toLocaleString("sv-SE", { timeZone: "Asia/Jerusalem" }).split(" ");
  const [h, m] = clock.split(":").map(Number);
  return { date, time: h * 3600 + m * 60 };
}

// Only around Israel: near the poles the neighbour search would never end.
const isPoint = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lon) && p.lat >= 29 && p.lat <= 34 && p.lon >= 34 && p.lon <= 36.5;

export function stops({ q, near, mode }, net = loadNet()) {
  const trainOnly = mode === "train";
  if (near) {
    if (!isPoint(near)) throw new BadRequest("near");
    return { places: nearbyPlaces(net, near.lat, near.lon, { trainOnly }) };
  }
  if (typeof q !== "string" || q.length > 80) throw new BadRequest("q");
  return { places: searchPlaces(net, q, { trainOnly }) };
}

export function route({ from, to, date, time, mode = "hybrid" }, net = loadNet()) {
  if (!Object.hasOwn(MODES, mode)) throw new BadRequest("mode");
  const end = (e) => {
    if (typeof e?.id === "string" && net.places.has(e.id)) return { place: net.places.get(e.id) };
    if (isPoint(e)) return { lat: e.lat, lon: e.lon };
    throw new BadRequest("place");
  };
  const now = israelNow();
  let when = now;
  if (date !== undefined || time !== undefined) {
    const clock = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time ?? "");
    if (!clock || !/^\d{4}-\d\d-\d\d$/.test(date ?? "") || Number.isNaN(Date.parse(date))) throw new BadRequest("time");
    when = { date, time: clock[1] * 3600 + clock[2] * 60 };
  }
  const day = dayIndex(net, when.date);
  if (day < 0 || day >= net.days) return { ...when, outOfRange: true, trips: [] };
  const ends = { from: end(from), to: end(to) };
  const trips = plan(net, { ...ends, ...when, mode });
  const walk = walkOnly(net, ends.from, ends.to, when.time, trips);
  return { ...when, trips: trips.filter(beatsWalk(walk)), walk };
}

const isDate = (d) => /^\d{4}-\d\d-\d\d$/.test(d ?? "") && !Number.isNaN(Date.parse(d));

// The days the screens may offer: today (or the file's start, if later) to the file's last day.
function range(net, today) {
  const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
  return { first: today > net.start ? today : net.start, last: iso(Date.parse(net.start) + (net.days - 1) * 864e5) };
}

export function departures({ id, date, after }, net = loadNet()) {
  const place = typeof id === "string" ? net.places.get(id) : undefined;
  if (!place) throw new BadRequest("place");
  const now = israelNow();
  const day = date === undefined ? now.date : date;
  if (!isDate(day)) throw new BadRequest("date");
  const from = after === undefined ? (day === now.date ? now.time : 0) : after;
  if (!Number.isInteger(from) || from < 0 || from > 2 * 86400) throw new BadRequest("after");
  const index = dayIndex(net, day);
  const head = { date: day, ...range(net, now.date) };
  if (index < 0 || index >= net.days) return { ...head, outOfRange: true, departures: [], next: null };
  return { ...head, ...stationBoard(net, place, index, from) };
}

// { q } searches line numbers; { line, date, variant } is one direction from those results.
export function lines({ q, line, date, variant = 0 }, net = loadNet()) {
  if (line === undefined) {
    if (typeof q !== "string" || !q.trim() || q.length > 60) throw new BadRequest("q");
    return findLines(net, q);
  }
  if (!Number.isInteger(line) || line < 0 || line >= net.lines.length) throw new BadRequest("line");
  if (!Number.isInteger(variant) || variant < 0) throw new BadRequest("variant");
  const now = israelNow();
  const day = date === undefined ? now.date : date;
  if (!isDate(day)) throw new BadRequest("date");
  const index = dayIndex(net, day);
  const outOfRange = index < 0 || index >= net.days;
  return { date: day, ...range(net, now.date), outOfRange, ...lineInfo(net, line, outOfRange ? -1 : index, variant) };
}

// Per address and minute. Generous, since mobile carriers put many people behind one address.
const LIMITS = { stops: 600, route: 120, departures: 240, lines: 240 };

export const handler = (run) => {
  const calls = limiter(LIMITS[run.name] ?? 120, 60000);
  return (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (req.method !== "POST") return res.status(405).json({ error: "method" });
    const wait = calls.take(clientIp(req));
    if (wait) {
      res.setHeader("Retry-After", String(wait));
      return res.status(429).json({ error: "too-many" });
    }
    let body;
    try { body = req.body ?? {}; } // Vercel parses on first read and throws on broken JSON
    catch { return res.status(400).json({ error: "body" }); }
    try {
      res.status(200).json(run(body));
    } catch (error) {
      if (!(error instanceof BadRequest)) console.error(error);
      res.status(error instanceof BadRequest ? 400 : 500).json({ error: error instanceof BadRequest ? error.message : "server" });
    }
  };
};
