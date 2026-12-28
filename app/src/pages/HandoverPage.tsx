import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion as m } from "motion/react";
import { Handover, money, twoOfThree, type Line } from "glebehold-client";
import { newPasskey } from "glebehold-client/passkey";
import { chain, clock, feeAccount, reachable, registry, said } from "../lib/net";
import { current, fromLive, lastRecord, recordedCompare, type Record } from "../lib/record";
import { useSession } from "../lib/session";
import { Chair, Sitter } from "../art/Chair";
import { Problem, Spinner, TxLink } from "../parts/Bits";
import { Sheet } from "../parts/Sheet";

type Compare = { address: string; code?: string };
interface Step {
  title: string;
  text: string;
  button: string;
  run(h: Handover, tick: () => void): Promise<unknown>;
}

const steps = (who: string): Step[] => {
  const you = who === "You";
  return [
    {
      title: "Found the club",
      button: "Found the club",
      run: (h) => h.setup(),
      text: "Five members and two suppliers get accounts. Víctor sits as treasurer. 500 USDC of test money goes in.",
    },
    {
      title: "The treasurer pays a bill",
      button: "Pay 40 USDC as Víctor",
      run: (h) => h.payClinic(),
      text: "The treasurer may send up to 100 USDC alone. Víctor pays the clinic's supplier. The club's account has no key of its own; the seat is what counts.",
    },
    {
      title: "Víctor signs one more",
      button: "Sign it and keep it",
      run: (h) => h.signEarly(),
      text: "Another 40 USDC payment, signed while Víctor is still treasurer. Nobody sends it yet. Remember it for later.",
    },
    {
      title: "Víctor stops answering",
      button: "Call the members",
      run: async () => {},
      text: "The phone is off, and the roofer's bill of 90 USDC is due. At a bank, this is where it stops: the form needs Víctor.",
    },
    {
      title: "Three members vote",
      button: `Vote for ${you ? "yourself" : who}`,
      run: (h) => h.vote(),
      text: `Lucía calls a vote: ${you ? "you" : who} for treasurer. Any member can do this. Lucía, Inés and Daniel vote yes, each from their own account.`,
    },
    {
      title: `${who} ${you ? "take" : "takes"} the seat`,
      button: you ? "Take the seat" : "Accept as Mateo",
      run: (h, tick) => h.accept(tick),
      text: "The notice has to run out first, so nobody can be replaced in secret. Then the person elected signs once. The chair stays. The person changes.",
    },
    {
      title: "Try the old key",
      button: "Pay with Víctor's key",
      run: (h) => h.tryOldKey(),
      text: "Víctor's wallet still works and still signs. Press the button and see what the network says.",
    },
    {
      title: "Send the payment signed earlier",
      button: "Send the kept payment",
      run: (h) => h.tryEarly(),
      text: "It carries a real signature, made while Víctor was treasurer. What counts is who holds the seat now.",
    },
    {
      title: `${who} ${you ? "pay" : "pays"} the roofer`,
      button: "Pay 90 USDC",
      run: (h) => h.payRoofer(),
      text: "The bill that was waiting. Nobody had to ask Víctor for anything.",
    },
  ];
};
// Which numbered step of the shared handover each button belongs to.
const lineStep = (i: number, l: Line, refusals: Line[]) =>
  i === 6 ? l === refusals[0] : i === 7 ? l === refusals[1] : i === 8 ? l.step === 8 : l.step === i + 1;

