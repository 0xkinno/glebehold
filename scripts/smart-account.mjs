#!/usr/bin/env node
// Can an office be a signer of somebody else's smart account? OpenZeppelin's own multisig example, v0.8.0,
// built from their tag and not changed, gets the treasurer's office as its one `Signer::Delegated`.
//   node scripts/smart-account.mjs path/to/multisig_account_example.wasm     writes data/smart-account.json
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { Chain, Handover, UNIT } from "../packages/client/src/index.mjs";
import { Address, Operation, nativeToScVal, refusal, unhex, xdr } from "../packages/client/src/chain.mjs";
import { contractAddress, makeOfficeAddress, officeReason, random } from "../packages/client/src/office-address.mjs";
import { signEntryAsOfficers } from "../packages/client/src/officers.mjs";
import { entryFor } from "../packages/client/src/refuse.mjs";
import { buildAuthorizationEntryPreimage, hash, rpc } from "../packages/client/src/sdk.mjs";

const deployed = JSON.parse(readFileSync(new URL("../deployments/testnet.json", import.meta.url)));
const chain = new Chain();
const { passphrase } = chain.net;
const log = [];
const note = (label, r, why) => {
  log.push({ label, hash: r.hash, ok: r.ok, ...(why && { why }) });
  console.log(r.ok ? "done   " : "refused", label, r.hash);
  return r;
};
const wasm = readFileSync(process.argv[2]);
const code = createHash("sha256").update(wasm).digest("hex");
const h = new Handover(chain, deployed, { notice: 30, fund: 100n * UNIT });
await h.setup();
const { fee, club } = h;

// The office may do one thing: approve what this one smart account asks it to approve.
const salt = random();
const account = contractAddress(passphrase, fee.publicKey(), salt);
const { seat, ...made } = await makeOfficeAddress(chain, fee, {
  body: club.address,
  office: "treasurer",
  locks: [{ contract: account, call: "__check_auth" }],
});
note("The treasurer's office gets an address that may approve for one smart account", made);

const sym = (s) => nativeToScVal(s, { type: "symbol" });
const vec = (...v) => xdr.ScVal.scvVec(v);
const at = (a) => Address.fromString(a).toScVal();
const field = (key, val) => new xdr.ScMapEntry({ key: sym(key), val });
const office = vec(sym("Delegated"), at(seat.address));
await chain.invoke(Operation.uploadContractWasm({ wasm }), fee);
note(
  "OpenZeppelin's smart account is made, with the office as its only signer",
  await chain.invoke(
    Operation.createCustomContract({
      address: Address.fromString(fee.publicKey()),
      wasmHash: unhex(code),
      salt,
      constructorArgs: [vec(office), xdr.ScVal.scvMap([])],
    }),
    fee,
  ),
);
note("The club gives it 5 USDC", await club.pay(account, 5n * UNIT, [h.officer("victor")], fee));

/** One payment from the smart account, approved by whoever signs for the office. */
async function pay(who) {
  const op = chain.transferOp(account, h.roofer.publicKey(), UNIT);
  const { sequence } = await chain.rpc.getLatestLedger();
  const until = sequence + 60;
  const outer = entryFor(account, op);
  outer.credentials.address.signatureExpirationLedger = until;
  const payload = hash(buildAuthorizationEntryPreimage(outer, until, passphrase).toXDR());
  const rules = field("context_rule_ids", vec(nativeToScVal(0, { type: "u32" })));
  outer.credentials.address.signature = xdr.ScVal.scvMap([
    rules,
    field(
      "signers",
      xdr.ScVal.scvMap([new xdr.ScMapEntry({ key: office, val: xdr.ScVal.scvBytes(new Uint8Array()) })]),
    ),
  ]);
  // What the smart account asks its signer to approve: this payload, under this rule.
  const asked = xdr.ScVal.scvMap([
    field("account", at(account)),
    rules,
    field("signature_payload", xdr.ScVal.scvBytes(payload)),
  ]);
  const inner = await signEntryAsOfficers(
    entryFor(
      seat.address,
      Operation.invokeContractFunction({ contract: account, function: "__check_auth", args: [asked] }),
    ),
    [h.officer(who)],
    until,
    passphrase,
  );
  const func = op.body.invokeHostFunctionOp.hostFunction;
  const tx = (await chain.builder(fee.publicKey(), "10000"))
    .addOperation(Operation.invokeHostFunction({ func, auth: [outer, inner] }))
    .build();
  const sim = await chain.rpc.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(sim)) throw refusal(sim);
  const ready = rpc.assembleTransaction(tx, sim).build();
  ready.sign(fee);
  return chain.submit(ready);
}
note("Víctor, as treasurer, pays 1 USDC from the smart account", await pay("victor"));
await h.vote();
const why = async (who) => {
  try {
    await pay(who);
  } catch (e) {
    return officeReason(e, seat.address)?.name ?? e.message.slice(0, 200);
  }
  throw new Error(`${who} was not refused`);
};
const stopped = await why("victor");
console.log("Víctor after the vote:", stopped);
await h.accept();
const after = await why("victor");
console.log("Víctor after the handover:", after);
note("Mateo, the new treasurer, pays 1 USDC from the same smart account", await pay("mateo"));
if (stopped !== "NotInOffice" || after !== "NotInOffice")
  throw new Error("the old treasurer was refused for another reason");
writeFileSync(
  new URL("../data/smart-account.json", import.meta.url),
  JSON.stringify(
    {
      ran: new Date().toISOString(),
      source: "OpenZeppelin/stellar-contracts v0.8.0, examples/multisig-smart-account/account",
      code,
      account,
      office: seat.address,
      club: club.address,
      former: after,
      log,
    },
    null,
    1,
  ) + "\n",
);
