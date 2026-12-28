// A club on Stellar: read it, vote in it, sit in its offices, pay from it.
import { contract, authorizeEntry, rpc, StrKey, TransactionBuilder } from "./sdk.mjs";
import { Address, Operation, nativeToScVal, scValToNative, xdr, refusal, codeFrom } from "./chain.mjs";
import { buildAsBody, signEntryAsOfficers } from "./officers.mjs";
import { glebeholdSpec, registrySpec } from "./spec.mjs";
import { reason } from "./words.mjs";

const SPEC = new contract.Spec(glebeholdSpec);
const REGISTRY = new contract.Spec(registrySpec);
const tag = (name, ...values) => ({ tag: name, values });

/** Business a member can bring to a vote. */
export const motion = {
  elect: (office, who) => tag("Elect", office, who),
  vacate: (office) => tag("Vacate", office),
  admit: (who) => tag("Admit", who),
  expel: (who) => tag("Expel", who),
  spend: (to, amount) => tag("Spend", to, amount),
  permit: (address) => tag("Permit", address),
  forbid: (address) => tag("Forbid", address),
  mandate: (office) => tag("Mandate", office),
};

/** A payment address for one member: money sent to it arrives with their number. */
export const duesAddress = (club, number) => {
  const id = new Uint8Array(8);
  new DataView(id.buffer).setBigUint64(0, BigInt(number));
  return StrKey.encodeMuxedContract(Uint8Array.from([...StrKey.decodeContract(club), ...id]));
};

/** The club's own reason for a refusal, or null if something else refused it. */
export function clubReason(error, club) {
  const code = codeFrom(error?.events, club);
  return code === null ? null : reason(code);
}

export class Club {
  constructor(chain, address) { this.chain = chain; this.address = address; }

  op(fn, args) {
    return Operation.invokeContractFunction({ contract: this.address, function: fn, args: SPEC.funcArgsToScVals(fn, args) });
  }
  async read(fn, args = {}) {
    return SPEC.funcResToNative(fn, await this.chain.read(this.address, fn, SPEC.funcArgsToScVals(fn, args)));
  }

  /** Everything a page needs, straight from the network. */
  async state() {
    const [name, rules, offices, roll, motions, members, balance] = await Promise.all([
      this.read("name"), this.read("rules"), this.read("offices"), this.read("roll"), this.read("motions"),
      this.read("members", { start: 0n, limit: 200 }), this.chain.balance(this.address),
    ]);
    const [seats, spent, minutes] = await Promise.all([
      Promise.all(offices.map((o) => this.read("seat", { office: o.name }))),
      Promise.all([...offices.map((o) => o.name), undefined].map((o) => this.read("spent", { office: o }))),
      this.read("minutes", { start: Math.max(1, motions - 29), limit: 30 }),
    ]);
    return {
      address: this.address, name: String(name), rules, roll, motions, members, balance,
      offices: offices.map((o, i) => ({ ...o, seat: seats[i] ?? null, spent: spent[i] })),
      joint: spent.at(-1),
      minutes: minutes.map(([id, m]) => ({ id, ...m })).reverse(),
    };
  }

  /**
   * One person does one thing. A person is
   *   { address, keypair }            a key in this page
   *   { address, signTransaction }    a wallet: takes and returns transaction XDR
   *   { address, sign }               a contract account such as a passkey; `payer` covers the fee
   */
  async act(op, person, { payer } = {}) {
    if (person.keypair) return this.chain.invoke(op, person.keypair);
    const { rpc: server, net } = this.chain;
    if (person.signTransaction) {
      const ready = await this.chain.prepare((await this.chain.builder(person.address, "10000")).addOperation(op).build());
      const signed = await person.signTransaction(ready.toXDR());
      return this.chain.submit(TransactionBuilder.fromXDR(signed, net.passphrase));
    }
    if (!payer) throw new Error("Someone has to pay the network fee for this account");
    const tx = (await this.chain.builder(payer.publicKey(), "10000")).addOperation(op).build();
    const sim = await server.simulateTransaction(tx);
    if (!rpc.Api.isSimulationSuccess(sim)) throw refusal(sim);
    const until = sim.latestLedger + 60;
    const auth = await Promise.all(sim.result.auth.map((e) => authorizeEntry(e, person.sign, until, net.passphrase)));
    const ready = await this.chain.prepare(
      TransactionBuilder.cloneFrom(tx).clearOperations().addOperation(Operation.invokeHostFunction({ func: tx.operations[0].func, auth })).build());
    ready.sign(payer);
    return this.chain.submit(ready);
  }

