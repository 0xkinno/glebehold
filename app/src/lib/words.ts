import { clubReason, money, type Business, type Minute, type Rules } from "glebehold-client";
import { motionStatus } from "glebehold-client";
import { lasting, said } from "./net";

type Name = (address: string) => string;
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

export function describe(b: Business, name: Name): string {
  switch (b.tag) {
    case "Elect":
      return `${name(b.values[1])} for ${b.values[0]}`;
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
      return `${cap(b.values[0].name)} may send ${money(b.values[0].per_payment)} USDC at a time, ${money(b.values[0].per_period)} per period`;
  }
}

export function standing(m: Minute, rules: Rules, now: number): string {
  const ends = Number(m.opened + rules.notice) - now;
  switch (motionStatus(m, rules, now)) {
    case "done":
      return "In effect";
    case "notice":
      return `Notice ends in ${lasting(ends)}`;
    case "carried":
      return m.business.tag === "Elect"
        ? "Carried. Waiting for the person elected to accept"
        : "Carried. Anyone can put it into effect";
    case "short":
      return "Not enough votes yet";
    case "lapsed":
      return "Lapsed";
  }
}

/** The club's own reason if it gave one, otherwise whatever went wrong. */
export function because(e: unknown, club: string): string {
  const why = clubReason(e, club);
  if (why) return `${why.text} (${why.name})`;
  const text = said(e);
  if (/not sufficient|resulting balance is not within/i.test((e as { detail?: string })?.detail ?? text))
    return "There is not enough USDC in the account.";
  if (/trustline entry is missing/i.test((e as { detail?: string })?.detail ?? ""))
    return "The receiver's account is not set up to hold USDC.";
  return text;
}
