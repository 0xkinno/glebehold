import type { Asset, Keypair, xdr } from "@stellar/stellar-sdk";
export { Address, Asset, Keypair, Operation, nativeToScVal, scValToNative, xdr } from "@stellar/stellar-sdk";

export interface Net {
  name: string;
  passphrase: string;
  rpc: string;
  horizon: string;
  friendbot: string;
  explorer: string;
  usdcIssuer: string;
}
export const TESTNET: Net;
export const UNIT: bigint;
export function units(text: string): bigint;
export function money(value: bigint): string;
export function hex(bytes: Uint8Array): string;

/** Signs a payload for one address: raw signature bytes, or a ready-made signature value. */
export type Sign = (
  preimage: xdr.HashIdPreimage,
  payload: Uint8Array,
) => Promise<Uint8Array | { signatureScVal: xdr.ScVal }>;
export interface KeyPerson {
  address: string;
  keypair: Keypair;
}
export interface WalletPerson {
  address: string;
  signTransaction(xdr: string): Promise<string>;
  sign?: Sign;
}
export interface ContractPerson {
  address: string;
  sign: Sign;
}
export type Person = KeyPerson | WalletPerson | ContractPerson;
export type Officer = { address: string; keypair?: Keypair; sign?: Sign; officers?: Officer[] };

export interface Reason {
  code?: number;
  name: string;
  text: string;
}
export interface Sent {
  hash: string;
  ok: boolean;
  ledger: number;
  at: number;
  /** What the contract returned. */
  value?: xdr.ScVal;
}
export interface Refused extends Sent {
  why: Reason | null;
}

export class Chain {
  constructor(net?: Net);
  net: Net;
  usdc: Asset;
  coin: string;
  rpc: import("@stellar/stellar-sdk").rpc.Server;
  link(hash: string): string;
  submit(tx: import("@stellar/stellar-sdk").Transaction, opts?: { mayFail?: boolean }): Promise<Sent>;
  friendbot(address: string): Promise<void>;
  classic(ops: xdr.Operation[], signers: Keypair[]): Promise<Sent>;
  invoke(op: xdr.Operation, keypair: Keypair): Promise<Sent>;
  read(contract: string, fn: string, args?: xdr.ScVal[]): Promise<xdr.ScVal>;
  balance(address: string): Promise<bigint>;
  transferOp(from: string, to: string, amount: bigint): xdr.Operation;
  buyUsdc(keypair: Keypair, amount: bigint, maxXlm?: string): Promise<Sent>;
}

export interface Rules {
  coin: string;
  notice: bigint;
  /** Longer notice for filling an empty seat when too few people answer. */
  adjourned_notice: bigint;
  window: bigint;
  quorum_bps: number;
  term: bigint;
  period: bigint;
  joint_limit: bigint;
}
export interface Office {
  name: string;
  per_payment: bigint;
  per_period: bigint;
}
export interface Seat {
  holder: string;
  since: bigint;
  until: bigint;
}
export interface Spent {
  start: bigint;
  total: bigint;
}
export interface Member {
  number: bigint;
  who: string;
  since: bigint;
}
export type Business =
  | { tag: "Elect" | "ElectAdjourned"; values: [string, string] }
  | { tag: "Vacate"; values: [string] }
  | { tag: "Admit" | "Expel" | "Permit" | "Forbid"; values: [string] }
  | { tag: "Spend"; values: [string, bigint] }
  | { tag: "Mandate"; values: [Office] };
