import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BadRequest, israelNow, route, stops } from "../engine/service.mjs";
import { parseNet } from "../engine/net.mjs";

// Runs against the shipped schedule file, on a date inside its window.
const net = parseNet(readFileSync("data/net.bin.gz"));
// A Monday to Wednesday: there is no service to test against on Shabbat.
let day = Date.parse(net.start) + 2 * 864e5;
while (![1, 2, 3].includes(new Date(day).getUTCDay())) day += 864e5;
const date = new Date(day).toISOString().slice(0, 10);
const id = (q, mode) => ({ id: stops({ q, mode }, net).places[0].id });

test("station search puts the railway station first", () => {
  assert.equal(stops({ q: "עכו" }, net).places[0].train, true);
  assert.ok(stops({ q: "עכו", mode: "train" }, net).places.every((p) => p.train));
});

test("train mode returns only trains, in order, inside the asked time", () => {
  const { trips } = route({ from: id("עכו", "train"), to: id("השלום", "train"), date, time: "08:00", mode: "train" }, net);
  assert.ok(trips.length > 0);
  for (const t of trips) {
    assert.ok(t.depart >= 8 * 3600 && t.legs.every((l) => l.kind === "train"));
    for (const l of t.legs) l.stops.reduce((a, b) => (assert.ok(b.time >= a.time), b));
  }
});

test("every change leaves at least three minutes plus the walk", () => {
  const { trips } = route({ from: id("תחנה מרכזית צפת"), to: id("באר שבע מרכז"), date, time: "08:00" }, net);
  assert.ok(trips.length > 0);
  for (const t of trips) t.legs.slice(1).forEach((l, i) => assert.ok(l.depart - t.legs[i].arrive >= 180 + l.walkBefore));
});

test("a date outside the schedule window is reported, not guessed", () => {
  const r = route({ from: id("עכו"), to: id("השלום"), date: "2031-01-01", time: "08:00" }, net);
  assert.deepEqual([r.outOfRange, r.trips], [true, []]);
});

test("bad input is refused", () => {
  const ok = id("עכו");
  for (const bad of [{ from: ok, to: { id: "nope" } }, { from: ok, to: ok, mode: "constructor" }, { from: ok, to: ok, date, time: "25:00" }, { from: { lat: 999, lon: 1 }, to: ok }]) {
    assert.throws(() => route(bad, net), BadRequest);
  }
  assert.throws(() => stops({}, net), BadRequest);
});

test("the clock is Israel's, whatever the server's zone", () => {
  assert.deepEqual(israelNow(new Date("2026-12-22T22:30:00Z")), { date: "2026-12-23", time: 30 * 60 });
});

test("Safed to a street in Tel Aviv: bus, train, bus as one unbroken route", () => {
  const { trips } = route({ from: id("תחנה מרכזית צפת"), to: id("כיכר דיזנגוף"), date, time: "08:00" }, net);
  assert.equal(trips[0].arrive, Math.min(...trips.map((t) => t.arrive)));
  const kinds = trips.map((t) => t.legs.map((l) => l.kind)).find((k) => k.includes("train"));
  assert.equal(kinds[0], "bus");
  assert.equal(kinds.at(-1), "bus");
});

test("a few hundred metres: walking is offered first, and no train tour", () => {
  const { trips, walk } = route({ from: { lat: 32.0753, lon: 34.7748 }, to: { lat: 32.079, lon: 34.7765 }, date, time: "08:00" }, net);
  assert.equal(Math.round(walk.seconds / 60), 8);
  assert.ok(walk.first);
  assert.ok(trips.every((t) => t.arrive - t.depart <= walk.seconds * 2 + 600));
});

test("every stop in a real route carries the number on its sign", () => {
  assert.ok(net.stops.every(([, , , code]) => /^\d+$/.test(code)));
});

test("the route carries stop numbers", () => {
  const { trips } = route({ from: id("עכו", "train"), to: id("השלום", "train"), date, time: "08:00", mode: "train" }, net);
  assert.ok(trips[0].legs.every((l) => l.stops.every((s) => /^\d+$/.test(s.code))));
});
