import { loadNet } from "../engine/service.mjs";
import { arrivals, isStop } from "../server/live.mjs";
import { clientIp, limiter } from "../server/limit.mjs";

const calls = limiter(30, 60000);

export default async function live(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  res.setHeader("Cache-Control", "no-store");
  const { stop, line, operator, start, date } = req.body ?? {};
  const text = (s) => typeof s === "string" && s.length > 0 && s.length <= 40;
  if (!isStop(stop) || !text(line) || !text(operator) || !Number.isInteger(start) || Math.abs(start) > 2 * 86400
    || !/^\d{4}-\d\d-\d\d$/.test(date) || Number.isNaN(Date.parse(date))) return res.status(400).json({ error: "trip" });
  if (calls.take(clientIp(req))) return res.status(429).json({ error: "busy" });
  // A failure answers "not live", so the app keeps the timetable.
  res.status(200).json(await arrivals({ stop: String(stop), line, operator, start, date }, { net: loadNet }));
}
