#!/usr/bin/env node
// Every number the site and the docs state, computed from the files that hold the evidence.
//   node scripts/facts.mjs           write docs/FACTS.json and fill the marked places in the documents
//   node scripts/facts.mjs --check   fail if it is out of date, or a document disagrees with it
import { FORMER } from "./former.mjs";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
const at = (p) => new URL(`../${p}`, import.meta.url);
const text = (p) => readFileSync(at(p), "utf8");
const json = (p) => JSON.parse(text(p));
const n = (x) => x.toLocaleString("en-GB");
const tests = (p) => (text(p).match(/#\[test\]/g) || []).length;

const cases = json("data/cases.json").cases,
  s = json("data/survey.json"),
  planted = json("data/planted.json"),
  branch = json("data/branch.json"),
  attacks = json("data/attacks.json"),
  costs = json("data/costs.json"),
  mutants = json("data/mutants.json"),
  recorded = json("data/recorded.json"),
  office = json("data/office.json"),
  smart = json("data/smart-account.json"),
  proof = json("data/proof-branch.json"),
  deployed = json("deployments/testnet.json");
const said = (v) => cases.filter((c) => c.verdict === v).length;
const caught = mutants.caught.length + mutants.timeout.length;
const contracts = ["glebehold", "registry", "passkey", "wallet-seat", "grant-desk", "office-address"];
const count =
  contracts.reduce((t, c) => t + tests(`contracts/${c}/src/test.rs`), 0) +
  tests("contracts/glebehold/src/depth.rs") +
  tests("contracts/glebehold/src/edges.rs") +
  tests("contracts/glebehold/src/cases.rs") +
  tests("contracts/glebehold/src/newest.rs") +
  tests("contracts/glebehold/src/held.rs");
// Every payment or draw someone tried after being voted out, in the saved runs, the recorded handover and the judge run.
const tried = [
  ...json("data/runs.json").runs.flatMap((r) => r.transactions),
  ...recorded.log,
  ...attacks.refusals.map((a) => ({ label: a.attack, ok: false })), // the judge run stops if one is not refused
].filter((t) => FORMER.test(t.label));
const fee = (want) => costs.calls.filter((c) => c.ok && want.test(c.call)).reduce((t, c) => t + c.fee, 0) / 1e7;
const f = (key, what, value, from, show = true) => ({ key, what, value: String(value), from, show });
const facts = [
  f(
    "removed",
    "Attempts by a treasurer after more than half had voted them out that moved money, in the runs saved on 28 December, the recorded handover and the judge run",
    `${tried.filter((t) => t.ok).length} of ${tried.length}`,
    "scripts/facts.mjs counts data/runs.json, data/recorded.json, data/attacks.json",
  ),
  f(
    "runs",
    "Scripted handovers in the log",
    `By ${new Date(proof.until).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}: ${n(proof.runs)} runs, ${n(proof.transactions)} transactions. ${proof.failed} runs failed, and the ${n(proof.finishedSince)} after them all finished`,
    "node scripts/count-runs.mjs, from the proof branch, data/proof-branch.json",
  ),
  f("contract_tests", "Contract tests", count, "cargo test --workspace"),
  f(
    "planted_bugs",
    "Bugs planted in the contract and caught by its tests",
    `${planted.caught} of ${planted.bugs.length}`,
    "scripts/plant-bugs.py, data/planted.json",
  ),
  f(
    "judge_checks",
    "Checks in the unattended judge run",
    `${attacks.checks} of ${attacks.checks}`,
    "npm run judge, data/attacks.json",
  ),
  f("office_size", "Size of the office address", `${n(deployed.office_bytes)} bytes`, "deployments/testnet.json"),
  f("wasm_size", "Size of the club contract", `${n(deployed.bytes)} bytes`, "deployments/testnet.json"),
  f(
    "mutants",
    "Small changes to the contract that its tests catch",
    `${caught} of ${caught + mutants.missed.length}`,
    "cargo mutants, data/mutants.json",
  ),
  f(
    "cost_top",
    "Heaviest call, as a share of what one transaction may compute",
    `${(Math.max(...costs.calls.map((c) => c.instructions)) / 4e6).toFixed(1)}%`,
    "data/costs.json",
  ),
  f(
    "cost_pay",
    "Network fee for the last payment of a handover",
    `${(costs.calls.find((c) => c.call === "Mateo pays the roofer").fee / 1e7).toFixed(4)} XLM`,
    "data/costs.json",
  ),
  f(
    "cost_handover",
    "Network fees for one whole handover: the call, three votes and taking the seat",
    `${fee(/calls a vote|votes yes|takes the treasurer/).toFixed(2)} XLM`,
    "data/costs.json",
  ),
  f(
    "cost_found",
    "Network fee for founding a club of five, paid once",
    `${fee(/^The club is founded/).toFixed(2)} XLM`,
    "data/costs.json",
  ),
  f("cases", "Published cases read", cases.length, "data/cases.json"),
  f("cases_vote", "Cases where a vote would have restored control", said("vote"), "data/cases.json"),
  f(
    "cases_former",
    "Cases where the bank wanted a signature from someone who had died or left",
    cases.filter((c) => c.former).length,
    "data/cases.json",
  ),
  f("cases_limit", "Cases where a limit would have stopped the loss", said("limit"), "data/cases.json"),
  f("cases_no", "Cases where this would not have helped", said("no"), "data/cases.json"),
  f("survey_read", "Mainnet accounts set up to hold USDC that we read", n(s.read), "scripts/survey.mjs"),
  f("survey_shared", "Of those, accounts with more than one signer", n(s.shared), "data/survey.json"),
  f(
    "survey_one",
    "Shared accounts stuck after losing one signer",
    `${n(s.afterOne)} (${s.shareAfterOne.toFixed(1)}%)`,
    "data/survey.json",
  ),
  f(
    "survey_two",
    "Shared accounts stuck after losing two",
    `${n(s.afterTwo)} (${s.shareAfterTwo.toFixed(1)}%)`,
    "data/survey.json",
  ),
  f("branch_club", "A club that is treasurer of another club", branch.branch, "scripts/branch.mjs", false),
];
const out = JSON.stringify({ facts }, null, 1) + "\n";

// Links and tables that only the documents need.
const explorer = "https://stellar.expert/explorer/testnet";
const tx = (hash, label = "transaction") => `[${label}](${explorer}/tx/${hash})`;
const row = (...cells) => `| ${cells.join(" | ")} |`;
const attackNotes = {
  "The former treasurer pays": "signs a new payment with the key that worked this morning",
  "A payment signed before the vote": "signed while in office, sent after",
  "A stranger signs": "pays themself",
  "A forged signature": "names the treasurer, signed by another key",
  "A co-signer is removed": "signed by two, one name taken off in transit",
  "An allowance for later": "two officers approve one of them to draw money later",
  "Officers rewrite the rules": "two officers open a motion as the club",
  "Someone admitted late votes": "joined after the motion opened",
  "Víctor tries to spend before the notice ends": "the vote is decided, nobody has the seat yet",
  "Víctor tries the grant desk": "a separate contract that asks the club who the treasurer is",
  "Víctor tries to issue meal tokens": "Stellar's own token contract, whose admin is the treasurer's office",
  "Víctor tries the OpenZeppelin contract": "an unchanged contract whose owner is the treasurer's office",
};
/** The transaction of one saved step, by a part of its label. */
const step = ({ log }, part, label, ok = true) =>
  tx(log.find((l) => l.ok === ok && l.label.includes(part)).hash, label);
const steps = ({ log }) =>
  [
    row("Step", "Result", "On chain"),
    "|---|---|---|",
    ...log.map((l) => row(l.label, l.ok ? "done" : `refused, \`${l.why.name}\``, tx(l.hash))),
  ].join("\n");
/** 57Blocks' public source verifier rebuilt these on its own machine from this repository. */
const rebuilt = Object.entries({
  glebehold: "club",
  office_address: "office address",
  registry: "registry",
  grant_desk: "grant desk",
})
  .map(([key, name]) => `[${name}](https://sv.blocksmith.co/api/verification/v1/wasms/${deployed.wasm[key]}.json)`)
  .join(", ");
const blocks = {
  office_code: `code hash \`${deployed.wasm.office_address}\``,
  mint_refused: step(office, "tries to issue meal tokens", "refused", false),
  mint_accepted: step(office, "Mateo issues 5 meal tokens", "Mateo issues tokens"),
  own_refused: step(office, "tries the OpenZeppelin", "refused", false),
  own_accepted: step(office, "Mateo uses the OpenZeppelin", "Mateo uses it"),
  keep_refused: step(office, "tries to take the token for good", "the treasurer tried and was refused", false),
  once_used: step(office, "as the members voted", "it worked"),
  twice_refused: step(office, "a second time", "a second try was refused", false),
  smart_old: step(smart, "Víctor, as treasurer", "the treasurer paid from it"),
  smart_new: step(smart, "Mateo, the new treasurer", "the next treasurer did"),
  smart_paid: step(smart, "Mateo, the new treasurer", "paid by the new treasurer"),
  office: steps(office),
  smart: steps(smart),
  verifier: ` A public verifier run by 57Blocks also rebuilt the code and got the same hashes: ${rebuilt}.`,
  club_code: `\`${deployed.wasm.glebehold}\``,
  registry: `[\`${deployed.registry}\`](${explorer}/contract/${deployed.registry})`,
  desk: `[\`${deployed.desk}\`](${explorer}/contract/${deployed.desk})`,
  desk_drawn: tx(recorded.log.find((l) => l.label.includes("draws the grant")).hash, "the new treasurer draws"),
  desk_refused: tx(recorded.log.find((l) => l.label.includes("tries the grant desk")).hash, "the old one is refused"),
  held: tx(recorded.log.find((l) => l.label.includes("before the notice ends")).hash, "refused"),
  accepted: tx(recorded.log.find((l) => l.label.includes("takes the treasurer")).hash, "accepted"),
  paid: tx(recorded.log.at(-1).hash, "paid"),
  recorded_club: `\`${recorded.club}\``,
  branch_payment: tx(branch.log.at(-1).hash, "seen here"),
  branch_founded: tx(branch.log.find((l) => l.label.includes("found a branch")).hash),
  stripped: tx(
    attacks.refusals.find((a) => a.attack === "A co-signer is removed").hash,
    "a two-officer payment with one name taken off, refused",
  ),
  attacks: [
    row("Attack", "Reason", "On chain"),
    "|---|---|---|",
    ...attacks.refusals.map((a) =>
      row(`${a.attack}: ${attackNotes[a.attack]}`, `\`${a.error}\``, tx(a.hash, "refused")),
    ),
  ].join("\n"),
  handover: steps(recorded),
  branch: [row("Step", "On chain"), "|---|---|", ...branch.log.map((l) => row(l.label, tx(l.hash)))].join("\n"),
  deployment: [
    row("Step", "On chain"),
    "|---|---|",
    ...Object.entries(deployed.transactions).map(([k, h]) => row(k, tx(h))),
  ].join("\n"),
  costs: [
    row("Call", "Instructions", "Entries", "Bytes written", "Fee, XLM"),
    "|---|---|---|---|---|",
    ...costs.calls.map((c) =>
      row(c.call, `${(c.instructions / 1e6).toFixed(1)} M`, c.entries, n(c.writeBytes), (c.fee / 1e7).toFixed(4)),
    ),
  ].join("\n"),
};

const DOCS = [
  "README.md",
  "JUDGE.md",
  "docs/EVIDENCE.md",
  "docs/FINDINGS.md",
  "docs/PROOF.md",
  "docs/PLATFORM_PROBE.md",
];
const known = (kind, key) => {
  const value = kind === "fact" ? facts.find((x) => x.key === key)?.value : blocks[key] && `\n${blocks[key]}\n`;
  if (value === undefined) throw new Error(`No ${kind} is called ${key}`);
  return kind === "link" ? value.trim() : value;
};
/** <!--fact:key-->value<!--/-->, <!--link:key-->one line<!--/--> and <!--table:key-->rows<!--/--> hold today's evidence. */
const fill = (doc) =>
  doc.replace(
    /<!--(fact|link|table):(\w+)-->[\s\S]*?<!--\/-->/g,
    (_, kind, key) => `<!--${kind}:${key}-->${known(kind, key)}<!--/-->`,
  );

const docs = DOCS.filter((d) => existsSync(at(d)));
if (!process.argv.includes("--check")) {
  writeFileSync(at("docs/FACTS.json"), out);
  for (const d of docs) writeFileSync(at(d), fill(text(d)));
  console.log(`${facts.length} facts written, ${docs.length} documents filled in`);
  process.exit();
}
const stale = docs.filter((d) => fill(text(d)) !== text(d));
if (text("docs/FACTS.json") !== out) stale.unshift("docs/FACTS.json");
if (stale.length) {
  console.error(`Out of date: ${stale.join(", ")}. Run npm run facts.`);
  process.exit(1);
}
console.log(`${facts.length} facts and ${docs.length} documents agree with the evidence`);
