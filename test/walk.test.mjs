import test from "node:test";
import assert from "node:assert/strict";
import { compassHeading, distanceText, mapsLink, side, towards, turnTo } from "../src/walk.js";

const here = { lat: 32, lon: 34.8 };

test("distance and bearing to a stop", () => {
  const north = towards(here, { lat: 32.001, lon: 34.8 });
  assert.ok(Math.abs(north.metres - 111) < 1);
  assert.equal(side(north.bearing), "צפון");
  assert.equal(side(towards(here, { lat: 32, lon: 34.801 }).bearing), "מזרח");
  assert.equal(side(towards(here, { lat: 31.999, lon: 34.799 }).bearing), "דרום־מערב");
  assert.equal(side(350), "צפון");
});

test("distance text", () => {
  assert.equal(distanceText(3), "5 מ׳");
  assert.equal(distanceText(232), "230 מ׳");
  assert.equal(distanceText(1540), "1.5 ק״מ");
});

test("only a real compass gives a heading", () => {
  assert.equal(compassHeading({ webkitCompassHeading: 90, webkitCompassAccuracy: 10 }), 90);
  assert.equal(compassHeading({ webkitCompassHeading: 90, webkitCompassAccuracy: -1 }), null);
  assert.equal(compassHeading({ absolute: true, alpha: 90 }), 270);
  assert.equal(compassHeading({ absolute: true, alpha: 90 }, 90), 0);
  assert.equal(compassHeading({ absolute: false, alpha: 90 }), null);
});

test("the arrow turns the short way round", () => {
  assert.equal(turnTo(359, 1), 361);
  assert.equal(turnTo(1, 359), -1);
  assert.equal(turnTo(720, 90), 810);
});

test("the Google Maps link carries only the stop", () => {
  assert.equal(mapsLink({ lat: 32.1, lon: 34.9 }), "https://www.google.com/maps/dir/?api=1&destination=32.1%2C34.9&travelmode=walking");
});
