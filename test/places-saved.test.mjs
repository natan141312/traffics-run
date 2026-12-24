import test from "node:test";
import assert from "node:assert/strict";
import { addRecent, matching, mergePlaces, putPlace } from "../src/places.js";

const a = { lat: 32.1, lon: 34.8, label: "הרצל 1, חיפה" }, b = { id: "x|y", label: "תחנה" };

test("one home and one work, replaced in place", () => {
  let list = putPlace([], { kind: "home", place: a });
  list = putPlace(list, { kind: "other", name: " סבתא ", place: b });
  list = putPlace(list, { kind: "home", place: b });
  assert.deepEqual(list.map((p) => [p.name, p.place.label]), [["בית", "תחנה"], ["סבתא", "תחנה"]]);
});
test("editing keeps the position, and turning a place into home leaves one home", () => {
  let list = putPlace(putPlace([], { kind: "home", place: a }), { kind: "other", name: "ג", place: b });
  assert.deepEqual(putPlace(list, { kind: "other", name: "חדש", place: a }, 1).map((p) => p.name), ["בית", "חדש"]);
  list = putPlace(list, { kind: "home", place: b }, 1);
  assert.deepEqual(list.map((p) => [p.kind, p.place.label]), [["home", "תחנה"]]);
});
test("places saved before signing in join the account's, which win", () => {
  const own = putPlace([], { kind: "home", place: a });
  const guest = putPlace(putPlace([], { kind: "home", place: b }), { kind: "work", place: b });
  assert.deepEqual(mergePlaces(own, guest).map((p) => p.place.label), ["הרצל 1, חיפה", "תחנה"]);
});
test("recent searches keep addresses but never the person's position", () => {
  const here = { lat: 1, lon: 2, label: "המיקום שלי" };
  assert.deepEqual(addRecent([], here, a, "המיקום שלי"), []);
  const list = addRecent(addRecent([], a, b, "המיקום שלי"), a, b, "המיקום שלי");
  assert.equal(list.length, 1);
});
test("favourites are found by name", () => {
  const list = putPlace([], { kind: "home", place: a });
  assert.equal(matching(list, "בי").length, 1);
  assert.equal(matching(list, "חי").length, 0);
});
