import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BadRequest, departures, handler, lines, route, stops } from "../engine/service.mjs";
import { parseNet } from "../engine/net.mjs";

// Runs against the shipped schedule file, on a Monday to Wednesday inside its window.
const net = parseNet(readFileSync("data/net.bin.gz"));
let ms = Date.parse(net.start) + 2 * 864e5;
while (![1, 2, 3].includes(new Date(ms).getUTCDay())) ms += 864e5;
const date = new Date(ms).toISOString().slice(0, 10);
const place = (q, mode) => stops({ q, mode }, net).places[0].id;

function wholeDay(id) {
  const all = [];
  for (let after = 0; after !== null;) {
    const page = departures({ id, date, after }, net);
    assert.ok(page.departures.every((d) => d.time >= after));
    all.push(...page.departures);
    after = page.next;
  }
  return all;
}

test("paging through a day gives every departure once, in order", () => {
  const all = wholeDay(place("תחנה מרכזית חיפה"));
  assert.ok(all.length > 100);
  all.reduce((a, b) => (assert.ok(b.time >= a.time), b));
  assert.equal(new Set(all.map((d) => JSON.stringify(d))).size, all.length);
  assert.ok(all.some((d) => d.time >= 86400), "night trips close the day");
});

test("a planner leg's boarding time is on that stop's board", () => {
  const from = place("עכו", "train"), to = place("השלום", "train");
  const leg = route({ from: { id: from }, to: { id: to }, date, time: "08:00", mode: "train" }, net).trips[0].legs[0];
  const row = departures({ id: from, date, after: leg.depart }, net).departures.find((d) => d.time === leg.depart);
  assert.equal(row.kind, "train");
  assert.ok(row.train && !/^\d+$/.test(row.to), "the destination is a station, the number is the train");
});

test("a line number lists each city's line apart, and one direction has stops and times", () => {
  const found = lines({ q: "1" }, net);
  assert.ok(new Set(found.lines.map((l) => l.from.split(", ").pop())).size > 5);
  const one = lines({ q: "480" }, net).lines[0];
  const info = lines({ line: one.id, date }, net);
  assert.ok(info.stops.length > 1 && info.times.length > 0 && info.variants[0].trips === info.times.length);
  assert.equal(info.stops[0].after, 0);
  info.stops.reduce((a, b) => (assert.ok(b.after >= a.after), b));
  assert.ok(net.places.has(info.stops[0].id));
  assert.ok(lines({ q: "480 ירושלים" }, net).lines.length > 0);
  assert.deepEqual(lines({ q: "קו 480" }, net), lines({ q: "480" }, net));
});

test("outside the schedule's dates nothing is invented", () => {
  const out = departures({ id: place("תחנה מרכזית חיפה"), date: "2031-01-01" }, net);
  assert.equal(out.outOfRange, true);
  assert.deepEqual(out.departures, []);
});

test("bad input is rejected", () => {
  const id = place("תחנה מרכזית חיפה");
  for (const body of [{}, { id: "x" }, { id, date: "soon" }, { id, after: -1 }, { id, after: 1.5 }]) assert.throws(() => departures(body, net), BadRequest);
  for (const body of [{}, { q: "" }, { q: "1".repeat(61) }, { line: -1 }, { line: 1e9 }, { line: 0, variant: -1 }, { line: 0, date: "x" }]) assert.throws(() => lines(body, net), BadRequest);
});

test("the new api routes are rate limited", () => {
  for (const run of [departures, lines]) {
    const call = handler(run);
    let status;
    const res = { setHeader() {}, status(code) { status = code; return this; }, json() {} };
    for (let i = 0; i < 241; i++) call({ method: "POST", body: {}, headers: { "x-real-ip": "1.2.3.4" } }, res);
    assert.equal(status, 429);
  }
});
