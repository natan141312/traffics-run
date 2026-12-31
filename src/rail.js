// What helps to find the right platform of a train. The open timetable has no platforms: Israel Railways gives them only on its
// own site, whose use by other apps it forbids, and to the Ministry's live feed, which needs a key. So nothing here guesses one.
import { PLATFORMS } from "./rail-platforms.js";

const hhmm = (sec) => { const m = Math.floor((((sec % 86400) + 86400) % 86400) / 60); return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };

// The way the station's board names the train. The number in the timetable is left out: on 27.12 it said 121 where the board said 115.
export const onBoard = (leg) => `${hhmm(leg.depart)} ל${leg.headsign}`;

// { platform } when the station has only one, otherwise { choices } or nothing known.
export function platformsAt(stop) {
  const sides = PLATFORMS[stop.code]?.split(" ");
  if (!sides) return {};
  return sides.join("-").includes("-") ? { choices: sides.join("-").split("-").join(", "), pairs: sides.filter((s) => s.includes("-")) } : { platform: sides[0] };
}

export function platformText(stop) {
  if (stop.platform) return `רציף ${stop.platform}`;
  const { platform, choices } = platformsAt(stop);
  if (platform) return `רציף ${platform}, היחיד בתחנה`;
  return `הרציף מופיע בשלט בתחנה${choices ? ` (יש כאן רציפים ${choices})` : ""}`;
}

// Every station between boarding and getting off, in order.
export function viaText(leg) {
  const mid = leg.stops.slice(1, -1).map((s) => s.name), last = leg.stops.at(-1).name;
  return mid.length ? `עוצרת בדרך: ${mid.join(", ")}. יורדים ב${last}` : `נוסעת ישר ל${last}, בלי עצירות בדרך`;
}
