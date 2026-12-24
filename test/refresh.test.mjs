import test from "node:test";
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";

const src = (name) => new URL(`../src/${name}`, import.meta.url);
const read = (name) => readFile(src(name), "utf8");

test("the logo reloads the app only when there is a connection", async () => {
  const app = await read("app.js");
  const tap = app.slice(app.indexOf('$("#homeBtn").addEventListener'), app.indexOf('$("#accountBtn").addEventListener'));
  assert.match(tap, /if \(online\) \{[^}]*\}, ""\);\s*return location\.reload\(\);/);
  assert.match(app, /S\.active && !history\.state\?\.refreshed/, "a refresh from the logo lands on the search screen");
});

test("every home screen icon exists", async () => {
  const { icons } = JSON.parse(await read("manifest.webmanifest"));
  const html = await read("index.html");
  const linked = [...html.matchAll(/<link rel="(?:apple-touch-)?icon"[^>]*href="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(linked.length, 4);
  for (const path of [...icons.map((i) => i.src), ...linked]) await access(src(path.slice(1).split("?")[0]));
});
