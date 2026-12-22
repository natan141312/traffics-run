// Where the phone is on the current leg, as a timetable moment. Pure: the fix never leaves the device.
const metresFrom = (origin) => (p) => [(p.lon - origin.lon) * 111195 * Math.cos((origin.lat * Math.PI) / 180), (p.lat - origin.lat) * 111195];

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
