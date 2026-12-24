// A small map of the way to the stop. OpenStreetMap tiles for the few squares on screen, the route and two marks over them.
// It fits itself around the person and the stop, and moves only when one of them would leave the frame.
const SIZE = 256, EDGE = 34, TOP_ZOOM = 18;
const NS = "http://www.w3.org/2000/svg";

// Pixels on the whole-world map at a zoom level.
export function pixel({ lat, lon }, zoom) {
  const scale = SIZE * 2 ** zoom, s = Math.sin((lat * Math.PI) / 180);
  return [((lon + 180) / 360) * scale, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * scale];
}

// The closest zoom whose frame holds every point, and the top left corner that centres them.
export function fit(points, width, height) {
  for (let zoom = TOP_ZOOM; ; zoom--) {
    const px = points.map((p) => pixel(p, zoom)), xs = px.map((p) => p[0]), ys = px.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    if (zoom === 3 || (x1 - x0 <= width - 2 * EDGE && y1 - y0 <= height - 2 * EDGE)) {
      return { zoom, left: Math.round((x0 + x1 - width) / 2), top: Math.round((y0 + y1 - height) / 2) };
    }
  }
}

export function tiles({ zoom, left, top }, width, height) {
  const out = [];
  for (let x = Math.floor(left / SIZE); x * SIZE < left + width; x++) {
    for (let y = Math.floor(top / SIZE); y * SIZE < top + height; y++) {
      out.push({ url: `https://tile.openstreetmap.org/${zoom}/${x}/${y}.png`, x: x * SIZE - left, y: y * SIZE - top });
    }
  }
  return out;
}

const shape = (name, attrs) => { const el = document.createElementNS(NS, name); for (const k in attrs) el.setAttribute(k, attrs[k]); return el; };

export function drawMap(box, { fix, stop, points, next = 0 }) {
  box.hidden = false;
  const width = box.clientWidth, height = box.clientHeight;
  if (!width) return;
  const line = points?.map(([lat, lon]) => ({ lat, lon })) ?? [fix, stop];
  let frame = box.frame;
  const spot = frame && pixel(fix, frame.zoom);
  const inside = frame && spot[0] - frame.left > 16 && spot[0] - frame.left < width - 16 && spot[1] - frame.top > 16 && spot[1] - frame.top < height - 16;
  const best = fit([fix, stop, ...line.slice(next)], width, height); // only the way still ahead
  if (!inside || frame.width !== width || frame.points !== points || best.zoom > frame.zoom) {
    frame = box.frame = { ...best, width, points };
    const pics = tiles(frame, width, height).map((t) => {
      const img = Object.assign(new Image(SIZE, SIZE), { alt: "", src: t.url });
      img.style.cssText = `left:${t.x}px;top:${t.y}px`;
      return img;
    });
    const svg = shape("svg", { width, height, "aria-hidden": "true" });
    const at = (p) => pixel(p, frame.zoom).map((v, i) => (v - (i ? frame.top : frame.left)).toFixed(1));
    if (points) svg.append(shape("polyline", { points: line.map((p) => at(p).join(",")).join(" ") }));
    const [sx, sy] = at(stop);
    svg.append(shape("circle", { class: "goal", cx: sx, cy: sy, r: 11 }), shape("circle", { class: "goal-dot", cx: sx, cy: sy, r: 4 }), shape("circle", { class: "me", r: 8 }));
    const credit = Object.assign(document.createElement("a"), { href: "https://www.openstreetmap.org/copyright", target: "_blank", rel: "noopener", textContent: "© OpenStreetMap" });
    box.replaceChildren(...pics, svg, credit);
  }
  const me = box.querySelector(".me"), [x, y] = pixel(fix, frame.zoom);
  me.setAttribute("cx", x - frame.left);
  me.setAttribute("cy", y - frame.top);
}
