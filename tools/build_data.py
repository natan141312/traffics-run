"""Compact the Ministry of Transport GTFS feed into one small file for the route engine.

usage: python tools/build_data.py feed.zip data/net.bin.gz [YYYY-MM-DD]

File: gzip( uint32 header length | JSON header, space padded | typed arrays, 4-byte aligned ).
Trips sharing route, stops and running times form one "line" that stores only start times,
so trips inside a line can never overtake each other.
"""
import array, collections, csv, datetime as dt, gzip, io, json, re, struct, sys, zipfile
from zoneinfo import ZoneInfo

DAYS = 14
KINDS = {"3": 0, "2": 1, "0": 2, "5": 3, "8": 4}  # bus, train, light rail, cable, service taxi
WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]


def seconds(s):
    h, m, x = s.split(":")
    return int(h) * 3600 + int(m) * 60 + int(x)


def field(desc, name):
    m = re.search(name + r":\s*(.*?)\s*(?:רחוב:|עיר:|רציף:|קומה:|$)", desc)
    return m.group(1) if m else ""


def build(feed, start):
    z = zipfile.ZipFile(feed)

    def rows(name):
        r = csv.reader(io.TextIOWrapper(z.open(name), encoding="utf-8-sig", newline=""))
        head = {k: i for i, k in enumerate(next(r))}
        return head, r

    dates = [start + dt.timedelta(i) for i in range(DAYS)]
    h, r = rows("calendar.txt")
    service = {}
    for x in r:
        m = 0
        for i, d in enumerate(dates):
            if x[h["start_date"]] <= d.strftime("%Y%m%d") <= x[h["end_date"]] and x[h[WEEKDAYS[d.weekday()]]] == "1":
                m |= 1 << i
        if m:
            service[x[h["service_id"]]] = m

    h, r = rows("agency.txt")
    agency = {x[h["agency_id"]]: x[h["agency_name"]] for x in r}
    h, r = rows("routes.txt")
    routes = {x[h["route_id"]]: (KINDS[x[h["route_type"]]], x[h["route_short_name"]], agency.get(x[h["agency_id"]], ""))
              for x in r if x[h["route_type"]] in KINDS}
    h, r = rows("trips.txt")
    trips = {}
    for x in r:
        m = service.get(x[h["service_id"]])
        if m and x[h["route_id"]] in routes:
            trips[x[h["trip_id"]]] = (x[h["route_id"]], m, x[h["trip_headsign"]].replace("_", ", "))

    lines = {}
    h, r = rows("stop_times.txt")
    T, A, D, S, Q, P, O = (h[k] for k in ("trip_id", "arrival_time", "departure_time", "stop_id",
                                          "stop_sequence", "pickup_type", "drop_off_type"))

    def flush(trip, buf):
        if len(buf) < 2:
            return
        buf.sort()
        route, mask, head = trips[trip]
        base = buf[0][2]
        key = (routes[route], tuple((b[3], b[4], b[1] - base, b[2] - base) for b in buf))
        starts = lines.setdefault(key, (head, {}))[1]
        starts[base] = starts.get(base, 0) | mask

    cur, buf = None, []
    for x in r:
        if x[T] != cur:
            if buf:
                flush(cur, buf)
            cur, buf = x[T], []
        if cur in trips:
            flags = (x[P] == "1") | (x[O] == "1") << 1
            buf.append((int(x[Q]), seconds(x[A]), seconds(x[D]), x[S], flags))
    if buf:
        flush(cur, buf)

    used, weight = set(), collections.Counter()
    for (_, stops), (_, starts) in lines.items():
        for s in stops:
            used.add(s[0])
            weight[s[0]] += len(starts)
    train = {s[0] for (route, stops) in lines for s in stops if route[0] == 1}
    h, r = rows("stops.txt")
    index, names, info = {}, {}, []
    lat, lon = array.array("f"), array.array("f")
    stop_kind, stop_weight = array.array("B"), array.array("I")
    for x in r:
        sid = x[h["stop_id"]]
        if sid not in used:
            continue
        index[sid] = len(info)
        desc = x[h["stop_desc"]]
        info.append([x[h["stop_name"]].replace("''", '"'), field(desc, "עיר").replace("''", '"'), field(desc, "רציף"), x[h["stop_code"]]])
        lat.append(float(x[h["stop_lat"]]))
        lon.append(float(x[h["stop_lon"]]))
        stop_kind.append(1 if sid in train else 0)
        stop_weight.append(weight[sid])

    meta = []
    line_stops, line_flags = array.array("I"), array.array("B")
    line_arr, line_dep = array.array("I"), array.array("I")
    stop_off, trip_off = array.array("I", [0]), array.array("I", [0])
    trip_start, trip_mask = array.array("I"), array.array("H")
    for (route, stops), (head, starts) in lines.items():
        meta.append([route[0], route[1], route[2], head])
        for sid, flags, a, d in stops:
            line_stops.append(index[sid]); line_flags.append(flags); line_arr.append(a); line_dep.append(d)
        for t in sorted(starts):
            trip_start.append(t); trip_mask.append(starts[t])
        stop_off.append(len(line_stops)); trip_off.append(len(trip_start))

    arrays = dict(lat=lat, lon=lon, stopKind=stop_kind, stopWeight=stop_weight, lineStops=line_stops,
                  lineFlags=line_flags, lineArr=line_arr, lineDep=line_dep, stopOff=stop_off,
                  tripOff=trip_off, tripStart=trip_start, tripMask=trip_mask)
    header = {"start": start.isoformat(), "days": DAYS, "stops": info, "lines": meta, "arrays": {}}
    body = b""
    for name, a in arrays.items():
        header["arrays"][name] = [a.typecode, len(body), len(a)]
        body += a.tobytes()
        body += b"\0" * (-len(body) % 4)
    head = json.dumps(header, ensure_ascii=False, separators=(",", ":")).encode()
    head += b" " * (-len(head) % 4)
    print(f"stops {len(info)}  lines {len(meta)}  trips {len(trip_start)}  raw {(len(head) + len(body)) / 1e6:.1f}MB")
    return struct.pack("<I", len(head)) + head + body


if __name__ == "__main__":
    day = dt.date.fromisoformat(sys.argv[3]) if len(sys.argv) > 3 else dt.datetime.now(ZoneInfo("Asia/Jerusalem")).date()
    # One day back, so trips that started yesterday and run past midnight are still found.
    out = gzip.compress(build(sys.argv[1], day - dt.timedelta(1)), 9, mtime=0)
    open(sys.argv[2], "wb").write(out)
    print(f"written {len(out) / 1e6:.2f}MB")
