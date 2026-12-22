import test from "node:test";
import assert from "node:assert/strict";
import "../src/theme.js";
const { sun, themeAt } = globalThis.trSun;
const at = (s) => Date.parse(s);
const near = (ms, s) => assert.ok(Math.abs(ms - at(s)) < 5 * 6e4, `${new Date(ms).toISOString()} should be near ${s}`);

test("sunrise and sunset match Israel in winter and summer", () => {
  const w = sun(at("2026-12-22T12:00+02:00")), s = sun(at("2026-06-21T12:00+03:00"));
  near(w.rise, "2026-12-22T06:35+02:00"); near(w.set, "2026-12-22T16:40+02:00");
  near(s.rise, "2026-06-21T05:34+03:00"); near(s.set, "2026-06-21T19:48+03:00");
});
test("the same evening hour is night in winter and day in summer", () => {
  assert.equal(themeAt(at("2026-12-22T18:00+02:00")).theme, "night");
  assert.equal(themeAt(at("2026-06-21T18:00+03:00")).theme, "day");
});
test("every minute of a year has one theme, two switches a day, and a future switch time", () => {
  let last, switches = 0;
  for (let t = at("2026-01-01T12:00+02:00"), end = t + 365 * 864e5; t < end; t += 6e4) {
    const { theme, until } = themeAt(t);
    assert.ok(until > t && until - t < 15 * 36e5);
    assert.notEqual(themeAt(until + 1000).theme, theme);
    if (last && theme !== last) switches++;
    last = theme;
  }
  assert.equal(switches, 730);
});
