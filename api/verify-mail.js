import { firebaseConfig } from "../src/firebase-config.js";
import { sendVerification } from "../server/mail.mjs";
import { clientIp, limiter } from "../server/limit.mjs";

const calls = limiter(10, 60 * 60000); // per address and hour, before anything reaches Google

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  res.setHeader("Cache-Control", "no-store");
  // 503, not 429: the app then uses Firebase's own mail.
  if (calls.take(clientIp(req))) return res.status(503).json({ error: "limit" });
  let input;
  try { input = req.body ?? {}; } catch { return res.status(400).json({ error: "body" }); }
  try {
    const [status, body] = await sendVerification(input, { env: process.env, apiKey: firebaseConfig.apiKey });
    res.status(status).json(body);
  } catch (error) {
    console.error(error.message);
    res.status(502).json({ error: "send" });
  }
}
