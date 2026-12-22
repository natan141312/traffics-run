// Round-based route search (RAPTOR): round k holds the best arrivals using k rides.
import { KIND_NAMES, WALK_RADIUS, footpaths, stopsWithin, walkSeconds } from "./net.mjs";

const DAY = 86400;
const INF = 0x7fffffff;
const MAX_RIDES = 3; // up to 2 transfers
const CHANGE = 180; // never offer a change with less than 3 minutes to spare
const HORIZON = 12 * 3600;

export const MODES = { moovit: [0], train: [1], hybrid: [0, 1, 2, 3, 4] };

export function dayIndex(net, date) {
  return Math.round((Date.parse(date) - Date.parse(net.start)) / (DAY * 1000));
}

// end: { place } or { lat, lon }. Returns Map(stop -> walking seconds).
export function access(net, end, mode) {
  const out = new Map();
  const add = (s, sec) => { if (sec < (out.get(s) ?? INF)) out.set(s, sec); };
  const radius = mode === "train" ? 1500 : end.place ? WALK_RADIUS : 800;
  if (end.place) {
    for (const s of end.place.stops) add(s, 0);
    for (const s of end.place.stops) {
      for (const [t, m] of stopsWithin(net, net.lat[s], net.lon[s], radius)) {
        if (!end.place.stops.includes(t)) add(t, walkSeconds(m));
      }
    }
  } else {
    for (const [t, m] of stopsWithin(net, end.lat, end.lon, radius)) add(t, walkSeconds(m));
  }
  return out;
}

// Earliest start (seconds relative to the query day) of a trip on this line starting at or after min.
function nextStart(net, line, min, day) {
  let best = INF;
  for (let shift = -1; shift <= 1; shift++) {
    const service = day + shift;
    if (service < 0 || service >= net.days) continue;
    const want = min - shift * DAY;
    const end = net.tripOff[line + 1];
    let lo = net.tripOff[line], hi = end;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (net.tripStart[mid] < want) lo = mid + 1; else hi = mid;
    }
    while (lo < end && !((net.tripMask[lo] >> service) & 1)) lo++;
    if (lo < end) best = Math.min(best, net.tripStart[lo] + shift * DAY);
  }
  return best;
}

function search(net, from, to, day, time, kinds) {
  const n = net.stops.length;
  const best = new Int32Array(n).fill(INF);
  const rounds = [{ at: new Int32Array(n).fill(INF) }];
  let marked = new Set();
  for (const [s, walk] of from) {
    rounds[0].at[s] = best[s] = time + walk;
    marked.add(s);
  }
  let target = time + HORIZON;
  const found = [];

  for (let k = 1; k <= MAX_RIDES && marked.size; k++) {
    const prev = rounds[k - 1].at;
    const round = { at: new Int32Array(n).fill(INF), ride: new Map(), walk: new Map() };
    rounds.push(round);
    const queue = new Map();
    for (const s of marked) {
      for (let i = net.atOff[s]; i < net.atOff[s + 1]; i++) {
        const l = net.atLine[i], p = net.atPos[i];
        if (kinds.has(net.lines[l][0]) && p < (queue.get(l) ?? INF)) queue.set(l, p);
      }
    }
    marked = new Set();
    const rode = [];
    let goal = -1;
    for (const [l, first] of queue) {
      let start = INF, board = -1;
      for (let p = first; p < net.stopOff[l + 1]; p++) {
        const s = net.lineStops[p], flags = net.lineFlags[p];
        if (start !== INF && !(flags & 2)) {
          const t = start + net.lineArr[p];
          if (t < best[s] && t < target) {
            best[s] = round.at[s] = t;
            round.ride.set(s, [l, start, board, p]);
            rode.push(s);
            if (to.has(s) && t + to.get(s) < target) { target = t + to.get(s); goal = s; }
          }
        }
        if (!(flags & 1) && prev[s] !== INF) {
          const ready = prev[s] + (k > 1 ? CHANGE : 0) - net.lineDep[p];
          if (start === INF || ready < start) {
            const next = nextStart(net, l, ready, day);
            if (next < start) { start = next; board = p; }
          }
        }
      }
    }
    // Walk only from stops reached by a ride, using their ride arrival.
    const arrivals = new Map(rode.map((s) => [s, round.at[s]]));
    round.rideAt = arrivals;
    for (const [s, t] of arrivals) {
      marked.add(s);
      for (const [u, sec] of footpaths(net, s)) {
        if (t + sec < best[u] && t + sec < target) {
          best[u] = round.at[u] = t + sec;
          round.walk.set(u, s);
          marked.add(u);
        }
      }
    }
    if (goal >= 0) found.push(trace(net, rounds, k, goal, from, to));
  }
  return found;
}

