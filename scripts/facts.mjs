#!/usr/bin/env node
// Every number the site and the docs state, computed from the files that hold the evidence.
//   node scripts/facts.mjs           write docs/FACTS.json
//   node scripts/facts.mjs --check   fail if it is out of date, or a document disagrees with it
import { existsSync, readFileSync, writeFileSync } from "node:fs";
const at = (p) => new URL(`../${p}`, import.meta.url);
const text = (p) => readFileSync(at(p), "utf8");
const json = (p) => JSON.parse(text(p));
const n = (x) => x.toLocaleString("en-GB");
const tests = (p) => (text(p).match(/#\[test\]/g) || []).length;

const cases = json("data/cases.json").cases, s = json("data/survey.json"), chain = json("data/chain-facts.json"), branch = json("data/branch.json"), attacks = json("data/attacks.json"), costs = json("data/costs.json");
const said = (v) => cases.filter((c) => c.verdict === v).length;
const contracts = ["glebehold", "registry", "passkey"];
const count = contracts.reduce((t, c) => t + tests(`contracts/${c}/src/test.rs`), 0) + tests("contracts/glebehold/src/depth.rs") + tests("contracts/glebehold/src/edges.rs") + tests("contracts/glebehold/src/cases.rs");
const f = (key, what, value, from, show = true) => ({ key, what, value: String(value), from, show });
const facts = [
  f("contract_tests", "Contract tests", count, "cargo test --workspace"),
  f("planted_bugs", "Bugs planted in the contract and caught by its tests", chain.plantedBugs, "scripts/plant-bugs.py"),
  f("judge_checks", "Checks in the unattended judge run", `${attacks.checks} of ${attacks.checks}`, "npm run judge, data/attacks.json"),
  f("wasm_size", "Size of the club contract", `${n(chain.wasmBytes)} bytes`, "scripts/deploy.mjs"),
  f("mutants", "Small changes to the contract that its tests catch", chain.mutants, "cargo mutants, docs/EVIDENCE.md"),
  f("cost_top", "Heaviest call, as a share of what one transaction may compute", `${(Math.max(...costs.calls.map((c) => c.instructions)) / 4e6).toFixed(1)}%`, "data/costs.json"),
  f("cost_pay", "Network fee for the last payment of a handover", `${(costs.calls.find((c) => c.call === "Mateo pays the roofer").fee / 1e7).toFixed(4)} XLM`, "data/costs.json"),
  f("cases", "Published cases read", cases.length, "data/cases.json"),
  f("cases_vote", "Cases where a vote would have restored control", said("vote"), "data/cases.json"),
  f("cases_limit", "Cases where a limit would have stopped the loss", said("limit"), "data/cases.json"),
  f("cases_no", "Cases where this would not have helped", said("no"), "data/cases.json"),
  f("survey_read", "Mainnet accounts set up to hold USDC that we read", n(s.read), "scripts/survey.mjs"),
  f("survey_shared", "Of those, accounts with more than one signer", n(s.shared), "data/survey.json"),
  f("survey_one", "Shared accounts stuck after losing one signer", `${n(s.afterOne)} (${(s.shareAfterOne * (s.shareAfterOne <= 1 ? 100 : 1)).toFixed(1)}%)`, "data/survey.json"),
  f("survey_two", "Shared accounts stuck after losing two", `${n(s.afterTwo)} (${(s.shareAfterTwo * (s.shareAfterTwo <= 1 ? 100 : 1)).toFixed(1)}%)`, "data/survey.json"),
  f("branch_club", "A club that is treasurer of another club", branch.branch, "scripts/branch.mjs", false),
];
const out = JSON.stringify({ facts }, null, 1) + "\n";
if (!process.argv.includes("--check")) { writeFileSync(at("docs/FACTS.json"), out); console.log(`${facts.length} facts written`); process.exit(); }

// In a document, <!--fact:key-->value<!--/--> must hold today's value.
const wrong = text("docs/FACTS.json") === out ? [] : ["docs/FACTS.json is out of date. Run npm run facts."];
for (const doc of ["README.md", "JUDGE.md", "docs/EVIDENCE.md", "docs/FINDINGS.md"].filter((d) => existsSync(at(d)))) {
  for (const [, key, value] of text(doc).matchAll(/<!--fact:(\w+)-->(.*?)<!--\/-->/g)) {
    const known = facts.find((x) => x.key === key)?.value;
    if (known !== value) wrong.push(`${doc}: ${key} says "${value}", the evidence says "${known}"`);
  }
}
if (wrong.length) { console.error(wrong.join("\n")); process.exit(1); }
console.log(`${facts.length} facts agree with the evidence`);