  async callMotion(person, business, opts) {
    const r = await this.act(this.op("call", { member: person.address, business }), person, opts);
    return { ...r, id: Number(scValToNative(r.value)) };
  }
  vote(person, id, aye, opts) { return this.act(this.op("vote", { member: person.address, id, aye }), person, opts); }
  takeOffice(person, id, opts) { return this.act(this.op("take_office", { id }), person, opts); }
  enact(person, id, opts) { return this.act(this.op("enact", { id }), person, opts); }
  resign(person, office, opts) { return this.act(this.op("resign", { office }), person, opts); }

  /** Pay from the club. The officers sign; `payer` only covers the network fee. */
  async pay(to, amount, officers, payer) {
    return this.actAsClub(this.chain.transferOp(this.address, to, amount), officers, payer);
  }
  async actAsClub(op, officers, payer) {
    const signer = payer.keypair ?? payer;
    const source = payer.address ?? signer.publicKey();
    const tx = (await this.chain.builder(source, "10000")).addOperation(op).build();
    const ready = await buildAsBody(this.chain.rpc, tx, this.address, officers, this.chain.net.passphrase);
    if (payer.signTransaction) {
      const signed = await payer.signTransaction(ready.toXDR());
      return this.chain.submit(TransactionBuilder.fromXDR(signed, this.chain.net.passphrase));
    }
    ready.sign(signer);
    return this.chain.submit(ready);
  }

  /** Have officers sign a payment and hand it back unsent. */
  async signPayment(to, amount, officers, payer, ledgers = 600) {
    const op = this.chain.transferOp(this.address, to, amount);
    const tx = (await this.chain.builder(payer.publicKey())).addOperation(op).build();
    const sim = await this.chain.rpc.simulateTransaction(tx);
    if (!rpc.Api.isSimulationSuccess(sim)) throw refusal(sim);
    const until = sim.latestLedger + ledgers;
    return { op, func: tx.operations[0].func, entry: await signEntryAsOfficers(sim.result.auth[0], officers, until, this.chain.net.passphrase) };
  }
}

/** Found a club through the registry. Returns the club and the transaction. */
export async function found(chain, registry, founder, { name, rules, offices, members, first }) {
  const args = SPEC.funcArgsToScVals("__constructor", { name, rules: { coin: chain.coin, ...rules }, offices, members, first });
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(32));
  const op = Operation.invokeContractFunction({
    contract: registry, function: "found",
    args: [Address.fromString(founder.address).toScVal(), xdr.ScVal.scvVec(args), nativeToScVal(salt)],
  });
  const r = await new Club(chain, registry).act(op, founder);
  return { ...r, club: new Club(chain, scValToNative(r.value)) };
}

export async function clubsFrom(chain, registry, start = 1, limit = 50) {
  return REGISTRY.funcResToNative("list", await chain.read(registry, "list", REGISTRY.funcArgsToScVals("list", { start, limit }))).unwrap();
}
export const isClub = async (chain, registry, address) =>
  scValToNative(await chain.read(registry, "is_glebehold", [Address.fromString(address).toScVal()]));


/** Where a motion stands, by the same arithmetic as the contract. `now` is in seconds. */
export function motionStatus(m, rules, now) {
  if (m.done) return "done";
  const ends = Number(m.opened + rules.notice);
  if (now >= ends + Number(rules.window)) return "lapsed";
  const enough = (m.yes + m.no) * 10_000 >= m.roll * rules.quorum_bps && m.yes > m.no;
  if (now < ends) return "notice";
  return enough ? "carried" : "short";
}
