// A club on Stellar: read it, vote in it, sit in its offices, pay from it.
import { contract, authorizeEntry, rpc, StrKey, TransactionBuilder } from "./sdk.mjs";
import { pause, Address, Operation, nativeToScVal, scValToNative, xdr, refusal, codeFrom } from "./chain.mjs";
import { assertOnlyTransfer, buildAsBody, signEntryAsOfficers } from "./officers.mjs";
import { glebeholdSpec, registrySpec } from "./spec.mjs";
import { COIN_REASONS, reason } from "./words.mjs";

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
  /** For an empty seat only: longer notice, no quorum, two people in favour. */
  electAdjourned: (office, who) => tag("ElectAdjourned", office, who),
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

/** The coin's own reason for a refusal, or null if the coin did not refuse it. */
export function coinReason(error, coin) {
  return COIN_REASONS[codeFrom(error?.events, coin)] ?? null;
}

/**
 * Stops a person from signing more than the call they were shown. A contract that
 * only looks like a club could ask for their own money inside a "vote".
 */
export function assertOnlyCall(op, auth, person) {
  const shown = op.body.invokeHostFunctionOp.hostFunction.invokeContract.toXDR("base64");
  for (const entry of auth) {
    const { function: fn, subInvocations } = entry.rootInvocation;
    const who = entry.credentials.address ?? entry.credentials.addressV2;
    if (
      subInvocations.length ||
      fn.contractFn?.toXDR("base64") !== shown ||
      (who && Address.fromScAddress(who.address).toString() !== person)
    )
      throw new Error(
        "This contract asked you to sign something other than what is on the screen. Nothing was signed.",
      );
  }
}

/** About a day of ledgers: the longest a half-signed payment may wait. */
const ONE_DAY = 17_280;

/** The people who sign, however many clubs they sign through. A club itself signs nothing. */
const signersOf = (delegates) =>
  delegates.flatMap((d) =>
    d.nestedDelegates.length
      ? signersOf(d.nestedDelegates)
      : [{ address: Address.fromScAddress(d.address).toString(), signed: d.signature.type !== "scvVoid" }],
  );

export class Club {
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
  async read(fn, args = {}) {
    return SPEC.funcResToNative(fn, await this.chain.read(this.address, fn, SPEC.funcArgsToScVals(fn, args)));
  }

