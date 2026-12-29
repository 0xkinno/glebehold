#!/usr/bin/env node
// Upload the built wasm and deploy a registry on testnet. Writes deployments/testnet.json.
// The deployer key lives in .env.local. It has no power over anything after this runs.
import { readFileSync, writeFileSync, appendFileSync, existsSync } from "node:fs";
import {
  Chain,
  Keypair,
  Operation,
  Address,
  nativeToScVal,
  scValToNative,
  unhex,
  xdr,
} from "../packages/client/src/chain.mjs";
import { SorobanDataBuilder } from "../packages/client/src/sdk.mjs";
import { deskHash, glebeholdHash, registryHash, passkeyHash, seatHash } from "../packages/client/src/spec.mjs";

const env = existsSync(".env.local") ? readFileSync(".env.local", "utf8") : "";
let secret = /^GLEBEHOLD_DEPLOYER_SECRET=(.+)$/m.exec(env)?.[1];
const chain = new Chain();
if (!secret) {
  const k = Keypair.random();
  secret = k.secret();
  appendFileSync(".env.local", `GLEBEHOLD_DEPLOYER_SECRET=${secret}\n`, { mode: 0o600 });
  await chain.friendbot(k.publicKey());
}
const me = Keypair.fromSecret(secret);
async function renewCode(hash) {
  const key = xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: unhex(hash) }));
  const tx = (await chain.builder(me.publicKey(), "1000000"))
    .addOperation(Operation.extendFootprintTtl({ extendTo: 120 * 17_280 }))
    .setSorobanData(new SorobanDataBuilder().setReadOnly([key]).build())
    .build();
  const ready = await chain.prepare(tx);
  ready.sign(me);
  return chain.submit(ready);
}
const out = { network: "testnet", deployer: me.publicKey(), coin: chain.coin, wasm: {}, transactions: {} };
for (const [name, want] of Object.entries({
  glebehold: glebeholdHash,
  registry: registryHash,
  passkey: passkeyHash,
  wallet_seat: seatHash,
  grant_desk: deskHash,
})) {
  const r = await chain.invoke(
    Operation.uploadContractWasm({ wasm: readFileSync(`target/wasm32v1-none/release/${name}.wasm`) }),
    me,
  );
  out.wasm[name] = want;
  out.transactions[`upload ${name}`] = r.hash;
}
out.bytes = readFileSync("target/wasm32v1-none/release/glebehold.wasm").length;
const r = await chain.invoke(
  Operation.createCustomContract({
    address: Address.fromString(me.publicKey()),
    wasmHash: unhex(registryHash),
    constructorArgs: [nativeToScVal(unhex(glebeholdHash))],
  }),
  me,
);
out.registry = scValToNative(r.value);
const d = await chain.invoke(
  Operation.createCustomContract({ address: Address.fromString(me.publicKey()), wasmHash: unhex(deskHash) }),
  me,
);
out.desk = scValToNative(d.value);
// The code's rent, paid here so that no club or officer is billed for it.
for (const name of Object.keys(out.wasm)) out.transactions[`renew ${name}`] = (await renewCode(out.wasm[name])).hash;
out.transactions["deploy registry"] = r.hash;
out.transactions["deploy grant desk"] = d.hash;
out.deployedAt = new Date(r.at * 1000).toISOString();
writeFileSync("deployments/testnet.json", JSON.stringify(out, null, 2) + "\n");
console.log(out);
