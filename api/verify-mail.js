import { firebaseConfig } from "../src/firebase-config.js";
import { sendVerification } from "../server/mail.mjs";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  res.setHeader("Cache-Control", "no-store");
  try {
    const [status, body] = await sendVerification(req.body ?? {}, { env: process.env, apiKey: firebaseConfig.apiKey });
    res.status(status).json(body);
  } catch (error) {
    console.error(error.message);
    res.status(502).json({ error: "send" });
  }
}
