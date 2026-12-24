// One ride of the timetable, and when it will really reach a stop judging by where its bus was last seen. Pure.
import { dayIndex } from "../engine/plan.mjs";

const DAY = 86400;
const MAX_OFF = 250; // metres from the straight line between two stops; roads curve
const EARLY = -10 * 60, LATE = 90 * 60; // a difference outside this is a wrong match, not a delay

// The moment a service day starts in Israel, in milliseconds. Noon is asked, because the clock changes at night.
export function midnight(date) {
  const noon = Date.parse(`${date}T12:00:00Z`);
  const [h, m] = new Date(noon).toLocaleTimeString("sv-SE", { timeZone: "Asia/Jerusalem" }).split(":").map(Number);
  return noon - (h * 60 + m) * 60000;
}

// How a line is named in the official route list: operator, number, and its first and last stop. Quotes are written in many ways.
export const lineEnds = (net, l) => [net.stopOff[l], net.stopOff[l + 1] - 1].map((p) => net.stops[net.lineStops[p]].slice(0, 2).join("-")).join("<->");
export const endsKey = (operator, line, ends) => `${operator}|${line}|${ends}`.replace(/["'׳״]+/g, "");

// Lines that make this ride: same number and operator, a start at that second on that day, and the stop on the way.
export function findRides(net, { stop, line, operator, start, date }) {
  const day = dayIndex(net, date), out = [];
  for (let l = 0; l < net.lines.length; l++) {
    if (net.lines[l][1] !== line || net.lines[l][2] !== operator) continue;
    const from = net.stopOff[l], to = net.stopOff[l + 1];
    let at = -1;
    for (let p = from; p < to && at < 0; p++) if (net.stops[net.lineStops[p]][3] === stop) at = p - from;
    if (at < 0) continue;
    let runs = false;
    for (let i = net.tripOff[l]; i < net.tripOff[l + 1] && !runs; i++) {
      const shift = (start - net.tripStart[i]) / DAY, service = day + shift;
      runs = Number.isInteger(shift) && service >= 0 && service < net.days && Boolean((net.tripMask[i] >> service) & 1);
    }
    if (!runs) continue;
    const stops = [];
    for (let p = from; p < to; p++) {
      const s = net.lineStops[p];
      stops.push({ lat: net.lat[s], lon: net.lon[s], time: start + net.lineArr[p] });
    }
    out.push({ key: endsKey(operator, line, lineEnds(net, l)), stops, at });
  }
  return out;
}

// position: { lat, lon, at } with `at` in the same seconds as the stops. Returns { delay, passed } or null.
export function delayAt(stops, target, position) {
  const kx = 111195 * Math.cos((position.lat * Math.PI) / 180);
  const xy = (p) => [(p.lon - position.lon) * kx, (p.lat - position.lat) * 111195];
  let best = null;
  for (let i = 0; i + 1 < stops.length; i++) {
    const a = stops[i], b = stops[i + 1], [ax, ay] = xy(a), [bx, by] = xy(b);
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    const f = len2 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len2)) : 0;
    const off = Math.hypot(ax + f * dx, ay + f * dy);
    if (off > Math.max(MAX_OFF, 0.2 * Math.sqrt(len2))) continue;
    const time = a.time + f * (b.time - a.time);
    // Before leaving the first stop a bus waits there: it is not early.
    const delay = i === 0 && f < 0.05 ? Math.max(0, position.at - time) : position.at - time;
    if (delay < EARLY || delay > LATE) continue;
    // A line can use one street twice. Among equally close places, the one nearest the timetable is right.
    const cost = Math.round(off / 100) * 600 + Math.abs(delay);
    if (!best || cost < best.cost) best = { cost, delay, passed: time > stops[target].time + 20 };
  }
  return best && { delay: best.delay, passed: best.passed };
}
