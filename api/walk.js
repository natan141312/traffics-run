import { loadNet } from "../engine/service.mjs";
import { metres } from "../engine/net.mjs";
import { platformsOf, stopsAround, walkRoute } from "../server/walk.mjs";
import { clientIp, limiter } from "../server/limit.mjs";

const calls = limiter(12, 60000);
const point = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lon) && p.lat >= 29 && p.lat <= 34 && p.lon >= 34 && p.lon <= 36.5;

export default async function walk(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  res.setHeader("Cache-Control", "no-store");
  const { from, to, code } = req.body ?? {};
  if (!point(from) || !point(to) || metres(from.lat, from.lon, to.lat, to.lon) > 5000) return res.status(400).json({ error: "points" });
  if (calls.take(clientIp(req))) return res.status(429).json({ error: "busy" });
  const stops = stopsAround(loadNet(), String(code ?? ""), to), platforms = platformsOf(String(code ?? ""));
  try {
    const route = await walkRoute(from, to), straight = metres(from.lat, from.lon, to.lat, to.lon);
    // Where the map lacks a crossing, as at open-road junctions, the route goes kilometres around. That is no guide.
    res.status(200).json({ route: route.metres > straight * 4 + 400 ? null : route, stops, platforms });
  } catch (error) {
    console.error(error.message);
    res.status(200).json({ route: null, stops, platforms }); // the arrow and the straight line still work
  }
}
