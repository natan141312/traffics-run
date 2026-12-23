import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { createServer, connect } from "node:net";
import { mailLimits, message, sendMail, sendVerification } from "../server/mail.mjs";

test("the mail is sent in the SMTP order, with the link inside", async (t) => {
  const got = [];
  const server = createServer((socket) => {
    socket.write("220 hi\r\n");
    let data = false, rest = "";
    socket.on("data", (chunk) => {
      rest += chunk;
      let end;
      while ((end = rest.indexOf("\r\n")) >= 0) {
        const line = rest.slice(0, end); rest = rest.slice(end + 2); got.push(line);
        if (data) { if (line === ".") { data = false; socket.write("250 ok\r\n"); } }
        else if (line === "DATA") { data = true; socket.write("354 go\r\n"); }
        else if (line.startsWith("AUTH")) socket.write("235 ok\r\n");
        else if (line !== "QUIT") socket.write("250-a\r\n250 ok\r\n");
      }
    });
  }).listen(0);
  t.after(() => server.close());
  await sendMail({ user: "a@gmail.com", pass: "p", to: "b@example.test", data: message({ from: "a@gmail.com", to: "b@example.test", link: "https://x.test/?code=1" }) },
    () => connect(server.address().port, "127.0.0.1"));
  assert.ok(got.includes("RCPT TO:<b@example.test>"));
  const body = got.slice(got.indexOf("", got.indexOf("DATA")) + 1, got.indexOf(".")).join("");
  assert.match(Buffer.from(body, "base64").toString(), /https:\/\/x\.test\/\?code=1/);
});

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
const env = { GMAIL_USER: "a@gmail.com", GMAIL_APP_PASSWORD: "abcd efgh", FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ project_id: "p", client_email: "s@p", private_key: privateKey }) };
const google = (user) => async (url) => ({ ok: true, json: async () => (url.includes(":lookup") ? { users: [user] } : url.includes("oauth2") ? { access_token: "t" } : { oobLink: "https://p.firebaseapp.com/__/auth/action?oobCode=C0DE" }) });

test("without the keys it says so, and the app falls back to Firebase's mail", async () => {
  assert.equal((await sendVerification({ idToken: "x" }, { env: {} }))[0], 503);
});
test("mail goes only to the address of the signed-in token, once a minute", async () => {
  const sent = [];
  const deps = { env, apiKey: "k", fetcher: google({ email: "b@example.test" }), send: async (m) => sent.push(m), limits: mailLimits() };
  assert.equal((await sendVerification({ idToken: "x", email: "other@example.test" }, deps))[0], 200);
  assert.equal(sent[0].to, "b@example.test");
  assert.equal(sent[0].pass, "abcdefgh");
  assert.equal((await sendVerification({ idToken: "x" }, deps))[0], 429);
  assert.equal((await sendVerification({ idToken: "x" }, { ...deps, fetcher: google({ email: "c@example.test", emailVerified: true }) }))[0], 400);
});

const deps = (email, send, limits = mailLimits()) => ({ env, apiKey: "k", fetcher: google({ email }), send, limits });

test("parallel requests send one mail", async () => {
  let sent = 0;
  const d = deps("p@example.test", async () => sent++);
  const all = await Promise.all(Array.from({ length: 20 }, () => sendVerification({ idToken: "x" }, d)));
  assert.equal(sent, 1);
  assert.equal(all.filter(([status]) => status === 429).length, 19);
});
test("a failed send does not use up the address", async () => {
  const limits = mailLimits();
  await assert.rejects(sendVerification({ idToken: "x" }, deps("f@example.test", async () => { throw new Error("smtp 535"); }, limits)));
  assert.equal((await sendVerification({ idToken: "x" }, deps("f@example.test", async () => {}, limits)))[0], 200);
});
test("past the daily caps the app is told to use Firebase's mail", async () => {
  const limits = mailLimits();
  for (let i = 0; i < 5; i++) limits.daily.take("d@example.test");
  assert.equal((await sendVerification({ idToken: "x" }, deps("d@example.test", async () => {}, limits)))[0], 503);
  for (let i = 0; i < 200; i++) limits.total.take("all");
  assert.equal((await sendVerification({ idToken: "x" }, deps("t@example.test", async () => {}, limits)))[0], 503);
});
