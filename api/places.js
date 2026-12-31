import { findPlaces } from "../server/places.mjs";
import { streets } from "../engine/service.mjs";
import { clientIp, limiter } from "../server/limit.mjs";

const calls = limiter(40, 60000);

export default async function places(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  res.setHeader("Cache-Control", "no-store");
  const q = typeof req.body?.q === "string" ? req.body.q.trim() : "";
  if (q.length < 3 || q.length > 80) return res.status(400).json({ error: "q" });
  if (calls.take(clientIp(req))) return res.status(429).json({ error: "busy" });
  try {
    res.status(200).json({ places: await findPlaces(q, fetch, { streets }) });
  } catch (error) {
    console.error(error.message);
    res.status(502).json({ error: "geocoder" });
  }
}
