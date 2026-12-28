import test from "node:test";
import assert from "node:assert/strict";
import { fragility, verdict } from "../src/fragility.mjs";
const acc = (weights, high, med = high) => ({
  signers: weights.map((weight) => ({ weight })),
  thresholds: { high_threshold: high, med_threshold: med },
});

test("two of three survives one loss and not two", () => {
  const f = fragility(acc([1, 1, 1], 2));
  assert.equal(f.toLoseControl, 2);
  assert.match(verdict(f), /can lose 1 person\. After 2/);
});
test("two of two breaks at the first loss", () => assert.equal(fragility(acc([1, 1], 2)).toLoseControl, 1));
test("the heaviest signer goes first", () => assert.equal(fragility(acc([10, 1, 1], 10)).toLoseControl, 1));
test("a zero threshold still needs somebody", () => {
  assert.equal(fragility(acc([1], 0)).toLoseControl, 1);
  assert.equal(fragility(acc([1, 1], 0)).toLoseControl, 2);
});
test("signers with no weight are nobody", () => assert.equal(fragility(acc([1, 0], 1)).signers, 1));
test("an account that is already stuck says so", () => {
  assert.equal(fragility(acc([1, 1], 5)).toLoseControl, 0);
  assert.match(verdict(fragility(acc([], 0))), /locked for good/);
});
test("paying and changing signers are counted apart", () => {
  const f = fragility(acc([1, 1, 1], 3, 1));
  assert.deepEqual([f.toLoseControl, f.toStopPaying], [1, 3]);
});
