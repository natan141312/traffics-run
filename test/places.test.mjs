import { test } from "node:test";
import assert from "node:assert/strict";
import { geocode, toPlaces } from "../server/geocode.mjs";
import { route, stops, BadRequest } from "../engine/service.mjs";
import { findStreets, parseNet } from "../engine/net.mjs";
import { readFileSync } from "node:fs";

let net;
const loadNet = () => (net ??= parseNet(readFileSync(new URL("../data/net.bin.gz", import.meta.url))));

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

// A fake Photon that answers by the text it is asked.
const photon = (answers) => {
  const asked = [];
  const fetcher = async (url) => {
    const q = new URL(url).searchParams.get("q");
    asked.push(q);
    const hit = Object.entries(answers).find(([k]) => q === k);
    if (hit && hit[1] === "fail") return { ok: false, status: 500 };
    return { ok: true, json: async () => ({ features: hit ? hit[1] : [] }) };
  };
  return { fetcher, asked };
};
const afula = { city: "עפולה" };
const quarter = f("רובע יזרעאל", { ...afula, osm_key: "place", osm_value: "suburb" });
const haifaQuarter = f("רובע נווה שאנן - יזרעאליה", { osm_key: "place", osm_value: "suburb" });
const avenue = f("שדרות רובע יזרעאל", { ...afula, osm_key: "highway", osm_value: "residential", type: "street" });
const house = (n) => f(undefined, { ...afula, street: "שדרות רובע יזרעאל", housenumber: n, osm_key: "building", type: "house" });

test("a street with a house number finds the house, even when the street's first word was left out", async () => {
  const { fetcher, asked } = photon({
    "רובע יזרעאל 42": [quarter, haifaQuarter],
    "רובע יזרעאל": [quarter, avenue, haifaQuarter],
    "שדרות רובע יזרעאל 42 עפולה": [house("40"), house("42")],
  });
  const out = await geocode("רובע יזרעאל 42", fetcher);
  assert.deepEqual(out[0], { name: "שדרות רובע יזרעאל 42", detail: "עפולה", lat: 32.8, lon: 35 });
  assert.ok(out.some((p) => p.name === "רובע יזרעאל"), "the neighbourhood is still offered");
  assert.ok(!out.some((p) => p.name === "שדרות רובע יזרעאל 40"), "another house number is not offered");
  assert.equal(asked.length, 3);
  assert.deepEqual(Object.keys(out[0]), ["name", "detail", "lat", "lon"]);
});

test("a house the map does not have still gives the street with the number kept, marked approximate", async () => {
  const { fetcher } = photon({ "רובע יזרעאל 77": [quarter], "רובע יזרעאל": [avenue], "שדרות רובע יזרעאל 77 עפולה": [house("42")] });
  const [first] = await geocode("רובע יזרעאל 77", fetcher);
  assert.equal(first.name, "שדרות רובע יזרעאל 77");
  assert.match(first.detail, /^עפולה · מיקום משוער/);
});

test("an exact address in the first answer needs no more questions", async () => {
  const { fetcher, asked } = photon({ "שדרות רובע יזרעאל 42": [quarter, house("42")] });
  const out = await geocode("שדרות רובע יזרעאל 42", fetcher);
  assert.equal(out[0].name, "שדרות רובע יזרעאל 42");
  assert.equal(asked.length, 1);
});

test("שד' and רחוב are written the way the map writes street names", async () => {
  const { fetcher, asked } = photon({ "שדרות רובע יזרעאל 44": [house("44")], "הרצל 5 חדרה": [f(undefined, { street: "הרצל", housenumber: "5", city: "חדרה", type: "house" })] });
  assert.equal((await geocode("שד' רובע יזרעאל 44", fetcher))[0].name, "שדרות רובע יזרעאל 44");
  assert.equal((await geocode("רחוב הרצל 5 חדרה", fetcher))[0].name, "הרצל 5");
  assert.deepEqual(asked, ["שדרות רובע יזרעאל 44", "הרצל 5 חדרה"]);
});

