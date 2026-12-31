import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { arrivals, forget, parseSiri } from "../server/live.mjs";
import { delayAt, endsKey, findRides, midnight } from "../server/ride.mjs";
import { loadNet } from "../engine/service.mjs";
import { byPhone, compare, liveTarget, missedChange, sourceText, withLive } from "../src/live.js";
import { dueAlert } from "../src/alerts.js";
import handler from "../api/live.js";

const DATE = "2026-12-24", MID = Date.parse("2026-12-23T22:00:00Z");
const at = (h, m = 0, s = 0) => h * 3600 + m * 60 + s;
const ms = (sec) => MID + sec * 1000;
const iso = (sec) => new Date(ms(sec)).toISOString();
beforeEach(forget);

// A real ride of the schedule file: line 959 from Jerusalem at 19:20, and its stops.
const TRIP = { line: "959", operator: "אגד", start: at(19, 20), date: DATE, stop: "58124" };
const ride = findRides(loadNet(), TRIP)[0];

test("the service day starts at midnight in Israel, winter and summer", () => {
  assert.equal(midnight(DATE), MID);
  assert.equal(midnight("2026-07-01"), Date.parse("2026-06-30T21:00:00Z"));
});

test("a ride is found by line, operator, start and stop, and not at an hour it does not run", () => {
  assert.equal(ride.stops[0].time, TRIP.start);
  assert.match(ride.key, /^אגד\|959\|/);
  assert.deepEqual(findRides(loadNet(), { ...TRIP, start: TRIP.start + 60 }), []);
  assert.deepEqual(findRides(loadNet(), { ...TRIP, stop: "1" }), []);
  assert.equal(endsKey("א", "5", 'בי"ח'), endsKey("א", "5", "בי''ח"));
});

test("the delay is the time of the position against the timetable there", () => {
  const stops = [0, 1, 2, 3].map((i) => ({ lat: 32, lon: 34.8 + i * 0.01, time: 1000 + i * 100 }));
  const near = (lon, sec) => delayAt(stops, 2, { lat: 32.0002, lon, at: sec });
  assert.equal(Math.round(near(34.815, 1450).delay), 300);
  assert.equal(near(34.815, 1450).passed, false);
  assert.equal(near(34.825, 1450).passed, true);
  assert.equal(near(34.8, 700).delay, 0, "waiting at the first stop is not early");
  assert.equal(delayAt(stops, 2, { lat: 32.02, lon: 34.815, at: 1450 }), null, "off the route");
  assert.equal(near(34.815, 90000), null, "not a possible delay");
});

const bus = (index, late, seen) => ({ lat: ride.stops[index].lat, lon: ride.stops[index].lon, recorded_at_time: iso(seen ?? ride.stops[index].time + late) });
const stride = (row, log = []) => async (url) => { log.push(new URL(url)); return { ok: true, json: async () => (row ? [row] : []) }; };

test("the bus position moves the arrival, one question serves everybody for 30 seconds", async () => {
  const log = [], now = ms(ride.stops[10].time + 480 + 120), options = { env: {}, net: loadNet, fetcher: stride(bus(10, 480), log), now };
  const r = await arrivals(TRIP, options);
  assert.equal(r.source, "position");
  assert.equal(r.arrivals[0].passed, false);
  assert.ok(Math.abs(r.arrivals[0].expected - ms(ride.stops[ride.at].time + 480)) < 30000);
  await arrivals(TRIP, { ...options, now: now + 20000 });
  assert.equal(log.length, 1);
  await arrivals(TRIP, { ...options, now: now + 40000 });
  assert.equal(log.length, 2);
  assert.equal(log[0].searchParams.get("siri_routes__line_ref"), "15826");
  assert.equal(log[0].searchParams.get("siri_rides__scheduled_start_time_from"), iso(TRIP.start));
});

