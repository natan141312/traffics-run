// The branded verification mail: a Firebase action link, sent from the owner's Gmail.
// Environment (set in Vercel, never in the repo): GMAIL_USER, GMAIL_APP_PASSWORD, FIREBASE_SERVICE_ACCOUNT (the key file's JSON).
import { createSign } from "node:crypto";
import { connect } from "node:tls";
import { limiter } from "./limit.mjs";

export const SITE = "https://trafficrun.vercel.app";

export function mailHtml(link) {
  const stop = (color, label) => `<td><div style="width:18px;height:18px;border-radius:50%;background:${color};margin:0 auto 6px"></div>${label}</td>`;
  return `<!doctype html><html lang="he" dir="rtl"><body style="margin:0;padding:24px;background:#EFF3F8;font-family:Arial,sans-serif;color:#0A122B">
<table role="presentation" width="100%" style="max-width:520px;margin:0 auto;background:#fff;border-radius:20px;overflow:hidden" dir="rtl">
<tr><td style="background:#0A122B;padding:26px;text-align:center"><img src="${SITE}/icons/icon-192.png" width="88" height="88" alt="Traffic Run" style="border-radius:20px"><div style="color:#fff;font-size:24px;font-weight:bold;margin-top:10px">Traffic Run</div></td></tr>
<tr><td style="padding:28px 28px 8px;text-align:right"><h1 style="margin:0 0 10px;font-size:24px">עוד תחנה אחת ואתה בפנים</h1><p style="margin:0;line-height:1.6">לחץ על הכפתור כדי לאמת את כתובת המייל שלך.</p></td></tr>
<tr><td style="padding:18px 28px;text-align:center"><a href="${link}" style="display:block;background:#013CDC;color:#fff;text-decoration:none;font-weight:bold;font-size:18px;padding:16px;border-radius:14px">אימות המייל</a></td></tr>
<tr><td style="padding:0 28px 24px;text-align:right"><table role="presentation" width="100%" style="text-align:center;font-size:13px;color:#53637A"><tr>${stop("#43D598", "נרשמת")}${stop("#F6C453", "מאמתים")}${stop("#64A4FF", "מסלולים שמורים")}</tr></table>
<p style="font-size:13px;color:#53637A;margin:20px 0 0">לא נרשמת? אפשר להתעלם מהמייל הזה.</p></td></tr></table></body></html>`;
}

const b64 = (text) => Buffer.from(text).toString("base64");

export function message({ from, to, link }) {
  const word = (text) => `=?UTF-8?B?${b64(text)}?=`;
  return [
    `From: Traffic Run <${from}>`, `To: <${to}>`, `Subject: ${word("אימות המייל שלך ב-Traffic Run")}`,
    "MIME-Version: 1.0", "Content-Type: text/html; charset=UTF-8", "Content-Transfer-Encoding: base64", "",
    b64(mailHtml(link)).match(/.{1,76}/g).join("\r\n"),
  ].join("\r\n");
}

// Just enough SMTP for one mail over TLS. `open` is replaceable so tests need no network.
export async function sendMail({ user, pass, to, data }, open = () => connect({ host: "smtp.gmail.com", port: 465, servername: "smtp.gmail.com" })) {
  if (/[\r\n<>]/.test(to)) throw new Error("bad address");
  const socket = open();
  socket.setEncoding("utf8");
  socket.setTimeout(10000, () => socket.destroy(new Error("smtp timeout")));
  let buffer = "", wake;
  const failed = new Promise((_, reject) => { socket.on("error", reject); socket.on("close", () => reject(new Error("smtp closed"))); });
  failed.catch(() => {});
  socket.on("data", (chunk) => { buffer += chunk; wake?.(); });
  // A reply ends with "NNN text"; lines before it use "NNN-".
  const reply = async (expected) => {
    let found;
    while (!(found = /^(\d{3}) .*\r\n/m.exec(buffer))) await Promise.race([new Promise((done) => (wake = done)), failed]);
    buffer = "";
    if (found[1] !== expected) throw new Error(`smtp ${found[1]}`);
  };
  const say = (line, expected) => { socket.write(`${line}\r\n`); return reply(expected); };
  try {
    await reply("220");
    await say("EHLO traffics-run", "250");
    await say(`AUTH PLAIN ${b64(`\0${user}\0${pass}`)}`, "235");
    await say(`MAIL FROM:<${user}>`, "250");
    await say(`RCPT TO:<${to}>`, "250");
    await say("DATA", "354");
    await say(`${data}\r\n.`, "250");
    socket.end("QUIT\r\n");
  } catch (error) { socket.destroy(); throw error; }
}