export default function HandoverPage() {
  const { meet, me } = useSession();
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [auto, setAuto] = useState(false);
  const [log, setLog] = useState<Line[]>([]);
  const [wrong, setWrong] = useState("");
  const [online, setOnline] = useState<boolean | null>(null);
  const [record, setRecord] = useState<Record | null>(null);
  const [compare, setCompare] = useState<Compare | null>(null);
  const [yours, setYours] = useState(false);
  const [left, setLeft] = useState(0);
  const run = useRef<Handover | null>(null);
  const alive = useRef(true);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    alive.current = true;
    reachable().then((ok) => alive.current && setOnline(ok));
    return () => {
      alive.current = false;
    };
  }, []);

  const who = yours ? "You" : "Mateo";
  const all = steps(who);
  const finished = at === all.length;
  const refusals = log.filter((l) => !l.ok);

  useEffect(() => {
    if (at !== 5 || !run.current) return;
    const tick = () => setLeft(Math.max(0, Math.ceil(run.current!.opened + run.current!.notice - Date.now() / 1000)));
    tick();
    const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, [at]);

  const go = useCallback(async () => {
    setBusy(true);
    setWrong("");
    try {
      if (!run.current) {
        let newcomer = null;
        if (yours) {
          const mine =
            me?.kind === "passkey" && "sign" in me.person && !("signTransaction" in me.person)
              ? me.person
              : await newPasskey(chain, await feeAccount(), "Treasurer, Club San Miguel");
          newcomer = { name: "You", address: mine.address, sign: mine.sign! };
        }
        run.current = new Handover(chain, registry, {
          newcomer,
          on: (l) => alive.current && setLog((old) => [...old, l]),
        });
        current.run = null;
        current.seated = false;
      }
      const h = run.current;
      await all[at]!.run(h, () => {});
      if (at === 4)
        twoOfThree(chain).then(
          (c) => alive.current && setCompare({ address: c.address, code: c.alone.inner }),
          () => {},
        );
      if (at === 5) Object.assign(current, { run: h, seated: true });
      if (at === 8) {
        const r = await h.result();
        setRecord(fromLive(r));
        meet(
          Object.values(h.people).flatMap((p) =>
            p.keypair ? [{ name: p.name, address: p.address, secret: p.keypair.secret() }] : [],
          ),
        );
      }
      if (alive.current) setAt(at + 1);
    } catch (e) {
      if (!alive.current) return;
      setWrong(said(e));
      setAuto(false);
      if (at === 0) {
        run.current = null;
        setLog([]);
      }
      if (!(await reachable())) setOnline(false);
    } finally {
      if (alive.current) setBusy(false);
    }
  }, [all, at, me, meet, yours]);

  useEffect(() => {
    if (!auto || busy || finished || online !== true) return;
    const t = setTimeout(go, 1100);
    return () => clearTimeout(t);
  }, [auto, busy, finished, online, go]);

  // Keep the current step in view without stealing the page from someone reading.
  useEffect(() => {
    if (at > 0) list.current?.children[at]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [at]);

  useEffect(() => {
    if (finished && record) document.getElementById("paid")?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [finished, record]);

  // The keys of a run live only in this page, so say so before it is closed.
  const running = at > 0 && !finished;
  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [running]);

  const again = () => {
    run.current = null;
    setAt(0);
    setLog([]);
    setRecord(null);
    setCompare(null);
    setWrong("");
    setAuto(false);
  };
  const waiting = at === 5 && left > 0;

  return (
    <main id="main" className="handover">
      <div className="wrap intro no-print">
        <h1>Hand over the office</h1>
        <p>
          About two minutes. No wallet needed. Every step is a real transaction on Stellar's test network, sent from
          this page with keys made in this page.
        </p>
      </div>

      {online === false ? (
        <Offline />
      ) : (
        <div className="wrap run no-print">
          <Table at={at} busy={busy} you={yours} log={log} left={left} />
          <div>
            <div className="options">
              <label className="check">
                <input
                  type="checkbox"
                  checked={yours}
                  disabled={at > 0 || busy}
                  onChange={(e) => {
                    setYours(e.target.checked);
                    setAuto(false);
                  }}
                />
                <span>Take the seat yourself, with a passkey on this device</span>
              </label>
              {!yours && !finished && (
                <button type="button" className="quiet" onClick={() => setAuto(!auto)} aria-pressed={auto}>
                  {auto ? "Stop after this step" : "Run every step for me"}
                </button>
              )}
            </div>
            <ol className="steps" ref={list}>
              {all.map((s, i) => {
                const lines = log.filter((l) => lineStep(i, l, refusals));
                const state = i < at ? "done" : i === at ? "now" : "later";
                return (
                  <li key={i} data-state={state} aria-current={i === at ? "step" : undefined}>
                    <h2>{s.title}</h2>
                    {i <= at && <p>{s.text}</p>}
                    {lines.length > 0 && (
                      <ul className="lines">
                        {lines.map((l) => (
                          <m.li
                            key={l.hash}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            data-ok={l.ok}
                          >
                            <span>
                              {l.label}
                              {l.why && (
                                <em>
                                  Refused: {l.why.text} <code>{l.why.name}</code>
                                </em>
                              )}
                            </span>
                            <TxLink hash={l.hash}>view</TxLink>
                          </m.li>
                        ))}
                      </ul>
                    )}
                    {i === 2 && at > 2 && <p className="kept">Signed and kept aside. Not sent.</p>}
                    {i === at && (
                      <div className="act">
                        <button
                          type="button"
                          className="btn"
                          disabled={busy || online === null || waiting || auto}
                          onClick={go}
                        >
                          {busy ? (
                            <>
                              <Spinner />
                              {waiting
                                ? `The notice ends in ${left} s`
                                : at === 0
                                  ? "Founding, about 20 seconds"
                                  : "Waiting for the network"}
                            </>
                          ) : waiting ? (
                            `The notice ends in ${left} s`
                          ) : (
                            s.button
                          )}
                        </button>
                        <Problem>{wrong}</Problem>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      )}
      <p className="sr" role="status">
        {busy ? "Working" : finished ? "The handover is complete" : `Step ${at + 1}: ${all[at]?.title}`}
      </p>

      {record && (
        <section className="wrap finish">
          <div className="no-print">
            <h2 id="paid">The roofer is paid.</h2>
            <p>
              The club holds {money(record.balance)} USDC and its seat has a new holder. This page is what the club
              keeps with its minutes.
            </p>
            <div className="cta">
              <button type="button" className="btn" onClick={() => print()}>
                Print the handover sheet
              </button>
              <Link className="btn alt" to={`/club/${record.club}`}>
                Open this club
              </Link>
              <Link className="btn alt" to="/break">
                Now try to rob it
              </Link>
              <button type="button" className="quiet" onClick={again}>
                Start again
              </button>
            </div>
          </div>
          <Sheet r={record} />
          <Comparison c={compare} />
        </section>
      )}
    </main>
  );
}

/** The committee. People come and go; the chairs are drawn once and stay. */
function Table({ at, busy, you, log, left }: { at: number; busy: boolean; you: boolean; log: Line[]; left: number }) {
  const gone = at >= 3,
    seated = at >= 6,
    voted = (n: string) => log.some((l) => l.label === `${n} votes yes`);
  const chairs = [
    { office: "Chair", name: "Daniel", vote: voted("Daniel") },
    { office: "Secretary", name: "Lucía", vote: voted("Lucía") },
  ];
  const balance = at === 0 ? 0 : at === 1 ? 500 : at < 9 ? 460 : 370;
  return (
    <div className="table" aria-live="off">
      <div className="stage">
        <svg viewBox="-190 -290 380 350" aria-hidden="true">
          <defs>
            <radialGradient id="seatglow">
              <stop offset="0" stopColor="#7C5CFF" stopOpacity=".5" />
              <stop offset="1" stopColor="#B8A4FF" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse className="halo" cy="-100" rx="180" ry="150" fill="url(#seatglow)" />
          <Chair />
          <AnimatePresence>
            {at > 0 && !gone && (
              <m.g
                key="old"
                initial={{ opacity: 0, x: 60 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -140 }}
                transition={{ duration: 0.9 }}
              >
                <Sitter ink="#1B1524" dashed={false} />
              </m.g>
            )}
            {seated && (
              <m.g
                key="new"
                initial={{ opacity: 0, x: 140 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.9 }}
              >
                <Sitter dashed={false} />
              </m.g>
            )}
          </AnimatePresence>
        </svg>
        <p>
          <strong>Treasurer</strong>
          <span data-tone={gone && !seated ? "no" : seated ? "yes" : ""}>
            {at === 0 ? "Nobody yet" : !gone ? "Víctor" : seated ? (you ? "You" : "Mateo") : "Víctor, not answering"}
          </span>
        </p>
      </div>
      <ul className="others">
        {chairs.map((c) => (
          <li key={c.name}>
            <svg viewBox="-75 -265 150 280" aria-hidden="true">
              <Chair ink="#6F6484" fill="#F1ECFB" />
              {at > 0 && <Sitter ink="#6F6484" dashed={false} />}
            </svg>
            <strong>{c.name}</strong>
            <span>{c.office}</span>
            {c.vote && <b>Voted yes</b>}
          </li>
        ))}
        {["Inés", you ? "You" : "Mateo"].map((n) => (
          <li key={n}>
            <svg viewBox="-75 -265 150 280" aria-hidden="true">
              {!(seated && n !== "Inés") && (
                <g transform="translate(0 20)">
                  <Sitter ink="#6F6484" />
                </g>
              )}
            </svg>
            <strong>{n}</strong>
            <span>{seated && n !== "Inés" ? "Now treasurer" : "Member"}</span>
            {voted(n) && <b>Voted yes</b>}
          </li>
        ))}
      </ul>
      <dl className="till">
        <div>
          <dt>In the account</dt>
          <dd>{balance} USDC</dd>
        </div>
        <div>
          <dt>{at === 5 ? "Notice" : "Needed from Víctor"}</dt>
          <dd>
            {at === 5
              ? left > 0
                ? `${left} s left`
                : "Over"
              : at === 0
                ? "Nothing yet"
                : at >= 3
                  ? "0 signatures"
                  : "Holds the seat"}
          </dd>
        </div>
      </dl>
      <span className="sr">{busy ? "Working" : ""}</span>
    </div>
  );
}

function Comparison({ c }: { c: Compare | null }) {
  return (
    <section className="compare no-print">
      <h2>The same loss on an ordinary shared account</h2>
      <p>
        We also made a normal Stellar account where two of three people must sign, then lost two of them. The one who
        was left asked the network to replace a signer.
      </p>
      {c ? (
        <p className="verdict">
          Refused, not enough signatures (<code>{c.code}</code>). That account can never change who controls it.{" "}
          <a href={`${chain.net.explorer}/account/${c.address}`} target="_blank" rel="noreferrer">
            See the account
          </a>
        </p>
      ) : (
        <p>
          <Spinner /> Asking the network
        </p>
      )}
      <p className="small">
        To be fair to it: a 2-of-3 account survives losing one person. The network turned this request down before it
        reached a ledger, so there is no transaction to link, only the account.
      </p>
    </section>
  );
}

/** Stellar cannot be reached from here: show the last recorded run instead of dead buttons. */
function Offline() {
  return (
    <section className="wrap finish">
      <div className="no-print">
        <p className="notice" role="status">
          <strong>The test network is not answering.</strong> This is a recorded run from {clock(lastRecord.at)}. Every
          link still opens the real transaction.
        </p>
        <ul className="lines">
          {lastRecord.log.map((l) => (
            <li key={l.hash} data-ok={l.ok}>
              <span>
                {l.label}
                {l.why && (
                  <em>
                    Refused: {l.why.text} <code>{l.why.name}</code>
                  </em>
                )}
              </span>
              <TxLink hash={l.hash}>view</TxLink>
            </li>
          ))}
        </ul>
        <button type="button" className="btn" onClick={() => location.reload()}>
          Try the live network again
        </button>
      </div>
      <Sheet r={lastRecord} />
      <Comparison c={recordedCompare} />
    </section>
  );
}