test("when the follow-up questions fail, the first answer is still shown", async () => {
  const { fetcher } = photon({ "רובע יזרעאל 43": [quarter, haifaQuarter], "רובע יזרעאל": "fail" });
  assert.deepEqual((await geocode("רובע יזרעאל 43", fetcher)).map((p) => p.name), ["רובע יזרעאל", "רובע נווה שאנן - יזרעאליה"]);
});

test("no street on the map: the first answer stays, after at most one more question", async () => {
  const { fetcher, asked } = photon({ "קניון הזהב 3": [f("קניון הזהב", { city: "ראשון לציון" })] });
  assert.deepEqual((await geocode("קניון הזהב 3", fetcher)).map((p) => p.name), ["קניון הזהב"]);
  assert.equal(asked.length, 2);
});

test("house numbers are read with or without a letter, and a name without one asks once", async () => {
  const { houseNumber } = await import("../server/geocode.mjs");
  assert.equal(houseNumber("הרצל 42א חיפה"), "42א");
  assert.equal(houseNumber("הרצל, 7"), "7");
  assert.equal(houseNumber("קניון עזריאלי"), "");
  const { fetcher, asked } = photon({ "קניון עזריאלי": [f("קניון עזריאלי", { city: "תל אביב-יפו" })] });
  await geocode("קניון עזריאלי", fetcher);
  assert.equal(asked.length, 1);
});

test("a street the free map lacks comes from the bus stops named after it", async () => {
  const local = [{ name: "שדרות רובע יזרעאל", city: "עפולה", lat: 32.61509, lon: 35.31115 }];
  const { fetcher, asked } = photon({ "רובע יזרעאל 45": [quarter, haifaQuarter], "רובע יזרעאל": [quarter, haifaQuarter] });
  const out = await geocode("רובע יזרעאל 45", fetcher, { streets: () => local });
  assert.deepEqual(out[0], { name: "שדרות רובע יזרעאל 45", detail: "עפולה · מיקום משוער לפי הרחוב", lat: 32.61509, lon: 35.31115 });
  assert.equal(asked.at(-1), "שדרות רובע יזרעאל 45 עפולה", "the map is asked for the house by the street's full name");
  assert.ok(out.some((p) => p.name === "רובע יזרעאל"), "the neighbourhood is still offered");
});

test("the bus-stop street finds the house when the map has the house but not the street", async () => {
  const { fetcher } = photon({ "רובע יזרעאל 46": [quarter], "שדרות רובע יזרעאל 46 עפולה": [house("46")] });
  const out = await geocode("רובע יזרעאל 46", fetcher, { streets: () => [{ name: "שדרות רובע יזרעאל", city: "עפולה", lat: 1, lon: 2 }] });
  assert.deepEqual(out[0], { name: "שדרות רובע יזרעאל 46", detail: "עפולה", lat: 32.8, lon: 35 });
});

test("bus-stop streets are not asked for when the map knows the street, and a failing lookup changes nothing", async () => {
  let used = 0;
  const { fetcher } = photon({ "רובע יזרעאל 47": [quarter], "רובע יזרעאל": [avenue] });
  await geocode("רובע יזרעאל 47", fetcher, { streets: () => { used++; return []; } });
  assert.equal(used, 0);
  const second = photon({ "רובע יזרעאל 48": [quarter] });
  const out = await geocode("רובע יזרעאל 48", second.fetcher, { streets: () => { throw new Error("no data"); } });
  assert.deepEqual(out.map((p) => p.name), ["רובע יזרעאל"]);
});

test("streets from the real bus stop names", () => {
  const net = loadNet();
  for (const q of ["רובע יזרעאל 42", "שדרות רובע יזרעאל 42 עפולה", "שד' רובע יזרעאל"]) {
    const [first] = findStreets(net, q);
    assert.equal(first?.name, "שדרות רובע יזרעאל", q);
    assert.equal(first.city, "עפולה");
  }
  assert.equal(findStreets(net, "רחוב הרצל 5 חדרה")[0].city, "חדרה");
  assert.deepEqual(findStreets(net, "42"), []);
});
