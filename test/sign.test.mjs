import test from "node:test";
import assert from "node:assert/strict";
import { checkSign, numbersIn } from "../src/sign.js";

const stop = { code: "20698", lat: 32.08864, lon: 34.78231 }, around = [{ code: "20697" }];
const at = (lat) => ({ lat, lon: 34.78231, accuracy: 10 });

test("only whole numbers of a stop's length are read", () => {
  assert.deepEqual(numbersIn("קו 13\n20698 0312345678 2069 08123"), ["20698", "2069"]);
});
test("the right number and place, one of them, or neither", () => {
  assert.equal(checkSign({ numbers: ["20698"], stop, around, fix: at(32.0887) }).sure, true);
  assert.deepEqual([checkSign({ numbers: ["20698"], stop, around, fix: null })].map((r) => [r.ok, r.sure]), [[true, undefined]]);
  assert.equal(checkSign({ numbers: ["20698"], stop, around, fix: at(32.1) }).ok, false);
  assert.match(checkSign({ numbers: ["20697"], stop, around, fix: at(32.0887) }).text, /זו לא התחנה שלך/);
  assert.equal(checkSign({ numbers: ["55555"], stop, around, fix: null }).retry, true);
  assert.equal(checkSign({ numbers: [], stop, around, fix: at(32.0887) }).ok, null);
});
