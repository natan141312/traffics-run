import { test } from "node:test";
import assert from "node:assert/strict";
import { geocode, toPlaces } from "../server/geocode.mjs";
import { route, stops, BadRequest } from "../engine/service.mjs";

const f = (name, extra = {}) => ({ properties: { name, city: "חיפה", countrycode: "IL", ...extra }, geometry: { coordinates: [35, 32.8] } });

test("places drop transit stops, other countries and repeats", () => {
  const out = toPlaces([f("קניון", { osm_value: "mall" }), f("קניון"), f("תחנה", { osm_value: "bus_stop" }), f("x", { countrycode: "JO" }), f(undefined, { street: "הרצל", housenumber: "5" })]);
  assert.deepEqual(out.map((p) => p.name), ["קניון", "הרצל 5"]);
});

test("a failing geocoder throws and is not cached", async () => {
  await assert.rejects(geocode("abc", async () => ({ ok: false, status: 500 })));
  assert.deepEqual(await geocode("abc", async () => ({ ok: true, json: async () => ({ features: [] }) })), []);
});

test("coordinates outside Israel are refused", () => {
  assert.throws(() => stops({ near: { lat: 90, lon: 34 } }, {}), BadRequest);
  assert.throws(() => route({ from: { lat: 90, lon: 34 }, to: { lat: 32, lon: 34.8 }, date: "2026-12-23", time: "08:00" }, { places: new Map(), days: 30, start: "2026-12-20" }), Error);
});

test("the town typed after a street ranks first, and a busy service is asked again", async () => {
  let calls = 0;
  const fetcher = async () => (++calls === 1 ? { ok: false, status: 503 } : { ok: true, json: async () => ({ features: [f("הרצל", { city: "חדרה" }), f("הרצל", { city: "חיפה" })] }) });
  assert.equal((await geocode("הרצל חיפה", fetcher))[0].detail, "חיפה");
  assert.equal(calls, 2);
});
