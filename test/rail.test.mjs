import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { onBoard, platformsAt, platformText, viaText } from "../src/rail.js";
import { dueAlert } from "../src/alerts.js";
import { loadNet, route } from "../engine/service.mjs";

const leg = { kind: "train", headsign: "נהריה", number: "6914", depart: 79260, arrive: 82000, stops: [{ name: "תל אביב ההגנה", code: "17104" }, { name: "בנימינה", code: "1" }] };

test("a train is named the way the board names it, without the timetable's number, which differs from the board", () => {
  assert.equal(onBoard(leg), "22:01 לנהריה");
  assert.equal(onBoard({ ...leg, number: undefined }), "22:01 לנהריה");
});
test("a platform is stated only where the station has a single one, never guessed", () => {
  assert.equal(platformsAt({ code: "17068" }).platform, "1");
  assert.equal(platformsAt({ code: "17104" }).platform, undefined);
  assert.match(platformText({ code: "17104" }), /מופיע בשלט.*1, 2, 3, 4, 5/);
  assert.equal(platformText({ code: "nope" }), "הרציף מופיע בשלט בתחנה");
  assert.equal(platformText({ code: "nope", platform: "2" }), "רציף 2");
});
test("a train alert has the board's words and no stop number", () => {
  const { body } = dueAlert({ leg: 0, aboard: false, walkIn: 0, legs: [leg] }, 79100);
  assert.match(body, /חפש בשלט: 22:01 לנהריה/);
  assert.doesNotMatch(body, /17104/);
});
test("a train names every station until getting off", () => {
  assert.equal(viaText({ ...leg, stops: [leg.stops[0], { name: "חדרה" }, { name: "קיסריה" }, leg.stops[1]] }), "עוצרת בדרך: חדרה, קיסריה. יורדים בבנימינה");
  assert.match(viaText(leg), /בלי עצירות/);
});
test("a route by train carries no timetable number", () => {
  const net = loadNet(), date = "2026-12-27";
  const place = (code) => [...net.places.values()].find((p) => p.stops.some((s) => net.stops[s][3] === code));
  const { trips } = route({ from: { id: place("17112").id }, to: { id: place("17096").id }, date, time: "06:40", mode: "train" }, net);
  assert.deepEqual(trips[0].legs.map((l) => l.headsign), ["עתלית", "מודיעין מרכז", "באר שבע מרכז"]);
  assert.ok(trips[0].legs.every((l) => !("number" in l)));
});
test("a newer version loads on every screen and returns to the same one", async () => {
  const app = await readFile(new URL("../src/app.js", import.meta.url), "utf8");
  const check = app.slice(app.indexOf("async function newVersion"), app.indexOf("setInterval(() => { if (!document.hidden) newVersion()"));
  assert.match(check, /setItem\(RESUME[\s\S]*location\.reload\(\)/);
  assert.doesNotMatch(check, /S\.view === "active"/);
});
