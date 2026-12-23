import test from "node:test";
import assert from "node:assert/strict";
import { reasons } from "../src/why.js";

const leg = (kind, depart, arrive, walkBefore = 0) => ({ kind, depart, arrive, walkBefore, stops: [{ name: "מרכזית" }] });
const trip = (legs, extra = {}) => ({ depart: legs[0].depart, arrive: legs.at(-1).arrive, transfers: legs.length - 1, walkIn: 0, walkOut: 0, legs, ...extra });

test("comparisons are claimed only when another option is really worse", () => {
  const fast = trip([leg("bus", 0, 600)]), slow = trip([leg("bus", 0, 900)]);
  assert.match(reasons(fast, [fast, slow]).join(" "), /מגיע הכי מוקדם מבין 2/);
  assert.doesNotMatch(reasons(slow, [fast, slow]).join(" "), /מוקדם/);
  assert.deepEqual(reasons(fast, [fast]), ["כמעט בלי הליכה."]);
});
test("a short change, train time and walking come from the timetable", () => {
  const t = trip([leg("bus", 0, 600), leg("train", 840, 2400, 120)], { walkOut: 180 });
  const text = reasons(t, [t]).join(" ");
  assert.match(text, /26 מתוך 40 דקות הדרך ברכבת/);
  assert.match(text, /החלפה קצרה במרכזית: 2 דק׳/);
  assert.match(text, /5 דק׳ הליכה/);
});
