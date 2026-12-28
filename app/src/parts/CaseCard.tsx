import data from "../../../data/cases.json";
import { Glow } from "./Glow";

export interface Case {
  id: string;
  body: string;
  date: string;
  source: string;
  url: string;
  what: string;
  quote: string;
  lasted: string | null;
  verdict: Verdict;
  why: string;
  /** The bank wanted a signature or agreement from someone who had died, left or stopped serving. */
  former?: true;
}
export type Verdict = "vote" | "limit" | "no";
export const cases = data.cases as Case[];
export const VERDICTS: Record<Verdict, string> = {
  vote: "A vote would restore control",
  limit: "A limit would have stopped it",
  no: "Would not help",
};
export const former = cases.filter((c) => c.former).length;
export const VERDICTS_IN_USE = (["vote", "limit", "no"] as const).filter((v) => cases.some((c) => c.verdict === v));
export const count = (v: Verdict) => cases.filter((c) => c.verdict === v).length;

export const CaseCard = ({ c, level: Title = "h3" }: { c: Case; level?: "h2" | "h3" }) => (
  <Glow as="article" className="case">
    <p className="tag" data-v={c.verdict}>
      {VERDICTS[c.verdict]}
    </p>
    <Title>{c.body}</Title>
    <p>{c.what}</p>
    <blockquote>“{c.quote}”</blockquote>
    <p className="why">{c.why}</p>
    <p className="small">
      <a href={c.url} target="_blank" rel="noreferrer">
        {c.source}
      </a>
      , {c.date}
      {c.lasted && `. Lasted ${c.lasted}`}
    </p>
  </Glow>
);
