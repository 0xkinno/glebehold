import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ATTACKS, Attacks, Handover, type Refused } from "glebehold-client";
import { chain, deployment, said } from "../lib/net";
import { current } from "../lib/record";
import { Glow } from "../parts/Glow";
import { Problem, Spinner, TxLink } from "../parts/Bits";
import { RefusedScene } from "../art/Scenes";

type Result = Refused | { failed: string };

/** Eight attacks on a club that has just changed hands, each sent to the network. */
export default function Break() {
  const [ready, setReady] = useState(Boolean(current.run && current.seated && current.run.people.mateo!.keypair));
  const [stage, setStage] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, Result>>({});
  const [wrong, setWrong] = useState("");
  const kit = useRef<Attacks | null>(null);
  const prepared = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const prepare = async () => {
    setBusy("setup");
    setWrong("");
    try {
      const h = new Handover(chain, deployment, { notice: 30, on: (l) => alive.current && setStage(l.label) });
      await h.setup();
      await h.signEarly();
      const a = new Attacks(h);
      await h.vote();
      setStage("Waiting for the notice to run out");
      await a.admitLate();
      await h.accept();
      kit.current = a;
      prepared.current = true;
      Object.assign(current, { run: h, seated: true });
      if (alive.current) setReady(true);
    } catch (e) {
      if (alive.current) setWrong(said(e));
    } finally {
      if (alive.current) {
        setBusy(null);
        setStage("");
      }
    }
  };
  const attack = async (key: string) => {
    setBusy(key);
    setWrong("");
    try {
      kit.current ??= new Attacks(current.run!);
      if (!prepared.current) {
        await kit.current.admitLate();
        prepared.current = true;
      }
      const r = await kit.current.run(key);
      if (alive.current) setResults((old) => ({ ...old, [key]: r }));
    } catch (e) {
      if (alive.current) setResults((old) => ({ ...old, [key]: { failed: said(e) } }));
    } finally {
      if (alive.current) setBusy(null);
    }
  };
  const held = Object.values(results).filter((r) => "ok" in r && !r.ok).length;

  return (
    <main id="main" className="wrap page">
      <header className="lead with-art">
        <div>
          <h1>Try to rob the club</h1>
          <p>
            Eight ways to take money or power that is not yours. Each one is sent to Stellar and turned down there, so
            the refusal is on the public record with the reason.
          </p>
          {ready ? (
            <p className="tally" role="status">
              <strong>{held}</strong> of {ATTACKS.length} sent and refused.{" "}
              <Link to={`/club/${current.run!.club.address}`}>The club under attack</Link>
            </p>
          ) : (
            <>
              <button type="button" className="btn" disabled={busy !== null} onClick={prepare}>
                {busy ? (
                  <>
                    <Spinner />
                    {stage || "Making accounts"}
                  </>
                ) : (
                  "Set up a club to attack"
                )}
              </button>
              <p className="small">
                Takes about a minute: the club has to hold a real election first, so there is a former treasurer. One
                payment is signed before the vote and kept for later.
              </p>
            </>
          )}
          <Problem>{wrong}</Problem>
        </div>
        <RefusedScene />
      </header>
      <ul className="attacks">
        {ATTACKS.map((a) => {
          const r = results[a.key];
          return (
            <Glow as="li" key={a.key} className="attack">
              <h2>{a.title}</h2>
              <p>{a.how}</p>
              {r && "ok" in r ? (
                <p className="outcome">
                  <strong>Refused</strong> {r.why?.text} <code>{r.why?.name}</code>{" "}
                  <TxLink hash={r.hash}>transaction</TxLink>
                </p>
              ) : r ? (
                <Problem>This attempt did not get a clear answer: {r.failed}</Problem>
              ) : null}
              <button
                type="button"
                className="btn alt"
                disabled={!ready || busy !== null}
                onClick={() => attack(a.key)}
              >
                {busy === a.key ? (
                  <>
                    <Spinner />
                    Sending
                  </>
                ) : r ? (
                  "Send it again"
                ) : (
                  "Send it"
                )}
              </button>
            </Glow>
          );
        })}
      </ul>
      <section className="limits">
        <h2>What this does not stop</h2>
        <ul>
          <li>
            One person with two wallets can sit in two offices and act as two people. The members have to know who they
            admit.
          </li>
          <li>
            A treasurer can still send up to the treasurer's own limit while in office. That is what the limit is for.
          </li>
          <li>If most members vote badly, the club does what most members voted.</li>
        </ul>
      </section>
    </main>
  );
}
