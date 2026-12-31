// The key that uploads code on testnet. It lives in .env.local and has no power over anything afterwards.
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { Chain, Keypair, Operation, unhex, xdr } from "../packages/client/src/chain.mjs";
import { SorobanDataBuilder } from "../packages/client/src/sdk.mjs";

export const chain = new Chain();
const env = existsSync(".env.local") ? readFileSync(".env.local", "utf8") : "";
let secret = /^GLEBEHOLD_DEPLOYER_SECRET=(.+)$/m.exec(env)?.[1];
if (!secret) {
  const k = Keypair.random();
  secret = k.secret();
  appendFileSync(".env.local", `GLEBEHOLD_DEPLOYER_SECRET=${secret}\n`, { mode: 0o600 });
  await chain.friendbot(k.publicKey());
}
export const me = Keypair.fromSecret(secret);
export const upload = (file) => chain.invoke(Operation.uploadContractWasm({ wasm: readFileSync(file) }), me);
/** The code's rent, paid here so that no club or officer is billed for it. */
export async function renewCode(hash) {
  const key = xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: unhex(hash) }));
  const tx = (await chain.builder(me.publicKey(), "1000000"))
    .addOperation(Operation.extendFootprintTtl({ extendTo: 120 * 17_280 }))
    .setSorobanData(new SorobanDataBuilder().setReadOnly([key]).build())
    .build();
  const ready = await chain.prepare(tx);
  ready.sign(me);
  return chain.submit(ready);
}