export interface Minute {
  id: number;
  business: Business;
  opened: bigint;
  roll: number;
  yes: number;
  no: number;
  done: boolean;
}
export interface ClubState {
  address: string;
  name: string;
  rules: Rules;
  roll: number;
  motions: number;
  members: Member[];
  balance: bigint;
  /** `acting` is null while a seat is empty or its holder has lost the vote. */
  offices: (Office & { seat: Seat | null; acting: string | null; spent: Spent })[];
  joint: Spent;
  minutes: Minute[];
}
export const motion: {
  elect(office: string, who: string): Business;
  vacate(office: string): Business;
  admit(who: string): Business;
  expel(who: string): Business;
  spend(to: string, amount: bigint): Business;
  permit(address: string): Business;
  forbid(address: string): Business;
  mandate(office: Office): Business;
  electAdjourned(office: string, who: string): Business;
};
type Pays = { payer?: Keypair };
export class Club {
  constructor(chain: Chain, address: string);
  chain: Chain;
  address: string;
  state(): Promise<ClubState>;
  /** Read any view of the contract, for example `read("acting", { office: "treasurer" })`. */
  read(fn: string, args?: Record<string, unknown>): Promise<any>;
  op(fn: string, args: Record<string, unknown>): xdr.Operation;
  callMotion(person: Person, business: Business, opts?: Pays): Promise<Sent & { id: number }>;
  vote(person: Person, id: number, aye: boolean, opts?: Pays): Promise<Sent>;
  takeOffice(person: Person, id: number, opts?: Pays): Promise<Sent>;
  enact(person: Person, id: number, opts?: Pays): Promise<Sent>;
  resign(person: Person, office: string, opts?: Pays): Promise<Sent>;
  pay(to: string, amount: bigint, officers: Officer[], payer: Keypair | KeyPerson | WalletPerson): Promise<Sent>;
  signPayment(
    to: string,
    amount: bigint,
    officers: Officer[],
    payer: Keypair,
    ledgers?: number,
  ): Promise<{ entry: xdr.SorobanAuthorizationEntry }>;
  hoursLeft(untilLedger: number): Promise<number>;
  readPayment(text: string): {
    to: string;
    amount: bigint;
    signers: { address: string; signed: boolean }[];
    untilLedger: number;
  };
  finishPayment(
    text: string,
    officer: Officer,
    payer: Keypair | KeyPerson | WalletPerson,
  ): Promise<Sent | { code: string }>;
  act(op: xdr.Operation, person: Person, opts?: Pays): Promise<Sent>;
  dues(): Promise<{ number: number; amount: bigint; hash: string; at: number }[]>;
}
export function duesAddress(club: string, number: bigint | number): string;
export function noticeOf(m: Pick<Minute, "business">, rules: Rules): bigint;
export function decided(m: Pick<Minute, "yes" | "no" | "roll">, rules: Rules): boolean;
/** notice: still running. carried: ready to use. short: not enough votes yet. lapsed: too late. */
export function motionStatus(m: Minute, rules: Rules, now: number): "done" | "notice" | "carried" | "short" | "lapsed";
export class GrantDesk {
  constructor(chain: Chain, address: string);
  give(
    donor: Keypair,
    grant: { body: string; office: string; amount: bigint; until: bigint },
  ): Promise<Sent & { id: number }>;
  op(fn: string, args: Record<string, unknown>): xdr.Operation;
  draw(person: Person, id: number, amount: bigint, opts?: Pays): Promise<Sent>;
  grant(
    id: number,
  ): Promise<{ donor: string; coin: string; body: string; office: string; left: bigint; until: bigint }>;
}
export interface Shared {
  address: string;
  signers: { key: string; weight: number }[];
  needed: number;
  usdc: bigint;
  fragility: Fragility;
}
export function sharedAccount(address: string, net: { horizon: string; usdcIssuer: string }): Promise<Shared>;
export function buildMove(chain: Chain, from: string, to: string, amount: bigint): Promise<string>;
export function readMove(
  chain: Chain,
  text: string,
  from: string,
  to: string,
): { tx: import("@stellar/stellar-sdk").Transaction; amount: bigint; id: string };
export function signedBy(
  tx: import("@stellar/stellar-sdk").Transaction,
  signers: { key: string; weight: number }[],
): { keys: string[]; weight: number };
export function trimMove<T extends import("@stellar/stellar-sdk").Transaction>(
  tx: T,
  signers: { key: string; weight: number }[],
  needed: number,
): T;
export function mergeMoves(chain: Chain, a: string, b: string): string;
export function makeShared(chain: Chain, amount?: bigint): Promise<{ address: string; people: Keypair[] }>;
/** Why the grant desk refused, or null if something else did. */
export function deskReason(error: unknown, desk: string): Reason | null;
export function clubReason(error: unknown, club: string): Reason | null;
/** Why the coin refused a transfer, in plain words. */
export function coinReason(error: unknown, coin: string): string | null;
export function found(
  chain: Chain,
  registry: string,
  founder: Person,
  club: {
    name: string;
    rules: Omit<Rules, "coin">;
    offices: Office[];
    members: string[];
    first: [string, string][];
  },
  opts?: Pays,
): Promise<Sent & { club: Club }>;
export function clubsFrom(chain: Chain, registry: string, start?: number, limit?: number): Promise<string[]>;
export function clubCount(chain: Chain, registry: string): Promise<number>;
export function isClub(chain: Chain, registry: string, address: string): Promise<boolean>;

