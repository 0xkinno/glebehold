import test from "node:test";
import assert from "node:assert/strict";
import { Address, Keypair, Networks, Operation, StrKey, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { Club, assertOnlyCall, motionStatus } from "../src/club.mjs";
import { units } from "../src/chain.mjs";
import { signEntryAsOfficers } from "../src/officers.mjs";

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

/** A club that answers from a list instead of the network. */
function quiet(motions, rules) {
  const club = new Club({ balance: async () => 0n, coin: contract(7) }, contract(1));
  const answers = {
    name: "Club",
    rules,
    offices: [],
    roll: 5,
    motions: motions.length,
    members: [],
    spent: { start: 0n, total: 0n },
  };
  club.read = async (fn, a) => (fn === "minutes" ? motions.slice(a.start - 1, a.start - 1 + a.limit) : answers[fn]);
  return club;
}

test("an open vote cannot be buried under later ones", async () => {
  const now = BigInt(Math.floor(Date.now() / 1000));
  const rules = { notice: 100n, adjourned_notice: 200n, window: 100n };
  const at = (opened) => ({ opened, yes: 0, no: 0, roll: 5, done: false, business: { tag: "Admit" } });
  const list = [];
  for (let id = 1; id <= 90; id++) list.push([id, at(id < 20 ? now - 5_000n : now - 50n)]);
  const { minutes } = await quiet(list, rules).state();
  const ids = minutes.map((m) => m.id);
  assert.ok(ids.includes(20), "the oldest open vote is shown");
  assert.deepEqual(
    ids,
    [...ids].sort((a, b) => b - a),
  );
  assert.equal(new Set(ids).size, ids.length);
});

test("each kind of vote carries by its own rule", () => {
  const rules = { notice: 10n, adjourned_notice: 50n, window: 100n, quorum_bps: 5_000 };
  const at = (tag, yes, no, now = 60) =>
    motionStatus({ opened: 0n, yes, no, roll: 5, done: false, business: { tag } }, rules, now);
  assert.equal(at("Elect", 1, 0), "short", "one yes never carries");
  assert.equal(at("Elect", 2, 0), "short", "too few voted");
  assert.equal(at("Elect", 2, 1), "carried");
  assert.equal(at("Spend", 2, 1), "short", "money needs more than half of everyone");
  assert.equal(at("Spend", 3, 0), "carried");
  assert.equal(at("ElectAdjourned", 2, 0), "carried", "an empty seat needs no quorum");
  assert.equal(at("ElectAdjourned", 2, 0, 20), "notice", "but waits longer");
});

test("a club in the tree is signed for by its own officers", async () => {
  const [a, b] = [Keypair.random(), Keypair.random()];
  const club = new Club({ coin: contract(7) }, contract(1));
  const pay = call(contract(7), "transfer", [
    Address.fromString(contract(1)).toScVal(),
    Address.fromString(contract(3)).toScVal(),
    nativeToScVal(100n, { type: "i128" }),
  ]);
  const bare = entry(
    pay,
    [],
    xdr.SorobanCredentials.sorobanCredentialsAddress(
      new xdr.SorobanAddressCredentials({
        address: Address.fromString(contract(1)).toScAddress(),
        nonce: 1n,
        signatureExpirationLedger: 0,
        signature: xdr.ScVal.scvVoid(),
      }),
    ),
  );
  const sign = (kp) => ({ address: kp.publicKey(), keypair: kp });
  const half = await signEntryAsOfficers(
    bare,
    [{ address: contract(2), officers: [sign(a), { address: b.publicKey() }] }],
    500,
    Networks.TESTNET,
  );
  const { signers } = club.readPayment(half.toXDR("base64"));
  assert.deepEqual(new Map(signers.map((s) => [s.address, s.signed])).get(a.publicKey()), true);
  assert.deepEqual(new Map(signers.map((s) => [s.address, s.signed])).get(b.publicKey()), false);
  assert.equal(signers.length, 2);
});

test("an amount too large for the coin is refused in plain words", () => {
  assert.throws(() => units("9".repeat(45)), /too large/);
  assert.equal(units("99999999999"), 99_999_999_999n * 10_000_000n);
});
