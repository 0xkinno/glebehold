import type { Keypair } from "@stellar/stellar-sdk";
import type { Chain, ContractPerson } from "./index.d.ts";
export function newPasskey(
  chain: Chain,
  payer: Keypair,
  name: string,
): Promise<ContractPerson & { credential: string; hash: string }>;
export function passkey(address: string, credential: string): ContractPerson & { credential: string };
export function compact(der: Uint8Array): Uint8Array;
