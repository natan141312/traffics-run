import { test } from "node:test";
import assert from "node:assert/strict";
import { findPlaces } from "../server/places.mjs";

const silent = async () => { throw new Error("the outside service was asked"); };
const answer = (...features) => async () => ({ ok: true, json: async () => ({ features }) });
const near = (p, lat, lon) => assert.ok(Math.hypot((p.lat - lat) * 111, (p.lon - lon) * 94) < 1, `${p.name} ${p.lat},${p.lon}`);

test("places the outside service missed come from our database, without asking it", async () => {
  const [burger] = await findPlaces("מקדונלדס נשר", silent);
  assert.match(burger.name, /מקדונלד/);
  assert.match(burger.detail, /נשר/);
  near((await findPlaces("בית חולים רמבם", silent))[0], 32.833, 34.985);
});

test("a known house number is exact, and only name, detail and position are handed out", async () => {
  const [home] = await findPlaces("רחוב הרצל 5 חיפה", silent);
  assert.equal(home.name, "הרצל 5");
  assert.deepEqual(Object.keys(home), ["name", "detail", "lat", "lon"]);
  near(home, 32.8127, 34.9962);
});

test("a house number we lack is marked approximate, also when the outside service is down", async () => {
  const [home] = await findPlaces("דרך השלום 10 נשר", silent);
  assert.equal(home.name, "דרך השלום 10");
  assert.match(home.detail, /נשר · מיקום משוער/);
});

test("an exact house from the outside service goes before our estimate", async () => {
  const house = { properties: { street: "דרך השלום", housenumber: "10", city: "נשר", countrycode: "IL", osm_key: "building" }, geometry: { coordinates: [35.0451, 32.7718] } };
  const list = await findPlaces("דרך השלום 10 נשר", answer(house));
  assert.equal(list[0].lat, 32.7718);
  assert.doesNotMatch(list[0].detail, /משוער/);
});

test("without the database the old search still answers", async () => {
  const broken = () => { throw new Error("no file"); };
  const list = await findPlaces("קניון", answer({ properties: { name: "קניון", city: "חיפה", countrycode: "IL" }, geometry: { coordinates: [35, 32.8] } }), { search: broken });
  assert.equal(list[0].name, "קניון");
  await assert.rejects(findPlaces("משהו", silent, { search: () => [] }));
});

test("search signs and odd text do not break the query", async () => {
  for (const q of ['"" OR *', "NEAR(א ב)", "א-ב:ג^", "'; DROP TABLE places; --", "🙂🙂🙂"]) assert.ok(Array.isArray(await findPlaces(q, answer())), q);
});
