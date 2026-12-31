// An address that is an office. Any contract can have it as its admin or owner,
// without a change, and the power follows whoever the members elect.
import { StrKey, contract, hash } from "./sdk.mjs";
import {
  Address,
  Asset,
  Keypair,
  Operation,
  codeFrom,
  hex,
  nativeToScVal,
  scValToNative,
  unhex,
  xdr,
} from "./chain.mjs";
import { Club, assertOnlyCall } from "./club.mjs";
import { buildAsBody } from "./officers.mjs";
import { officeHash, officeSpec } from "./spec.mjs";
import { reason } from "./words.mjs";

const SPEC = new contract.Spec(officeSpec);
const symbol = (name) => nativeToScVal(name, { type: "symbol" });
const address = (a) => Address.fromString(a).toScVal();

/**
 * Calls that hand a contract's power to somebody else, or destroy it. The person
 * in office must never be able to make one alone, or one term would last for ever.
 */
export const givesAway = (call) =>
  /^upgrade/.test(call) ||
  call === "approve" ||
  /^(set|transfer|change|propose|update|renounce|grant|revoke|add|remove)_(.*_)?(admin|owner|ownership|role|roles|minter|manager|operator|governor|guardian|signer|signers|wasm|contract)(_.*)?$/.test(
    call,
  );

/** The address a contract will have, from who makes it and a salt. */
export function contractAddress(passphrase, maker, salt) {
  const preimage = xdr.HashIdPreimage.envelopeTypeContractId(
    new xdr.HashIdPreimageContractId({
      networkId: hash(new TextEncoder().encode(passphrase)),
      contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(
        new xdr.ContractIdPreimageFromAddress({ address: Address.fromString(maker).toScAddress(), salt }),
      ),
    }),
  );
  return StrKey.encodeContract(hash(preimage.toXDR()));
}

const joined = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  parts.reduce((at, p) => (out.set(p, at), at + p.length), 0);
  return out;
};
/** What the contract calls the fingerprint of one exact call. */
const fingerprint = ({ contract: on, call, args }) =>
  hash(joined(address(on).toXDR(), symbol(call).toXDR(), xdr.ScVal.scvVec(args).toXDR()));

/** The address members vote on, worked out here and not taken from anyone's word. */
export function ballotFor(passphrase, office, exact, used = 0) {
  const n = new Uint8Array(4);
  new DataView(n.buffer).setUint32(0, used);
  return contractAddress(passphrase, office, hash(joined(fingerprint(exact), n)));
}

/** Two of the same call are told apart by a count. Nobody votes the same thing through this often. */
const MOST_USES = 64;

export class OfficeAddress {
  constructor(chain, at) {
    this.chain = chain;
    this.address = at;
  }
  op(fn, args) {
    return Operation.invokeContractFunction({
      contract: this.address,
      function: fn,
      args: SPEC.funcArgsToScVals(fn, args),
    });
  }
  /** Which club and office it stands for, and what its holder may do alone. Refuses a contract that is not one of these. */
  async about() {
    const code = await codeOf(this.chain, this.address);
    if (code !== officeHash) throw new Error("This is not an office address: its code is different.");
    const [body, office, locks] = await Promise.all(
      ["body", "office", "locks"].map(async (fn) => scValToNative(await this.chain.read(this.address, fn))),
    );
    return { address: this.address, body, office, locks };
  }

  /** The call as the office, signed by whoever holds it. */
  async build(op, officer, payer) {
    const tx = (await this.chain.builder(payer.address ?? payer.publicKey(), "10000")).addOperation(op).build();
    return buildAsBody(this.chain.rpc, tx, this.address, [officer], this.chain.net.passphrase, (entry) =>
      assertOnlyCall(op, [entry], this.address),
    );
  }
  async use(op, officer, payer) {
    const ready = await this.build(op, officer, payer);
    const data = ready.toEnvelope().v1.tx.ext.sorobanData;
    return { ...(await new Club(this.chain, this.address).send(ready, payer)), data };
  }

  /** What members vote for with `Permit`, so that the holder may make this exact call once. */
  async ballot(exact) {
    return scValToNative(await this.chain.read(this.address, "ballot", exactArgs(exact)));
  }
  /** Write the call down, so that members can read it. Anyone may. */
  async ask(exact, payer) {
    const op = Operation.invokeContractFunction({ contract: this.address, function: "ask", args: exactArgs(exact) });
    const r = await this.chain.invoke(op, payer);
    return { ...r, ballot: scValToNative(r.value) };
  }
  /**
   * The call behind a ballot, or null if nobody wrote it down here. The address is
   * worked out again from the words, and words that do not lead to it are refused.
   */
  async asked(ballot) {
    const got = await this.chain.read(this.address, "asked", [address(ballot)]);
    if (got.type === "scvVoid") return null;
    const field = (name) => got.map.find((e) => String(e.key.sym) === name).val;
    const exact = {
      contract: Address.fromScVal(field("contract")).toString(),
      call: String(field("call").sym),
      args: [...field("args").vec],
    };
    for (let used = 0; used < MOST_USES; used++)
      if (ballotFor(this.chain.net.passphrase, this.address, exact, used) === ballot)
        return { ...exact, values: exact.args.map(plain) };
    throw new Error("What is written down for this vote does not match what the vote allows.");
  }
  /** Where the contract counts how often this exact call was used. A refused call needs it named. */
  counter(exact) {
    return xdr.LedgerKey.contractData(
      new xdr.LedgerKeyContractData({
        contract: Address.fromString(this.address).toScAddress(),
        key: xdr.ScVal.scvBytes(fingerprint(exact)),
        durability: xdr.ContractDataDurability.persistent,
      }),
    );
  }
}
const exactArgs = ({ contract: on, call, args }) => [address(on), symbol(call), xdr.ScVal.scvVec(args)];

