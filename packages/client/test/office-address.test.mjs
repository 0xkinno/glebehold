import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { givesAway, handoverCall } from "../src/index.mjs";
import { TESTNET, Address } from "../src/chain.mjs";
import { ballotFor } from "../src/office-address.mjs";

const json = (p) => JSON.parse(readFileSync(new URL(`../../../${p}`, import.meta.url), "utf8"));

test("calls that give a contract's power away are recognised, and ordinary ones are not", () => {
  for (const call of [
    "set_admin",
    "set_owner",
    "transfer_ownership",
    "renounce_ownership",
    "upgrade",
    "upgrade_to",
    "approve",
    "grant_role",
    "revoke_role",
    "transfer_admin_role",
    "set_role_admin",
    "renounce_admin",
    "propose_admin",
    "add_signer",
    "set_minter",
  ])
    assert.equal(givesAway(call), true, call);
  for (const call of [
    "mint",
    "burn",
    "clawback",
    "set_authorized",
    "transfer",
    "increment",
    "accept_ownership",
    "pause",
  ])
    assert.equal(givesAway(call), false, call);
});

test("the ballot worked out here is the one the contract gave on testnet", () => {
  // Read from the office address of the saved run on 31 December 2026, for the call its members voted on.
  const { office, token, vote } = json("data/office.json");
  const exact = { contract: token, call: "set_admin", args: [Address.fromString(vote.to).toScVal()] };
  assert.equal(ballotFor(TESTNET.passphrase, office, exact, 0), vote.ballot);
  // Another value, another contract, another function or a second use is another ballot.
  const others = [
    [{ ...exact, args: [Address.fromString(office).toScVal()] }, 0],
    [{ ...exact, contract: office }, 0],
    [{ ...exact, call: "set_owner" }, 0],
    [exact, 1],
  ].map(([e, used]) => ballotFor(TESTNET.passphrase, office, e, used));
  assert.equal(new Set([vote.ballot, ...others]).size, 5);
});

test("the call that hands a contract over is found by name and shape", () => {
  const address = { name: "new", type: "address" };
  assert.equal(handoverCall([{ name: "set_admin", inputs: [address] }]).accept, null);
  const two = [{ name: "transfer_ownership", inputs: [address, { name: "live_until_ledger", type: "u32" }] }];
  assert.equal(handoverCall(two).accept, "accept_ownership");
  assert.equal(handoverCall([{ name: "set_admin", inputs: [] }]), null);
  assert.equal(handoverCall([{ name: "mint", inputs: [address] }]), null);
});