const post = async (fetcher, url, body, headers = {}) => {
  const res = await fetcher(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) throw new Error(`${new URL(url).pathname} ${res.status} ${json.error?.message ?? ""}`);
  return json;
};

async function accessToken(account, fetcher) {
  const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const claim = `${part({ alg: "RS256", typ: "JWT" })}.${part({ iss: account.client_email, scope: "https://www.googleapis.com/auth/identitytoolkit", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 600 })}`;
  const signature = createSign("RSA-SHA256").update(claim).sign(account.private_key, "base64url");
  const { access_token } = await post(fetcher, "https://oauth2.googleapis.com/token", { grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${claim}.${signature}` });
  return access_token;
}

// The address is not verified yet, so anyone can register someone else's: cap what the owner's Gmail sends.
export const mailLimits = () => ({
  again: limiter(1, 60000), // one address: once a minute
  daily: limiter(5, 86400000), // one address: five a day
  total: limiter(200, 86400000), // this instance, under Gmail's daily limit
});
const defaultLimits = mailLimits();

// Returns [status, body]. The caller proves who they are with their own sign-in token, so mail goes only to their address.
export async function sendVerification({ idToken }, { env, apiKey, fetcher = fetch, send = sendMail, limits = defaultLimits }) {
  const { GMAIL_USER: user, GMAIL_APP_PASSWORD: pass, FIREBASE_SERVICE_ACCOUNT: key } = env;
  if (!user || !pass || !key) return [503, { error: "not-configured" }];
  if (typeof idToken !== "string" || idToken.length > 4000) return [400, { error: "token" }];
  let person;
  try { [person] = (await post(fetcher, `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`, { idToken })).users; }
  catch { return [401, { error: "token" }]; }
  if (!person?.email || person.emailVerified) return [400, { error: "nothing-to-verify" }];
  // Taken before the first wait, so parallel requests cannot all pass.
  // 429 means "already on its way"; 503 makes the app fall back to Firebase's mail.
  const email = person.email.toLowerCase();
  if (limits.again.take(email)) return [429, { error: "too-soon" }];
  if (limits.daily.take(email) || limits.total.take("all")) {
    limits.again.give(email);
    return [503, { error: "limit" }];
  }
  try {
    let account;
    try { account = JSON.parse(key); } catch { throw new Error("service account is not valid JSON"); } // never log the key
    const { oobLink } = await post(fetcher, `https://identitytoolkit.googleapis.com/v1/projects/${account.project_id}/accounts:sendOobCode`,
      { requestType: "VERIFY_EMAIL", email: person.email, returnOobLink: true }, { Authorization: `Bearer ${await accessToken(account, fetcher)}` });
    // The link opens our own site, which applies the code, instead of Firebase's plain page.
    const link = `${SITE}/?mode=verifyEmail&code=${encodeURIComponent(new URL(oobLink).searchParams.get("oobCode"))}`;
    await send({ user, pass: pass.replace(/\s/g, ""), to: person.email, data: message({ from: user, to: person.email, link }) });
  } catch (error) {
    for (const one of [limits.again, limits.daily]) one.give(email);
    limits.total.give("all");
    throw error;
  }
  return [200, { sent: true }];
}
