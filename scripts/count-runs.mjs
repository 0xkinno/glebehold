#!/usr/bin/env node
// Count the unattended runs kept on the `proof` branch. Writes data/proof-branch.json.
//   git fetch origin proof && node scripts/count-runs.mjs
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
const git = (...a) => execFileSync("git", a, { encoding: "utf8", maxBuffer: 1 << 28 }).trim();
const runs = git("show", "origin/proof:runs.jsonl")
  .split("\n")
  .map((l) => JSON.parse(l));
const lastFailed = runs.findLastIndex((r) => !r.ok);
const out = {
  commit: git("rev-parse", "origin/proof"),
  until: runs.at(-1).started,
  runs: runs.length,
  failed: runs.filter((r) => !r.ok).length,
  finishedSince: runs.length - 1 - lastFailed,
  transactions: runs.reduce((n, r) => n + r.transactions.length, 0),
  versions: Object.fromEntries(
    [...new Set(runs.map((r) => r.contract))].map((c) => [c, runs.filter((r) => r.contract === c).length]),
  ),
};
writeFileSync(new URL("../data/proof-branch.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log(out);