/** One exact call on one contract. */
export interface Exact {
  contract: string;
  call: string;
  args: xdr.ScVal[];
}
export interface Lock {
  contract: string;
  call: string;
}
export interface OfficeAbout {
  address: string;
  /** The club. */
  body: string;
  office: string;
  /** What its holder may do alone. */
  locks: Lock[];
}
/** An address that is an office, for contracts that know nothing about clubs. */
export class OfficeAddress {
  constructor(chain: Chain, address: string);
  address: string;
  /** Which club and office it stands for. Refuses a contract with other code. */
  about(): Promise<OfficeAbout>;
  /** Make a call as the office, signed by whoever holds it. */
  use(op: xdr.Operation, officer: Officer, payer: Keypair | KeyPerson | WalletPerson): Promise<Sent>;
  /** What members vote for with `motion.permit`, so that the holder may make this exact call once. */
  ballot(exact: Exact): Promise<string>;
  /** Write the call down, so that members can read it. */
  ask(exact: Exact, payer: Keypair): Promise<Sent & { ballot: string }>;
  /** The call behind a ballot, checked against the ballot itself. Null if nobody wrote it down. */
  asked(ballot: string): Promise<(Exact & { values: string[] }) | null>;
}
export function makeOfficeAddress(
  chain: Chain,
  payer: Keypair,
  of: { body: string; office: string; locks: Lock[] },
  salt?: Uint8Array,
): Promise<Sent & { seat: OfficeAddress }>;
export function officeReason(error: unknown, office: string): Reason | null;
/** True for calls that hand a contract's power to somebody else, by their usual names. */
export function givesAway(call: string): boolean;
/** The hash of a contract's code, or null for the network's own token contract. */
export function codeOf(chain: Chain, contract: string): Promise<string | null>;
export interface Fn {
  name: string;
  inputs: { name: string; type: string }[];
}
export function functionsOf(
  chain: Chain,
  contract: string,
): Promise<{ functions: Fn[]; args(name: string, values: Record<string, unknown>): xdr.ScVal[] }>;
/** The address a contract names as its admin or owner, or null if it has none of the usual functions. */
export function powerOf(
  chain: Chain,
  contract: string,
): Promise<{ fn: "admin" | "owner" | "get_owner"; holder: string | null } | null>;
export interface HandoverCall extends Fn {
  /** What the new holder must call before the change counts, if anything. */
  accept: string | null;
}
export function handoverCall(functions: Fn[]): HandoverCall | null;
export function giveTo(chain: Chain, contract: string, step: HandoverCall, to: string): Promise<xdr.Operation>;
export function makeToken(chain: Chain): Promise<{ address: string; admin: Keypair }>;

export interface Line {
  step: number;
  label: string;
  hash: string;
  ok: boolean;
  at: number;
  ledger: number;
  why?: Reason;
}
export interface Cast {
  key: string;
  name: string;
  office?: string;
}
export const CAST: Cast[];
export type HandoverResult = {
  club: string;
  founded: number;
  state: ClubState;
  /** Two contracts that know nothing about clubs, and the office address both obey. */
  powers?: { seat: string; token: string; shop: string };
  /** The roofer's address. */
  supplier: string;
  roofer: bigint;
  clinic: bigint;
  log: Line[];
  motion: number;
  people: { key: string; name: string; address: string }[];
};
export class Handover {
  constructor(
    chain: Chain,
    at: { registry: string; desk: string },
    options?: {
      on?: (line: Line) => void;
      notice?: number;
      fund?: bigint;
      grant?: bigint;
      clinic?: bigint;
      roofer?: bigint;
      newcomer?: { name: string; address: string; sign: Sign } | null;
      /** The code hash of an unchanged OpenZeppelin contract, to show the office address with. */
      powers?: string | null;
    },
  );
  chain: Chain;
  club: Club;
  desk: GrantDesk;
  /** The number of the grant at the desk. */
  grant: number;
  fee: Keypair;
  clinic: Keypair;
  roofer: Keypair;
  motion: number;
  opened: number;
  notice: number;
  log: Line[];
  bills: { clinic: bigint; roofer: bigint };
  people: Record<string, Cast & { address: string; keypair?: Keypair; sign?: Sign }>;
  setup(): Promise<void>;
  payClinic(): Promise<Sent>;
  signEarly(): Promise<unknown>;
  vote(): Promise<void>;
  trySpend(): Promise<Refused>;
  tryDesk(): Promise<Refused>;
  draw(): Promise<Sent>;
  bothFollow(): Promise<void>;
  accept(tick?: () => void): Promise<Sent>;
  tryOldKey(): Promise<Refused>;
  tryEarly(): Promise<Refused>;
  payRoofer(): Promise<Sent>;
  result(): Promise<HandoverResult>;
  /** Sell what the suppliers were paid, back to test XLM. */
  tidy(): Promise<void>;
}
export function twoOfThree(chain: Chain): Promise<{
  address: string;
  made: string;
  alone: { status: string; code?: string; inner?: string; hash: string };
  two: { status: string; hash: string };
}>;

export interface Attack {
  key: string;
  title: string;
  how: string;
  want: string;
}
export const ATTACKS: Attack[];
export class Attacks {
  constructor(handover: Handover);
  admitLate(): Promise<void>;
  run(key: string): Promise<Refused>;
}

export interface Fragility {
  signers: number;
  weights: number[];
  toChangeSigners: number;
  toPay: number;
  toLoseControl: number;
  toStopPaying: number;
}
export function fragility(account: {
  signers: { weight: number }[];
  thresholds: { high_threshold: number; med_threshold: number };
}): Fragility;
export function verdict(f: Fragility): string;
export function reason(code: number): Reason;
export const COIN_REASONS: Record<number, string>;