  /** Everything a page needs, straight from the network. */
  async state() {
    const [name, rules, offices, roll, motions, members, balance] = await Promise.all([
      this.read("name"),
      this.read("rules"),
      this.read("offices"),
      this.read("roll"),
      this.read("motions"),
      this.read("members", { start: 0n, limit: 200 }),
      this.chain.balance(this.address),
    ]);
    const [seats, acting, spent, recent] = await Promise.all([
      Promise.all(offices.map((o) => this.read("seat", { office: o.name }))),
      Promise.all(offices.map((o) => this.read("acting", { office: o.name }))),
      Promise.all([...offices.map((o) => o.name), undefined].map((o) => this.read("spent", { office: o }))),
      this.read("minutes", { start: Math.max(1, motions - 29), limit: 30 }),
    ]);
    // Nobody can push an open vote off the page by calling many more after it.
    const now = Date.now() / 1000;
    const open = (m) => Number(m.opened + rules.adjourned_notice + rules.window) > now;
    const minutes = [...recent];
    while (minutes.length && minutes[0][0] > 1 && open(minutes[0][1])) {
      const start = Math.max(1, minutes[0][0] - 30);
      minutes.unshift(...(await this.read("minutes", { start, limit: minutes[0][0] - start })));
    }
    return {
      address: this.address,
      name: String(name),
      rules,
      roll,
      motions,
      members,
      balance,
      offices: offices.map((o, i) => ({ ...o, seat: seats[i] ?? null, acting: acting[i] ?? null, spent: spent[i] })),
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
    const { rpc: server, net } = this.chain;
    if (person.keypair || person.signTransaction) {
      const ready = await this.chain.prepare(
        (await this.chain.builder(person.address, "10000")).addOperation(op).build(),
      );
      assertOnlyCall(op, ready.operations[0].auth ?? [], person.address);
      if (person.keypair) {
        ready.sign(person.keypair);
        return this.chain.submit(ready);
      }
      const signed = await person.signTransaction(ready.toXDR());
      return this.chain.submit(TransactionBuilder.fromXDR(signed, net.passphrase));
    }
    if (!payer) throw new Error("Someone has to pay the network fee for this account");
    const tx = (await this.chain.builder(payer.publicKey(), "10000")).addOperation(op).build();
    const sim = await server.simulateTransaction(tx);
    if (!rpc.Api.isSimulationSuccess(sim)) throw refusal(sim);
    assertOnlyCall(op, sim.result.auth, person.address);
    const until = sim.latestLedger + 60;
    const auth = await Promise.all(sim.result.auth.map((e) => authorizeEntry(e, person.sign, until, net.passphrase)));
    const ready = await this.chain.prepare(
      TransactionBuilder.cloneFrom(tx)
        .clearOperations()
        .addOperation(Operation.invokeHostFunction({ func: tx.operations[0].func, auth }))
        .build(),
    );
    ready.sign(payer);
    return this.chain.submit(ready);
  }

  async callMotion(person, business, opts) {
    const r = await this.act(this.op("call", { member: person.address, business }), person, opts);
    return { ...r, id: Number(scValToNative(r.value)) };
  }
  async vote(person, id, aye, opts) {
    const send = () => this.act(this.op("vote", { member: person.address, id, aye }), person, opts);
    // Several people vote at once. If another vote landed in between and this one
    // failed on the network, it was not counted, so it is safe to ask again.
    return send().catch((e) => {
      if (!e.failed) throw e;
      return send();
    });
  }
  takeOffice(person, id, opts) {
    return this.act(this.op("take_office", { id }), person, opts);
  }
  enact(person, id, opts) {
    return this.act(this.op("enact", { id }), person, opts);
  }
  resign(person, office, opts) {
    return this.act(this.op("resign", { office }), person, opts);
  }

  /** Pay from the club. The officers sign; `payer` only covers the network fee. */
  async pay(to, amount, officers, payer) {
    return this.actAsClub(this.chain.transferOp(this.address, to, amount), officers, payer, this.only(to, amount));
  }
  /** Stops anyone from being asked to sign more than the payment they were shown. */
  only(to, amount) {
    return (entry) => assertOnlyTransfer(entry, { coin: this.chain.coin, from: this.address, to, amount });
  }
  /** Any call made as the club. Officers sign that call and nothing else, whatever the simulation asks for. */
  async actAsClub(op, officers, payer, check = (entry) => assertOnlyCall(op, [entry], this.address)) {
    const source = payer.address ?? payer.publicKey();
    const tx = (await this.chain.builder(source, "10000")).addOperation(op).build();
    const ready = await buildAsBody(this.chain.rpc, tx, this.address, officers, this.chain.net.passphrase, check);
    return this.send(ready, payer);
  }
  async send(ready, payer) {
    if (payer.signTransaction) {
      const signed = await payer.signTransaction(ready.toXDR());
      return this.chain.submit(TransactionBuilder.fromXDR(signed, this.chain.net.passphrase));
    }
    ready.sign(payer.keypair ?? payer);
    return this.chain.submit(ready);
  }

  /** Have officers sign a payment and hand it back unsent. */
  async signPayment(to, amount, officers, payer, ledgers = 600) {
    const op = this.chain.transferOp(this.address, to, amount);
    const tx = (await this.chain.builder(payer.publicKey())).addOperation(op).build();
    const sim = await this.chain.rpc.simulateTransaction(tx);
    if (!rpc.Api.isSimulationSuccess(sim)) throw refusal(sim);
    this.only(to, amount)(sim.result.auth[0]);
    const until = sim.latestLedger + ledgers;
    return {
      op,
      func: tx.operations[0].func,
      entry: await signEntryAsOfficers(sim.result.auth[0], officers, until, this.chain.net.passphrase),
    };
  }

  /** What a half-signed payment asks for, read from the payment itself. */
  readPayment(text) {
    const entry = xdr.SorobanAuthorizationEntry.fromXDR(text, "base64");
    const args = entry.rootInvocation.function.contractFn.args;
    const to = Address.fromScVal(args[1]).toString(),
      amount = BigInt(scValToNative(args[2]));
    this.only(to, amount)(entry);
    const { addressCredentials: c, delegates } = entry.credentials.addressWithDelegates;
    const signers = signersOf(delegates);
    return { entry, to, amount, signers, untilLedger: c.signatureExpirationLedger };
  }
  /** How long a half-signed payment can still be sent, in whole hours at five seconds a ledger. */
  async hoursLeft(untilLedger) {
    const { sequence } = await this.chain.rpc.getLatestLedger();
    return Math.max(0, Math.ceil(((untilLedger - sequence) * 5) / 3600));
  }
  /**
   * Add one officer's signature to a payment another officer started, and send it.
   * If someone else still has to sign, returns `{ code }` to pass on instead.
   */
  async finishPayment(text, officer, payer) {
    const { entry, untilLedger } = this.readPayment(text);
    const { net, rpc: server } = this.chain;
    const { sequence } = await server.getLatestLedger();
    if (untilLedger > sequence + ONE_DAY + 100)
      throw new Error("This payment would stay valid for more than a day. Ask for a new one.");
    const signed = await authorizeEntry(
      entry,
      officer.keypair ?? officer.sign,
      untilLedger,
      net.passphrase,
      officer.address,
    );
    const code = signed.toXDR("base64");
    if (this.readPayment(code).signers.some((s) => !s.signed)) return { code };
    const func = xdr.HostFunction.hostFunctionTypeInvokeContract(signed.rootInvocation.function.contractFn);
    const tx = (await this.chain.builder(payer.address ?? payer.publicKey(), "10000"))
      .addOperation(Operation.invokeHostFunction({ func, auth: [signed] }))
      .build();
    const sim = await server.simulateTransaction(tx);
    if (!rpc.Api.isSimulationSuccess(sim)) throw refusal(sim);
    return this.send(rpc.assembleTransaction(tx, sim).build(), payer);
  }

  /** Dues received in the last day: which member number, how much, and where to see it. */
  async dues() {
    const { sequence } = await this.chain.rpc.getLatestLedger();
    const topic = (v) => v.toXDR("base64");
    const filters = [
      {
        type: "contract",
        contractIds: [this.chain.coin],
        topics: [
          [
            topic(nativeToScVal("transfer", { type: "symbol" })),
            "*",
            topic(Address.fromString(this.address).toScVal()),
            "*",
          ],
        ],
      },
    ];
    // One answer covers only part of the day, so follow the cursor to the newest ledger.
    const events = [];
    let page = { startLedger: Math.max(1, sequence - 17_000) };
    for (let i = 0; i < 20; i++) {
      const got = await this.chain.rpc.getEvents({ ...page, filters, limit: 100 });
      events.push(...got.events);
      if (!got.cursor || got.cursor === page.cursor || Number(BigInt(got.cursor.split("-")[0]) >> 32n) >= sequence)
        break;
      page = { cursor: got.cursor };
    }
    return events
      .map((e) => ({ value: scValToNative(e.value), hash: e.txHash, at: Date.parse(e.ledgerClosedAt) / 1000 }))
      .filter((e) => e.value?.to_muxed_id !== undefined)
      .map((e) => ({ number: Number(e.value.to_muxed_id), amount: BigInt(e.value.amount), hash: e.hash, at: e.at }));
  }
}

/** The call that founds a club for `founder`, and how to read the new address from its result. */
export function foundOp(chain, registry, founder, { name, rules, offices, members, first }) {
  const args = SPEC.funcArgsToScVals("__constructor", {
    name,
    rules: { coin: chain.coin, ...rules },
    offices,
    members,
    first,
  });
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(32));
  const op = Operation.invokeContractFunction({
    contract: registry,
    function: "found",
    args: [Address.fromString(founder).toScVal(), xdr.ScVal.scvVec(args), nativeToScVal(salt)],
  });
  return { op, address: (r) => scValToNative(r.value) };
}

