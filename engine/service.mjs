// Request handling shared by the Vercel functions and the local dev server.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { findStreets, nearbyPlaces, parseNet, searchPlaces } from "./net.mjs";
import { MODES, beatsWalk, dayIndex, plan, walkOnly } from "./plan.mjs";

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

export const handler = (run) => (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  try {
    res.setHeader("Cache-Control", "no-store");
    res.status(200).json(run(req.body ?? {}));
  } catch (error) {
    if (!(error instanceof BadRequest)) console.error(error);
    res.status(error instanceof BadRequest ? 400 : 500).json({ error: error instanceof BadRequest ? error.message : "server" });
  }
};
