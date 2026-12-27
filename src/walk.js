// The way to a stop as a straight line: distance, compass bearing and the phone's heading. Pure.
import { onBoard, platformsAt, platformText } from "./rail.js";

const RAD = Math.PI / 180;
const SIDES = ["צפון", "צפון־מזרח", "מזרח", "דרום־מזרח", "דרום", "דרום־מערב", "מערב", "צפון־מערב"];

export function towards(from, to) {
  const x = (to.lon - from.lon) * Math.cos(((from.lat + to.lat) / 2) * RAD);
  const y = to.lat - from.lat;
  return { metres: Math.hypot(x, y) * 111195, bearing: (Math.atan2(x, y) / RAD + 360) % 360 };
}

export const side = (bearing) => SIDES[Math.round(bearing / 45) % 8];

export const distanceText = (m) => (m < 1000 ? `${Math.max(5, Math.round(m / 5) * 5)} מ׳` : `${(m / 1000).toFixed(1)} ק״מ`);

// Where the top of the screen points, clockwise from north, or null when the event is not a real compass
// (plain deviceorientation counts from wherever the phone happened to be).
export function compassHeading(event, screenAngle = 0) {
  let heading = null;
  if (Number.isFinite(event.webkitCompassHeading)) {
    if (!(event.webkitCompassAccuracy < 0)) heading = event.webkitCompassHeading;
  } else if (event.absolute && Number.isFinite(event.alpha)) heading = 360 - event.alpha;
  return heading === null ? null : (heading + screenAngle + 360) % 360;
}

// The next CSS angle for the arrow: the short way round, so 359° to 1° does not spin backwards.
export const turnTo = (shown, target) => shown + ((((target - shown) % 360) + 540) % 360) - 180;

export const mapsLink = (stop) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${stop.lat},${stop.lon}`)}&travelmode=walking`;

// The whole way on foot. Without a chosen start, Google Maps starts from the phone's own position.
export const walkLink = ({ from, to }, chosen) =>
  `https://www.google.com/maps/dir/?api=1${chosen ? `&origin=${encodeURIComponent(`${from.lat},${from.lon}`)}` : ""}&destination=${encodeURIComponent(`${to.lat},${to.lon}`)}&travelmode=walking`;

// How far along a street route the phone is: metres off it, done and left. points: [[lat, lon], ...]
export function along(points, fix) {
  let done = 0, best = null;
  for (let i = 0; i + 1 < points.length; i++) {
    const a = towards(fix, { lat: points[i][0], lon: points[i][1] }), b = towards(fix, { lat: points[i + 1][0], lon: points[i + 1][1] });
    const xy = ({ metres, bearing }) => [metres * Math.sin(bearing * RAD), metres * Math.cos(bearing * RAD)];
    const [ax, ay] = xy(a), [bx, by] = xy(b), dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy, len = Math.sqrt(len2);
    const f = len2 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len2)) : 0;
    const off = Math.hypot(ax + f * dx, ay + f * dy);
    if (!best || off < best.off) best = { off, done: done + f * len, next: i + 1 };
    done += len;
  }
  return best && { ...best, left: done - best.done };
}

// The next instruction on the way, with the metres to it. steps carry `at`, their metres from the start.
export function nextStep(steps, done) {
  const step = steps.find((s) => s.type !== "depart" && s.at > done + 5);
  return step ? { text: step.text, metres: step.at - done } : null;
}

// Another stop the phone is clearly standing at instead of the right one, such as the one across the street.
export function wrongStop(fix, stop, others) {
  if (!(fix.accuracy <= 30)) return null;
  const right = towards(fix, stop).metres;
  const near = others.map((s) => ({ ...s, metres: towards(fix, s).metres })).sort((a, b) => a.metres - b.metres)[0];
  return near && near.metres <= 25 && right - near.metres >= 15 ? near : null;
}

// Big stations: the official data gives one point for all platforms, so the way inside is by signs, not by an arrow.
export const inStation = (leg, stop) => leg.kind === "train" || Boolean(stop.platform);

// The one thing that matters while waiting at the stop.
export const waitText = (until) => (until === "עכשיו" ? "מגיע עכשיו" : until.startsWith("בעוד") ? `מגיע ${until}` : until === "השעה עברה" ? "היה אמור להגיע כבר" : `יוצא ${until}`);

// What to do once there: the exact platform, floor and line, as far as the data really says.
export function atStop(leg, stop) {
  const line = leg.kind === "train" ? `הרכבת לכיוון ${leg.headsign}` : `קו ${leg.line}${leg.headsign ? ` לכיוון ${leg.headsign}` : ""}`;
  if (!inStation(leg, stop)) return { title: "אתה במקום הנכון, חכה כאן", facts: [stop.code && `תחנה ${stop.code}`, line].filter(Boolean), how: stop.code ? "ודא שזה המספר שעל השלט." : "" };
  if (!stop.platform) return { title: "הגעת לתחנת הרכבת", facts: [leg.kind === "train" && leg.depart !== undefined ? `בשלט: ${onBoard(leg)}` : line], how: platformsAt(stop).platform ? platformText(stop) : "מספר הרציף לא מופיע בנתונים הרשמיים. הוא כתוב בשלט האלקטרוני, ליד השעה והיעד." };
  const floor = /קומה\s*(\d+)/.exec(stop.name)?.[1];
  return {
    title: `הגעת לתחנה. עכשיו ל${floor ? `קומה ${floor}, ` : ""}רציף ${stop.platform}`, facts: [floor && `קומה ${floor}`, `רציף ${stop.platform}`, line].filter(Boolean),
    how: "אין מפה של פנים התחנה בנתונים הרשמיים, אז לכו לפי השלטים לרציף וחכו שם.",
  };
}
