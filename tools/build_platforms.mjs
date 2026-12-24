// Makes data/platforms.json: { train stop code: [[platform numbers, lat, lon], ...] }.
// Input: a JSON list of OpenStreetMap platforms in Israel, [{ lat, lon, t: tags }], lat and lon being the middle of each.
// It was read from the Overture Maps release 2026-12-16 (theme base, type infrastructure, subtype transit; OSM data, ODbL).
// Usage: node tools/build_platforms.mjs platforms-osm.json. Stations rarely change, so this is not part of the schedule refresh.
import { readFileSync, writeFileSync } from "node:fs";
import { metres } from "../engine/net.mjs";
import { loadNet } from "../engine/service.mjs";

const net = loadNet(), all = JSON.parse(readFileSync(process.argv[2])).filter((p) => p.t.railway === "platform" && p.t.light_rail !== "yes" && p.t.tram !== "yes" && p.t.subway !== "yes");
const out = {};
net.stops.forEach(([, , , code], i) => {
  if (net.stopKind[i] !== 1) return;
  const found = all.filter((p) => metres(p.lat, p.lon, net.lat[i], net.lon[i]) < 350)
    .map((p) => [(p.t.ref ?? "").split(/[;,]/).map((r) => r.trim()).filter((r) => /^\d{1,2}$/.test(r)).join("-"), +p.lat.toFixed(5), +p.lon.toFixed(5)]).filter(([ref]) => ref);
  if (found.length) out[code] = found;
});
writeFileSync(new URL("../data/platforms.json", import.meta.url), JSON.stringify(out));
console.log(Object.keys(out).length, "stations with numbered platforms");
