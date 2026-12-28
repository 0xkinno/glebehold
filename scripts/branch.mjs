#!/usr/bin/env node
// Three things a plain shared account cannot do, run once on testnet and written to data/branch.json:
// a payment two officers sign on two devices, officers using a contract the members allowed,
// and a club that holds the treasurer's office in its own branch.
import { readFileSync, writeFileSync } from "node:fs";
import { Chain, Club, Handover, UNIT, motion, money } from "../packages/client/src/index.mjs";
import { foundOp } from "../packages/client/src/club.mjs";
import { OFFICES } from "../packages/client/src/handover.mjs";

const deployed = JSON.parse(readFileSync(new URL("../deployments/testnet.json", import.meta.url)));
const { registry } = deployed;
const chain = new Chain();
const log = [];
const note = (label, r) => {
  log.push({ label, hash: r.hash, ok: r.ok });
  console.log(label, r.hash);
  return r;
};
const h = new Handover(chain, deployed, { notice: 30, fund: 200n * UNIT });
await h.setup();
const { club, people, fee } = h;
const DAY = 86_400n;

// 1. Two officers, two devices. The code between them is all that travels.
const victor = h.officer("victor"),
  daniel = h.officer("daniel");
const { entry } = await club.signPayment(
  h.roofer.publicKey(),
  120n * UNIT,
  [victor, { address: daniel.address }],
  fee,
  17_280,
);
note(
  "Two officers on separate devices pay 120 USDC, more than either may send alone",
  await club.finishPayment(entry.toXDR("base64"), daniel, fee),
);

// 2. The members allow the registry, so two officers may use it for the club.
const { id } = await club.callMotion(people.lucia, motion.permit(registry));
await Promise.all(["lucia", "ines", "daniel"].map((k) => club.vote(people[k], id, true)));
note("The members vote to let two officers use the registry", await h.whenCarried(() => club.enact(people.lucia, id)));

// 3. They found a branch whose treasurer is the club itself.
const { op, address } = foundOp(chain, registry, club.address, {
  name: "San Miguel Youth Section",
  rules: {
    notice: 30n,
    adjourned_notice: 60n,
    window: DAY,
    quorum_bps: 5000,
    term: 365n * DAY,
    period: 30n * DAY,
    joint_limit: 100n * UNIT,
  },
  offices: OFFICES,
  members: [club.address, people.ines.address, people.mateo.address],
  first: [
    ["treasurer", club.address],
    ["chair", people.ines.address],
  ],
});
const made = note(
  "Two officers of the club found a branch, with the club as its treasurer",
  await club.actAsClub(op, [victor, daniel], fee),
);
const branch = new Club(chain, address(made));
note("The club sends its branch 30 USDC", await club.pay(branch.address, 30n * UNIT, [victor], fee));
// The members have a say before their officers may spend another body's money.
const agree = await club.callMotion(people.lucia, motion.permit(branch.address));
await Promise.all(["lucia", "ines", "daniel"].map((k) => club.vote(people[k], agree.id, true)));
note("The club's members agree to serve in the branch", await h.whenCarried(() => club.enact(people.lucia, agree.id)));
const before = (await club.state()).joint.total;
note(
  "The branch pays 10 USDC, signed by the club's own treasurer for the club",
  await branch.pay(h.clinic.publicKey(), 10n * UNIT, [{ address: club.address, officers: [victor] }], fee),
);
const [parent, child] = [await club.state(), await branch.state()];
if (child.balance !== 20n * UNIT || parent.balance !== 50n * UNIT || parent.joint.total !== before)
  throw new Error("the balances do not add up");
if (child.offices[0].seat.holder !== club.address) throw new Error("the club does not hold the branch's office");

writeFileSync(
  new URL("../data/branch.json", import.meta.url),
  JSON.stringify(
    {
      ran: new Date().toISOString(),
      club: club.address,
      branch: branch.address,
      text: `Two officers founded a branch of their club, and the club itself is the branch's treasurer. When the branch pays, the club's own officers sign for it. The branch's spending does not count against the club's limits: the club still holds ${money(parent.balance)} USDC of its own.`,
      log,
    },
    null,
    1,
  ) + "\n",
);
