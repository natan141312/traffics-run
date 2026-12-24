// What the walk screen says about live arrivals. Pure, so it can be tested without a browser.
const hhmm = (ms) => new Date(ms).toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jerusalem" });

// null means: say nothing, the timetable stands.
export function liveText(r, line) {
  if (!r?.live) return null;
  const next = r.arrivals?.[0];
  const updated = `עודכן ${hhmm(r.at)}`;
  if (!next) return `זמן אמת: אין כרגע ${line ? `קו ${line}` : "קו"} בדרך לתחנה. ${updated}`;
  const when = next.minutes <= 0 ? "מגיע עכשיו" : next.minutes === 1 ? "מגיע בעוד דקה" : `מגיע בעוד ${next.minutes} דק׳`;
  return `זמן אמת: ${when} (${hhmm(next.expected)}). ${updated}`;
}
