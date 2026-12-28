#!/usr/bin/env node
// One complete handover from fresh accounts. Exits non-zero if anything is not as it should be.
//   node scripts/loop.mjs [--out runs.jsonl]
import { appendFileSync, readFileSync } from "node:fs";
import { Chain, Handover, UNIT, money } from "../packages/client/src/index.mjs";

const at = process.argv.indexOf("--out");
const out = at > 0 ? process.argv[at + 1] : null;
const deployed = JSON.parse(readFileSync(new URL("../deployments/testnet.json", import.meta.url)));
const chain = new Chain();
const started = Date.now();
const record = {
  started: new Date(started).toISOString(),
  network: "testnet",
  scripted: true,
  contract: deployed.wasm.glebehold.slice(0, 8),
  ok: false,
};
const h = new Handover(chain, deployed, {
  notice: 30,
  fund: 20n * UNIT,
  grant: 9n * UNIT,
  clinic: 4n * UNIT,
  roofer: 9n * UNIT,
  on: (l) =>
    console.log(`${l.ok ? "done   " : "refused"}  ${l.label}${l.why ? `: ${l.why.name}` : ""}  ${chain.link(l.hash)}`),
});
try {
  for (const step of [
    "setup",
    "payClinic",
    "signEarly",
    "vote",
    "trySpend",
    "tryDesk",
    "accept",
    "tryOldKey",
    "tryEarly",
    "draw",
    "payRoofer",
  ]) {
    record.step = step;
    await h[step]();
  }
  const r = await h.result();
  const must = (what, yes) => {
    if (!yes) throw new Error(`not as expected: ${what}`);
  };
  const seat = r.state.offices.find((o) => o.name === "treasurer").seat;
  must("Mateo holds the seat", seat.holder === h.people.mateo.address);
  must("the roofer was paid once", r.roofer === 9n * UNIT);
  must("the clinic was paid once", r.clinic === 4n * UNIT);
  must("the club has the rest", r.state.balance === 16n * UNIT);
  must("the grant is drawn", (await h.desk.grant(h.grant)).left === 0n);
  const refused = r.log.filter((l) => !l.ok);
  must(
    "each refusal has its own reason",
    refused.map((l) => l.why?.name).join() === "SeatHeld,NobodyActing,NotInOffice,NotInOffice",
  );
  Object.assign(record, { ok: true, club: r.club, refused: refused.length });
  console.log(`\nThe club holds ${money(r.state.balance)} USDC. Signatures needed from the former treasurer: 0.`);
  await h.tidy().catch((e) => console.log("could not sell the suppliers' test USDC:", e.message));
} catch (e) {
  record.error = String(e.message).slice(0, 300);
  console.error(`\nFAILED at ${record.step}: ${e.detail ?? e.message}`);
  process.exitCode = 1;
}
delete record.step;
record.seconds = Math.round((Date.now() - started) / 1000);
record.transactions = h.log.map((l) => ({ label: l.label, hash: l.hash, ok: l.ok, ...(l.why && { why: l.why.name }) }));
if (out) appendFileSync(out, JSON.stringify(record) + "\n");
