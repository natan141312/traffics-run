import test from "node:test";
import assert from "node:assert/strict";
import { prepare, searchPlaces, normalize } from "../engine/net.mjs";
import { beatsWalk, plan, walkOnly } from "../engine/plan.mjs";

const H = 3600;
// stops: [name, city, lat, lon]; lines: { kind, line, stops: [[stop, seconds, flags?]], trips: [[start, mask]] }
function makeNet(stops, lines) {
  const net = { start: "2026-12-21", days: 14, stops: stops.map((s) => [s[0], s[1], ""]), lines: [],
    lat: stops.map((s) => s[2]), lon: stops.map((s) => s[3]), stopKind: stops.map(() => 0), stopWeight: stops.map(() => 1),
    lineStops: [], lineFlags: [], lineArr: [], lineDep: [], stopOff: [0], tripOff: [0], tripStart: [], tripMask: [] };
  for (const l of lines) {
    net.lines.push([l.kind ?? 0, l.line, "אגד", ""]);
    for (const [s, t, f = 0] of l.stops) {
      net.lineStops.push(s); net.lineArr.push(t); net.lineDep.push(t); net.lineFlags.push(f);
      if (l.kind === 1) net.stopKind[s] = 1;
    }
    for (const [t, m] of l.trips) { net.tripStart.push(t); net.tripMask.push(m); }
    net.stopOff.push(net.lineStops.length); net.tripOff.push(net.tripStart.length);
  }
  return prepare(net);
}
const ALL = 0x3fff;
const stops = [["א", "צפת", 32.9, 35.5], ["ב", "עכו", 32.92, 35.08], ["ב רכבת", "", 32.921, 35.081], ["ג", "תל אביב", 32.07, 34.79]];
const at = (net, name) => ({ place: [...net.places.values()].find((p) => p.name === name) });
const ask = (net, a, b, time, extra = {}) => plan(net, { from: at(net, a), to: at(net, b), date: "2026-12-22", time, ...extra });
const busTrain = () => makeNet(stops, [
  { line: "361", stops: [[0, 0], [1, H]], trips: [[8 * H, ALL], [9 * H, ALL]] },
  { kind: 1, line: "", stops: [[2, 0], [3, 1.5 * H]], trips: [[9 * H + 60, ALL], [9.5 * H, ALL], [10.5 * H, ALL]] },
]);

test("bus to train with a walk between, not a train too tight to catch", () => {
  const [j] = ask(busTrain(), "א", "ג", 7.5 * H);
  assert.equal(j.transfers, 1);
  assert.deepEqual(j.legs.map((l) => l.kind), ["bus", "train"]);
  assert.equal(j.legs[1].depart, 9.5 * H);
  assert.ok(j.legs[1].walkBefore > 60);
});

test("mode filters: bus only and train only find no mixed trip", () => {
  assert.deepEqual(ask(busTrain(), "א", "ג", 7 * H, { mode: "moovit" }), []);
  assert.deepEqual(ask(busTrain(), "א", "ג", 7 * H, { mode: "train" }), []);
  assert.equal(ask(busTrain(), "ב רכבת", "ג", 7 * H, { mode: "train" })[0].legs[0].kind, "train");
});

test("later departures are listed too, sorted by arrival, none dominated", () => {
  const js = ask(busTrain(), "א", "ג", 7.5 * H);
  assert.deepEqual(js.map((j) => j.legs[0].depart), [8 * H, 9 * H]);
});

test("a trip of the previous service day running past midnight is found", () => {
  const net = makeNet(stops, [{ line: "1", stops: [[0, 0], [1, H]], trips: [[24.5 * H, 1]] }]); // Monday only
  assert.equal(ask(net, "א", "ב", 0.25 * H)[0].depart, 0.5 * H);
});

test("late evening search reaches the next day's first trip", () => {
  const net = makeNet(stops, [{ line: "1", stops: [[0, 0], [1, H]], trips: [[5 * H, ALL]] }]);
  assert.equal(ask(net, "א", "ב", 23 * H)[0].depart, 29 * H);
});

test("no service that day gives an empty list", () => {
  const net = makeNet(stops, [{ line: "1", stops: [[0, 0], [1, H]], trips: [[8 * H, 1 << 5]] }]);
  assert.deepEqual(ask(net, "א", "ב", 7 * H), []);
});

test("does not get off where drop-off is not allowed, nor board where pickup is not", () => {
  const line = (a, b) => makeNet(stops, [{ line: "1", stops: [[0, 0, a], [1, H, b]], trips: [[8 * H, ALL]] }]);
  assert.deepEqual(ask(line(0, 2), "א", "ב", 7 * H), []);
  assert.deepEqual(ask(line(1, 0), "א", "ב", 7 * H), []);
  assert.equal(ask(line(0, 0), "א", "ב", 7 * H).length, 1);
});

