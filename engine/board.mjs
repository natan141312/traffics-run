// Station departures and line information, from the same schedule file as the planner.
import { KIND_NAMES, normalize } from "./net.mjs";

const DAY = 86400;
const NIGHT_END = 28 * 3600; // a day's board runs on into the night, until 04:00
const PAGE = 25;

const stopOf = (net, p) => net.lineStops[p];
const firstPlace = (net, l) => net.placeOf[stopOf(net, net.stopOff[l])];
const lastPlace = (net, l) => net.placeOf[stopOf(net, net.stopOff[l + 1] - 1)];
const label = (p) => (p.city && !p.name.includes(p.city) ? `${p.name}, ${p.city}` : p.name);
const runs = (net, i, day) => day >= 0 && day < net.days && (net.tripMask[i] >> day) & 1;

// net.lines holds patterns: one number is split by stop sequence and running times. A direction is
// everything with the same number, operator, first place and last place, so two cities never merge.
function directions(net) {
  if (net.directions) return net.directions;
  const all = new Map();
  net.directionOf = new Array(net.lines.length);
  for (let l = 0; l < net.lines.length; l++) {
    const [kind, line, operator] = net.lines[l];
    const from = firstPlace(net, l), to = lastPlace(net, l);
    const key = JSON.stringify([kind, line, operator, from.id, to.id]);
    let d = all.get(key);
    if (!d) all.set(key, (d = { kind, line, operator, from, to, patterns: [], signs: new Set(), trips: 0 }));
    d.patterns.push(l);
    d.signs.add(net.lines[l][3]);
    d.trips += net.tripOff[l + 1] - net.tripOff[l];
    net.directionOf[l] = d;
  }
  return (net.directions = [...all.values()]);
}

// Departures from a place on a calendar day, from `after` seconds into it. Night trips of the
// previous service day are included, and the hours just after midnight close the list.
export function stationBoard(net, place, day, after) {
  directions(net);
  const trips = new Map(); // one row per trip, at the first of the place's stops it leaves from
  for (const s of place.stops) {
    for (let a = net.atOff[s]; a < net.atOff[s + 1]; a++) {
      const l = net.atLine[a], p = net.atPos[a];
      if (p === net.stopOff[l + 1] - 1 || net.lineFlags[p] & 1) continue;
      for (let shift = -1; shift <= 1; shift++) {
        for (let i = net.tripOff[l]; i < net.tripOff[l + 1]; i++) {
          if (!runs(net, i, day + shift)) continue;
          const time = net.tripStart[i] + net.lineDep[p] + shift * DAY;
          if (time < 0 || time >= NIGHT_END) continue;
          const key = `${i}:${shift}`;
          if (!(trips.get(key)?.time <= time)) trips.set(key, { time, l, s });
        }
      }
    }
  }
  const rows = new Map(); // the feed can hold the same departure in two patterns
  for (const { time, l, s } of trips.values()) {
    if (time < after) continue;
    const [kind, line, operator, sign] = net.lines[l];
    const [, , platform, code] = net.stops[s];
    const to = label(net.directionOf[l].to);
    rows.set(JSON.stringify([time, kind, line, operator, to, s]), {
      time, kind: KIND_NAMES[kind], line, operator, to, platform, code,
      train: kind === 1 ? sign : "", id: l,
    });
  }
  const sorted = [...rows.values()].sort((a, b) => a.time - b.time || a.line.localeCompare(b.line, "he", { numeric: true }));
  let end = Math.min(PAGE, sorted.length);
  while (end < sorted.length && sorted[end].time === sorted[end - 1].time) end++;
  return { departures: sorted.slice(0, end), next: end < sorted.length ? sorted[end - 1].time + 1 : null };
}

// "480", "71 חיפה" (number, then words of the first or last stop or city). Trains match their train number.
export function findLines(net, q, limit = 60) {
  const [number, ...rest] = q.trim().replace(/^קו\s+/, "").split(/\s+/);
  const words = normalize(rest.join(" ")).split(" ").filter(Boolean);
  const hits = directions(net).filter((d) => {
    if (!(d.line ? d.line === number : d.kind === 1 && d.signs.has(number))) return false;
    const text = d.from.search + d.to.search;
    return words.every((w) => text.includes(` ${w}`));
  });
  hits.sort((a, b) => a.operator.localeCompare(b.operator, "he") || a.from.city.localeCompare(b.from.city, "he") || b.trips - a.trips);
  return {
    lines: hits.slice(0, limit).map((d) => ({
      id: d.patterns[0], kind: KIND_NAMES[d.kind], line: d.line, operator: d.operator, from: label(d.from), to: label(d.to),
    })),
    more: hits.length > limit,
  };
}

// One direction on one service day. Patterns with the same stops are one variant; each variant has
// its own stops and departure times, and the one with the most departures that day comes first.
export function lineInfo(net, id, day, variant = 0) {
  directions(net);
  const d = net.directionOf[id];
  const variants = new Map();
  for (const l of d.patterns) {
    const key = net.lineStops.slice(net.stopOff[l], net.stopOff[l + 1]).join();
    let v = variants.get(key);
    if (!v) variants.set(key, (v = { times: new Set(), total: 0, main: l, most: -1 }));
    let today = 0;
    for (let i = net.tripOff[l]; i < net.tripOff[l + 1]; i++) {
      if (!runs(net, i, day)) continue;
      v.times.add(net.tripStart[i] + net.lineDep[net.stopOff[l]]);
      today++;
    }
    const size = net.tripOff[l + 1] - net.tripOff[l];
    v.total += size;
    if (today * 1e6 + size > v.most) [v.most, v.main] = [today * 1e6 + size, l];
  }
  const all = [...variants.values()].sort((a, b) => b.times.size - a.times.size || b.total - a.total);
  // Variants that do not run that day are left out, unless none of them does.
  const sorted = all[0].times.size ? all.filter((v) => v.times.size) : all.slice(0, 1);
  const chosen = sorted[variant] ?? sorted[0];
  const l = chosen.main, start = net.stopOff[l];
  const stops = [];
  for (let p = start; p < net.stopOff[l + 1]; p++) {
    const s = stopOf(net, p);
    const [name, city, , code] = net.stops[s];
    stops.push({ name, city, code, id: net.placeOf[s].id, after: (p === start ? 0 : net.lineArr[p] - net.lineDep[start]) });
  }
  return {
    kind: KIND_NAMES[d.kind], line: d.line, operator: d.operator, from: label(d.from), to: label(d.to),
    variant: sorted.indexOf(chosen),
    variants: sorted.map((v) => ({ stops: net.stopOff[v.main + 1] - net.stopOff[v.main], trips: v.times.size })),
    stops, times: [...chosen.times].sort((a, b) => a - b),
  };
}
