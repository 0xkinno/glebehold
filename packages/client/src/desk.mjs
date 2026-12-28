// The grant desk: a separate contract that asks a club who holds an office, and
// lets only that person draw. Nothing in it changes when the seat moves.
import { contract } from "./sdk.mjs";
import { Operation, codeFrom, scValToNative } from "./chain.mjs";
import { Club } from "./club.mjs";
import { deskSpec } from "./spec.mjs";
import { reason } from "./words.mjs";

/** The desk's own errors. Anything else it reports comes from asking the club who acts. */
const DESK_REASONS = {
  1: ["NoSuchGrant", "The desk has no grant with this number."],
  2: ["BadAmount", "That is not an amount this grant can pay."],
  3: ["TooSoon", "The donor cannot take this grant back yet."],
};

const SPEC = new contract.Spec(deskSpec);

export class GrantDesk {
  constructor(chain, address) {
    this.chain = chain;
    this.address = address;
  }
  op(fn, args) {
    return Operation.invokeContractFunction({
      contract: this.address,
      function: fn,
      args: SPEC.funcArgsToScVals(fn, args),
    });
  }
  /** Set money aside for a club. Only whoever holds `office` there can draw it, and only into the club. */
  async give(donor, { body, office, amount, until }) {
    const op = this.op("give", { donor: donor.publicKey(), coin: this.chain.coin, body, office, amount, until });
    const r = await this.chain.invoke(op, donor);
    return { ...r, id: Number(scValToNative(r.value)) };
  }
  draw(person, id, amount, opts) {
    return new Club(this.chain, this.address).act(this.op("draw", { id, amount }), person, opts);
  }
  async grant(id) {
    return SPEC.funcResToNative(
      "grant",
      await this.chain.read(this.address, "grant", SPEC.funcArgsToScVals("grant", { id })),
    ).unwrap();
  }
}

/** Why the desk refused, or null if something else did. */
export function deskReason(error, desk) {
  const code = codeFrom(error?.events, desk);
  if (code === null) return null;
  const [name, text] = DESK_REASONS[code] ?? [];
  return name ? { code, name, text } : reason(code);
}
