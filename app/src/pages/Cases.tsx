import { useState } from "react";
import { Ledger } from "../art/Scenes";
import { CaseCard, VERDICTS, VERDICTS_IN_USE, cases, count, former, type Verdict } from "../parts/CaseCard";

export default function Cases() {
  const [only, setOnly] = useState<Verdict | null>(null);
  const shown = only ? cases.filter((c) => c.verdict === only) : cases;
  return (
    <main id="main" className="wrap page">
      <header className="lead with-art">
        <div>
          <h1>{cases.length} cases, and who we could have helped</h1>
          <p>
            Published decisions and press reports about clubs, charities and associations. For each we asked one
            question: would an account like this have changed the outcome? A limit would have stopped the loss in{" "}
            {count("limit")}. In {former} the bank wanted someone who had died or left, but something else stood in the
            way too. By our own rules nothing here would have helped in {count("no")}.
          </p>
        </div>
        <Ledger />
      </header>
      <div className="filters" role="group" aria-label="Show">
        <button type="button" aria-pressed={only === null} onClick={() => setOnly(null)}>
          All <b>{cases.length}</b>
        </button>
        {VERDICTS_IN_USE.map((v) => (
          <button type="button" key={v} aria-pressed={only === v} onClick={() => setOnly(v)}>
            {VERDICTS[v]} <b>{count(v)}</b>
          </button>
        ))}
      </div>
      <div className="case-grid">
        {shown.map((c) => (
          <CaseCard key={c.id} c={c} level="h2" />
        ))}
      </div>
      <section className="limits">
        <h2>How to read this</h2>
        <p>
          The rules for each verdict were written and committed before the cases were read, except two we already knew.
          When in doubt the verdict is “would not help”. Most of the cases are British, because the UK publishes its
          complaints. This is not a random sample, so it says what happened to these bodies, not how often it happens to
          all of them. None of them uses this product.
        </p>
      </section>
    </main>
  );
}
