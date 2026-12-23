// Local stand-in for one Vercel instance: the real api/ handlers over a snapshot, no outbound network.
// node server.mjs <root> [port]
import { createServer } from "node:http";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [root, port = "5299"] = process.argv.slice(2);
if (root) {
  process.chdir(root);
  globalThis.fetch = () => Promise.reject(new Error("outbound network blocked in load test"));
  const api = {};
  for (const n of ["plan", "stops"]) api[`/api/${n}`] = (await import(pathToFileURL(join(process.cwd(), "api", `${n}.js`)))).default;
  createServer((req, res) => {
    if (req.url === "/mem") return res.end(JSON.stringify(process.memoryUsage()));
    const run = api[req.url];
    if (!run) return res.writeHead(404).end();
    const chunks = [];
    let size = 0;
    req.on("data", (c) => { size += c.length; if (size <= 4.5e6) chunks.push(c); });
    req.on("end", () => {
      if (size > 4.5e6) return res.writeHead(413).end(); // Vercel's body limit
      res.status = (code) => ((res.statusCode = code), res);
      res.json = (data) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(data)); };
      // As on Vercel: the body is parsed on first read, and broken JSON throws there.
      Object.defineProperty(req, "body", { get: () => (chunks.length ? JSON.parse(Buffer.concat(chunks)) : {}) });
      try { run(req, res); } catch { res.writeHead(500).end(); }
    });
  }).listen(+port, "127.0.0.1", () => console.log("ready"));
}
