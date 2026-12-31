#!/usr/bin/env node
// npm run judge: a whole handover, twelve attacks and one comparison, on testnet,
// from accounts made a moment ago. No keys, no wallet. Exits non-zero if any check fails.
//   --save FILE   also write the twelve refusals as JSON
import { readFileSync, writeFileSync } from "node:fs";
import { ATTACKS, Attacks, Chain, Handover, UNIT, money, twoOfThree } from "../packages/client/src/index.mjs";

const deployed = JSON.parse(readFileSync(new URL("../deployments/testnet.json", import.meta.url)));
const chain = new Chain();
const started = Date.now();
let passed = 0,
  failed = 0;
const refusals = [];
const row = (ok, text, link = "") => {
  ok ? passed++ : failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${text}${link && `\n      ${link}`}`);
};

console.log("Everything below happens on Stellar testnet. It takes two to three minutes.\n");
const h = new Handover(chain, deployed, {
  notice: 30,
  powers: deployed.outside.ownable,
  fund: 200n * UNIT,
  clinic: 4n * UNIT,
  roofer: 9n * UNIT,
  on: (l) => {
    if (l.ok) row(true, l.label, chain.link(l.hash));
  },
});
try {
  await h.setup();
  await h.payClinic();
  await h.signEarly();
  const attacks = new Attacks(h);
  await h.vote();
  const compare = twoOfThree(chain);
  for (const [step, want] of [
    ["trySpend", "SeatHeld"],
    ["tryDesk", "NobodyActing"],
  ]) {
    const r = await h[step]();
    refusals.push({ attack: h.log.at(-1).label, error: r.why?.name, hash: r.hash });
    row(!r.ok && r.why?.name === want, `refused: ${h.log.at(-1).label} (${r.why?.name})`, chain.link(r.hash));
  }
  await attacks.admitLate();
  await h.accept();
  for (const a of ATTACKS) {
    try {
      const r = await attacks.run(a.key);
      refusals.push({ attack: a.title, error: r.why?.name, hash: r.hash });
      row(
        !r.ok && r.why?.name === a.want,
        `refused: ${a.title.toLowerCase()} (${r.why?.name ?? "no reason given"})`,
        chain.link(r.hash),
      );
    } catch (e) {
      row(false, `${a.title}: ${e.message}`);
    }
  }
  await h.draw();
  for (const r of await h.tryBoth()) {
    const { label } = h.log.find((l) => l.hash === r.hash);
    refusals.push({ attack: label, error: r.why?.name, hash: r.hash });
    row(!r.ok && r.why?.name === "NotInOffice", `refused: ${label} (${r.why?.name})`, chain.link(r.hash));
  }
  await h.bothFollow();
  await h.payRoofer();
  const c = await compare;
  row(
    c.alone.status === "ERROR" && c.alone.inner === "opBadAuth",
    "for comparison: a 2-of-3 account that lost two people cannot replace a signer (opBadAuth)",
    `${chain.net.explorer}/account/${c.address}`,
  );
  row(c.two.status === "PENDING", "and one that lost only one person still can");
  const { state, roofer, clinic } = await h.result();
  row(
    state.balance + roofer + clinic === 290n * UNIT,
    `every cent is accounted for: the club still holds ${money(state.balance)} USDC`,
  );
  await h.tidy().catch(() => {});
} catch (e) {
  row(false, `stopped: ${e.detail ?? e.message}`);
}
console.log(`\n${passed} of ${passed + failed} checks passed in ${Math.round((Date.now() - started) / 1000)} s`);
const save = process.argv.indexOf("--save");
if (save > 0 && !failed)
  writeFileSync(
    process.argv[save + 1],
    JSON.stringify({ ran: new Date(started).toISOString(), club: h.club.address, checks: passed, refusals }, null, 1) +
      "\n",
  );
process.exitCode = failed ? 1 : 0;
