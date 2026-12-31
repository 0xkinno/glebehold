#!/usr/bin/env node
// The office address, start to finish on testnet: two contracts that never heard of a club follow one vote,
// the treasurer cannot keep the power, and a vote allows one exact call once. Writes data/office.json.
import { readFileSync, writeFileSync } from "node:fs";
import { Chain, Handover, Operation, motion, scValToNative } from "../packages/client/src/index.mjs";
import { Address } from "../packages/client/src/chain.mjs";
import { sendRefused } from "../packages/client/src/refuse.mjs";

const deployed = JSON.parse(readFileSync(new URL("../deployments/testnet.json", import.meta.url)));
const chain = new Chain();
const h = new Handover(chain, deployed, {
  notice: 30,
  powers: deployed.outside.ownable,
  on: (l) => console.log(l.ok ? "done   " : `refused ${l.why?.name}`, l.label, l.hash),
});
const must = (what, yes) => {
  if (!yes) throw new Error(`not as expected: ${what}`);
};
await h.setup();
await h.payClinic();
const { seat, people, club, fee } = h;
const { lucia } = people;

// The treasurer, still in office, tries to keep the token for good.
const setAdmin = (to) => {
  const args = [Address.fromString(to).toScVal()];
  return {
    exact: { contract: h.token, call: "set_admin", args },
    op: Operation.invokeContractFunction({ contract: h.token, function: "set_admin", args }),
  };
};
const refused = async (label, who, { op, exact }, data, reads = [seat.counter(exact)]) => {
  const r = await sendRefused(seat, { op, officers: [h.officer(who)], reads }, { data }, fee);
  h.note(11, label, r, r.why);
  must(`${label} is refused for want of a vote`, r.why?.name === "NeedsAVote");
};
await refused(
  "Víctor, still treasurer, tries to take the token for good",
  "victor",
  setAdmin(people.victor.address),
  h.useData.mint,
);

await h.signEarly();
await h.vote();
await h.tryBoth();
await h.accept();
await h.bothFollow();

// The members vote for one exact call, and it works once.
const give = setAdmin(lucia.address);
const { ballot, ...asked } = await seat.ask(give.exact, fee);
h.note(12, "The call is written down, so that members can read it", asked);
const read = await seat.asked(ballot);
must("the words lead to the ballot", read.call === "set_admin" && read.values[0] === lucia.address);
const m = await club.callMotion(lucia, motion.permit(ballot));
await Promise.all(["lucia", "ines", "daniel"].map((k) => club.vote(people[k], m.id, true)));
h.note(12, "The members vote for that exact call", await h.whenCarried(() => club.enact(lucia, m.id)));
const once = await seat.use(give.op, h.officer("mateo"), fee);
h.note(12, "Mateo makes Lucía the token's admin, as the members voted", once);
const back = setAdmin(seat.address);
h.note(12, "Lucía gives the token back to the office", await chain.invoke(back.op, lucia.keypair));
await refused("Mateo tries the same call a second time", "mateo", give, once.data, []);

const boss = async (at, fn) => scValToNative(await chain.read(at, fn));
must("the office is still the token's admin", (await boss(h.token, "admin")) === seat.address);
must("the office is still the owner", (await boss(h.shop, "get_owner")) === seat.address);

writeFileSync(
  new URL("../data/office.json", import.meta.url),
  JSON.stringify(
    {
      ran: new Date().toISOString(),
      club: club.address,
      office: seat.address,
      token: h.token,
      ownable: h.shop,
      vote: { to: lucia.address, ballot },
      log: h.log.map(({ step, label, hash, ok, why }) => ({ step, label, hash, ok, ...(why && { why }) })),
    },
    null,
    1,
  ) + "\n",
);
await h.tidy().catch(() => {});
