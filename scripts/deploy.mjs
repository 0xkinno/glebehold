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
} from "../packages/client/src/chain.mjs";
import { glebeholdHash, registryHash, passkeyHash } from "../packages/client/src/spec.mjs";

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
const out = { network: "testnet", deployer: me.publicKey(), coin: chain.coin, wasm: {}, transactions: {} };
for (const [name, want] of Object.entries({ glebehold: glebeholdHash, registry: registryHash, passkey: passkeyHash })) {
  const r = await chain.invoke(
    Operation.uploadContractWasm({ wasm: readFileSync(`target/wasm32v1-none/release/${name}.wasm`) }),
    me,
  );
  out.wasm[name] = want;
  out.transactions[`upload ${name}`] = r.hash;
}
const r = await chain.invoke(
  Operation.createCustomContract({
    address: Address.fromString(me.publicKey()),
    wasmHash: unhex(registryHash),
    constructorArgs: [nativeToScVal(unhex(glebeholdHash))],
  }),
  me,
);
out.registry = scValToNative(r.value);
out.transactions["deploy registry"] = r.hash;
out.deployedAt = new Date(r.at * 1000).toISOString();
writeFileSync("deployments/testnet.json", JSON.stringify(out, null, 2) + "\n");
console.log(out);
