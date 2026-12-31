// Put a refusal on the public record.
//
// A call that will fail normally stops in simulation and never reaches a ledger.
// Here an honest call of the same shape is simulated first. The bad call then
// borrows its list of ledger entries, is sent anyway, and the network turns it down.
import { TransactionBuilder, SorobanDataBuilder, rpc } from "./sdk.mjs";
import { Address, Operation, refusal, scValToNative, xdr } from "./chain.mjs";
import { buildAsBody, signEntryAsOfficers } from "./officers.mjs";
import { clubReason } from "./club.mjs";
import { deskReason } from "./desk.mjs";

const nonceKey = (address, nonce) =>
  xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: Address.fromString(address).toScAddress(),
      key: xdr.ScVal.scvLedgerKeyNonce(new xdr.ScNonceKey({ nonce })),
      durability: xdr.ContractDataDurability.temporary,
    }),
  );
const isNonce = (key) => key.type === "contractData" && key.contractData.key.type === "scvLedgerKeyNonce";

/** Refused by the network's own signature check, before the club had to say anything. */
function networkReason(events) {
  const said = (events ?? []).map((d) => scValToNative(d.event.body.v0.data));
  return said.includes("failed ED25519 verification")
    ? { name: "BadSignature", text: "The signature was not made by the officer it names." }
    : null;
}

const hostFunction = (op) => op.body.invokeHostFunctionOp.hostFunction;

/** An unsigned entry for one call, made by hand because simulation refuses to. */
export function entryFor(address, op) {
  return new xdr.SorobanAuthorizationEntry({
    credentials: xdr.SorobanCredentials.sorobanCredentialsAddress(
      new xdr.SorobanAddressCredentials({
        address: Address.fromString(address).toScAddress(),
        nonce: globalThis.crypto.getRandomValues(new BigInt64Array(1))[0],
        signatureExpirationLedger: 0,
        signature: xdr.ScVal.scvVoid(),
      }),
    ),
    rootInvocation: new xdr.SorobanAuthorizedInvocation({
      function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(hostFunction(op).invokeContract),
      subInvocations: [],
    }),
  });
}

/** The reason comes from the executed transaction, not from what we expected. */
function judged(r, reasonOf) {
  if (r.ok) throw new Error(`Transaction ${r.hash} should have been refused and was not`);
  const events = r.got.diagnosticEventsXdr;
  return { ...r, why: reasonOf({ events }) ?? networkReason(events) };
}

/** Resources an honest payment from this club uses right now. */
export async function honestPayment(club, { to, amount, officers }, payer) {
  const tx = (await club.chain.builder(payer.publicKey(), "10000"))
    .addOperation(club.chain.transferOp(club.address, to, amount))
    .build();
  const ready = await buildAsBody(
    club.chain.rpc,
    tx,
    club.address,
    officers,
    club.chain.net.passphrase,
    club.only(to, amount),
  );
  return ready.toEnvelope().v1.tx.ext.sorobanData;
}

/**
 * Send a payment the club must refuse.
 * @param bad     { func, entry } from `club.signPayment`, or `{ op, officers }` to sign now
 * @param honest  { to, amount, officers } a payment that would work at this moment, or
 *                { data } the resources of one that worked earlier
 * `bad.reads` names entries the refused call looks at and the honest one does not.
 */
export async function sendRefused(club, bad, honest, payer) {
  const { chain } = club;
  const data = honest.data ?? (await honestPayment(club, honest, payer));
  const func = bad.func ?? hostFunction(bad.op);
  let entry = bad.entry ?? entryFor(club.address, bad.op);
  if (bad.officers) {
    const { sequence } = await chain.rpc.getLatestLedger();
    entry = await signEntryAsOfficers(entry, bad.officers, sequence + 60, chain.net.passphrase);
  }
  if (bad.tamper) entry = bad.tamper(entry);
  const tx = (await chain.builder(payer.publicKey(), "10000"))
    .addOperation(Operation.invokeHostFunction({ func, auth: [entry] }))
    .build();
  const sim = await chain.rpc.simulateTransaction(tx);
  if (rpc.Api.isSimulationSuccess(sim)) throw new Error("This call was not refused");

  const { address, nonce } = entry.credentials.addressWithDelegates.addressCredentials;
  const print = data.resources.footprint;
  const { instructions, diskReadBytes, writeBytes } = data.resources;
  const more = bad.reads ?? [];
  const keys = new SorobanDataBuilder(data)
    .setResources(instructions, diskReadBytes + 1000 * more.length, writeBytes)
    .setReadOnly([...print.readOnly, ...more])
    .setReadWrite([
      ...print.readWrite.filter((k) => !isNonce(k)),
      nonceKey(Address.fromScAddress(address).toString(), nonce),
    ]);
  const send = (await chain.builder(payer.publicKey(), String(BigInt(data.resourceFee) + 10_000n)))
    .addOperation(Operation.invokeHostFunction({ func, auth: [entry] }))
    .setSorobanData(keys.build())
    .build();
  send.sign(payer);
  const r = await chain.submit(send, { mayFail: true });
  return judged(r, (e) => clubReason(e, club.address));
}

