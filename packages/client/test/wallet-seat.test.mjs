import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { Address, Keypair, Networks, StrKey, nativeToScVal, scValToNative, xdr } from "@stellar/stellar-sdk";
import { messageHash, seatAddress, walletSeat } from "../src/wallet-seat.mjs";

const NET = Networks.TESTNET;
const c = (n) => StrKey.encodeContract(Buffer.alloc(32, n));
const key = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 7));
const payload = Uint8Array.from({ length: 32 }, (_, i) => i);
const code = Buffer.from(payload).toString("hex");
const good = `Glebehold\n\nPay 2 USDC\nto G\nfrom C\n\nSigned by seat\nC\nCode ${code}`;

const call = (n, subInvocations = []) =>
  new xdr.SorobanAuthorizedInvocation({
    function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
      new xdr.InvokeContractArgs({
        contractAddress: Address.fromString(c(n)).toScAddress(),
        functionName: `call_${n}`,
        args: [nativeToScVal(n, { type: "u32" })],
      }),
    ),
    subInvocations,
  });
const ask = (invocation) => ({ sorobanAuthorizationWithAddress: { invocation } });

/** A network that already has the seat and answers `words`; a wallet that signs like SEP-53 says. */
function setup({ words = good, signMessage } = {}) {
  const asked = [];
  const chain = {
    net: { passphrase: NET },
    coin: c(9),
    async read(contract, fn, args) {
      asked.push({ contract, fn, args });
      return fn === "key" ? xdr.ScVal.scvVoid() : nativeToScVal(words, { type: "string" });
    },
  };
  const shown = [];
  const wallet = {
    address: key.publicKey(),
    signTransaction: () => assert.fail("the seat is already open"),
    async signMessage(text) {
      shown.push(text);
      const digest = createHash("sha256").update("Stellar Signed Message:\n").update(text, "utf8").digest();
      return signMessage ? signMessage(digest) : Buffer.from(key.sign(digest)).toString("base64");
    },
  };
  return { seat: walletSeat(chain, wallet), asked, shown };
}

test("the message rule matches the example published with SEP-53", () => {
  // https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0053.md
  const k = Keypair.fromSecret("SAKICEVQLYWGSOJS4WW7HZJWAHZVEEBS527LHK5V4MLJALYKICQCJXMW");
  const known =
    "7cee5d6d885752104c85eea421dfdcb95abf01f1271d11c4bec3fcbd7874dccd6e2e98b97b8eb23b643cac4073bb77de5d07b0710139180ae9f3cbba78f2ba04";
  assert.equal(Buffer.from(k.sign(messageHash("Hello, World!"))).toString("hex"), known);
});

test("a wallet's seat has one address, and it is the wallet's own", () => {
  const at = seatAddress(key.publicKey(), NET);
  assert.match(at, /^C[A-Z2-7]{55}$/);
  assert.equal(at, seatAddress(key.publicKey(), NET));
  assert.notEqual(at, seatAddress(Keypair.random().publicKey(), NET));
  assert.notEqual(at, seatAddress(key.publicKey(), Networks.PUBLIC));
});

test("the wallet signs the network's words, however it hands the signature back", async () => {
  for (const as of [(s) => s, (s) => Buffer.from(s).toString("base64"), (s) => Buffer.from(s).toString("hex")]) {
    const { seat, shown } = setup({ signMessage: (d) => as(key.sign(d)) });
    const { signatureScVal } = await seat.sign(ask(call(1)), payload);
    assert.deepEqual(shown, [good]);
    assert.ok(key.verify(messageHash(good), scValToNative(signatureScVal)));
  }
});

test("every call in the request is put in words, in order", async () => {
  const { seat, asked } = setup();
  await seat.sign(ask(call(1, [call(2, [call(3)]), call(4)])), payload);
  const [bytes, list] = asked.at(-1).args;
  assert.equal(Buffer.from(scValToNative(bytes)).toString("hex"), code);
  const names = list.vec.map((x) => String(x.vec[1].map.find((e) => String(e.key.sym) === "fn_name").val.sym));
  assert.deepEqual(names, ["call_1", "call_2", "call_3", "call_4"]);
});

test("the wallet is never asked to sign words that are not this request", async () => {
  for (const words of ["Sign in to another site", `Pay 1 USDC\nCode ${code}`, good.replace(code, "00".repeat(32))]) {
    const { seat, shown } = setup({ words });
    await assert.rejects(seat.sign(ask(call(1)), payload), /Nothing was signed/);
    assert.deepEqual(shown, []);
  }
});

test("a signature from another account, or none, is not sent", async () => {
  const other = Keypair.random();
  for (const signMessage of [(d) => other.sign(d), () => null, () => key.sign(payload)]) {
    const { seat } = setup({ signMessage });
    await assert.rejects(seat.sign(ask(call(1)), payload), /Nothing was sent/);
  }
});
