import test from "node:test";
import assert from "node:assert/strict";
import { Address, Asset, Keypair, Networks, StrKey, hash, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { signEntryAsOfficers, payloadFor, delegateTree, assertOnlyTransfer } from "../src/officers.mjs";

const NET = Networks.TESTNET;
const c = (n) => StrKey.encodeContract(Buffer.alloc(32, n));
const body = c(1),
  branch = c(2);
const coin = Asset.native().contractId(NET);

function entry() {
  const args = [
    Address.fromString(body).toScVal(),
    Address.fromString(c(3)).toScVal(),
    nativeToScVal(100n, { type: "i128" }),
  ];
  return new xdr.SorobanAuthorizationEntry({
    credentials: xdr.SorobanCredentials.sorobanCredentialsAddress(
      new xdr.SorobanAddressCredentials({
        address: Address.fromString(body).toScAddress(),
        nonce: 7n,
        signatureExpirationLedger: 0,
        signature: xdr.ScVal.scvVoid(),
      }),
    ),
    rootInvocation: new xdr.SorobanAuthorizedInvocation({
      function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
        new xdr.InvokeContractArgs({
          contractAddress: Address.fromString(coin).toScAddress(),
          functionName: "transfer",
          args,
        }),
      ),
      subInvocations: [],
    }),
  });
}
const names = (list) => list.map((d) => Address.fromScAddress(d.address).toString());

test("two officers sign one entry and share one payload", async () => {
  const [a, b] = [Keypair.random(), Keypair.random()];
  const seen = [];
  const wallet = (kp) => async (_pre, payload) => {
    seen.push(Buffer.from(payload).toString("hex"));
    return kp.sign(payload);
  };
  const signed = await signEntryAsOfficers(
    entry(),
    [
      { address: a.publicKey(), sign: wallet(a) },
      { address: b.publicKey(), sign: wallet(b) },
    ],
    500,
    NET,
  );
  const d = signed.credentials.addressWithDelegates.delegates;
  assert.equal(d.length, 2);
  assert.equal(new Set(seen).size, 1);
  assert.equal(seen[0], Buffer.from(payloadFor(signed, 500, NET)).toString("hex"));
  for (const x of d) assert.notEqual(x.signature.type, "scvVoid");
});

test("a body in office carries its own officer one level down", async () => {
  const kp = Keypair.random();
  const signed = await signEntryAsOfficers(
    entry(),
    [{ address: branch, officers: [{ address: kp.publicKey(), keypair: kp }] }],
    500,
    NET,
  );
  const top = signed.credentials.addressWithDelegates.delegates;
  assert.deepEqual(names(top), [branch]);
  assert.equal(top[0].signature.type, "scvVoid");
  assert.deepEqual(names(top[0].nestedDelegates), [kp.publicKey()]);
  assert.notEqual(top[0].nestedDelegates[0].signature.type, "scvVoid");
});

test("the tree keeps its shape", () => {
  assert.deepEqual(delegateTree([{ address: "x", officers: [{ address: "y" }] }]), [
    { address: "x", nestedDelegates: [{ address: "y", nestedDelegates: [] }] },
  ]);
});

test("only the payment on screen can be signed", () => {
  const want = { coin, from: body, to: c(3), amount: 100n };
  assert.doesNotThrow(() => assertOnlyTransfer(entry(), want));
  assert.throws(() => assertOnlyTransfer(entry(), { ...want, amount: 99n }));
  assert.throws(() => assertOnlyTransfer(entry(), { ...want, to: c(4) }));
});
