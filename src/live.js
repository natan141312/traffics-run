// Which time to show: the timetable's or the live one. Pure, so it can be tested without a browser.
// The owner's rule: when both agree the timetable stands; when they differ the live time is shown.
// Trip times are seconds from the start of the service day; live times are milliseconds. `midnight` joins them.
const FRESH = 360000; // the same limit as the server's
const hhmm = (ms) => new Date(ms).toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jerusalem" });
const minute = (sec) => Math.floor(sec / 60);

// The next thing to wait for: the bus at the boarding stop, or, once aboard, its arrival where we get off.
// Trains, light rail and cable cars have no live source.
export function liveTarget(t) {
  const leg = t?.legs[t.leg];
  if (!leg || !["bus", "taxi"].includes(leg.kind)) return null;
  const stop = t.aboard ? leg.stops.at(-1) : leg.stops[0];
  if (!stop.code || !leg.line || !Number.isInteger(leg.start)) return null; // trips stored before the start was kept
  return { step: t.aboard ? "off" : "board", stop: stop.code, line: leg.line, operator: leg.operator, start: leg.start, at: t.aboard ? leg.arrive : leg.depart };
}

// { state: "none" | "missing" | "passed" | "same" | "changed", at, seen }
export function compare(answer, target, midnight, now) {
  if (!target || !answer || (!answer.live && answer.reason !== "no-report")) return { state: "none" };
  // The same ride left its first stop at the same time, so two buses of one line are never mixed up by guessing.
  const mine = (answer.arrivals ?? []).find((r) => r.start !== null && now - r.seen <= FRESH && Math.abs((r.start - midnight) / 1000 - target.start) <= 60);
  if (!mine) return { state: "missing" };
  const at = Math.round((mine.expected - midnight) / 1000);
  if (mine.passed) return { state: "passed", at, seen: mine.seen };
  return { state: minute(at) === minute(target.at) ? "same" : "changed", at, seen: mine.seen, estimate: answer.source === "position" };
}

// The phone rides along, so on board it knows best: where it is on the line, against the timetable there.
// time: the timetable moment of that place; measured: when it was read. Both in seconds of the service day.
export function byPhone(target, time, measured, seen) {
  const at = Math.round(target.at + measured - time);
  return { state: minute(at) === minute(target.at) ? "same" : "changed", at, seen, phone: true };
}

// The trip as it looks now: the current ride moves with its live time. The stored trip is never changed.
export function withLive(t, found) {
  if (found?.state !== "changed") return t;
  const leg = t.legs[t.leg], board = !t.aboard;
  const shift = found.at - (board ? leg.depart : leg.arrive);
  const move = (sec) => Math.max(sec + shift, board ? -Infinity : leg.depart);
  const now = {
    ...leg, depart: board ? found.at : leg.depart, arrive: board ? move(leg.arrive) : found.at,
    stops: leg.stops.map((s, i) => (i || board ? { ...s, time: move(s.time) } : s)),
    source: board ? { board: "live", off: "estimate" } : { off: "live" },
  };
  const last = t.leg === t.legs.length - 1;
  return { ...t, legs: t.legs.map((l, i) => (i === t.leg ? now : l)), arrive: last ? now.arrive + t.walkOut : t.arrive, estimated: last };
}

// A change that the live time puts at risk: we would reach the next stop after its ride leaves.
export function missedChange(t) {
  const leg = t.legs[t.leg], next = t.legs[t.leg + 1];
  return leg?.source && next && leg.arrive + (next.walkBefore ?? 0) > next.depart ? next : null;
}

export const SOURCE = { live: "לפי זמן אמת", estimate: "הערכה לפי זמן אמת", plan: "לפי הלוח" };

export function sourceText(found, planned) {
  if (found.phone) return found.state === "same" ? "בזמן, לפי המיקום שלך" : `לפי המיקום שלך. בלוח: ${planned}`;
  const how = found.estimate ? "לפי מיקום האוטובוס" : "זמן אמת";
  if (found.state === "changed") return `${how}, נמדד ב־${hhmm(found.seen)}. בלוח: ${planned}`;
  if (found.state === "same") return `בזמן: תואם ל${found.estimate ? "מיקום האוטובוס" : "זמן אמת"}, נמדד ב־${hhmm(found.seen)}`;
  if (found.state === "passed") return `לפי מיקום האוטובוס, הוא כבר עבר בתחנה הזאת. נמדד ב־${hhmm(found.seen)}`;
  if (found.state === "missing") return "לפי הלוח. האוטובוס הזה לא מדווח כרגע על מיקום";
  return SOURCE.plan;
}
