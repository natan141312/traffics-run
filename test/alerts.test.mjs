import test from "node:test";
import assert from "node:assert/strict";
import { dueAlert, shareText } from "../src/alerts.js";

const at = (h, m) => h * 3600 + m * 60;
const stop = (name, platform) => ({ name, platform });
const trip = (marks) => ({
  date: "2026-12-22", from: { label: "המיקום שלי" }, to: { label: "דיזנגוף" },
  walkIn: at(0, 4), arrive: at(9, 5), leg: 0, aboard: false, ...marks,
  legs: [
    { kind: "bus", line: "5", depart: at(8, 0), arrive: at(8, 20), stops: [stop("אלון"), stop("מרכזית")] },
    { kind: "train", depart: at(8, 23), arrive: at(9, 0), stops: [stop("בנימינה", "2"), stop("השלום")] },
  ],
});
const keyAt = (marks, h, m, s = 0) => dueAlert(trip(marks), at(h, m) + s)?.key ?? null;

test("first boarding alerts from walk time plus five minutes until departure", () => {
  assert.equal(keyAt({}, 7, 50, 59), null);
  assert.equal(keyAt({}, 7, 51), "0:board");
  assert.equal(keyAt({ aboard: true }, 7, 59), null);
  assert.match(dueAlert(trip({}), at(7, 55)).title, /בעוד 5 דק׳ עולים לקו 5/);
});
test("the change alert holds off the next boarding until arrival, and names the next train", () => {
  const change = dueAlert(trip({ aboard: true }), at(8, 18));
  assert.equal(change.type, "change");
  assert.match(change.body, /רכבת ב־08:23 מתחנת הרכבת בנימינה, רציף 2/);
  assert.doesNotMatch(change.body, /לא סימנת/);
  assert.equal(keyAt({ aboard: true }, 8, 20), "1:board");
  assert.equal(keyAt({ leg: 1 }, 8, 18), "1:board");
});
test("getting off still alerts without the mark, and says so", () => {
  assert.match(dueAlert(trip({}), at(8, 17)).body, /לא סימנת/);
  assert.equal(dueAlert(trip({ leg: 1, aboard: true }), at(8, 57)).type, "alight");
  assert.equal(keyAt({ leg: 1, aboard: true }, 8, 56, 59), null);
  assert.equal(keyAt({ leg: 1, aboard: true }, 9, 1), null);
  assert.equal(keyAt({ leg: 2 }, 9, 0), null);
});
test("a later boarding alerts earlier by the walk to it", () => {
  const t = trip({ leg: 1 });
  t.legs[1].walkBefore = 600;
  assert.equal(dueAlert(t, at(8, 7, 59) ), null);
  assert.equal(dueAlert(t, at(8, 8)).key, "1:board");
});
test("times past midnight are not wrapped", () => {
  const t = trip({ aboard: true });
  t.legs = [{ kind: "bus", line: "1", depart: at(23, 50), arrive: at(24, 10), stops: [stop("א"), stop("ב")] }];
  assert.match(dueAlert(t, at(24, 8)).body, /00:10/);
});
test("share text has stops, times and the site, and no 'my location'", () => {
  const text = shareText({ ...trip({}), to: { label: "המיקום שלי" } }, "https://example.test");
  assert.match(text, /אל השלום, 22\.12\.2026/);
  assert.match(text, /יציאה 07:56, הגעה 09:05/);
  assert.match(text, /קו 5: עלייה 08:00 באלון, ירידה 08:20 במרכזית/);
  assert.doesNotMatch(text, /המיקום שלי/);
  assert.ok(text.endsWith("https://example.test"));
});
