import {
  clubReason,
  coinReason,
  officeReason,
  decided,
  money,
  noticeOf,
  type Business,
  type Minute,
  type Rules,
} from "glebehold-client";
import { motionStatus } from "glebehold-client";
import { chain, lasting, said } from "./net";

type Name = (address: string) => string;
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

export function describe(b: Business, name: Name, period: string): string {
  switch (b.tag) {
    case "Elect":
      return `${name(b.values[1])} for ${b.values[0]}`;
    case "ElectAdjourned":
      return `${name(b.values[1])} for ${b.values[0]}, an empty seat`;
    case "Vacate":
      return `Empty the ${b.values[0]}'s seat`;
    case "Admit":
      return `Let ${name(b.values[0])} in as a member`;
    case "Expel":
      return `Remove ${name(b.values[0])} from the club`;
    case "Spend":
      return `Pay ${money(b.values[1])} USDC to ${name(b.values[0])}`;
    case "Permit":
      return `Let two officers use the contract ${b.values[0]}`;
    case "Forbid":
      return `Stop officers using the contract ${b.values[0]}`;
    case "Mandate":
      return `${cap(b.values[0].name)} may send ${money(b.values[0].per_payment)} USDC at a time, ${money(b.values[0].per_period)} every ${period}`;
  }
}

export function standing(m: Minute, rules: Rules, now: number): string {
  const ends = Number(m.opened + noticeOf(m, rules)) - now;
  switch (motionStatus(m, rules, now)) {
    case "done":
      return "In effect";
    case "notice":
      return `${decided(m, rules) ? "Decided. " : ""}Notice ends in ${lasting(ends)}`;
    case "carried":
      return m.business.tag === "Elect" || m.business.tag === "ElectAdjourned"
        ? "Carried. Waiting for the person elected to accept"
        : "Carried. Anyone can put it into effect";
    case "short":
      return "Not enough votes yet";
    case "lapsed":
      return "Lapsed";
  }
}

/** The club's own reason if it gave one, then the coin's, and never a raw error. */
export function because(e: unknown, club: string, offices: string[] = []): string {
  for (const at of offices) {
    const why = officeReason(e, at);
    if (why) return `${why.text} (${why.name})`;
  }
  const why = clubReason(e, club);
  if (why) return `${why.text} (${why.name})`;
  const coin = coinReason(e, chain.coin);
  if (coin) return coin;
  const detail = (e as { detail?: string })?.detail ?? "";
  if (/MissingValue/.test(detail)) return "There is no club at this address.";
  const text = said(e);
  return /HostError/.test(text) ? "The network refused this and gave no reason we can put in plain words." : text;
}
