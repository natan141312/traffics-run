import test from "node:test";
import assert from "node:assert/strict";
import { limiter } from "../server/limit.mjs";
import { handler, stops } from "../engine/service.mjs";
import verifyMail from "../api/verify-mail.js";

const reply = () => ({ headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(d) { this.data = d; } });
const request = (ip, body = {}) => ({ method: "POST", headers: { "x-real-ip": ip }, body });

test("a window allows max calls, then says how long to wait, then opens again", () => {
  const l = limiter(2, 1000);
  assert.deepEqual([l.take("a", 0), l.take("a", 1), l.take("a", 2), l.take("b", 3), l.take("a", 1000)], [0, 0, 1, 0, 0]);
});
test("the memory is bounded", () => {
  const l = limiter(1, 1000, 100);
  for (let i = 0; i < 5000; i++) l.take(`k${i}`, i);
  assert.equal(l.size, 100);
});
test("the api answers 429 to one address and keeps serving others", () => {
  const h = handler(function route() { return { ok: true }; });
  let res;
  for (let i = 0; i <= 120; i++) h(request("1.1.1.1"), (res = reply()));
  assert.equal(res.code, 429);
  assert.ok(Number(res.headers["Retry-After"]) > 0);
  h(request("2.2.2.2"), (res = reply()));
  assert.equal(res.code, 200);
});
test("broken JSON is a 400", async () => {
  const broken = { method: "POST", headers: {}, get body() { throw new Error("Invalid JSON"); } };
  for (const h of [handler(stops), verifyMail]) {
    const res = reply();
    await h(broken, res);
    assert.equal(res.code, 400);
  }
});
test("coordinates outside Israel are refused at once", () => {
  for (const near of [{ lat: 90, lon: 34 }, { lat: -90, lon: 0 }, { lat: 89.9999999, lon: 35 }]) {
    const res = reply();
    handler(stops)(request("3.3.3.3", { near }), res);
    assert.equal(res.code, 400);
  }
});
