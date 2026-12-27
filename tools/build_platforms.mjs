// Makes src/rail-platforms.js and data/platforms.json: { train stop code: [[platform numbers, lat, lon], ...] }.
// Input: a JSON list of OpenStreetMap platforms in Israel, [{ lat, lon, t: tags }], lat and lon being the middle of each.
// It was read from the Overture Maps release 2026-12-16 (theme base, type infrastructure, subtype transit; OSM data, ODbL).
// Usage: node tools/build_platforms.mjs platforms-osm.json. Stations rarely change, so this is not part of the schedule refresh.
import { readFileSync, writeFileSync } from "node:fs";
import { metres } from "../engine/net.mjs";
import { loadNet } from "../engine/service.mjs";

const net = loadNet(), all = JSON.parse(readFileSync(process.argv[2])).filter((p) => p.t.railway === "platform" && p.t.light_rail !== "yes" && p.t.tram !== "yes" && p.t.subway !== "yes");
const out = {}, full = {};
net.stops.forEach(([, , , code], i) => {
  if (net.stopKind[i] !== 1) return;
  const found = all.filter((p) => metres(p.lat, p.lon, net.lat[i], net.lon[i]) < 350)
    .map((p) => [(p.t.ref ?? "").split(/[;,]/).map((r) => r.trim()).filter((r) => /^\d{1,2}$/.test(r)).join("-"), +p.lat.toFixed(5), +p.lon.toFixed(5)]).filter(([ref]) => ref);
  if (found.length) out[code] = found;
  // The list shown to people: only when every platform there is numbered, from 1 up with none missing.
  const near = all.filter((p) => metres(p.lat, p.lon, net.lat[i], net.lon[i]) < 400), sides = [...new Set(found.map(([ref]) => ref))].sort((a, b) => parseInt(a) - parseInt(b));
  const numbers = [...new Set(sides.join("-").split("-").map(Number))].sort((a, b) => a - b);
  if (found.length && near.length === found.length && numbers.every((n, k) => n === k + 1)) full[code] = sides.join(" ");
});
writeFileSync(new URL("../data/platforms.json", import.meta.url), JSON.stringify(out));
writeFileSync(new URL("../src/rail-platforms.js", import.meta.url), `// Made by tools/build_platforms.mjs from OpenStreetMap. Station code: its platforms, 2-3 being two sides of one.\nexport const PLATFORMS = ${JSON.stringify(full)};\n`);
console.log(Object.keys(out).length, "stations with numbered platforms,", Object.keys(full).length, "complete");
