#!/usr/bin/env node
// Record one full handover with the amounts the website uses. The site shows this,
// labelled with its date, when a visitor cannot reach the test network.
import { readFileSync, writeFileSync } from "node:fs";
import { Chain, Handover, twoOfThree } from "../packages/client/src/index.mjs";

const deployed = JSON.parse(readFileSync(new URL("../deployments/testnet.json", import.meta.url)));
const chain = new Chain();
const h = new Handover(chain, deployed, {
  powers: deployed.outside.ownable,
  on: (l) => console.log(l.ok ? "done   " : "refused", l.label),
});
await h.setup();
await h.payClinic();
await h.signEarly();
const compare = twoOfThree(chain);
await h.vote();
for (const step of ["trySpend", "tryDesk", "accept", "draw", "bothFollow", "payRoofer"]) await h[step]();
const { state, ...result } = await h.result();
const c = await compare;
if (c.alone.inner !== "opBadAuth") throw new Error("the 2-of-3 comparison did not end as expected");
const record = {
  ...result,
  name: state.name,
  balance: state.balance,
  seats: state.offices.map(({ name, seat }) => ({ office: name, ...seat })),
  desk: deployed.desk,
  grant: h.grant,
  compare: { address: c.address, code: c.alone.inner },
};
writeFileSync(
  new URL("../data/recorded.json", import.meta.url),
  JSON.stringify(record, (_, v) => (typeof v === "bigint" ? v.toString() : v), 1) + "\n",
);
await h.tidy().catch(() => {});
