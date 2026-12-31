#!/usr/bin/env node
// What each call really used on testnet, next to what one transaction may use.
//   node scripts/costs.mjs     writes data/costs.json from the transactions in data/recorded.json, data/branch.json and data/office.json
import { readFileSync, writeFileSync } from "node:fs";
const at = (p) => new URL(`../${p}`, import.meta.url);
const json = (p) => JSON.parse(readFileSync(at(p), "utf8"));
const RPC = "https://soroban-testnet.stellar.org";
const ask = async (method, params) => {
  const r = await (
    await fetch(RPC, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    })
  ).json();
  if (r.error) throw new Error(`${method}: ${r.error.message}`);
  return r.result;
};
const find = (o, key) => {
  if (!o || typeof o !== "object") return undefined;
  if (key in o) return o[key];
  for (const v of Object.values(o)) {
    const x = find(v, key);
    if (x !== undefined) return x;
  }
};
const calls = [
  ...json("data/recorded.json").log,
  ...json("data/branch.json").log,
  ...json("data/office.json").log.filter((l) => l.step > 10),
];
const out = [];
for (const c of calls) {
  const t = await ask("getTransaction", { hash: c.hash, xdrFormat: "json" });
  const r = find(t.envelopeJson, "resources");
  if (!r) continue; // a classic transaction, such as making accounts
  out.push({
    call: c.label,
    ok: c.ok,
    hash: c.hash,
    instructions: Number(r.instructions),
    entries: r.footprint.read_only.length + r.footprint.read_write.length,
    written: r.footprint.read_write.length,
    writeBytes: Number(r.write_bytes),
    fee: Number(t.resultJson.fee_charged),
  });
}
writeFileSync(
  at("data/costs.json"),
  JSON.stringify({ network: "testnet", read: new Date().toISOString().slice(0, 10), calls: out }, null, 1) + "\n",
);
for (const c of out)
  console.log(
    `${(c.instructions / 1e6).toFixed(1).padStart(6)} M instr  ${String(c.entries).padStart(3)} entries ${String(c.written).padStart(3)} written ${String(c.writeBytes).padStart(6)} B  ${(c.fee / 1e7).toFixed(4)} XLM  ${c.call}`,
  );
