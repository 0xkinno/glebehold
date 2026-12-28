#!/usr/bin/env node
// The mainnet survey described in data/SURVEY.md. Reads public data only.
//   node scripts/survey.mjs [minutes]
import { writeFileSync } from "node:fs";
import { fragility } from "../packages/client/src/fragility.mjs";

const USDC = "USDC:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
const LIMIT = 200_000,
  minutes = Number(process.argv[2] ?? 40);
const end = Date.now() + minutes * 60_000;
const t = { read: 0, shared: 0, stuckAlready: 0, afterOne: 0, afterTwo: 0, twoOrFewer: 0 };
const bySigners = {};
let url = `https://horizon.stellar.org/accounts?asset=${USDC}&limit=200&order=asc`;
let stopped = "the list ended",
  retries = 0;
while (url) {
  if (t.read >= LIMIT) {
    stopped = `${LIMIT} accounts read`;
    break;
  }
  if (Date.now() > end) {
    stopped = `${minutes} minutes passed`;
    break;
  }
  const res = await fetch(url).catch(() => null);
  if (!res?.ok) {
    if (++retries > 40) {
      stopped = `Horizon stopped answering (${res?.status ?? "no response"})`;
      break;
    }
    await new Promise((r) => setTimeout(r, Math.min(30_000, 1000 * retries)));
    continue;
  }
  retries = 0;
  const page = await res.json();
  const list = page._embedded.records;
  if (!list.length) break;
  for (const a of list) {
    t.read++;
    const f = fragility(a);
    if (f.signers < 2) continue;
    t.shared++;
    const k = f.signers > 5 ? "6 or more" : String(f.signers);
    bySigners[k] ??= { accounts: 0, afterOne: 0, afterTwo: 0 };
    bySigners[k].accounts++;
    if (f.toLoseControl === 0) {
      t.stuckAlready++;
      continue;
    }
    if (f.toLoseControl <= 1) {
      t.afterOne++;
      bySigners[k].afterOne++;
    }
    if (f.toLoseControl <= 2) {
      t.afterTwo++;
      bySigners[k].afterTwo++;
    }
  }
  url = page._links.next.href;
  if (t.read % 10_000 < 200) console.log(t.read, t.shared, t.afterOne, t.afterTwo);
}
delete t.twoOrFewer;
const pct = (n) => Math.round((1000 * n) / t.shared) / 10;
const out = {
  asset: USDC,
  network: "mainnet",
  ran: new Date().toISOString(),
  stopped,
  ...t,
  shareAfterOne: pct(t.afterOne),
  shareAfterTwo: pct(t.afterTwo),
  bySigners,
};
writeFileSync("data/survey.json", JSON.stringify(out, null, 2) + "\n");
console.log(out);
