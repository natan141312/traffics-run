// Builds data/refs.json: the Ministry's number (line_ref) of every bus line, by operator, line and its first and last stop.
// Source: Open Bus Stride, which copies it from the official GTFS. Run after the schedules are refreshed: node tools/build_refs.mjs
import { writeFileSync } from "node:fs";
import { loadNet } from "../engine/service.mjs";
import { endsKey, lineEnds } from "../server/ride.mjs";

const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const refs = {};
for (let n = 4; n >= 0; n--) { // newer days last, so they win
  const query = new URLSearchParams({ date_from: day(n), date_to: day(n), limit: 10000 });
  const res = await fetch(`https://open-bus-stride-api.hasadna.org.il/gtfs_routes/list?${query}`, { signal: AbortSignal.timeout(120000) });
  if (!res.ok) throw new Error(`stride ${res.status}`);
  const routes = await res.json();
  console.log(day(n), routes.length);
  for (const r of routes) {
    // The long name is "first stop-town<->last stop-town-direction and variant".
    const key = endsKey(r.agency_name, r.route_short_name, r.route_long_name.replace(/-[^-]*$/, ""));
    refs[key] = [...new Set([...(refs[key] ?? []), r.line_ref])];
  }
}
const net = loadNet(), used = {};
let missing = 0, buses = 0;
for (let l = 0; l < net.lines.length; l++) {
  if (net.lines[l][0] !== 0) continue;
  buses++;
  const key = endsKey(net.lines[l][2], net.lines[l][1], lineEnds(net, l));
  if (refs[key]) used[key] = refs[key]; else missing++;
}
writeFileSync("data/refs.json", JSON.stringify(used));
console.log(`${buses} bus lines, ${missing} without a number, ${Object.keys(used).length} kept`);