test("search: duplicate names stay apart by city, spelling variants match", () => {
  const net = makeNet([["ת. מרכזית/רציפים", "עפולה", 32.6, 35.3], ["הרצל/ויצמן", "חולון", 32, 34.7], ["הרצל/ויצמן", "רחובות", 31.9, 34.8],
    ["ז'בוטינסקי", "רמת גן", 32.08, 34.81]], []);
  assert.deepEqual(searchPlaces(net, "הרצל").map((p) => p.city), ["חולון", "רחובות"]);
  assert.equal(searchPlaces(net, "הרצל רחובות").length, 1);
  assert.equal(searchPlaces(net, "תחנה מרכזית עפולה").length, 1);
  assert.equal(searchPlaces(net, "תחנה המרכזית").length, 1);
  assert.equal(searchPlaces(net, "זבוטינסקי").length, 1);
  assert.equal(normalize("חולון"), normalize("חולונ"));
  assert.deepEqual(searchPlaces(net, "  "), []);
});

const towns = [...stops, ["ד", "תל אביב", 32.071, 34.791], ["ה", "יפו", 32.05, 34.75]];
const hybridNet = (trains = [[9.5 * H, ALL], [10.5 * H, ALL]]) => makeNet(towns, [
  { line: "361", stops: [[0, 0], [1, H]], trips: [[7 * H, ALL], [8 * H, ALL], [9 * H, ALL]] },
  { kind: 1, line: "", stops: [[2, 0], [3, 1.5 * H]], trips: trains },
  { line: "18", stops: [[4, 0], [5, 600]], trips: [[11.25 * H, ALL], [12.25 * H, ALL]] },
  { line: "846", stops: [[0, 0], [5, 2.5 * H]], trips: [[7.25 * H, ALL]] }, // direct bus, arrives first
]);

const railTrip = (js) => js.find((j) => j.legs.some((l) => l.kind === "train"));

test("hybrid: the fastest way comes first, and the route with a train stays on the list", () => {
  const js = ask(hybridNet(), "א", "ה", 7 * H);
  assert.deepEqual(js[0].legs.map((l) => l.line), ["846"]);
  const j = railTrip(js);
  assert.deepEqual(j.legs.map((l) => l.line || l.kind), ["361", "train", "18"]);
  assert.equal(j.legs.at(-1).stops.at(-1).name, "ה");
});

test("hybrid leaves as late as the same train allows", () => {
  assert.equal(railTrip(ask(hybridNet(), "א", "ה", 7 * H)).depart, 8 * H);
});

test("hybrid without a train that day still gives a full route by bus", () => {
  const js = ask(hybridNet([[9.5 * H, 1 << 9]]), "א", "ה", 7 * H);
  assert.deepEqual(js[0].legs.map((l) => l.line), ["846"]);
});

test("bus mode never includes a train", () => {
  assert.deepEqual(ask(hybridNet(), "א", "ה", 7 * H, { mode: "moovit" })[0].legs.map((l) => l.line), ["846"]);
});

test("a short walk is offered, a long one only when it beats every ride", () => {
  const net = makeNet(stops, []), a = { lat: 32.0753, lon: 34.7748 };
  const near = walkOnly(net, a, { lat: 32.079, lon: 34.7765 }, 8 * H, [{ arrive: 9 * H }]);
  assert.equal(Math.round(near.seconds / 60), 8);
  assert.equal(near.first, true);
  assert.equal(walkOnly(net, a, { lat: 32.079, lon: 34.7765 }, 8 * H, [{ arrive: 8 * H + 240 }]).first, false);
  const far = { lat: 32.105, lon: 34.78 }; // about 57 minutes
  assert.equal(walkOnly(net, a, far, 8 * H, [{ arrive: 8.5 * H }]), null);
  assert.equal(walkOnly(net, a, far, 8 * H, []).first, true);
  assert.equal(walkOnly(net, a, { lat: 32.8, lon: 35 }, 8 * H, []), null);
});

test("a ride far longer than the walk is dropped", () => {
  assert.equal(beatsWalk({ seconds: 460 })({ depart: 0, arrive: 2460 }), false);
  assert.equal(beatsWalk({ seconds: 460 })({ depart: 0, arrive: 600 }), true);
  assert.equal(beatsWalk(null)({ depart: 0, arrive: 9999 }), true);
});
