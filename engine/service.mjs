// Request handling shared by the Vercel functions and the local dev server.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { nearbyPlaces, parseNet, searchPlaces } from "./net.mjs";
import { MODES, dayIndex, plan } from "./plan.mjs";
import { clientIp, limiter } from "../server/limit.mjs";

let cached;
const loadNet = () => (cached ??= parseNet(readFileSync(join(process.cwd(), "data", "net.bin.gz"))));

export class BadRequest extends Error {}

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
  return { ...when, trips: plan(net, { from: end(from), to: end(to), ...when, mode }) };
}

// Per address and minute. Generous, since mobile carriers put many people behind one address.
const LIMITS = { stops: 600, route: 120 };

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
