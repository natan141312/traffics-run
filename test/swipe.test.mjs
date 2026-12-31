import test from "node:test";
import assert from "node:assert/strict";
import { dragOffset, swipeDecision, withoutIndex } from "../src/swipe.js";

test("a long swipe to the right deletes", () => {
  assert.equal(swipeDecision(200, 10, 360), "delete");
  assert.equal(swipeDecision(126, 0, 360), "delete");
});

test("a short swipe, a swipe to the left or a scroll keeps the row", () => {
  assert.equal(swipeDecision(60, 0, 360), "stay");
  assert.equal(swipeDecision(-200, 0, 360), "stay");
  assert.equal(swipeDecision(150, 140, 360), "stay");
  assert.equal(swipeDecision(0, 300, 360), "stay");
});

test("on a narrow row the distance never drops below 80 pixels", () => {
  assert.equal(swipeDecision(79, 0, 100), "stay");
  assert.equal(swipeDecision(80, 0, 100), "delete");
});

test("the row follows the finger only to the right and only sideways", () => {
  assert.equal(dragOffset(50, 5), 50);
  assert.equal(dragOffset(-50, 0), 0);
  assert.equal(dragOffset(20, 40), 0);
});

test("deleting one search keeps the others in order", () => {
  const list = [{ to: "א" }, { to: "ב" }, { to: "ג" }];
  assert.deepEqual(withoutIndex(list, "1"), [{ to: "א" }, { to: "ג" }]);
  assert.deepEqual(withoutIndex(list, 5), list);
  assert.equal(list.length, 3, "the stored list is not changed in place");
});
