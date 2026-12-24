// One icon family on a 24px grid: solid bodies with cut-outs, 2px round strokes, and one accent part
// (var(--ic), set in styles.css) so each icon has a focal point.
const svg = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const fill = (d) => `<path fill="currentColor" fill-rule="evenodd" d="${d}"/>`;
const accent = (d) => `<path fill="var(--ic,currentColor)" d="${d}"/>`;
const line = (d, color = "currentColor", width = 2) => `<path fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`;
const hot = (d, width) => line(d, "var(--ic,currentColor)", width);
const dot = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const lamps = (y, a = 8, b = 16) => fill(dot(a, y, 1.3) + dot(b, y, 1.3)).replace("currentColor", "var(--paper-ic,#fff)") + accent(dot(a, y, 0.9) + dot(b, y, 0.9));

export const icons = {
  bus: svg(fill("M7 2h10a3.500 3.500 0 0 1 3.500 3.500V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V5.500A3.500 3.500 0 0 1 7 2ZM6 7v5.500h12V7ZM6.700 19h3v2a1.500 1.500 0 0 1-3 0ZM14.300 19h3v2a1.500 1.500 0 0 1-3 0Z")
    + accent("M8.500 3.600h7a.9.900 0 0 1 0 1.8h-7a.9.900 0 0 1 0-1.8Z") + lamps(15.700)),
  train: svg(fill("M12 1.500c4.800 0 7.500 3.300 7.500 8.500v4.500a4 4 0 0 1-4 4h-7a4 4 0 0 1-4-4V10c0-5.200 2.700-8.500 7.500-8.500ZM7.200 10.500h9.600C16.400 7 14.700 5 12 5s-4.4 2-4.800 5.500Z")
    + line("M8.500 19 6 22.500M15.500 19l2.500 3.500") + hot("M7.300 21h9.400") + lamps(14.500, 8.300, 15.700)),
  lightrail: svg(hot("M9 2h6M12 2v3") + fill("M8 5h8a3 3 0 0 1 3 3v9.500a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V8a3 3 0 0 1 3-3ZM7.200 8.500v5h3.900v-5ZM12.900 8.500v5h3.900v-5Z")
    + line("M8 22h8") + lamps(16.500, 8.500, 15.500)),
  cable: svg(hot("M2 6.500 22 2.500") + line("M12 4.700V9") + fill("M7 9h10a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3ZM6.200 11.800v4h5v-4ZM12.800 11.800v4h5v-4Z")),
  taxi: svg(accent("M9 3h6a1 1 0 0 1 1 1v2.500H8V4a1 1 0 0 1 1-1Z")
    + fill("M7.500 7.500h9a2 2 0 0 1 1.900 1.4L20 13a2.500 2.500 0 0 1 1 2v3.500H3V15a2.500 2.500 0 0 1 1-2l1.6-4.100a2 2 0 0 1 1.9-1.4ZM8 9.300 6.700 12.700h10.600L16 9.300ZM4.500 18.500h3.500v1.500a1.500 1.500 0 0 1-3.500 0ZM16 18.500h3.500v1.500a1.500 1.500 0 0 1-3.500 0Z") + lamps(15.700, 7, 17)),
  // one route: start stop, bend, and the destination
  hybrid: svg(line("M7.500 19h8a3.500 3.500 0 0 0 0-7h-7a3.500 3.500 0 0 1 0-7h6", "currentColor", 2.600)
    + fill(dot(5, 19, 3.200) + dot(5, 19, 1.3)) + accent("M18.500 1.500a4 4 0 0 1 4 4c0 2.700-4 6.500-4 6.500s-4-3.800-4-6.500a4 4 0 0 1 4-4Zm0 2.600a1.4 1.4 0 1 0 0 2.800 1.4 1.4 0 0 0 0-2.800Z").replace("<path ", '<path fill-rule="evenodd" ')),
  // a compass needle, half lit
  active: svg(fill("M20.800 3.200 3.500 10.100c-1 .4-.9 1.800.1 2.1l6.200 1.700Z") + accent("M20.800 3.200 13.900 20.500c-.4 1-1.800.9-2.1-.1l-2-6.500Z")),
  walk: svg(accent(dot(13.500, 3.800, 2.300)) + line("M12.500 8.500 10.500 14l3 3 1 4.500M10.500 14 7.500 21.500M12.500 8.500 8 10.500 7 14M12.500 8.500l2.500 3.500 3.500 1.500", "currentColor", 2.300)),
  user: svg(accent(dot(12, 7.200, 4.700)) + fill("M12 13.800c5 0 8.700 2.700 8.700 6.200a2 2 0 0 1-2 2H5.300a2 2 0 0 1-2-2c0-3.500 3.700-6.200 8.700-6.200Z")),
  here: svg(line(dot(12, 12, 7.500) + "M12 1.500v3M12 19.500v3M1.500 12h3M19.500 12h3") + accent(dot(12, 12, 3.300))),
  swap: svg(line("M7.500 20V4.500M3.500 8.500l4-4 4 4") + hot("M16.500 4v15.500M12.500 15.500l4 4 4-4")),
  clock: svg(line(dot(12, 12, 9.200)) + hot("M12 6.800V12l3.500 2.300")),
  save: svg(line("M6 4.500A1.500 1.500 0 0 1 7.500 3h9A1.500 1.500 0 0 1 18 4.500V21l-6-4.500L6 21Z") + hot("M12 6.500v6M9 9.500h6")),
  bell: svg(fill("M12 3a6.500 6.500 0 0 1 6.500 6.500c0 4.500 1.2 6 2 6.800.6.700.2 1.7-.8 1.7H4.300c-1 0-1.4-1-.8-1.7.8-.8 2-2.3 2-6.8A6.500 6.500 0 0 1 12 3Z") + accent("M9 19.500h6a3 3 0 0 1-6 0Z") + accent(dot(18, 5, 3))),
  sun: svg(accent(dot(12, 12, 4.500)) + line("M12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M4.900 4.900l1.800 1.8M17.300 17.300l1.8 1.8M19.100 4.900l-1.800 1.8M6.700 17.300l-1.8 1.8")),
  moon: svg(fill("M10.500 3a9.200 9.200 0 1 0 10.5 11.5A7.500 7.500 0 0 1 10.500 3Z") + accent(dot(17.500, 6, 1.6))),
  auto: svg(line(dot(12, 12, 9)) + accent("M12 3a9 9 0 0 1 0 18Z")),
  share: svg(line("M8.200 10.800 15.800 6.700M8.200 13.200l7.600 4.100") + fill(dot(5.500, 12, 3) + dot(18.500, 18.500, 3)) + accent(dot(18.500, 5.500, 3))),
  logout: svg(line("M13 3.500H6.500a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2H13") + hot("M10.500 12h10M17 8.500l3.500 3.5-3.500 3.500")),
  mail: svg(line("M3.500 6.500h17v11h-17ZM4 7l8 6.500L20 7")),
  lock: svg(line("M6 10.500h12v10H6ZM8.500 10.500V7.800a3.500 3.500 0 0 1 7 0v2.7")),
  eye: svg(line("M2.500 12C5 7.500 8.300 5.800 12 5.800S19 7.500 21.500 12C19 16.500 15.700 18.200 12 18.200S5 16.500 2.500 12Z" + dot(12, 12, 2.800))),
  home: svg(fill("M12 2.500 22 11.500a1.200 1.200 0 0 1-.8 2.1H19.500V20a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-6.400H2.800a1.200 1.200 0 0 1-.8-2.100ZM10 14v5.500h4V14Z")),
  work: svg(line("M9 6.500V5a1.500 1.500 0 0 1 1.500-1.500h3A1.500 1.500 0 0 1 15 5v1.500") + fill("M4.500 7h15A2.500 2.500 0 0 1 22 9.500V18a2.500 2.500 0 0 1-2.500 2.500h-15A2.500 2.500 0 0 1 2 18V9.500A2.500 2.500 0 0 1 4.500 7Z") + accent("M10 12h4v3h-4Z")),
  star: svg(line("M12 3l2.700 5.700 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.8Z")),
  search: svg(line(dot(10.500, 10.500, 6.500) + "M15.500 15.500 21 21")),
  back: svg(line("M9 5l7 7-7 7", "currentColor", 2.400)),
  check: svg(line("M5 12.500l4.500 4.500L19 7.500", "currentColor", 2.600)),
  close: svg(line("M6 6l12 12M18 6 6 18", "currentColor", 2.400)),
};

// The owner's chosen 3D artwork, for places big enough to show it.
export const art = (name, size = 40) => `<img class="art3d" src="/art/${name}.webp" width="${size}" height="${size}" alt=""/>`;
export const emptyArt = () => '<img class="scene" src="/art/empty.webp" width="590" height="553" alt=""/>';
