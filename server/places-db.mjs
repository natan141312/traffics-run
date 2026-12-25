// Search over places.sqlite: towns, streets, house numbers, businesses, institutions, junctions.
// Needs Node 22.13 or later (built-in node:sqlite), no packages.
import { DatabaseSync } from "node:sqlite";

export const norm = (s = "") => s.replace(/\u05be/g, " ").normalize("NFKC").toLowerCase().replace(/["'׳״`´’‘“”„]|[\u0591-\u05c7]/g, "").normalize("NFD").replace(/\p{Mn}/gu, "").replace(/[^0-9a-z\u05d0-\u05ea\u0600-\u06ff\u0400-\u04ff]+/g, " ").trim();
// One spelling for full and short Hebrew writing (שינקין / שנקין). Must match common.py, which built the index.
export const skel = (w) => {
  if (!/^[א-ת]/.test(w) || w.length < 3) return w;
  const r = w[0] + w.slice(1, -1).replace(/[וי]/g, "") + w.at(-1);
  return r.length < 3 ? w.replace(/וו+/g, "ו").replace(/יי+/g, "י") : r;
};
export const bare = (w) => (w[0] === "ה" && w.length > 3 ? w.slice(1) : w); // הכותל -> כותל
const words = (s) => norm(s).split(" ").filter(Boolean).map(skel);
const GENERIC = words("בית חולים ביח ביהח מרכז רפואי קניון מלון סניף רחוב שדרות שכונת קמפוס דרך שד");
const FILLER = new Set(["רחב", "רח"]);

export function openPlaces(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  const find = db.prepare("SELECT p.*, t.name AS town FROM search s JOIN places p ON p.id = s.rowid LEFT JOIN towns t ON t.id = p.town_id WHERE search MATCH ? ORDER BY s.rowid LIMIT ?");
  const house = db.prepare("SELECT * FROM addresses WHERE street_id = ? AND number BETWEEN ? AND ? ORDER BY abs(number - ?), letter");
  const term = (w, prefix) => `"${w}"${prefix && w.length > 1 ? "*" : ""}`;
  const match = (tokens, loose, limit = 500) => {
    if (!tokens.length) return [];
    const q = tokens.map((w, i) => {
      const last = i === tokens.length - 1;
      const forms = [...new Set([w, bare(w), ...(loose && /^[בלמו]/.test(w) && w.length > 3 ? [w.slice(1), bare(w.slice(1))] : [])])];
      return `(${forms.map((f) => term(f, last)).join(" OR ")})`;
    }).join(" AND ");
    return find.all(q, limit);
  };

  const score = (row, tokens, near) => {
    // Words that only say what kind of place it is, or which town, do not make a name longer or a match better.
    const type = new Set([...words(row.category ?? ""), ...GENERIC]);
    const town = row.kind === "town" ? new Set() : new Set(words(row.town ?? "").map(bare));
    const asked = tokens.map((w, i) => [bare(w), i === tokens.length - 1]);
    const rest = asked.filter(([w]) => !town.has(w)), core = rest.length ? rest : asked;
    const fit = (text) => {
      const all = words(text).map(bare).filter((w) => rest.length ? !town.has(w) : true);
      const own = all.filter((w) => !type.has(w)), list = own.length ? own : all, hit = new Set();
      let s = 0;
      for (const [w, last] of core) {
        const x = all.find((y) => y === w) ?? (last ? all.find((y) => y.startsWith(w)) : undefined);
        if (x === undefined) { if (type.has(w)) s += 1; continue; }
        s += x === w ? 3 : 2;
        hit.add(x);
      }
      const used = list.filter((w) => hit.has(w)).length;
      if (list.length && used === list.length) s += 4;
      return s - Math.min(4, list.length - used) * 0.6;
    };
    let s = Math.max(fit(row.name), ...(row.other_names ?? "").split("|").filter(Boolean).map((o) => fit(o) - 0.4));
    s += row.weight / 12 + (asked.length - rest.length) * 1.5 + (row.kind === "town" ? 1 : 0) + (row.confidence < 0.3 ? -5 : row.confidence - 1);
    if (near) s -= Math.min(4, Math.hypot((row.lat - near.lat) * 111, (row.lon - near.lon) * 94) / 15);
    return s;
  };

  // An exact house number, else a point between its neighbours, else the street itself.
  function locate(row, number, letter) {
    const near = house.all(row.source_id, number - 20, number + 20, number);
    const exact = near.filter((a) => a.number === number);
    if (exact.length) return { ...(exact.find((a) => a.letter === letter) ?? exact[0]), exact: true };
    const side = near.filter((a) => a.number % 2 === number % 2), low = side.find((a) => a.number < number), high = side.find((a) => a.number > number);
    if (low && high) {
      const f = (number - low.number) / (high.number - low.number);
      return { lat: low.lat + (high.lat - low.lat) * f, lon: low.lon + (high.lon - low.lon) * f, exact: false };
    }
    const one = near.find((a) => Math.abs(a.number - number) <= 6);
    return one ? { ...one, exact: false } : { lat: row.lat, lon: row.lon, exact: false };
  }

  function search(text, { limit = 6, near } = {}) {
    const typed = words(text), some = typed.filter((w) => !FILLER.has(w)), all = some.length ? some : typed;
    const at = all.findIndex((w, i) => i > 0 && /^\d{1,4}[א-ת]?$/.test(w));
    const plain = at > 0 ? all.filter((_, i) => i !== at) : all;
    let rows = match(all, false), partial = false;
    if (at > 0) rows = [...match(plain, false).filter((r) => r.kind === "street"), ...rows];
    if (!rows.length) rows = match(plain, false);
    if (!rows.length) rows = match(plain, true);
    if (!rows.length && plain.length > 1) { // one word is unknown: the best results without it
      partial = true;
      rows = plain.flatMap((_, i) => match(plain.filter((_, j) => j !== i), true, 60));
    }
    const seen = new Set(), out = [];
    const ranked = rows.map((r) => [r, score(r, at > 0 && r.kind === "street" ? plain : all, near) + (at > 0 && r.kind === "street" ? 3 : 0)]).sort((a, b) => b[1] - a[1]);
    for (const [r] of ranked) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      let name = r.name, lat = r.lat, lon = r.lon, exact = true;
      if (at > 0 && r.kind === "street") {
        const [, n, letter] = all[at].match(/^(\d+)(.?)$/), p = locate(r, +n, letter);
        ({ lat, lon, exact } = p);
        name = `${r.name} ${n}${letter}`;
      }
      const detail = r.kind === "town" ? "יישוב" : [r.address, r.town].filter(Boolean).join(", ");
      const key = `${norm(name)}|${norm(detail)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ name, detail, lat, lon, kind: r.kind, category: r.category, exact, partial });
      if (out.length === limit) break;
    }
    return out;
  }
  return { search, close: () => db.close() };
}
