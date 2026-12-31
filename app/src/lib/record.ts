// A finished handover, live or recorded, in the shape the page draws.
import type { Handover, HandoverResult, Line } from "glebehold-client";
import recorded from "../../../data/recorded.json";

export interface Record {
  club: string;
  name: string;
  at: number;
  motion: number;
  log: Line[];
  balance: bigint;
  roofer: bigint;
  /** The roofer's address on the test network. */
  supplier: string;
  clinic: bigint;
  powers?: { seat: string; token: string; shop: string };
  people: { key: string; name: string; address: string }[];
  seats: { office: string; holder: string; since: bigint; until: bigint }[];
}

export const lastRecord: Record = {
  ...recorded,
  at: recorded.founded,
  log: recorded.log as Line[],
  balance: BigInt(recorded.balance),
  roofer: BigInt(recorded.roofer),
  clinic: BigInt(recorded.clinic),
  seats: recorded.seats.map((s) => ({ ...s, since: BigInt(s.since), until: BigInt(s.until) })),
};
export const recordedCompare = recorded.compare;

export const fromLive = (r: HandoverResult): Record => ({
  ...r,
  name: r.state.name,
  at: r.founded,
  balance: r.state.balance,
  seats: r.state.offices.flatMap((o) => (o.seat ? [{ office: o.name, ...o.seat }] : [])),
});

/** The run made in this tab, so /break can use the same club. */
export const current: { run: Handover | null; seated: boolean } = { run: null, seated: false };
