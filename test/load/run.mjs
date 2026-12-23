// Load, flood and recovery tests against a local copy only.
// node test/load/run.mjs <snapshot-root> <cost|load|fail>   (does nothing without arguments, so `node --test` is safe)
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { request } from "node:http";
import { address, agent, mix, openLoop, pct, post, start, summary } from "./lib.mjs";

const [rootArg, what] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (port, path) => fetch(`http://127.0.0.1:${port}${path}`).then((r) => r.json());
const mb = (n) => Math.round(n / 1048576);
const out = (name, value) => console.log(name, JSON.stringify(value));

async function main(root) {
  const { parseNet } = await import(pathToFileURL(join(root, "engine", "net.mjs")));
  const m = mix(parseNet(readFileSync(join(root, "data", "net.bin.gz"))));
  const port = 5299;

  if (what === "cost") {
    for (let i = 0; i < 3; i++) {
      const t = performance.now();
      const s = await start(root, port);
      const boot = Math.round(performance.now() - t);
      const first = await post(port, ...m.plan());
      const second = await post(port, ...m.plan());
      const mem = await get(port, "/mem");
      out("cold", { bootMs: boot, firstMs: Math.round(first.ms), secondMs: Math.round(second.ms), rssMB: mb(mem.rss) });
      s.kill();
    }
    const s = await start(root, port);
    await post(port, ...m.stops());
    const coord = (p) => ({ lat: 32.0 + m.rand(1000) / 5000 + p * 0, lon: 34.75 + m.rand(1000) / 8000 });
    const cases = {
      planHybrid: () => m.plan("hybrid"),
      planBus: () => m.plan("moovit"),
      planTrain: () => m.plan("train"),
      planNight: () => m.plan("hybrid", "23:50"),
      planCoords: () => ["/api/plan", { from: coord(0), to: coord(1), mode: "hybrid", date: m.date, time: "08:00" }],
      stopsTyped: () => m.stops(),
      stopsOneLetter: () => ["/api/stops", { q: "א" }],
      stopsLong: () => ["/api/stops", { q: "א ".repeat(40) }],
      stopsNear: () => ["/api/stops", { near: coord(0) }],
      stopsNearTrain: () => ["/api/stops", { near: coord(0), mode: "train" }],
    };
    for (const [name, make] of Object.entries(cases)) {
      const res = [];
      for (let i = 0; i < (name.startsWith("plan") ? 100 : 200); i++) res.push(await post(port, ...make()));
      out(name, { ...summary(res), kB: Math.round(pct(res.map((r) => r.bytes), 50) / 102.4) / 10 });
    }
    const mem = await get(port, "/mem");
    out("memAfterAll", { rssMB: mb(mem.rss), heapMB: mb(mem.heapUsed), bufMB: mb(mem.arrayBuffers) });
    s.kill();
  }

  if (what === "load") {
    let s = await start(root, port);
    for (let i = 0; i < 100; i++) await post(port, ...m.next(i));
    for (const rate of [10, 20, 40, 60, 90, 130, 200]) {
      const t = performance.now();
      const res = await openLoop(port, rate, 15, m.next);
      const mem = await get(port, "/mem").catch(() => ({ rss: 0 }));
      out(`rate${rate}`, { ...summary(res), wallS: Math.round((performance.now() - t) / 1000), rssMB: mb(mem.rss) });
      if (res.filter((r) => r.status !== 200).length > res.length / 10) break;
      await sleep(1000);
    }
    s.kill();
    for (const n of [100, 1000, 10000]) {
      s = await start(root, port);
      await post(port, ...m.plan());
      let peak = 0;
      const watch = setInterval(() => get(port, "/mem").then((x) => (peak = Math.max(peak, x.rss))).catch(() => {}), 500);
      const t = performance.now();
      const res = await Promise.all(Array.from({ length: n }, () => post(port, ...m.plan())));
      clearInterval(watch);
      const after = await get(port, "/mem").catch(() => ({ rss: 0 }));
      out(`burst${n}plans`, { ...summary(res), wallS: Math.round((performance.now() - t) / 100) / 10, rssMB: mb(Math.max(peak, after.rss)) });
      s.kill();
    }
    for (const workers of [2, 4, 8]) {
      const ss = [];
      for (let i = 0; i < workers; i++) ss.push(await start(root, port + i));
      const count = 100 * workers;
      const jobs = Array.from({ length: count }, () => m.plan());
      const t = performance.now();
      await Promise.all(ss.map(async (_, w) => { for (let i = w; i < count; i += workers) await post(port + w, ...jobs[i]); }));
      out(`workers${workers}`, { plansPerS: Math.round(count / ((performance.now() - t) / 1000)) });
      ss.forEach((c) => c.kill());
    }
  }

  if (what === "fail") {
    let s = await start(root, port);
    const probe = async () => Math.round((await post(port, ...m.plan("hybrid", "08:00", m.places[0], m.places[50]), 120000)).ms);
    await probe();
    out("baselineMs", await probe());

    // Flood for 10 s, then time a probe sent the moment the flood stops.
    const flood = openLoop(port, 300, 10, m.next);
    await sleep(10000);
    const t = performance.now();
    let tries = 1;
    while ((await post(port, ...m.plan("hybrid", "08:00", m.places[0], m.places[50]))).status !== 200) { tries++; await sleep(200); }
    out("firstGoodAnswerAfterFlood", { ms: Math.round(performance.now() - t), tries });
    out("flood300", summary(await flood));
    out("probeThenMs", await probe());

    // Clients that give up: the queued work still runs.
    for (let i = 0; i < 200; i++) {
      const [path, body] = m.plan();
      const req = request({ host: "127.0.0.1", port, path, method: "POST", headers: { "x-real-ip": address() } });
      req.on("error", () => {});
      req.end(JSON.stringify(body), () => setTimeout(() => req.destroy(), 100));
    }
    await sleep(300);
    out("probeBehind200AbandonedMs", await probe());
    await sleep(35000); // let the abandoned work drain before the next checks

    const bad = {
      notJson: "{", wrongTypes: { from: 1, to: [] }, nul: "null", badDate: { mode: "x" },
      big4MB: { q: "a".repeat(4e6) }, big5MB: { q: "a".repeat(5e6) }, deep: "[".repeat(1e6),
      protoKey: '{"from":{"id":"__proto__"},"to":{"id":"constructor"}}', farDate: { from: { lat: 32, lon: 34.8 }, to: { lat: 32.1, lon: 34.8 }, date: "2099-01-01", time: "08:00" },
    };
    for (const [name, body] of Object.entries(bad)) {
      const r = await post(port, name.startsWith("big") || name === "deep" ? "/api/stops" : "/api/plan", body);
      out(`bad_${name}`, { status: r.status, ms: Math.round(r.ms) });
    }

    // Kill mid-load and restart.
    const load = openLoop(port, 30, 6, m.next);
    await sleep(3000);
    s.kill("SIGKILL");
    const down = performance.now();
    s = await start(root, port);
    await probe();
    out("killRestartFirstAnswerMs", Math.round(performance.now() - down));
    out("loadAcrossKill", summary(await load));
    s.kill();

    // The single request that never returns: does it block everyone else on the instance?
    s = await start(root, port);
    await probe();
    const poison = post(port, "/api/stops", { near: { lat: 90, lon: 34 } }, 20000);
    await sleep(200);
    const other = await post(port, "/api/stops", { q: "תל" }, 15000);
    out("besidePoison", { status: other.status, ms: Math.round(other.ms) });
    out("poison", (await poison).status);
    s.kill("SIGKILL");

    // One address hammering: the limit should answer 429.
    s = await start(root, port);
    const hammer = [];
    for (let i = 0; i < 700; i++) hammer.push(await post(port, ...m.stops(), 15000, "192.0.2.1"));
    out("oneAddress700Stops", summary(hammer));
    s.kill();

    // Damaged data file.
    for (const [name, content] of [["corrupt", "garbage"], ["missing", null]]) {
      const dir = resolve(root, "..", `snap-${name}`);
      mkdirSync(join(dir, "data"), { recursive: true });
      for (const d of ["api", "engine", "server"]) {
        mkdirSync(join(dir, d), { recursive: true });
        for (const f of readdirSync(join(root, d))) copyFileSync(join(root, d, f), join(dir, d, f));
      }
      copyFileSync(join(root, "package.json"), join(dir, "package.json"));
      if (content) writeFileSync(join(dir, "data", "net.bin.gz"), content);
      s = await start(dir, port);
      const a = await post(port, ...m.stops()), b = await post(port, ...m.stops());
      out(`data_${name}`, [a.status, b.status]);
      s.kill();
    }
  }
  agent.destroy();
}

if (rootArg && what) await main(resolve(rootArg));
