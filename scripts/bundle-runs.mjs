#!/usr/bin/env node
// Copy the unattended log into the site: every run, with the transactions the page needs.
//   node scripts/bundle-runs.mjs runs.jsonl
import { readFileSync, writeFileSync } from "node:fs";
const runs = readFileSync(process.argv[2], "utf8")
  .trim()
  .split("\n")
  .map((l) => JSON.parse(l));
/** Everything someone who has lost their office tried, whatever became of it. */
const former = (t) => /^Víctor('s key)? tries|signed earlier/.test(t.label);
const out = runs.map(({ started, ok, seconds, club, error, transactions }) => ({
  started,
  ok,
  seconds,
  ...(club && { club }),
  ...(error && { error }),
  transactions: transactions.filter((t, i) => !t.ok || former(t) || (ok && i === transactions.length - 1)),
}));
writeFileSync(
  new URL("../data/runs.json", import.meta.url),
  JSON.stringify({ updated: runs.at(-1).started, runs: out }) + "\n",
);
console.log(`${out.length} runs, ${out.filter((r) => r.ok).length} finished`);
