import test from "node:test";
import assert from "node:assert/strict";
import { locate, quiet, readAt, refusal } from "../src/gps.js";

const leg = { stops: [{ lat: 32, lon: 34.8, time: 100 }, { lat: 32.01, lon: 34.8, time: 200 }, { lat: 32.02, lon: 34.8, time: 400 }] };
const fix = (lat, lon, extra) => ({ lat, lon, accuracy: 20, at: 1000, ...extra });

test("half way between two stops is half way between their times", () => {
  assert.equal(Math.round(locate(leg, fix(32.015, 34.8), 1000).time), 300);
});
test("a fix that cannot be trusted gives a reason, never a place", () => {
  assert.equal(locate(leg, fix(32.015, 34.9), 1000).why, "far");
  assert.equal(locate(leg, fix(32.015, 34.8, { accuracy: 2000 }), 1000).why, "inaccurate");
  assert.equal(locate(leg, fix(32.015, 34.8), 90000).why, "stale");
  assert.equal(locate(leg, null, 1000).why, "waiting");
  assert.equal(locate({ stops: [{ time: 1 }, { time: 2 }] }, fix(32, 34.8), 1000).why, "no-route");
});
test("a reading is as old as it says, also when the phone counts from 2001", () => {
  const now = Date.UTC(2026, 11, 24);
  assert.equal(readAt(now - 30000, now), now - 30000);
  assert.equal(readAt(now - 978307200000 - 30000, now), now - 30000);
  assert.equal(readAt(5, now), now);
});
test("a denial around leaving the app does not switch the position off, a person's no does", () => {
  assert.equal(refusal({ ran: true, took: 90000, known: true }), "moment");
  assert.equal(refusal({ ran: false, took: 20, known: true }), "moment");
  assert.equal(refusal({ ran: false, took: 3000, known: true }), "refused");
  assert.equal(refusal({ ran: false, took: 20, known: false }), "refused");
});
test("silence is asked about after 5 seconds and restarted after 15", () => {
  assert.deepEqual([4000, 6000, 16000].map(quiet), [null, "ask", "restart"]);
});
