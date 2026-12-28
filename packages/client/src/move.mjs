// Move the money of an ordinary shared account into a club. The people who share
// it approve one transaction, the way they always do. We never hold it.
import { TransactionBuilder } from "./sdk.mjs";
import { Asset, Keypair, Operation, UNIT, Address, hex, money, scValToNative } from "./chain.mjs";
import { fragility } from "./fragility.mjs";

const DAY = 86_400;

/** Who shares an account, what each signature weighs, and how much USDC it holds. */
export async function sharedAccount(address, { horizon, usdcIssuer }) {
  const res = await fetch(`${horizon}/accounts/${address}`);
  if (res.status === 404) throw new Error("There is no such account on this network.");
  if (!res.ok) throw new Error("The network did not answer. Try again in a moment.");
  const a = await res.json();
  const line = a.balances.find((b) => b.asset_code === "USDC" && b.asset_issuer === usdcIssuer);
  const [whole = "0", part = ""] = (line?.balance ?? "0").split(".");
  return {
    address,
    signers: a.signers
      .filter((s) => s.type === "ed25519_public_key" && s.weight > 0)
      .map(({ key, weight }) => ({ key, weight })),
    /** Weight it takes to pay. A threshold of zero still needs one signature. */
    needed: Math.max(1, a.thresholds.med_threshold),
    usdc: BigInt(whole) * UNIT + BigInt(part.padEnd(7, "0")),
    fragility: fragility(a),
  };
}

/** The transaction that moves `amount` from the shared account to the club. Unsigned, good for a day. */
export async function buildMove(chain, from, to, amount) {
  const b = await chain.builder(from, "10000", DAY);
  const tx = b.addOperation(chain.transferOp(from, to, amount)).build();
  return (await chain.prepare(tx)).toXDR();
}

/** Read a transaction someone passed on, and refuse it if it does anything but this one move. */
export function readMove(chain, text, from, to) {
  const no = (why) => {
    throw new Error(why);
  };
  let tx;
  try {
    tx = TransactionBuilder.fromXDR(text.trim(), chain.net.passphrase);
  } catch {
    no("This is not a Stellar transaction.");
  }
  if (tx.innerTransaction || tx.source !== from || tx.operations.length !== 1) no("This is not the move shown here.");
  const [op] = tx.operations;
  if (
    op.type !== "invokeHostFunction" ||
    (op.source && op.source !== from) ||
    op.func.type !== "hostFunctionTypeInvokeContract"
  )
    no("This is not the move shown here.");
  const amount = BigInt(scValToNative(op.func.invokeContract.args[2]));
  const same = (call) =>
    Address.fromScAddress(call.contractAddress).toString() === chain.coin &&
    call.functionName.toString() === "transfer" &&
    call.args.length === 3 &&
    scValToNative(call.args[0]) === from &&
    scValToNative(call.args[1]) === to &&
    BigInt(scValToNative(call.args[2])) === amount;
  // Nobody may be asked for more than the transfer itself.
  const only = (e) =>
    e.credentials.type === "sorobanCredentialsSourceAccount" &&
    e.rootInvocation.subInvocations.length === 0 &&
    e.rootInvocation.function.type === "sorobanAuthorizedFunctionTypeContractFn" &&
    same(e.rootInvocation.function.contractFn);
  if (!same(op.func.invokeContract) || !(op.auth ?? []).every(only)) no("This is not the move shown here.");
  return { tx, amount, id: hex(tx.hash()) };
}

/** Which of the signers have validly signed, and how much that weighs. */
export function signedBy(tx, signers) {
  const hash = tx.hash();
  const done = signers.filter(({ key }) => {
    const k = Keypair.fromPublicKey(key);
    return tx.signatures.some((s) => {
      try {
        return k.verify(hash, s.signature.value ?? s.signature);
      } catch {
        return false;
      }
    });
  });
  return { keys: done.map((s) => s.key), weight: done.reduce((t, s) => t + s.weight, 0) };
}

/** Put the signatures of two copies of the same transaction together. */
export function mergeMoves(chain, a, b) {
  const [x, y] = [a, b].map((t) => TransactionBuilder.fromXDR(t.trim(), chain.net.passphrase));
  if (hex(x.hash()) !== hex(y.hash())) throw new Error("This is a copy of a different transaction.");
  const seen = new Set(x.signatures.map((s) => s.toXDR("base64")));
  for (const s of y.signatures) if (!seen.has(s.toXDR("base64"))) x.signatures.push(s);
  return x.toXDR();
}

/** For trying it out: a real account on the test network that takes two of three people, with USDC in it. */
export async function makeShared(chain, amount = 50n * UNIT) {
  const [account, ...others] = Array.from({ length: 3 }, () => Keypair.random());
  await chain.friendbot(account.publicKey());
  await chain.classic(
    [
      Operation.changeTrust({ asset: chain.usdc }),
      Operation.pathPaymentStrictReceive({
        sendAsset: Asset.native(),
        sendMax: "1000",
        destination: account.publicKey(),
        destAsset: chain.usdc,
        destAmount: money(amount).replace(/,/g, ""),
        path: [],
      }),
      ...others.map((k) => Operation.setOptions({ signer: { ed25519PublicKey: k.publicKey(), weight: 1 } })),
      // Two more accounts, so these people can vote in the club too.
      ...others.map((k) => Operation.createAccount({ destination: k.publicKey(), startingBalance: "20" })),
      Operation.setOptions({ masterWeight: 1, lowThreshold: 1, medThreshold: 2, highThreshold: 2 }),
    ],
    [account],
  );
  return { address: account.publicKey(), people: [account, ...others] };
}
