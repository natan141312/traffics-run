// Local server: static files from src plus the two API functions. `npm run dev`
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

// The same security headers as production, so a blocked resource shows up here first.
const headers = JSON.parse(await readFile("vercel.json", "utf8")).headers[0].headers;
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json" };
createServer(async (req, res) => {
  for (const h of headers) res.setHeader(h.key, h.value);
  const path = new URL(req.url, "http://localhost").pathname;
  if (path === "/api/plan" || path === "/api/stops" || path === "/api/departures" || path === "/api/lines" || path === "/api/places" || path === "/api/verify-mail" || path === "/api/live") {
    let body = "";
    for await (const chunk of req) body += chunk;
    Object.defineProperty(req, "body", { get: () => (body ? JSON.parse(body) : {}) }); // throws late, as on Vercel
    res.status = (code) => ((res.statusCode = code), res);
    res.json = (data) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(data)); };
    return (await import(`..${path}.js`)).default(req, res);
  }
  try {
    const file = join("src", normalize(path === "/" ? "/index.html" : path));
    res.setHeader("Content-Type", types[extname(file)] ?? "application/octet-stream");
    res.end(await readFile(file));
  } catch {
    res.statusCode = 404;
    res.end();
  }
}).listen(5180, "127.0.0.1", () => console.log("http://localhost:5180"));
