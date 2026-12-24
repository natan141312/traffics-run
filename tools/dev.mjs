// Local server: static files from src plus the two API functions. `npm run dev`
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json" };
createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  if (path === "/api/plan" || path === "/api/stops" || path === "/api/places" || path === "/api/live" || path === "/api/walk") {
    let body = "";
    for await (const chunk of req) body += chunk;
    req.body = body ? JSON.parse(body) : {};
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
