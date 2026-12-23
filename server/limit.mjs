// A fixed-window counter in memory. Each server instance keeps its own, so it slows a flood but is not a global cap:
// that is the job of a Vercel Firewall rule.
export function limiter(max, windowMs, size = 10000) {
  const seen = new Map();
  const live = (key, now) => {
    const e = seen.get(key);
    return e && now < e.until ? e : null;
  };
  return {
    // 0 when the request is allowed (and counted), otherwise the seconds to wait.
    take(key, now = Date.now()) {
      let e = live(key, now);
      if (!e) {
        seen.delete(key);
        if (seen.size >= size) seen.delete(seen.keys().next().value);
        seen.set(key, (e = { n: 0, until: now + windowMs }));
      }
      if (e.n >= max) return Math.ceil((e.until - now) / 1000);
      e.n++;
      return 0;
    },
    // Gives back one that was taken for work that then failed.
    give(key, now = Date.now()) {
      const e = live(key, now);
      if (e) e.n--;
    },
    get size() { return seen.size; },
  };
}

// Vercel overwrites these headers with the real address, so a client cannot choose it.
export const clientIp = (req) =>
  req.headers?.["x-real-ip"] || req.headers?.["x-forwarded-for"]?.split(",")[0].trim() || req.socket?.remoteAddress || "unknown";
