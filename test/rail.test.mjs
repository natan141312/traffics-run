import test from "node:test";
import assert from "node:assert/strict";
import { onBoard, platformsAt, platformText } from "../src/rail.js";
import { dueAlert } from "../src/alerts.js";

const leg = { kind: "train", headsign: "נהריה", number: "6914", depart: 79260, arrive: 82000, stops: [{ name: "תל אביב ההגנה", code: "17104" }, { name: "בנימינה", code: "1" }] };

test("a train is named the way the board names it, also in trips stored without its number", () => {
  assert.equal(onBoard(leg), "22:01 לנהריה, רכבת 6914");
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