/** Found a club through the registry. Returns the club and the transaction.
 *  A founder with no account of their own, such as a passkey, needs `{ payer }` for the fee. */
export async function found(chain, registry, founder, details, opts) {
  const { op, address } = foundOp(chain, registry, founder.address, details);
  // The registry numbers clubs in order. If someone else founds one between our
  // simulation and our transaction, the number is taken and ours fails: ask again.
  let r;
  for (let i = 0; !r; i++) {
    try {
      r = await new Club(chain, registry).act(op, founder, opts);
    } catch (e) {
      if (!e.failed || i === 4) throw e;
      await pause(500 + Math.random() * 4000);
    }
  }
  return { ...r, club: new Club(chain, address(r)) };
}

export async function clubsFrom(chain, registry, start = 1, limit = 50) {
  return REGISTRY.funcResToNative(
    "list",
    await chain.read(registry, "list", REGISTRY.funcArgsToScVals("list", { start, limit })),
  ).unwrap();
}
export const isClub = async (chain, registry, address) =>
  scValToNative(await chain.read(registry, "is_glebehold", [Address.fromString(address).toScVal()]));

/** An election for an empty seat, with no quorum, waits longer. */
export const noticeOf = (m, rules) => (m.business.tag === "ElectAdjourned" ? rules.adjourned_notice : rules.notice);

/** Votes cannot be changed, so once more than half of everyone has said yes, and enough have voted, the result is known. */
export const decided = (m, rules) => m.yes * 2 > m.roll && quorate(m, rules);
const quorate = (m, rules) => (m.yes + m.no) * 10_000 >= m.roll * rules.quorum_bps;

function passes({ business, yes, no, roll }, rules) {
  if (business.tag === "ElectAdjourned") return yes >= 2 && yes > no;
  if (business.tag === "Elect" || business.tag === "Vacate")
    return quorate({ yes, no, roll }, rules) && yes >= 2 && yes > no;
  return yes * 2 > roll;
}

/** Where a motion stands, by the same arithmetic as the contract. `now` is in seconds. */
export function motionStatus(m, rules, now) {
  if (m.done) return "done";
  const ends = Number(m.opened + noticeOf(m, rules));
  if (now >= ends + Number(rules.window)) return "lapsed";
  if (now < ends) return "notice";
  return passes(m, rules) ? "carried" : "short";
}
export const clubCount = async (chain, registry) => Number(scValToNative(await chain.read(registry, "count")));
