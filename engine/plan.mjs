// Round-based route search (RAPTOR): round k holds the best arrivals using k rides.
import { KIND_NAMES, WALK_RADIUS, footpaths, metres, stopsWithin, walkSeconds } from "./net.mjs";

const DAY = 86400;
const INF = 0x7fffffff;
const MAX_RIDES = 3; // up to 2 transfers
const CHANGE = 180; // never offer a change with less than 3 minutes to spare
const TO_TRAIN = 300; // a missed train costs more than a missed bus
const HORIZON = 12 * 3600;
const RAIL = new Set([1]);
const FEEDER = new Set([0, 2, 3, 4]); // what brings you to the train and away from it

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
    // One name can cover stops far apart (up to kilometres, at a junction). The walk to those is real and has to be counted,
    // from the busiest stop of the name. Close ones, such as the two sides of a street, stay at zero.
    const main = end.place.stops.reduce((a, b) => (net.stopWeight[b] > net.stopWeight[a] ? b : a));
    for (const s of end.place.stops) {
      const m = metres(net.lat[main], net.lon[main], net.lat[s], net.lon[s]);
      add(s, m > 150 ? walkSeconds(m) : 0);
    }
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

// Without destinations (to is empty) it covers every stop, and the caller reads the rounds.
function sweep(net, from, to, day, time, kinds, maxRides) {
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

  for (let k = 1; k <= maxRides && marked.size; k++) {
    const prev = rounds[k - 1].at;
    // From a bus to a train takes the longer margin; everything else the usual one.
    const margin = (s, l) => {
      if (k === 1) return 0;
      if (!RAIL.has(net.lines[l][0])) return CHANGE;
      const before = rounds[k - 1], ride = before.ride.get(before.walk.get(s) ?? s);
      return RAIL.has(net.lines[ride[0]][0]) ? CHANGE : TO_TRAIN;
    };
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
          const ready = prev[s] + margin(s, l) - net.lineDep[p];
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
  return { rounds, found };
}
const search = (net, from, to, day, time, kinds) => sweep(net, from, to, day, time, kinds, MAX_RIDES).found;

// Rides that bring you to stop s in round k, and the stop where the first one starts.
function ridesTo(net, rounds, k, s) {
  const rides = [];
  for (; k > 0; k--) {
    if (rounds[k].walk.has(s)) s = rounds[k].walk.get(s);
    const ride = rounds[k].ride.get(s);
    rides.unshift(ride);
    s = net.lineStops[ride[2]];
  }
  return { rides, origin: s };
}

// The round that reaches s best; one more ride has to save more than 5 minutes.
function bestRound(rounds, s, first) {
  let best = null;
  for (let k = first; k < rounds.length; k++) {
    const at = rounds[k].at[s];
    if (at !== INF && (!best || at + 300 * (k - best.k) < best.at)) best = { k, at };
  }
  return best;
}

// Stations close to this end of the trip: the train should cover the way, the bus only the gap.
function nearStations(net, end) {
  net.stations ??= net.stops.flatMap((_, s) => (net.stopKind[s] === 1 ? [s] : []));
  const lat = end.place ? net.lat[end.place.stops[0]] : end.lat, lon = end.place ? net.lon[end.place.stops[0]] : end.lon;
  const list = net.stations.map((s) => [s, metres(lat, lon, net.lat[s], net.lon[s])]).sort((a, b) => a[1] - b[1]);
  return new Map(list.filter(([, m]) => m <= list[0][1] * 1.5 + 3000).slice(0, 6));
}

function hybridEnds(net, from, to) {
  const near = nearStations(net, from), far = nearStations(net, to);
  for (const [s, m] of [...near]) if (far.has(s)) (far.get(s) < m ? near : far).delete(s); // each station serves one end
  return { near, far, starts: access(net, from, "hybrid"), ends: access(net, to, "hybrid"), walkIn: access(net, from, "train"), walkOut: access(net, to, "train") };
}

// One route in three parts: bus (or walk) to a station, train, bus (or walk) to the destination.
function viaTrain(net, { near, far, starts, ends, walkIn, walkOut }, day, time) {
  const nowhere = new Map();
  const first = sweep(net, starts, nowhere, day, time, FEEDER, 2).rounds;
  const atStation = new Map(), board = new Map();
  for (const s of near.keys()) {
    const bus = bestRound(first, s, 1), walk = walkIn.has(s) ? time + walkIn.get(s) : INF;
    if (!bus && walk === INF) continue;
    const onFoot = !bus || walk <= bus.at + TO_TRAIN;
    atStation.set(s, onFoot ? null : bus.k);
    board.set(s, (onFoot ? walk : bus.at + TO_TRAIN) - time);
  }
  const rail = sweep(net, board, nowhere, day, time, RAIL, 2).rounds;
  const leave = new Map(), via = new Map(), out = [];
  const build = (s, k, post, walkAfter) => {
    const train = ridesTo(net, rail, k, s), pre = atStation.get(train.origin);
    const to = pre ? ridesTo(net, first, pre, train.origin) : null;
    const rides = [...(to?.rides ?? []), ...train.rides, ...post];
    if (rides.length <= 5) out.push(tighten(net, { rides, walkIn: to ? starts.get(to.origin) : walkIn.get(train.origin), walkOut: walkAfter }, day));
  };
  for (const s of far.keys()) {
    const got = bestRound(rail, s, 1);
    if (!got) continue;
    if (walkOut.has(s)) build(s, got.k, [], walkOut.get(s));
    for (const [u, sec] of [[s, 0], ...footpaths(net, s)]) {
      const ready = got.at + sec + CHANGE - time;
      if (ready < (leave.get(u) ?? INF)) { leave.set(u, ready); via.set(u, [s, got.k]); }
    }
  }
  for (const j of sweep(net, leave, ends, day, time, FEEDER, 2).found) {
    build(...via.get(net.lineStops[j.rides[0][2]]), j.rides, j.walkOut);
  }
  return out;
}

// Latest start of a trip on this line starting at or before max.
function lastStart(net, line, max, day) {
  let best = -INF;
  for (let shift = -1; shift <= 1; shift++) {
    const service = day + shift;
    if (service < 0 || service >= net.days) continue;
    for (let i = net.tripOff[line + 1] - 1; i >= net.tripOff[line]; i--) {
      const start = net.tripStart[i] + shift * DAY;
      if (start <= max && (net.tripMask[i] >> service) & 1) { best = Math.max(best, start); break; }
    }
  }
  return best;
}

const walkBetween = (net, a, b) => (a === b ? 0 : footpaths(net, a).find(([s]) => s === b)[1]);

// Leave home as late as the same connection allows, instead of waiting at the station.
function tighten(net, j, day) {
  const rides = j.rides.map((r) => [...r]);
  for (let i = rides.length - 2; i >= 0; i--) {
    const [l, , , off] = rides[i], [nl, nstart, nboard] = rides[i + 1];
    const spare = net.lines[nl][0] === 1 && net.lines[l][0] !== 1 ? TO_TRAIN : CHANGE;
    const walk = walkBetween(net, net.lineStops[off], net.lineStops[nboard]);
    rides[i][1] = Math.max(rides[i][1], lastStart(net, l, nstart + net.lineDep[nboard] - walk - spare - net.lineArr[off], day));
  }
  const [l0, start0, board0] = rides[0], [l1, start1, , off1] = rides.at(-1);
  return { ...j, rides, depart: start0 + net.lineDep[board0] - j.walkIn, arrive: start1 + net.lineArr[off1] + j.walkOut };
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
  const starts = access(net, from, mode);
  const ends = access(net, to, mode);
  if (mode === "hybrid") {
    // The fastest way first, whatever it rides. A sensible route with a train stays on the list even when a bus beats it.
    const parts = hybridEnds(net, from, to);
    const any = departures((t) => search(net, starts, ends, day, t, new Set(MODES.hybrid)), time, limit);
    const byTrain = departures((t) => viaTrain(net, parts, day, t), time, limit);
    const kept = worthShowing([...any, ...byTrain].reduce(keepBest, []), limit);
    const hasTrain = (j) => j.rides.some(([l]) => RAIL.has(net.lines[l][0]));
    if (!kept.some(hasTrain)) {
      const quickest = Math.min(...kept.map(took));
      const train = byTrain.find((j) => hasTrain(j) && took(j) <= longest(quickest));
      if (train) kept.splice(limit - 1, 1, train);
    }
    return kept.sort(byArrival).map((j) => describe(net, j));
  }
  const kinds = new Set(MODES[mode]);
  return departures((t) => search(net, starts, ends, day, t, kinds), time, limit).map((j) => describe(net, j));
}

const took = (j) => j.arrive - j.depart;
const longest = (quickest) => quickest * 1.5 + 1200;
const byArrival = (a, b) => a.arrive - b.arrive || a.rides.length - b.rides.length;
const keepBest = (kept, j) => (kept.some((o) => dominates(o, j)) ? kept : [...kept.filter((o) => !dominates(j, o)), j]);
function worthShowing(list, limit) {
  const quickest = Math.min(...list.map(took));
  return list.filter((j) => took(j) <= longest(quickest)).sort(byArrival).slice(0, limit);
}

// Walking all the way: always offered when it is short, and a longer walk only when it beats every ride.
export function walkOnly(net, from, to, time, trips) {
  const point = (end) => {
    if (!end.place) return { lat: end.lat, lon: end.lon };
    const s = end.place.stops.reduce((a, b) => (net.stopWeight[b] > net.stopWeight[a] ? b : a));
    return { lat: net.lat[s], lon: net.lon[s] };
  };
  const a = point(from), b = point(to), straight = metres(a.lat, a.lon, b.lat, b.lon), seconds = walkSeconds(straight);
  const soonest = Math.min(...trips.map((t) => t.arrive));
  if (straight < 30 || seconds > 5400 || (seconds > 1800 && time + seconds > soonest)) return null;
  return { seconds, metres: Math.round(straight * 1.3), from: a, to: b, first: time + seconds <= soonest + 120, fastest: time + seconds <= soonest };
}
// A ride far longer than the walk is not an option anyone takes.
export const beatsWalk = (walk) => (t) => !walk || t.arrive - t.depart <= walk.seconds * 2 + 600;

// Asks again just after each departure, and keeps the ones worth showing.
function departures(find, time, limit) {
  let kept = [];
  let t = time;
  for (let run = 0; run < 10 && kept.length < limit + 2; run++) {
    const found = find(t);
    if (!found.length) break;
    kept = found.reduce(keepBest, kept);
    t = Math.min(...found.map((j) => j.depart)) + 60;
  }
  return worthShowing(kept, limit);
}

function describe(net, j) {
  const legs = j.rides.map(([l, start, board, off]) => {
    const [kind, line, operator, sign] = net.lines[l];
    // Train headsigns in the feed are train numbers; the last station is what people look for.
    const headsign = kind === 1 ? net.stops[net.lineStops[net.stopOff[l + 1] - 1]][0] : sign;
    const stops = [];
    for (let p = board; p <= off; p++) {
      const [name, city, platform, code] = net.stops[net.lineStops[p]];
      const at = net.lineStops[p];
      stops.push({ name, city, platform, code, lat: +net.lat[at].toFixed(5), lon: +net.lon[at].toFixed(5), time: start + (p === board ? net.lineDep[p] : net.lineArr[p]) });
    }
    // start is when the ride leaves its first stop: live services name a ride by it.
    return { kind: KIND_NAMES[kind], line, operator, headsign, ...(kind === 1 && sign ? { number: sign } : {}), start, depart: stops[0].time, arrive: stops.at(-1).time, stops };
  });
  for (let i = 1; i < legs.length; i++) {
    const a = net.lineStops[j.rides[i - 1][3]], b = net.lineStops[j.rides[i][2]];
    legs[i].walkBefore = walkBetween(net, a, b);
  }
  return { depart: j.depart, arrive: j.arrive, walkIn: j.walkIn, walkOut: j.walkOut, transfers: legs.length - 1, legs };
}