/** One value as a person would read it. */
function plain(v) {
  const show = (x) =>
    x instanceof Uint8Array
      ? Array.from(x, (b) => b.toString(16).padStart(2, "0")).join("")
      : Array.isArray(x)
        ? x.map(show).join(", ")
        : x && typeof x === "object"
          ? Object.entries(x)
              .map(([k, y]) => `${k}: ${show(y)}`)
              .join(", ")
          : x === true
            ? "yes"
            : x === false
              ? "no"
              : x === null || x === undefined
                ? "nothing"
                : String(x);
  return show(scValToNative(v));
}

/** Make an address for one office of one club. Whoever pays for it gets no power over it. */
export async function makeOfficeAddress(chain, payer, { body, office, locks }, salt = random()) {
  const r = await chain.invoke(
    Operation.createCustomContract({
      address: Address.fromString(payer.publicKey()),
      wasmHash: unhex(officeHash),
      salt,
      constructorArgs: SPEC.funcArgsToScVals("__constructor", { body, office, locks }),
    }),
    payer,
  );
  return { ...r, seat: new OfficeAddress(chain, scValToNative(r.value)) };
}
export const random = () => globalThis.crypto.getRandomValues(new Uint8Array(32));

/** Why an office address refused, or null if something else did. */
export function officeReason(error, at) {
  const code = codeFrom(error?.events, at);
  return code === null ? null : reason(code);
}

/** The hash of a contract's code, or null for the network's own token contract. */
export async function codeOf(chain, at) {
  const key = xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: Address.fromString(at).toScAddress(),
      key: xdr.ScVal.scvLedgerKeyContractInstance(),
      durability: xdr.ContractDataDurability.persistent,
    }),
  );
  const { entries } = await chain.rpc.getLedgerEntries(key);
  if (!entries.length) throw new Error("There is no contract at this address on this network.");
  const run = entries[0].val.contractData.val.instance.executable;
  if (run.type !== "contractExecutableWasm") return null;
  return hex(run.wasmHash.value);
}

/** A contract's own list of functions, each with its named inputs. */
export async function functionsOf(chain, at) {
  const { spec } = await contract.Client.from({
    contractId: at,
    rpcUrl: chain.net.rpc,
    networkPassphrase: chain.net.passphrase,
  });
  const functions = spec
    .funcs()
    .map((f) => ({
      name: String(f.name),
      inputs: f.inputs.map((i) => ({ name: String(i.name), type: typeName(i.type) })),
    }))
    .filter((f) => !f.name.startsWith("__"));
  return { functions, args: (name, values) => spec.funcArgsToScVals(name, values) };
}
const typeName = (t) => t.type.replace(/^scSpecType/, "").toLowerCase();

/**
 * The address a contract names as its admin or owner. Three common names are
 * tried, and a contract can have other powers that none of them shows.
 */
export async function powerOf(chain, at) {
  await codeOf(chain, at); // says so if there is nothing there
  for (const fn of ["admin", "owner", "get_owner"]) {
    const got = await chain.read(at, fn).catch((e) => {
      if (e.detail) return null; // the contract has no such function, or refuses to say
      throw e;
    });
    if (got === null) continue;
    if (got.type === "scvVoid") return { fn, holder: null };
    if (got.type === "scvAddress") return { fn, holder: Address.fromScVal(got).toString() };
  }
  return null;
}
/** The call that gives a contract's power to a new address, by the names in common use. */
export const HANDOVERS = {
  set_admin: { inputs: 1 },
  set_owner: { inputs: 1 },
  /** OpenZeppelin's takes two steps: the new owner has to accept before a given ledger. */
  transfer_ownership: { inputs: 2, accept: "accept_ownership" },
};
export function handoverCall(functions) {
  const f = functions.find((x) => HANDOVERS[x.name]?.inputs === x.inputs.length && x.inputs[0].type === "address");
  return f ? { name: f.name, inputs: f.inputs, accept: HANDOVERS[f.name].accept ?? null } : null;
}
/** A token on the test network whose power is one key, to try this with. */
export async function makeToken(chain) {
  const admin = Keypair.random();
  await chain.friendbot(admin.publicKey());
  const asset = new Asset("TRYOUT", admin.publicKey());
  await chain.invoke(Operation.createStellarAssetContract({ asset }), admin);
  return { address: asset.contractId(chain.net.passphrase), admin };
}
/** The transaction step that gives `contract` to `to`. The present admin or owner signs it. */
export async function giveTo(chain, at, step, to) {
  const args = [address(to)];
  if (step.inputs.length === 2) {
    const { sequence } = await chain.rpc.getLatestLedger();
    args.push(nativeToScVal(sequence + 17_280, { type: "u32" })); // about a day to accept
  }
  return Operation.invokeContractFunction({ contract: at, function: step.name, args });
}
