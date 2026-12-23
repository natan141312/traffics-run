// Shared helpers: request mix and an open-loop (fixed arrival rate) generator.
import { spawn } from "node:child_process";
import { request, Agent } from "node:http";
import { fileURLToPath } from "node:url";

export const agent = new Agent({ keepAlive: true, maxSockets: 2000 });

// Each request comes from its own address, so the per-address rate limit does not hide capacity.
let caller = 0;
export const address = () => `10.${(++caller >> 16) & 255}.${(caller >> 8) & 255}.${caller & 255}`;

export function post(port, path, body, timeout = 15000, ip = address()) {
  const t = performance.now();
  return new Promise((done) => {
    const data = typeof body === "string" ? body : JSON.stringify(body);
    const req = request({ host: "127.0.0.1", port, path, method: "POST", agent, headers: { "Content-Type": "application/json", "x-real-ip": ip } }, (res) => {
      let bytes = 0;
      res.on("data", (c) => (bytes += c.length));
      res.on("end", () => done({ status: res.statusCode, ms: performance.now() - t, bytes }));
    });
    req.setTimeout(timeout, () => req.destroy(new Error("timeout")));
    req.on("error", (e) => done({ status: e.message === "timeout" ? "timeout" : e.code ?? "error", ms: performance.now() - t, bytes: 0 }));
    req.end(data);
  });
}

export async function start(root, port) {
  const child = spawn(process.execPath, [fileURLToPath(new URL("server.mjs", import.meta.url)), root, String(port)], { stdio: ["ignore", "pipe", "ignore"] });
  await new Promise((ok, no) => { child.stdout.once("data", ok); child.once("exit", no); });
  return child;
}

export const pct = (list, p) => Math.round([...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor((p / 100) * list.length))] ?? 0);

export const summary = (res) => {
  const ok = res.filter((r) => r.status === 200).map((r) => r.ms);
  const other = {};
  for (const r of res) if (r.status !== 200) other[r.status] = (other[r.status] ?? 0) + 1;
  return { sent: res.length, ok: ok.length, p50: pct(ok, 50), p95: pct(ok, 95), p99: pct(ok, 99), max: pct(ok, 100), other };
};

// Sends at a steady rate whether or not earlier requests came back, so queueing shows.
export async function openLoop(port, rate, seconds, next) {
  const all = [];
  const t0 = performance.now();
  const total = Math.round(rate * seconds);
  for (let i = 0; i < total; ) {
    const due = Math.min(total, Math.floor(((performance.now() - t0) / 1000) * rate) + 1);
    for (; i < due; i++) { const [path, body] = next(i); all.push(post(port, path, body)); }
    await new Promise((r) => setTimeout(r, 5));
  }
  return Promise.all(all);
}

// A session as the app sends it: a few stops searches per field, then one plan.
export function mix(net) {
  const places = [...net.places.values()].sort((a, b) => b.weight - a.weight);
  let seed = 7;
  const rand = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const pick = () => places[rand(rand(3) ? 2000 : places.length)];
  const date = new Date(Date.parse(net.start) + 86400000).toISOString().slice(0, 10);
  const plan = (mode = "hybrid", time = "08:00", from = pick(), to = pick()) => ["/api/plan", { from: { id: from.id }, to: { id: to.id }, mode, date, time }];
  const stops = () => ["/api/stops", { q: pick().name.slice(0, 2 + rand(5)), mode: "hybrid" }];
  const next = (i) => (i % 7 === 6 ? plan(["hybrid", "hybrid", "hybrid", "moovit", "train"][rand(5)], `${String(6 + rand(17)).padStart(2, "0")}:00`) : stops());
  return { places, date, rand, pick, plan, stops, next };
}
