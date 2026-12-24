// Temporary: shows what the free live sources answer from Vercel. Not merged.
const URLS = {
  curlbus: (s) => `https://curlbus.app/${encodeURIComponent(s)}`,
  stride: () => "https://open-bus-stride-api.hasadna.org.il/siri_snapshots/list?limit=2&order_by=id%20desc",
};
export default async function probe(req, res) {
  const which = String(req.query?.src || "");
  const stop = String(req.query?.stop || "").replace(/\D/g, "").slice(0, 6);
  if (!URLS[which]) return res.status(400).json({ error: "src" });
  const t0 = Date.now();
  try {
    const r = await fetch(URLS[which](stop), { headers: { Accept: "application/json", "User-Agent": "traffic-run-probe/1.0" }, signal: AbortSignal.timeout(8000) });
    const text = await r.text();
    res.status(200).json({ status: r.status, ms: Date.now() - t0, now: new Date().toISOString(), body: text.slice(0, 6000) });
  } catch (e) {
    res.status(200).json({ error: String(e), ms: Date.now() - t0 });
  }
}
