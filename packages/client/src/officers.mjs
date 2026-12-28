// Sign for a body as the people who hold its offices (Protocol 27 delegated auth).
import {
  Address,
  Operation,
  TransactionBuilder,
  authorizeEntry,
  buildAuthorizationEntryPreimage,
  buildWithDelegatesEntry,
  hash,
  rpc,
  scValToNative,
} from "./sdk.mjs";
import { refusal } from "./chain.mjs";

/**
 * An officer is one of:
 *   { address, keypair }                       a G... account whose key is in this browser
 *   { address, sign }                          any wallet: sign(preimage, payload) -> { signatureScVal } or bytes
 *   { address, officers: [...] }               another body that holds the office; its own officers sign
 *   { address }                                someone who will add their signature later, on their own device
 */
export function delegateTree(officers) {
  return officers.map((o) => ({
    address: o.address,
    nestedDelegates: o.officers ? delegateTree(o.officers) : [],
  }));
}

function* leaves(officers) {
  for (const o of officers) o.officers ? yield* leaves(o.officers) : yield o;
}

/** Wrap one simulated entry with its officers and collect every signature. */
export async function signEntryAsOfficers(entry, officers, validUntil, passphrase) {
  let signed = buildWithDelegatesEntry({
    entry,
    validUntilLedgerSeq: validUntil,
    delegates: delegateTree(officers),
  });
  const done = new Set();
  for (const o of leaves(officers)) {
    if (done.has(o.address)) continue; // the SDK fills every node with this address
    done.add(o.address);
    if (!o.keypair && !o.sign) continue;
    signed = await authorizeEntry(signed, o.keypair ?? o.sign, validUntil, passphrase, o.address);
  }
  return signed;
}

/** What each officer is asked to sign, for showing on screen before they do. */
export function payloadFor(entry, validUntil, passphrase) {
  return hash(buildAuthorizationEntryPreimage(entry, validUntil, passphrase).toXDR());
}

/** Refuse to sign anything but the one transfer shown on screen. */
export function assertOnlyTransfer(entry, { coin, from, to, amount }) {
  const inv = entry.rootInvocation;
  const fn = inv.function;
  const call = fn.contractFn;
  if (!call || inv.subInvocations.length !== 0) throw new Error("unexpected authorization");
  const [a, b, c] = call.args;
  const same =
    call.args.length === 3 &&
    Address.fromScAddress(call.contractAddress).toString() === coin &&
    String(call.functionName) === "transfer" &&
    Address.fromScVal(a).toString() === from &&
    Address.fromScVal(b).toString() === to &&
    BigInt(scValToNative(c)) === BigInt(amount);
  if (!same) throw new Error("this is not the payment you approved");
}

/**
 * Simulate, attach officers, sign, simulate again (the second pass runs
 * __check_auth and prices it), and return a transaction for the fee payer.
 * `check` sees the entry before anyone signs it, and throws to stop.
 */
export async function buildAsBody(server, tx, body, officers, passphrase, check = () => {}) {
  const sim = await server.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(sim)) throw refusal(sim);
  const until = sim.latestLedger + 60;
  const auth = [];
  for (const e of sim.result.auth) {
    const cred = e.credentials;
    const who = cred.address ?? cred.addressV2;
    const mine = who && Address.fromScAddress(who.address).toString() === body;
    if (mine) check(e);
    auth.push(mine ? await signEntryAsOfficers(e, officers, until, passphrase) : e);
  }
  const withAuth = TransactionBuilder.cloneFrom(tx)
    .clearOperations()
    .addOperation(Operation.invokeHostFunction({ func: tx.operations[0].func, auth }))
    .build();
  const again = await server.simulateTransaction(withAuth);
  if (!rpc.Api.isSimulationSuccess(again)) throw refusal(again);
  return rpc.assembleTransaction(withAuth, again).build();
}
