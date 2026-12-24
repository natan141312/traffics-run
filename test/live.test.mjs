import test from "node:test";
import assert from "node:assert/strict";
import { arrivals, parseSiri } from "../server/live.mjs";
import { liveText } from "../src/live.js";
import handler from "../api/live.js";

const NOW = Date.parse("2026-12-24T17:00:00Z");
const visit = (line, minutes, extra = {}) => ({
  RecordedAtTime: "2026-12-24T18:59:30+02:00",
  MonitoredVehicleJourney: { PublishedLineName: line, OperatorRef: "3", MonitoredCall: { ExpectedArrivalTime: new Date(NOW + minutes * 60000).toISOString(), ...extra } },
});
const siri = (...visits) => ({ Siri: { ServiceDelivery: { StopMonitoringDelivery: [{ MonitoredStopVisit: visits }] } } });

test("the Ministry's answer becomes rows sorted by arrival, skipping rows without a time", () => {
  const rows = parseSiri(siri(visit("480", 9), visit("18", 2), { MonitoredVehicleJourney: { PublishedLineName: "5", MonitoredCall: {} } }));
  assert.deepEqual(rows.map((r) => r.line), ["18", "480"]);
  assert.equal(rows[0].expected, NOW + 120000);
  assert.deepEqual(parseSiri({}), []);
  assert.deepEqual(parseSiri(null), []);
});

test("without a key nothing is asked and the answer says not live", async () => {
  let asked = 0;
  const r = await arrivals({ stop: "12345" }, { env: {}, fetcher: async () => { asked++; }, now: NOW });
  assert.deepEqual(r, { live: false, reason: "not-connected" });
  assert.equal(asked, 0);
});

test("with a key: asks for the stop, keeps the wanted line, counts minutes, and reuses a fresh answer", async () => {
  const urls = [];
  const fetcher = async (url) => { urls.push(String(url)); return { ok: true, json: async () => siri(visit("18", 4), visit("480", 7), visit("480", 19)) }; };
  const env = { MOT_SIRI_KEY: "k", MOT_SIRI_URL: "https://siri.test/sm" };
  const r = await arrivals({ stop: "20145", line: "480" }, { env, fetcher, now: NOW });
  assert.equal(r.live, true);
  assert.deepEqual(r.arrivals.map((a) => [a.line, a.minutes]), [["480", 7], ["480", 19]]);
  const u = new URL(urls[0]);
  assert.equal(u.searchParams.get("Key"), "k");
  assert.equal(u.searchParams.get("MonitoringRef"), "20145");
  await arrivals({ stop: "20145", line: "18" }, { env, fetcher, now: NOW + 5000 });
  assert.equal(urls.length, 1, "a 5-second-old answer is reused");
  await arrivals({ stop: "20145" }, { env, fetcher, now: NOW + 30000 });
  assert.equal(urls.length, 2, "an older one is asked again");
});

test("a failing live service and a bad stop", async () => {
  const env = { MOT_SIRI_KEY: "k", MOT_SIRI_URL: "https://siri.test/sm" };
  await assert.rejects(arrivals({ stop: "777" }, { env, fetcher: async () => ({ ok: false, status: 403 }), now: NOW }), /siri 403/);
  await assert.rejects(arrivals({ stop: "abc" }, { env, now: NOW }), /stop/);
});

test("the endpoint never fails the screen: no key gives not live, a bad stop is refused", async () => {
  const call = (body) => new Promise((done) => {
    const res = { headers: {}, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { done({ code: this.code, body: b }); } };
    handler({ method: "POST", body, headers: {}, socket: {} }, res);
  });
  const saved = process.env.MOT_SIRI_KEY;
  delete process.env.MOT_SIRI_KEY;
  assert.deepEqual(await call({ stop: "12345" }), { code: 200, body: { live: false, reason: "not-connected" } });
  assert.equal((await call({ stop: "../x" })).code, 400);
  if (saved !== undefined) process.env.MOT_SIRI_KEY = saved;
});

test("the walk screen's live line", () => {
  assert.equal(liveText({ live: false }), null);
  assert.equal(liveText(null), null);
  const at = NOW;
  assert.match(liveText({ live: true, at, arrivals: [{ minutes: 7, expected: NOW + 420000 }] }, "480"), /^זמן אמת: מגיע בעוד 7 דק׳ \(19:07\)\. עודכן 19:00$/);
  assert.match(liveText({ live: true, at, arrivals: [{ minutes: 0, expected: NOW }] }), /מגיע עכשיו/);
  assert.match(liveText({ live: true, at, arrivals: [{ minutes: 1, expected: NOW + 60000 }] }), /מגיע בעוד דקה/);
  assert.match(liveText({ live: true, at, arrivals: [] }, "480"), /אין כרגע קו 480 בדרך לתחנה/);
});
