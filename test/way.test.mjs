import test from "node:test";
import assert from "node:assert/strict";
import { platformsOf, toRoute, walkRoute, stopsAround } from "../server/walk.mjs";
import { along, atStop, nextStep, waitText, wrongStop } from "../src/walk.js";
import { fit, pixel, tiles } from "../src/map.js";
import { loadNet } from "../engine/service.mjs";
import { access } from "../engine/plan.mjs";

const step = (type, distance, modifier, name = "") => ({ distance, name, maneuver: { type, modifier, location: [34.8, 32] } });
const osrm = { code: "Ok", routes: [{ distance: 300.4, duration: 240, geometry: { coordinates: [[34.8, 32], [34.8, 32.002], [34.801, 32.002]] }, legs: [{ steps: [step("depart", 220, "", "הרצל"), step("turn", 80, "right", "ויצמן"), step("arrive", 0)] }] }] };

test("the street route becomes points and Hebrew instructions with their distance", () => {
  const r = toRoute(osrm);
  assert.deepEqual(r.points[1], [32.002, 34.8]);
  assert.deepEqual(r.steps.map((s) => [s.text, s.at]), [["התחילו ללכת בהרצל", 0], ["פנו ימינה לויצמן", 220], ["הגעתם לתחנה", 300]]);
  assert.throws(() => toRoute({ code: "NoRoute" }));
});

test("progress on the route: done, left, off it, and the next turn", () => {
  const r = toRoute(osrm), on = along(r.points, { lat: 32.001, lon: 34.80002 });
  assert.ok(Math.abs(on.done - 111) < 2 && on.off < 3 && Math.abs(on.left - 206) < 3);
  assert.equal(nextStep(r.steps, on.done).text, "פנו ימינה לויצמן");
  assert.ok(along(r.points, { lat: 32.001, lon: 34.803 }).off > 150);
});

test("the same start is asked once", async () => {
  let asked = 0;
  const fetcher = async () => { asked++; return { ok: true, json: async () => osrm }; };
  const go = (lat) => walkRoute({ lat, lon: 34.8 }, { lat: 32.002, lon: 34.801 }, { fetcher });
  await go(32); await go(32.00001);
  assert.equal(asked, 1);
});

test("standing at the stop across the street is told apart, but not with a poor reading", () => {
  const stop = { lat: 32, lon: 34.8 }, across = { code: "2", lat: 32.0004, lon: 34.8 };
  assert.equal(wrongStop({ lat: 32.00038, lon: 34.8, accuracy: 10 }, stop, [across]).code, "2");
  assert.equal(wrongStop({ lat: 32.00002, lon: 34.8, accuracy: 10 }, stop, [across]), null);
  assert.equal(wrongStop({ lat: 32.00038, lon: 34.8, accuracy: 60 }, stop, [across]), null);
});

test("stops around the right one do not include it", () => {
  const net = loadNet(), i = net.stops.findIndex((s) => s[3] === "20698"), to = { lat: net.lat[i], lon: net.lon[i] };
  const codes = stopsAround(net, "20698", to).map((s) => s.code);
  assert.ok(codes.includes("20697") && !codes.includes("20698"));
});

test("the map frame holds every point, and tiles cover it", () => {
  const pts = [{ lat: 32.0853, lon: 34.7806 }, { lat: 32.087, lon: 34.783 }], f = fit(pts, 340, 240);
  for (const p of pts) { const [x, y] = pixel(p, f.zoom); assert.ok(x - f.left >= 30 && x - f.left <= 310 && y - f.top >= 30 && y - f.top <= 210); }
  assert.ok(tiles(f, 340, 240).length <= 9);
  assert.match(tiles(f, 340, 240)[0].url, /^https:\/\/tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/);
});

test("a stop far from the others of its name costs the walk to it", () => {
  const net = loadNet(), place = net.places.get("רבי יהודה הנשיא/רבן יוחנן בן זכאי|אלעד");
  const costs = place.stops.map((s) => access(net, { place }, "moovit").get(s)).sort((a, b) => a - b);
  assert.equal(costs[0], 0);
  assert.ok(costs.at(-1) > 1200, "1.6 km is not a zero-minute walk");
});

test("on arrival: wait here at a street stop, the floor and platform in a station, and no invented train platform", () => {
  const bus = { kind: "bus", line: "959", headsign: "טבריה" };
  assert.deepEqual(atStop(bus, { name: "הרצל", code: "123", platform: "" }).facts, ["תחנה 123", "קו 959 לכיוון טבריה"]);
  const inside = atStop(bus, { name: "ת. מרכזית ירושלים קומה 3/רציפים", code: "4170", platform: "20" });
  assert.equal(inside.title, "הגעת לתחנה. עכשיו לקומה 3, רציף 20");
  assert.match(inside.how, /אין מפה של פנים התחנה/);
  assert.match(atStop({ kind: "train", headsign: "נהריה" }, { name: "בנימינה", platform: "" }).how, /לא מופיע בנתונים/);
});

test("train platforms have their own numbered places near the station", () => {
  const net = loadNet(), i = net.stops.findIndex((s, n) => net.stopKind[n] === 1 && platformsOf(s[3]).length > 1);
  for (const p of platformsOf(net.stops[i][3])) assert.ok(/^\d{1,2}(-\d{1,2})*$/.test(p.ref) && Math.abs(p.lat - net.lat[i]) < 0.004);
  assert.deepEqual(platformsOf("none"), []);
});

test("waiting at the stop says when the ride comes, and says now", () => {
  assert.equal(waitText("בעוד 4 דק׳"), "מגיע בעוד 4 דק׳");
  assert.equal(waitText("עכשיו"), "מגיע עכשיו");
});
