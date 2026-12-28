// Eight ways to take the money, each sent to the network for real.
import { Address, Keypair, Operation, UNIT, xdr } from "./chain.mjs";
import { motion } from "./club.mjs";
import { sendRefused, sendRefusedCall, entryFor } from "./refuse.mjs";

export const ATTACKS = [
  {
    key: "old",
    title: "The former treasurer pays",
    how: "After the handover, the key that worked this morning signs a new payment.",
    want: "NotInOffice",
  },
  {
    key: "early",
    title: "A payment signed before the vote",
    how: "It was signed while the former treasurer still held the seat, and sent after.",
    want: "NotInOffice",
  },
  {
    key: "stranger",
    title: "A stranger signs",
    how: "Someone with no seat signs a payment to themselves.",
    want: "NotInOffice",
  },
  {
    key: "forged",
    title: "A forged signature",
    how: "The entry names the treasurer, but another key signed it.",
    want: "BadSignature",
  },
  {
    key: "stripped",
    title: "A co-signer is removed",
    how: "Two officers sign 150 USDC. Whoever sends it takes one name off.",
    want: "OverMandate",
  },
  {
    key: "approve",
    title: "An allowance for later",
    how: "Two officers approve one of them to draw money after leaving office.",
    want: "StandingPower",
  },
  {
    key: "rules",
    title: "Officers rewrite the rules",
    how: "Two officers use the club's own signature to open a motion.",
    want: "NotForOfficers",
  },
  {
    key: "late",
    title: "Someone admitted late votes",
    how: "A person let in after the motion opened tries to swing it.",
    want: "JoinedTooLate",
  },
];

export class Attacks {
  /** @param h a Handover that has reached the end of `accept` */
  constructor(h) {
    this.h = h;
    this.thief = Keypair.random();
  }

  /** Run beside the election: admit one more person, and open a motion just before they get in. */
  async admitLate() {
    const { club, people, chain, fee } = this.h;
    await chain.classic(
      [Operation.createAccount({ destination: this.thief.publicKey(), startingBalance: "20" })],
      [fee],
    );
    const { id } = await club.callMotion(people.lucia, motion.admit(this.thief.publicKey()));
    await Promise.all(["lucia", "ines", "daniel"].map((k) => club.vote(people[k], id, true)));
    this.admission = id;
  }

  async run(key) {
    const { h, thief } = this;
    const { chain, club, people, fee } = h;
    const to = thief.publicKey();
    const pay = (amount, officers, tamper) =>
      sendRefused(club, { op: chain.transferOp(club.address, to, amount), officers, tamper }, h.honest(), fee);
    const two = [h.officer("mateo"), h.officer("daniel")];
    // Two signers read more records than one, so borrow from an honest payment by both.
    const honestTwo = { ...h.honest(), officers: two };
    switch (key) {
      case "old":
        return h.tryOldKey();
      case "early":
        return h.tryEarly();
      case "stranger":
        return pay(UNIT, [{ address: to, keypair: thief }]);
      case "forged":
        return pay(UNIT, [
          {
            address: people.mateo.address,
            sign: async (_p, payload) => ({ signatureScVal: accountSignature(people.mateo.keypair, thief, payload) }),
          },
        ]);
      case "stripped":
        return pay(150n * UNIT, two, (entry) => strip(entry, people.daniel.address));
      case "approve": {
        const { sequence } = await chain.rpc.getLatestLedger();
        const op = chain.approveOp(club.address, people.mateo.address, UNIT, sequence + 10_000);
        return sendRefused(club, { entry: entryFor(club.address, op), op, officers: two }, honestTwo, fee);
      }
      case "rules": {
        const op = club.op("call", { member: club.address, business: motion.spend(to, UNIT) });
        return sendRefused(club, { entry: entryFor(club.address, op), op, officers: two }, honestTwo, fee);
      }
      case "late": {
        const m = await club.callMotion(people.lucia, motion.vacate("chair"));
        await h.whenCarried(() => club.enact(people.lucia, this.admission));
        return sendRefusedCall(
          club,
          (who) => club.op("vote", { member: who, id: m.id, aye: true }),
          { address: to, keypair: thief },
          people.ines,
        );
      }
      default:
        throw new Error(`no attack called ${key}`);
    }
  }
}

/** The signature value of an ordinary Stellar account: the named key, someone else's signature. */
function accountSignature(named, signer, payload) {
  return xdr.ScVal.scvVec([
    xdr.ScVal.scvMap([
      new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("public_key"), val: xdr.ScVal.scvBytes(named.rawPublicKey()) }),
      new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("signature"), val: xdr.ScVal.scvBytes(signer.sign(payload)) }),
    ]),
  ]);
}

/** Take one co-signer off a signed entry. The payload does not name them, so the rest stays valid. */
export function strip(entry, address) {
  const copy = xdr.SorobanAuthorizationEntry.fromXDR(entry.toXDR("hex"), "hex");
  const c = copy.credentials.addressWithDelegates;
  c.delegates = c.delegates.filter((d) => d.address.toXDR("hex") !== address_(address));
  return copy;
}
const address_ = (a) => Address.fromString(a).toScAddress().toXDR("hex");
