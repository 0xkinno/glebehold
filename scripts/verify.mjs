#!/usr/bin/env node
// npm run verify: ask the network about everything the documents claim. Reads only. Needs no key.
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { Chain, hex, scValToNative } from "../packages/client/src/index.mjs";

const at = (p) => new URL(`../${p}`, import.meta.url);
const read = (p) => readFileSync(at(p), "utf8");
const d = JSON.parse(read("deployments/testnet.json"));
const chain = new Chain();
let bad = 0;
const row = (ok, text) => {
  if (!ok) bad++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${text}`);
};

// 1. The code that new clubs run, taken from the network and hashed here.
const wasm = async (hash) =>
  createHash("sha256")
    .update(await chain.rpc.getContractWasmByHash(hash, "hex"))
    .digest("hex");
for (const [name, hash] of Object.entries({ ...d.wasm, "OpenZeppelin's Ownable, unchanged": d.outside.ownable }))
  row(
    (await wasm(hash).catch(() => null)) === hash,
    `${name}: the code on the network has the published hash ${hash.slice(0, 12)}…`,
  );
row(
  hex(scValToNative(await chain.read(d.registry, "wasm"))) === d.wasm.glebehold,
  "the registry founds clubs from that same code",
);

// The list of functions in the club's deployed code. None can change the rules from outside.
const FUNCTIONS =
  "__check_auth __constructor acting call enact extend is_member is_permitted member_number members minutes motion motions name offices resign roll rules seat spent take_office vote";
const code = await chain.rpc.getContractWasmByHash(d.wasm.glebehold, "hex");
const module = new WebAssembly.Module(code);
const functions = WebAssembly.Module.exports(module)
  .filter((e) => e.kind === "function" && e.name !== "_")
  .map((e) => e.name)
  .sort();
row(functions.join(" ") === FUNCTIONS, `the club has ${functions.length} functions: ${functions.join(", ")}`);
// Stellar's only way to replace a contract's code is the host function l.6.
const upgrades = WebAssembly.Module.imports(module).some((i) => i.module === "l" && i.name === "6");
row(
  !upgrades,
  "none of them is an admin, a pause or an upgrade, and the code never calls the network's upgrade function",
);

// 2. Every transaction named in the documents, and whether it went the way the evidence says.
const expected = new Map();
const add = (hash, ok, label) => expected.set(hash, { ok, label });
for (const [label, hash] of Object.entries(d.transactions)) add(hash, true, label);
for (const f of ["data/recorded.json", "data/branch.json", "data/office.json", "data/smart-account.json"])
  for (const l of JSON.parse(read(f)).log) add(l.hash, l.ok, l.label);
for (const r of JSON.parse(read("data/attacks.json")).refusals) add(r.hash, false, r.attack);
const named = new Set();
for (const p of [
  "README.md",
  "JUDGE.md",
  "docs/EVIDENCE.md",
  "docs/PROOF.md",
  "docs/FINDINGS.md",
  "docs/PLATFORM_PROBE.md",
].filter((p) => existsSync(at(p))))
  for (const [, h] of read(p).matchAll(/\/tx\/([0-9a-f]{64})/g)) named.add(h);
const all = [...new Set([...expected.keys(), ...named])];
const results = [];
for (let i = 0; i < all.length; i += 8)
  results.push(
    ...(await Promise.all(
      all.slice(i, i + 8).map(async (hash) => {
        for (let n = 0; ; n++) {
          const r = await fetch(`${chain.net.horizon}/transactions/${hash}`).catch(() => null);
          if (r?.ok) return { hash, ok: (await r.json()).successful };
          if (r?.status === 404 || n === 3) return { hash, ok: null };
          await new Promise((s) => setTimeout(s, 1000 * (n + 1)));
        }
      }),
    )),
  );
const wrong = results.filter((r) => r.ok === null || (expected.has(r.hash) && expected.get(r.hash).ok !== r.ok));
for (const w of wrong)
  row(
    false,
    `${w.hash.slice(0, 12)}… ${w.ok === null ? "was not found" : "went the other way"} ${expected.get(w.hash)?.label ?? ""}`,
  );
row(
  !wrong.length,
  `${results.length - wrong.length} of ${results.length} transactions are on the network as described, ${results.filter((r) => r.ok === false).length} of them refusals`,
);
console.log(
  bad
    ? `\n${bad} checks failed`
    : "\nThe deployed code and every documented transaction are as described.\nWhy each attack was refused is checked by npm run judge, which sends them again.",
);
process.exitCode = bad ? 1 : 0;