test("an old position, one from the future, none, or a failure are never called live", async () => {
  const seen = ride.stops[10].time, ask = (row, now) => { forget(); return arrivals(TRIP, { env: {}, net: loadNet, fetcher: stride(row), now: ms(now) }); };
  assert.equal((await ask(bus(10, 0), seen + 300)).live, true);
  assert.deepEqual(await ask(bus(10, 0), seen + 420), { live: false, reason: "no-report" });
  assert.deepEqual(await ask(bus(10, 0), seen - 600), { live: false, reason: "no-report" });
  assert.deepEqual(await ask(null, seen), { live: false, reason: "no-report" });
  forget();
  assert.deepEqual(await arrivals(TRIP, { env: {}, net: loadNet, fetcher: async () => ({ ok: false, status: 500 }), now: ms(seen) }), { live: false, reason: "unavailable" });
  assert.deepEqual(await arrivals(TRIP, { env: { LIVE_STRIDE: "off" }, net: loadNet }), { live: false, reason: "not-connected" });
});

const visit = (line, expected, extra = {}) => ({ RecordedAtTime: iso(at(18, 59)), MonitoredVehicleJourney: { PublishedLineName: line, VehicleRef: "7", OriginAimedDepartureTime: iso(at(18)), MonitoredCall: { ExpectedArrivalTime: iso(expected) }, ...extra } });
const siri = (...v) => ({ Siri: { ServiceDelivery: { StopMonitoringDelivery: [{ MonitoredStopVisit: v }] } } });

test("with the Ministry's key its answer comes first, and the positions are the fallback", async () => {
  assert.deepEqual(parseSiri(siri(visit("480", at(19, 9)), visit("18", at(19, 2)), { MonitoredVehicleJourney: { MonitoredCall: {} } })).map((r) => r.line), ["18", "480"]);
  assert.deepEqual(parseSiri(null), []);
  const env = { MOT_SIRI_KEY: "k", MOT_SIRI_URL: "https://siri.test/sm" }, asked = [];
  const good = async (url) => { asked.push(new URL(url)); return { ok: true, json: async () => siri(visit("959", at(19, 8)), visit("5", at(19, 1)), visit("959", at(19, 20), { VehicleRef: undefined })) }; };
  const r = await arrivals(TRIP, { env, net: loadNet, fetcher: good, now: ms(at(19)) });
  assert.equal(r.source, "mot");
  assert.deepEqual(r.arrivals, [{ expected: ms(at(19, 8)), start: ms(at(18)), seen: ms(at(18, 59)) }]);
  assert.equal(asked[0].searchParams.get("MonitoringRef"), TRIP.stop);
  forget();
  const now = ms(ride.stops[10].time + 60), split = async (url) => (new URL(url).host === "siri.test" ? { ok: false, status: 403 } : stride(bus(10, 0))(url));
  assert.equal((await arrivals(TRIP, { env, net: loadNet, fetcher: split, now })).source, "position");
});

test("the endpoint refuses anything that is not a ride", async () => {
  const call = (body, method = "POST") => new Promise((done) => {
    const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(b) { done({ code: this.code, body: b }); } };
    handler({ method, body, headers: {}, socket: {} }, res);
  });
  for (const bad of [undefined, {}, { ...TRIP, stop: "../x" }, { ...TRIP, start: "5" }, { ...TRIP, date: "x" }, { ...TRIP, line: "" }]) assert.equal((await call(bad)).code, 400);
  assert.equal((await call(TRIP, "GET")).code, 405);
});

const stops = (...times) => times.map((time, i) => ({ name: `s${i}`, code: `${i + 1}`, time }));
const trip = (marks = {}) => ({
  date: DATE, from: { label: "א" }, to: { label: "ב" }, walkIn: 0, walkOut: 120, leg: 0, aboard: false, depart: at(19, 10), arrive: at(19, 52),
  legs: [
    { kind: "bus", line: "959", operator: "אגד", start: at(18), depart: at(19, 10), arrive: at(19, 30), stops: stops(at(19, 10), at(19, 20), at(19, 30)) },
    { kind: "bus", line: "5", operator: "דן", start: at(19, 30), depart: at(19, 36), arrive: at(19, 50), walkBefore: 60, stops: stops(at(19, 36), at(19, 50)) },
  ], ...marks,
});
const answer = (expected, extra = {}) => ({ live: true, source: "position", arrivals: [{ start: ms(at(18)), expected: ms(expected), seen: ms(at(18, 58)), ...extra }] });
const found = (t, a, now = at(19)) => compare(a, liveTarget(t), MID, ms(now));

