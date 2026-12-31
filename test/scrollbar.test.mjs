import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const css = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");

test("no scrollbar shows anywhere, in every browser family", () => {
  assert.match(css, /(^|\n)\*\{scrollbar-width:none\}/, "Firefox, Chrome, Safari 18.2 and later");
  assert.match(css, /(^|\n)\*::-webkit-scrollbar\{display:none\}/, "older Safari");
});

test("the page itself still scrolls", () => {
  assert.doesNotMatch(css, /(^|\n|\})(html|body|html,body)\{[^}]*overflow(-y)?:(hidden|clip)/);
});
