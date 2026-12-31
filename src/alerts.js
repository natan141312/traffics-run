// Alerts before boarding, changing and getting off, and the trip as a message to share.
// Times are seconds from the start of the service day (they can pass 24:00). They come from the timetable, or from a live source when leg.source says so.

import { SOURCE } from "./live.js";
import { onBoard, platformText } from "./rail.js";

const LEAD = { board: 5 * 60, off: 3 * 60 };
const HERE = "המיקום שלי";

const hhmm = (sec) => {
  const s = ((sec % 86400) + 86400) % 86400;
  return `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}`;
};
const lineName = (leg) => (leg.kind === "train" ? "רכבת" : leg.line ? `קו ${leg.line}` : "הקו");
const place = (leg, stop) => `${leg.kind === "train" ? `תחנת הרכבת ${stop.name}` : stop.name}${stop.platform ? `, רציף ${stop.platform}` : ""}${leg.kind === "train" ? "" : stop.code ? `, תחנה ${stop.code}` : ""}`;
// For a train: how the board names it, and its platform when that is certain.
const rail = (leg) => (leg.kind === "train" && leg.headsign ? `. חפש בשלט: ${onBoard(leg)}. ${platformText(leg.stops[0])}` : "");
const inMinutes = (at, now) => {
  const m = Math.floor(at / 60) - Math.floor(now / 60); // whole clock minutes, like the card
  return m > 1 ? `בעוד ${m} דק׳` : m === 1 ? "בעוד דקה" : "עכשיו";
};

// The alert that belongs on screen at `now`, or null. trip.leg and trip.aboard are the manual marks.
export function dueAlert(t, now) {
  let found = null;
  for (let i = t.leg; i < t.legs.length; i++) {
    const leg = t.legs[i], prev = t.legs[i - 1], next = t.legs[i + 1];
    const boarded = i === t.leg && t.aboard;
    if (!boarded) {
      // The next boarding waits for the previous ride to end, so it never covers the change alert.
      const walk = prev ? leg.walkBefore ?? 0 : t.walkIn;
      const from = Math.max(leg.depart - walk - LEAD.board, prev && i > t.leg ? prev.arrive : -Infinity);
      if (now >= from && now < leg.depart) {
        found = {
          key: `${i}:board`, type: "board", at: leg.depart,
          title: `${inMinutes(leg.depart, now)} עולים ל${lineName(leg)}`,
          body: `${place(leg, leg.stops[0])}, ב־${hhmm(leg.depart)} ${SOURCE[leg.source?.board ?? "plan"]}${rail(leg)}`,
        };
      }
    }
    if (now >= Math.max(leg.arrive - LEAD.off, leg.depart) && now < leg.arrive + 60) {
      const then = next ? ` אחר כך ${lineName(next)} ב־${hhmm(next.depart)} מ${place(next, next.stops[0])}${rail(next)}.` : "";
      const unmarked = boarded ? "" : ` לא סימנת ״עליתי״, אז זה רק אם אתה ב${lineName(leg)}.`;
      found = {
        key: `${i}:off`, type: next ? "change" : "alight", at: leg.arrive,
        title: `${inMinutes(leg.arrive, now)} ${next ? "מחליפים" : "יורדים"}`,
        body: `ב${place(leg, leg.stops.at(-1))}, ב־${hhmm(leg.arrive)} ${SOURCE[leg.source?.off ?? "plan"]}.${then}${unmarked}`,
      };
    }
  }
  return found;
}

export function shareText(t, site) {
  const first = t.legs[0], last = t.legs.at(-1);
  const to = t.to.label === HERE ? last.stops.at(-1).name : t.to.label;
  const date = t.date.split("-").reverse().join(".");
  const legs = t.legs.map((l) =>
    `• ${lineName(l)}${l.kind === "train" && l.headsign ? ` לכיוון ${l.headsign}` : ""}: עלייה ${hhmm(l.depart)} ב${place(l, l.stops[0])}, ירידה ${hhmm(l.arrive)} ב${place(l, l.stops.at(-1))}`);
  return [`הנסיעה שלי אל ${to}, ${date}`, `יציאה ${hhmm(first.depart - t.walkIn)}, הגעה ${hhmm(t.arrive)} (לפי הלוח, לא בזמן אמת)`, ...legs, site].join("\n");
}