test("the owner's rule: equal times keep the timetable, different times show the source", () => {
  assert.equal(found(trip(), answer(at(19, 10, 40))).state, "same");
  const f = found(trip(), answer(at(19, 8)));
  assert.equal(f.state, "changed");
  assert.equal(withLive(trip(), f).legs[0].depart, at(19, 8));
  assert.equal(sourceText(f, "19:10"), "לפי מיקום האוטובוס, נמדד ב־18:58. בלוח: 19:10");
  assert.equal(withLive(trip(), found(trip(), answer(at(19, 10)))).legs[0].depart, at(19, 10));
});

test("another ride, an old answer, or no answer leave the timetable, and the screen says which", () => {
  assert.equal(found(trip(), answer(at(19, 8), { start: ms(at(18, 20)) })).state, "missing");
  assert.equal(found(trip(), answer(at(19, 20)), at(19, 5)).state, "missing");
  assert.equal(found(trip(), { live: false, reason: "unavailable" }).state, "none");
  assert.equal(found(trip(), null).state, "none");
  assert.equal(found(trip(), answer(at(18, 59), { passed: true })).state, "passed");
  assert.equal(liveTarget({ ...trip(), legs: [{ ...trip().legs[0], kind: "train" }] }), null);
  const old = trip(); delete old.legs[0].start;
  assert.equal(liveTarget(old), null);
});

test("a late bus moves the whole ride, warns about the change, and never touches the stored trip", () => {
  const t = trip(), now = withLive(t, found(t, answer(at(19, 18))));
  assert.deepEqual(now.legs[0].stops.map((s) => s.time), [at(19, 18), at(19, 28), at(19, 38)]);
  assert.equal(missedChange(now).line, "5");
  assert.equal(now.arrive, t.arrive);
  assert.equal(t.legs[0].depart, at(19, 10));
  assert.equal(missedChange(withLive(t, found(t, answer(at(19, 12))))), null);
  const last = trip({ leg: 1, aboard: true });
  const end = withLive(last, compare({ live: true, source: "position", arrivals: [{ start: ms(at(19, 30)), expected: ms(at(19, 55)), seen: ms(at(19, 40)) }] }, liveTarget(last), MID, ms(at(19, 41))));
  assert.equal(end.arrive, at(19, 57));
  assert.equal(end.legs[1].depart, at(19, 36));
});

test("alerts follow the live time and say so", () => {
  const t = withLive(trip(), found(trip(), answer(at(19, 18))));
  assert.equal(dueAlert(t, at(19, 10)), null);
  assert.match(dueAlert(t, at(19, 14)).body, /ב־19:18 לפי זמן אמת/);
  assert.match(dueAlert(trip(), at(19, 6)).body, /לפי הלוח/);
});

test("on board the phone decides when to get off, not the timetable", () => {
  const t = trip({ aboard: true });
  // 19:29 by the clock, but the phone is only where the timetable had it at 19:15: 14 minutes behind.
  const f = byPhone(liveTarget(t), at(19, 15), at(19, 29), ms(at(19, 29)));
  assert.equal(f.at, at(19, 44));
  assert.equal(dueAlert(t, at(19, 29)).key, "0:off", "the timetable alone would have alerted");
  assert.equal(dueAlert(withLive(t, f), at(19, 29)), null);
  const early = withLive(t, byPhone(liveTarget(t), at(19, 28), at(19, 22), ms(at(19, 22))));
  assert.match(dueAlert(early, at(19, 22)).body, /19:24 לפי זמן אמת/, "and a ride ahead of time alerts early");
});