/**
 * Send a plain contract call the club must refuse, using the resources of the
 * same call made by someone allowed to make it.
 */
export async function sendRefusedCall(club, makeOp, bad, allowed) {
  const { chain } = club;
  const honest = await chain.rpc.simulateTransaction(
    (await chain.builder(allowed.address)).addOperation(makeOp(allowed.address)).build(),
  );
  if (!rpc.Api.isSimulationSuccess(honest)) throw refusal(honest);
  const op = makeOp(bad.address);
  const sim = await chain.rpc.simulateTransaction((await chain.builder(bad.address)).addOperation(op).build());
  if (rpc.Api.isSimulationSuccess(sim)) throw new Error("This call was not refused");
  // The same entries, with one person's address in place of the other's.
  const raw = (a) => Address.fromString(a).toScAddress().toXDR("hex");
  const from = xdr.SorobanTransactionData.fromXDR(
    honest.transactionData.build().toXDR("hex").replaceAll(raw(allowed.address), raw(bad.address)),
    "hex",
  );
  // The caller does sign for themselves: the club must be what stops them.
  const auth = new xdr.SorobanAuthorizationEntry({
    credentials: xdr.SorobanCredentials.sorobanCredentialsSourceAccount(),
    rootInvocation: entryFor(bad.address, op).rootInvocation,
  });
  const tx = (await chain.builder(bad.address, String(BigInt(honest.minResourceFee) + 10_000n)))
    .addOperation(Operation.invokeHostFunction({ func: hostFunction(op), auth: [auth] }))
    .setSorobanData(from)
    .build();
  tx.sign(bad.keypair);
  const r = await chain.submit(tx, { mayFail: true });
  return judged(r, (e) => clubReason(e, club.address));
}

/**
 * What the club looks up about a new holder, worked out from what it looked up about the old one.
 * A refused call after a handover needs these named, or it stops before it can say why.
 */
export function readsAbout(data, before, after) {
  const raw = (a) => Address.fromString(a).toScAddress().toXDR("hex");
  return data.resources.footprint.readOnly
    .filter((k) => k.type === "contractData")
    .map((k) => k.toXDR("hex"))
    .filter((k) => k.includes(raw(before)))
    .map((k) => xdr.LedgerKey.fromXDR(k.replaceAll(raw(before), raw(after)), "hex"));
}
/** Resources a draw from the grant desk uses while the person may still make it. */
export async function honestDraw(desk, person, id, amount) {
  const tx = (await desk.chain.builder(person.address, "10000")).addOperation(desk.op("draw", { id, amount })).build();
  return (await desk.chain.prepare(tx)).toEnvelope().v1.tx.ext.sorobanData;
}
/** The same draw, sent once the person may not. They sign it themselves: the desk must be what stops them. */
export async function sendRefusedDraw(desk, person, id, amount, data) {
  const { chain } = desk;
  const op = desk.op("draw", { id, amount });
  const plain = (await chain.builder(person.address)).addOperation(op).build();
  if (rpc.Api.isSimulationSuccess(await chain.rpc.simulateTransaction(plain)))
    throw new Error("This call was not refused");
  const auth = new xdr.SorobanAuthorizationEntry({
    credentials: xdr.SorobanCredentials.sorobanCredentialsSourceAccount(),
    rootInvocation: entryFor(person.address, op).rootInvocation,
  });
  const tx = (await chain.builder(person.address, String(BigInt(data.resourceFee) + 10_000n)))
    .addOperation(Operation.invokeHostFunction({ func: hostFunction(op), auth: [auth] }))
    .setSorobanData(data)
    .build();
  tx.sign(person.keypair);
  const r = await chain.submit(tx, { mayFail: true });
  return judged(r, (e) => deskReason(e, desk.address));
}
