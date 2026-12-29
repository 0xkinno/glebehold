import { useState, type ReactNode } from "react";
import facts from "../../../docs/FACTS.json";
import branch from "../../../data/branch.json";
import { chain, clock, deployment, registry, short } from "../lib/net";
import { shipped, useRuns } from "../lib/runs";
import { lastRecord } from "../lib/record";
import { MinuteBook } from "../art/Scenes";
import { Spinner, TxLink } from "../parts/Bits";

type Claim = { text: string; ask(): Promise<boolean>; link: ReactNode };
const horizon = async (hash: string) =>
  (await (await fetch(`${chain.net.horizon}/transactions/${hash}`)).json()) as { successful?: boolean };
const CLAIMS: Claim[] = [
  ...lastRecord.log
    .filter((l) => l.step >= 4)
    .map((l) => ({
      text: `${l.label}: ${l.ok ? "accepted" : `refused. ${l.why?.text} (${l.why?.name})`}`,
      ask: async () => (await horizon(l.hash)).successful === l.ok,
      link: <TxLink hash={l.hash}>transaction</TxLink>,
    })),
  {
    text: "The registry founds clubs only from the published code",
    link: <code>{short(deployment.wasm.glebehold, 6)}</code>,
    ask: async () => {
      const { hex, scValToNative } = await import("glebehold-client");
      return hex(scValToNative(await chain.read(registry, "wasm"))) === deployment.wasm.glebehold;
    },
  },
];

export default function Proof() {
  const { runs, live, good, refused } = useRuns();
  const [checked, setChecked] = useState<Record<number, boolean | null>>({});
  const [busy, setBusy] = useState(false);
  const recheck = async () => {
    setBusy(true);
    setChecked({});
    await Promise.all(
      CLAIMS.map(async (c, i) => {
        const ok = await c.ask().catch(() => null);
        setChecked((old) => ({ ...old, [i]: ok }));
      }),
    );
    setBusy(false);
  };
  return (
    <main id="main" className="wrap page">
      <header className="lead with-art">
        <div>
          <h1>Proof</h1>
          <p>
            A script ran whole handovers on the test network, one after another, with nobody watching. These runs are
            scripted, not customers. Failures stay in the log, and so do the runs on earlier versions of the contract.
          </p>
        </div>
        <MinuteBook />
      </header>
      <dl className="figures">
        <div>
          <dt>handovers finished</dt>
          <dd>{good.length}</dd>
        </div>
        <div>
          <dt>runs that failed</dt>
          <dd>{runs.length - good.length}</dd>
        </div>
        <div>
          <dt>refusals recorded by the network, in the finished runs</dt>
          <dd>{refused}</dd>
        </div>
      </dl>
      <p className="small">
        {live ? "Read from the live log." : `From the log shipped with this page, last updated ${clock(shipped)}.`}
      </p>

      <section>
        <h2>Check it yourself</h2>
        <p>Your browser asks the network about each of these now. We do not sit in between.</p>
        <button type="button" className="btn" disabled={busy} onClick={recheck}>
          {busy ? (
            <>
              <Spinner />
              Asking
            </>
          ) : (
            "Ask the network again"
          )}
        </button>
        <ul className="claims" aria-live="polite">
          {CLAIMS.map((c, i) => (
            <li key={c.text} data-ok={checked[i] ?? undefined}>
              <span>{c.text}</span>
              <b>
                {!(i in checked) ? "" : checked[i] === null ? "No answer" : checked[i] ? "Confirmed" : "Does not match"}
              </b>
              {c.link}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>A club that holds an office in another club</h2>
        <p>{branch.text}</p>
        <ul className="lines">
          {branch.log.map((l) => (
            <li key={l.hash} data-ok={l.ok}>
              <span>{l.label}</span>
              <TxLink hash={l.hash}>view</TxLink>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Measured</h2>
        <table className="stack">
          <thead>
            <tr>
              <th scope="col">What</th>
              <th scope="col">Result</th>
              <th scope="col">Where it comes from</th>
            </tr>
          </thead>
          <tbody>
            {facts.facts
              .filter((f) => f.show)
              .map((f) => (
                <tr key={f.key}>
                  <td>{f.what}</td>
                  <td data-label="Result">
                    <code>{f.value}</code>
                  </td>
                  <td data-label="From">{f.from}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </section>

      <section>
        <h2>Last runs</h2>
        <ul className="runs">
          {runs
            .slice(-24)
            .reverse()
            .map((r) => (
              <li key={r.started} data-ok={r.ok}>
                <span>{clock(Date.parse(r.started) / 1000)}</span>
                <span>{r.ok ? `Finished in ${r.seconds} s` : `Failed: ${r.error}`}</span>
                {r.ok && <TxLink hash={r.transactions.at(-1)!.hash}>last payment</TxLink>}
              </li>
            ))}
        </ul>
      </section>
    </main>
  );
}
