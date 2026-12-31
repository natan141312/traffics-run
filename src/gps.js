// Where the phone is on the current leg, as a timetable moment. Pure: the fix never leaves the device.
const metresFrom = (origin) => (p) => [(p.lon - origin.lon) * 111195 * Math.cos((origin.lat * Math.PI) / 180), (p.lat - origin.lat) * 111195];

// When a reading was really taken. Phones may hand over an old one first, and some iPhones count from 2001 instead of 1970.
// A clock that makes no sense is read as "now".
const SINCE_2001 = 978307200000;
export function readAt(timestamp, now) {
  const at = [timestamp, timestamp + SINCE_2001].find((t) => now - t > -5000 && now - t < 864e5);
  return at === undefined ? now : Math.min(at, now);
}

// What an "access denied" means. Phones also send it for a moment around leaving the app, so only a slow answer to a first
// question is a person saying no. ran: this watch already gave a reading; took: ms since asking; known: access was given before.
export const refusal = ({ ran, took, known }) => (ran || (known && took < 700) ? "moment" : "refused");

// How long without a new reading before asking once more, and before starting the watch over.
export const quiet = (ms) => (ms > 15000 ? "restart" : ms > 5000 ? "ask" : null);

// fix: { lat, lon, accuracy, at (ms) }. Returns { time } in the leg's seconds, or { why } when it cannot be trusted.
export function locate(leg, fix, nowMs) {
  if (!fix) return { why: "waiting" };
  if (leg.stops.some((s) => !Number.isFinite(s.lat))) return { why: "no-route" };
  if (nowMs - fix.at > 60000) return { why: "stale" };
  if (!(fix.accuracy <= 500)) return { why: "inaccurate" };
  const xy = metresFrom(fix);
  let best;
  for (let i = 0; i + 1 < leg.stops.length; i++) {
    const a = leg.stops[i], b = leg.stops[i + 1];
    const [ax, ay] = xy(a), [bx, by] = xy(b);
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    const f = len2 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len2)) : 0;
    const off = Math.hypot(ax + f * dx, ay + f * dy);
    // Only straight lines between stops are known, and roads and tracks curve: long gaps get more room.
    const allowed = Math.max(250, 0.2 * Math.sqrt(len2)) + fix.accuracy;
    if (off <= allowed && (!best || off < best.off)) best = { off, time: a.time + f * (b.time - a.time) };
  }
  return best ? { time: best.time } : { why: "far" };
}
