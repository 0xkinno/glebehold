import type { Chain, ContractPerson } from "./index.d.ts";
export interface MessageWallet {
  address: string;
  signTransaction(xdr: string): Promise<string>;
  /** SEP-53. Raw bytes, base64 or hex. */
  signMessage(text: string): Promise<string | Uint8Array>;
}
export interface SeatPerson extends ContractPerson {
  /** Opens the account if it is not there yet. Asks the wallet for one transaction. */
  open(): Promise<void>;
}
export function seatAddress(wallet: string, passphrase: string): string;
export function messageHash(message: string): Uint8Array;
export function walletSeat(chain: Chain, wallet: MessageWallet): SeatPerson;
