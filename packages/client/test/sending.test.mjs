import test from "node:test";
import assert from "node:assert/strict";
import { Account, Keypair, Networks, TransactionBuilder } from "@stellar/stellar-sdk";
import { Chain, UNIT, hex, within } from "../src/chain.mjs";
import { mergeMoves, signedBy, trimMove } from "../src/move.mjs";

const build = ({ limit = 100 } = {}) => {
  const chain = new Chain();
  const [a, b, c, stranger] = Array.from({ length: 4 }, () => Keypair.random());
  const tx = new TransactionBuilder(new Account(a.publicKey(), "1"), {
    fee: "100",
    networkPassphrase: Networks.TESTNET,
  })
    .setTimeout(limit)
    .addOperation(chain.transferOp(a.publicKey(), b.publicKey(), UNIT))
    .build();
  return { chain, tx, a, b, c, stranger };
};
const lost = async () => {
  throw new TypeError("Failed to fetch");
};
const arrived = { status: "SUCCESS", ledger: 9, createdAt: 1 };

test("a lost answer to a payment that arrived is not reported as a failure", async () => {
  const { chain, tx } = build();
  chain.rpc.sendTransaction = lost;
  let asked = 0;
  chain.rpc.getTransaction = async () => (asked++ ? arrived : lost());
  const r = await chain.submit(tx);
  assert.deepEqual([r.ok, r.hash], [true, hex(tx.hash())]);
});

test("a second copy of a payment that arrived finds the first", async () => {
  const { chain, tx } = build();
  chain.rpc.sendTransaction = async () => ({ status: "ERROR" });
  chain.rpc.getTransaction = async () => arrived;
  assert.equal((await chain.submit(tx)).ok, true);
});

test("a payment the network refuses is reported at once", async () => {
  const { chain, tx } = build();
  chain.rpc.sendTransaction = async () => ({ status: "ERROR" });
  chain.rpc.getTransaction = async () => ({ status: "NOT_FOUND" });
  await assert.rejects(chain.submit(tx), /did not take/);
});

test("when nobody can say whether it arrived, that is what is reported", async () => {
  const { chain, tx } = build();
  chain.rpc.sendTransaction = async () => ({ status: "ERROR" });
  chain.rpc.getTransaction = lost;
  await assert.rejects(chain.submit(tx), (e) => e.unknown === hex(tx.hash()));
});

test("a transaction with no time limit is never called dropped", async () => {
  const { chain, tx } = build({ limit: 0 });
  let asked = 0;
  chain.rpc.sendTransaction = async () => ({ status: "PENDING" });
  chain.rpc.getTransaction = async () =>
    asked++ ? arrived : { status: "NOT_FOUND", latestLedgerCloseTime: Date.now() / 1000 + 999 };
  assert.equal((await chain.submit(tx)).ok, true);
});

test("an answer that never comes does not hang", async () => {
  await assert.rejects(within(20, new Promise(() => {})), /did not answer/);
});

test("a move carries only the signatures it takes", () => {
  const { chain, tx, a, b, c, stranger } = build();
  const copy = TransactionBuilder.fromXDR(tx.toXDR(), Networks.TESTNET);
  tx.sign(a, stranger);
  copy.sign(b, c);
  const all = TransactionBuilder.fromXDR(mergeMoves(chain, tx.toXDR(), copy.toXDR()), Networks.TESTNET);
  assert.equal(all.signatures.length, 4);
  const signers = [a, b, c].map((k) => ({ key: k.publicKey(), weight: 1 }));
  assert.equal(signedBy(all, signers).weight, 3);
  trimMove(all, signers, 2);
  assert.deepEqual([all.signatures.length, signedBy(all, signers).weight], [2, 2]);
  // The heaviest first, so nobody's signature is there for nothing.
  const heavy = [
    { key: a.publicKey(), weight: 1 },
    { key: b.publicKey(), weight: 5 },
  ];
  tx.sign(b);
  trimMove(tx, heavy, 5);
  assert.deepEqual(signedBy(tx, heavy).keys, [b.publicKey()]);
});
