import test from "node:test";
import assert from "node:assert/strict";
import { Address, Keypair, Operation, StrKey, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { assertOnlyCall } from "../src/club.mjs";

const contract = (n) => StrKey.encodeContract(Buffer.alloc(32, n));
const me = Keypair.random().publicKey();
const args = [Address.fromString(me).toScVal(), nativeToScVal(1, { type: "u32" })];
const op = Operation.invokeContractFunction({ contract: contract(1), function: "vote", args });
const call = (to, functionName, args) =>
  xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
    new xdr.InvokeContractArgs({ contractAddress: Address.fromString(to).toScAddress(), functionName, args }),
  );
const entry = (fn, subInvocations = [], credentials = xdr.SorobanCredentials.sorobanCredentialsSourceAccount()) =>
  new xdr.SorobanAuthorizationEntry({
    credentials,
    rootInvocation: new xdr.SorobanAuthorizedInvocation({ function: fn, subInvocations }),
  });
const asked = /something other than what is on the screen/;

test("the call on the screen may be signed", () => {
  assertOnlyCall(op, [entry(call(contract(1), "vote", args))], me);
  assertOnlyCall(op, [], me);
});

test("a look-alike club cannot hide a payment inside a vote", () => {
  const payment = new xdr.SorobanAuthorizedInvocation({
    function: call(contract(2), "transfer", [
      Address.fromString(me).toScVal(),
      Address.fromString(contract(3)).toScVal(),
      nativeToScVal(500n, { type: "i128" }),
    ]),
    subInvocations: [],
  });
  assert.throws(() => assertOnlyCall(op, [entry(call(contract(1), "vote", args), [payment])], me), asked);
});

test("nor ask for another call, or for someone else's name", () => {
  assert.throws(() => assertOnlyCall(op, [entry(call(contract(1), "resign", args))], me), asked);
  assert.throws(() => assertOnlyCall(op, [entry(call(contract(2), "vote", args))], me), asked);
  const other = xdr.SorobanCredentials.sorobanCredentialsAddress(
    new xdr.SorobanAddressCredentials({
      address: Address.fromString(contract(9)).toScAddress(),
      nonce: 1n,
      signatureExpirationLedger: 0,
      signature: xdr.ScVal.scvVoid(),
    }),
  );
  assert.throws(() => assertOnlyCall(op, [entry(call(contract(1), "vote", args), [], other)], me), asked);
});
