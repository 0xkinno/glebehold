#!/usr/bin/env node
// Upload the office address and the unchanged OpenZeppelin contract we show it with. Adds both to
// deployments/testnet.json and touches nothing that is already there.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { officeHash } from "../packages/client/src/spec.mjs";
import { renewCode, upload } from "./deployer.mjs";

const FILE = "deployments/testnet.json";
const OFFICE = "target/wasm32v1-none/release/office_address.wasm";
const OWNABLE = "outside/ownable/target/wasm32v1-none/release/ownable_example.wasm";
const sum = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
if (sum(OFFICE) !== officeHash) throw new Error("the built office address is not the one in spec.mjs");

const out = JSON.parse(readFileSync(FILE, "utf8"));
out.wasm.office_address = officeHash;
out.office_bytes = readFileSync(OFFICE).length;
out.outside = { ownable: sum(OWNABLE) };
for (const [name, file, hash] of [
  ["office_address", OFFICE, officeHash],
  ["OpenZeppelin ownable", OWNABLE, out.outside.ownable],
]) {
  out.transactions[`upload ${name}`] = (await upload(file)).hash;
  out.transactions[`renew ${name}`] = (await renewCode(hash)).hash;
}
writeFileSync(FILE, JSON.stringify(out, null, 2) + "\n");
console.log(out);