function trace(net, rounds, k, goal, from, to) {
  const rides = [];
  let s = goal;
  for (; k > 0; k--) {
    const ride = rounds[k].ride.get(s);
    rides.unshift(ride);
    s = net.lineStops[ride[2]];
    if (k > 1 && rounds[k - 1].walk.has(s)) s = rounds[k - 1].walk.get(s);
  }
  const [l0, start0, board0] = rides[0];
  const [l1, start1, , off1] = rides.at(-1);
  const walkIn = from.get(net.lineStops[board0]);
  const walkOut = to.get(goal);
  return {
    depart: start0 + net.lineDep[board0] - walkIn,
    arrive: start1 + net.lineArr[off1] + walkOut,
    walkIn, walkOut, rides,
  };
}

// An extra change has to save more than 5 minutes to be worth showing.
const dominates = (a, b) =>
  a.depart >= b.depart && a.rides.length <= b.rides.length &&
  a.arrive <= b.arrive + 300 * (b.rides.length - a.rides.length);

export function plan(net, { from, to, date, time, mode = "hybrid", limit = 5 }) {
  const day = dayIndex(net, date);
  const kinds = new Set(MODES[mode]);
  const starts = access(net, from, mode);
  const ends = access(net, to, mode);
  let kept = [];
  let t = time;
  for (let run = 0; run < 10 && kept.length < limit + 2; run++) {
    const found = search(net, starts, ends, day, t, kinds);
    if (!found.length) break;
    for (const j of found) {
      if (kept.some((o) => dominates(o, j))) continue;
      kept = kept.filter((o) => !dominates(j, o));
      kept.push(j);
    }
    t = Math.min(...found.map((j) => j.depart)) + 60;
  }
  const quickest = Math.min(...kept.map((j) => j.arrive - j.depart));
  return kept
    .filter((j) => j.arrive - j.depart <= quickest * 1.5 + 1200)
    .sort((a, b) => a.arrive - b.arrive || a.rides.length - b.rides.length)
    .slice(0, limit)
    .map((j) => describe(net, j));
}

function describe(net, j) {
  const legs = j.rides.map(([l, start, board, off]) => {
    const [kind, line, operator, sign] = net.lines[l];
    // Train headsigns in the feed are train numbers; the last station is what people look for.
    const headsign = kind === 1 ? net.stops[net.lineStops[net.stopOff[l + 1] - 1]][0] : sign;
    const stops = [];
    for (let p = board; p <= off; p++) {
      const [name, city, platform] = net.stops[net.lineStops[p]];
      stops.push({ name, city, platform, time: start + (p === board ? net.lineDep[p] : net.lineArr[p]) });
    }
    return { kind: KIND_NAMES[kind], line, operator, headsign, depart: stops[0].time, arrive: stops.at(-1).time, stops };
  });
  for (let i = 1; i < legs.length; i++) {
    const a = net.lineStops[j.rides[i - 1][3]], b = net.lineStops[j.rides[i][2]];
    legs[i].walkBefore = a === b ? 0 : footpaths(net, a).find(([s]) => s === b)[1];
  }
  return { depart: j.depart, arrive: j.arrive, walkIn: j.walkIn, walkOut: j.walkOut, transfers: legs.length - 1, legs };
}
