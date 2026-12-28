// Put a refusal on the public record.
//
// A call that will fail normally stops in simulation and never reaches a ledger.
// Here an honest call of the same shape is simulated first. The bad call then
// borrows its list of ledger entries, is sent anyway, and the network turns it down.
import { TransactionBuilder, SorobanDataBuilder, rpc } from "./sdk.mjs";
import { Address, Operation, refusal, xdr } from "./chain.mjs";
import { buildAsBody, signEntryAsOfficers } from "./officers.mjs";
import { clubReason } from "./club.mjs";

const nonceKey = (address, nonce) =>
  xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
    contract: Address.fromString(address).toScAddress(),
    key: xdr.ScVal.scvLedgerKeyNonce(new xdr.ScNonceKey({ nonce })),
    durability: xdr.ContractDataDurability.temporary,
  }));
const isNonce = (key) => key.type === "contractData" && key.contractData.key.type === "scvLedgerKeyNonce";

/** The reason comes from the executed transaction, not from what we expected. */
function judged(r, club) {
  if (r.ok) throw new Error(`Transaction ${r.hash} should have been refused and was not`);
  return { ...r, why: clubReason({ events: r.got.diagnosticEventsXdr }, club.address) };
}

/** Resources an honest payment from this club uses right now. */
async function honestPayment(club, to, amount, officers, payer) {
  const tx = (await club.chain.builder(payer.publicKey(), "10000")).addOperation(club.chain.transferOp(club.address, to, amount)).build();
  const ready = await buildAsBody(club.chain.rpc, tx, club.address, officers, club.chain.net.passphrase);
  return ready.toEnvelope().v1.tx.ext.sorobanData;
}

/**
 * Send a payment the club must refuse.
 * @param bad     { func, entry } from `club.signPayment`, or `{ op, officers }` to sign now
 * @param honest  { to, amount, officers } a payment that would work at this moment
 */
export async function sendRefused(club, bad, honest, payer) {
  const { chain } = club;
  const data = await honestPayment(club, honest.to, honest.amount, honest.officers, payer);
  let { func, entry } = bad;
  if (!entry) {
    const tx = (await chain.builder(payer.publicKey())).addOperation(bad.op).build();
    const sim = await chain.rpc.simulateTransaction(tx);
    if (!rpc.Api.isSimulationSuccess(sim)) throw refusal(sim);
    func = tx.operations[0].func;
    entry = await signEntryAsOfficers(sim.result.auth[0], bad.officers, sim.latestLedger + 60, chain.net.passphrase);
    if (bad.tamper) entry = bad.tamper(entry);
  }
  const tx = (await chain.builder(payer.publicKey(), "10000"))
    .addOperation(Operation.invokeHostFunction({ func, auth: [entry] })).build();
  const sim = await chain.rpc.simulateTransaction(tx);
  if (rpc.Api.isSimulationSuccess(sim)) throw new Error("This call was not refused");

  const { address, nonce } = entry.credentials.addressWithDelegates.addressCredentials;
  const print = data.resources.footprint;
  const keys = new SorobanDataBuilder(data)
    .setReadOnly(print.readOnly)
    .setReadWrite([...print.readWrite.filter((k) => !isNonce(k)), nonceKey(Address.fromScAddress(address).toString(), nonce)]);
  const send = (await chain.builder(payer.publicKey(), String(BigInt(data.resourceFee) + 10_000n)))
    .addOperation(Operation.invokeHostFunction({ func, auth: [entry] }))
    .setSorobanData(keys.build()).build();
  send.sign(payer);
  const r = await chain.submit(send, { mayFail: true });
  return judged(r, club);
}

/**
 * Send a plain contract call the club must refuse, using the resources of the
 * same call made by someone allowed to make it.
 */
export async function sendRefusedCall(club, makeOp, bad, allowed) {
  const { chain } = club;
  const honest = await chain.rpc.simulateTransaction((await chain.builder(allowed.address)).addOperation(makeOp(allowed.address)).build());
  if (!rpc.Api.isSimulationSuccess(honest)) throw refusal(honest);
  const op = makeOp(bad.address);
  const sim = await chain.rpc.simulateTransaction((await chain.builder(bad.address)).addOperation(op).build());
  if (rpc.Api.isSimulationSuccess(sim)) throw new Error("This call was not refused");
  // The same entries, with one person's address in place of the other's.
  const raw = (a) => Address.fromString(a).toScAddress().toXDR("hex");
  const from = xdr.SorobanTransactionData.fromXDR(
    honest.transactionData.build().toXDR("hex").replaceAll(raw(allowed.address), raw(bad.address)), "hex");
  const tx = (await chain.builder(bad.address, String(BigInt(honest.minResourceFee) + 10_000n)))
    .addOperation(op).setSorobanData(from).build();
  tx.sign(bad.keypair);
  const r = await chain.submit(tx, { mayFail: true });
  return judged(r, club);
}
