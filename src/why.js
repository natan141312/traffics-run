// Short "why this route" lines, taken only from the timetable numbers of the results.

const minutes = (sec) => Math.round(sec / 60);
const walkOf = (t) => t.walkIn + t.walkOut + t.legs.reduce((a, l) => a + (l.walkBefore ?? 0), 0);

export function reasons(t, trips) {
  const out = [];
  const best = (value) => value(t) === Math.min(...trips.map(value)) && trips.some((o) => value(o) > value(t));
  if (best((o) => o.arrive)) out.push(`מגיע הכי מוקדם מבין ${trips.length} היציאות שנמצאו.`);
  if (best((o) => o.arrive - o.depart)) out.push("הנסיעה הקצרה ביותר מבין היציאות שנמצאו.");
  if (best((o) => o.transfers)) out.push("הכי מעט החלפות.");
  const rail = t.legs.filter((l) => l.kind === "train").reduce((a, l) => a + l.arrive - l.depart, 0);
  if (rail) out.push(`${minutes(rail)} מתוך ${minutes(t.arrive - t.depart)} דקות הדרך ברכבת.`);
  t.legs.forEach((leg, i) => {
    if (!i) return;
    const spare = leg.depart - t.legs[i - 1].arrive - (leg.walkBefore ?? 0);
    if (spare <= 180) out.push(`החלפה קצרה ב${leg.stops[0].name}: ${Math.max(0, minutes(spare))} דק׳ מעבר להליכה, לפי הלוח.`);
  });
  const walk = minutes(walkOf(t));
  out.push(walk ? `${walk} דק׳ הליכה בסך הכול.` : "כמעט בלי הליכה.");
  return out;
}
