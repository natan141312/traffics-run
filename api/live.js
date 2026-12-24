import { arrivals, isStop } from "../server/live.mjs";
import { clientIp, limiter } from "../server/limit.mjs";

const calls = limiter(30, 60000);

export default async function live(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  res.setHeader("Cache-Control", "no-store");
  const stop = String(req.body?.stop ?? ""), line = typeof req.body?.line === "string" ? req.body.line.slice(0, 10) : "";
  if (!isStop(stop)) return res.status(400).json({ error: "stop" });
  if (calls.take(clientIp(req))) return res.status(429).json({ error: "busy" });
  try {
    res.status(200).json(await arrivals({ stop, line }));
  } catch (error) {
    console.error(error.message);
    // The timetable still works: the app shows scheduled times.
    res.status(200).json({ live: false, reason: "unavailable" });
  }
}
