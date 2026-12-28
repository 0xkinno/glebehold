import { useState } from "react";
import data from "../../../data/cases.json";
import { Glow } from "../parts/Glow";
import { Ledger } from "../art/Scenes";

export interface Case { id: string; body: string; date: string; source: string; url: string; what: string; quote: string; lasted: string | null; verdict: Verdict; why: string }
export type Verdict = "vote" | "limit" | "no";
export const cases = data.cases as Case[];
export const VERDICTS: Record<Verdict, string> = { vote: "A vote would restore control", limit: "A limit would have stopped it", no: "Would not help" };
export const count = (v: Verdict) => cases.filter((c) => c.verdict === v).length;

export const CaseCard = ({ c, level = 3 }: { c: Case; level?: number }) => <Glow as="article" className="case">
  <p className="tag" data-v={c.verdict}>{VERDICTS[c.verdict]}</p><h3 aria-level={level}>{c.body}</h3><p>{c.what}</p>
  <blockquote>“{c.quote}”</blockquote><p className="why">{c.why}</p>
  <p className="small"><a href={c.url} target="_blank" rel="noreferrer">{c.source}</a>, {c.date}{c.lasted && `. Lasted ${c.lasted}`}</p></Glow>;

export default function Cases() {
  const [only, setOnly] = useState<Verdict | null>(null);
  const shown = only ? cases.filter((c) => c.verdict === only) : cases;
  return <main id="main" className="wrap page">
    <header className="lead with-art"><div><h1>{cases.length} cases, and who we could have helped</h1>
      <p>Published decisions and press reports about clubs, charities and associations. For each we asked one question: would an account like this have changed the outcome? For {count("no")} of them it would not, and we show those too.</p></div><Ledger /></header>
    <div className="filters" role="group" aria-label="Show">
      <button type="button" aria-pressed={only === null} onClick={() => setOnly(null)}>All <b>{cases.length}</b></button>
      {(["vote", "limit", "no"] as const).map((v) => <button type="button" key={v} aria-pressed={only === v} onClick={() => setOnly(v)}>{VERDICTS[v]} <b>{count(v)}</b></button>)}
    </div>
    <div className="case-grid">{shown.map((c) => <CaseCard key={c.id} c={c} level={2} />)}</div>
    <section className="limits"><h2>How to read this</h2><p>The rules for each verdict were written and committed before the cases were read. When in doubt the verdict is “would not help”. Nearly all the cases are British, because the UK publishes its complaints. This is not a random sample, so it says what happened to these bodies, not how often it happens to all of them. None of them uses this product.</p></section>
  </main>;
}
