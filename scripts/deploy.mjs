#!/usr/bin/env node
// Upload the built wasm and deploy a registry on testnet. Writes deployments/testnet.json.
import { readFileSync, writeFileSync } from "node:fs";
import { Operation, Address, nativeToScVal, scValToNative, unhex } from "../packages/client/src/chain.mjs";
import { deskHash, glebeholdHash, registryHash, passkeyHash, seatHash } from "../packages/client/src/spec.mjs";
import { chain, me, renewCode, upload } from "./deployer.mjs";

const out = { network: "testnet", deployer: me.publicKey(), coin: chain.coin, wasm: {}, transactions: {} };
for (const [name, want] of Object.entries({
  glebehold: glebeholdHash,
  registry: registryHash,
  passkey: passkeyHash,
  wallet_seat: seatHash,
  grant_desk: deskHash,
})) {
  const r = await upload(`target/wasm32v1-none/release/${name}.wasm`);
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
for (const name of Object.keys(out.wasm)) out.transactions[`renew ${name}`] = (await renewCode(out.wasm[name])).hash;
out.transactions["deploy registry"] = r.hash;
out.transactions["deploy grant desk"] = d.hash;
out.deployedAt = new Date(r.at * 1000).toISOString();
writeFileSync("deployments/testnet.json", JSON.stringify(out, null, 2) + "\n");
console.log(out);
