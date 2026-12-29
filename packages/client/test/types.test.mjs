import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as client from "../src/index.mjs";
import * as passkey from "../src/passkey.mjs";
import * as seat from "../src/wallet-seat.mjs";

const typed = (file) => {
  const text = readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
  const names = [...text.matchAll(/^export (?:const|function|class) (\w+)/gm)].map((m) => m[1]);
  const passed = [...text.matchAll(/^export \{([^}]+)\}/gm)].flatMap((m) => m[1].split(",").map((n) => n.trim()));
  return [...names, ...passed].filter(Boolean).sort();
};

test("everything the package exports has a type, and every type exists", () => {
  assert.deepEqual(Object.keys(client).sort(), typed("index.d.ts"));
  assert.deepEqual(Object.keys(passkey).sort(), typed("passkey.d.ts"));
  assert.deepEqual(Object.keys(seat).sort(), typed("wallet-seat.d.ts"));
});
