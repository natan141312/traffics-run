// The way to a stop as a straight line: distance, compass bearing and the phone's heading. Pure.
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
