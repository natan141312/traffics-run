// What helps to find the right platform of a train. The open timetable has no platforms: Israel Railways gives them only on its
// own site, whose use by other apps it forbids, and to the Ministry's live feed, which needs a key. So nothing here guesses one.
import { PLATFORMS } from "./rail-platforms.js";

const hhmm = (sec) => { const m = Math.floor((((sec % 86400) + 86400) % 86400) / 60); return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };

// The way the station's board names the train.
export const onBoard = (leg) => `${hhmm(leg.depart)} ל${leg.headsign}${leg.number ? `, רכבת ${leg.number}` : ""}`;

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
