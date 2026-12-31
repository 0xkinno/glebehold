import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion as m } from "motion/react";
import { Handover, money, twoOfThree, type Line } from "glebehold-client";
import { newPasskey } from "glebehold-client/passkey";
import { chain, clock, deployment, feeAccount, reachable, said } from "../lib/net";
import { current, fromLive, lastRecord } from "../lib/record";
import { STEPS, getRun, goLive, play, setRun, showRecorded, useRun, type Compare } from "../lib/run";
import { useSession } from "../lib/session";
import { Chair, Sitter } from "../art/Chair";
import { Problem, Spinner, TxLink } from "../parts/Bits";
import { Sheet } from "../parts/Sheet";

interface Step {
  title: string;
  text: string;
  button: string;
  /** Which numbered steps of the shared handover belong here. */
  lines: number[];
  run(h: Handover): Promise<unknown>;
}
/** One list for the page, whether it shows a recorded run or makes a new one. */
const steps = (who: string): Step[] => {
  const you = who === "You";
  return [
    {
      title: "A club and its treasurer",
      button: "Found the club",
      lines: [1, 2],
      run: async (h) => {
        await h.setup();
        await h.payClinic();
        await h.signEarly();
      },
      text: "Five members, 500 USDC of test money. Víctor is treasurer and pays the first bill. A donor sets 90 USDC aside at a grant desk for the roof. Only the club's treasurer can draw it.",
    },
    {
      title: "Víctor leaves. Three members vote",
      button: `Vote for ${you ? "yourself" : who}`,
      lines: [3],
      run: (h) => h.vote(),
      text: `Víctor stops answering, and the roofer is owed 90 USDC. Lucía calls a vote for ${you ? "you" : who}. Any member can. Lucía, Inés and Daniel vote yes. That is more than half, so the result is known.`,
    },
    {
      title: "Víctor tries to spend",
      button: "Pay with Víctor's key",
      lines: [4],
      run: (h) => h.trySpend(),
      text: "The notice is still running and nobody has taken the seat yet. The key is real and the signature is good. The seat stopped signing when the third vote landed.",
    },
    {
      title: "Víctor tries the grant desk",
      button: "Draw the grant with Víctor's key",
      lines: [5],
      run: (h) => h.tryDesk(),
      text: "The desk is a different contract, and nobody told it about the vote. It asks the club who the treasurer is.",
    },
    {
      title: `${who} ${you ? "take" : "takes"} the seat`,
      button: you ? "Take the seat" : "Accept as Mateo",
      lines: [6],
      run: (h) => h.accept(),
      text: "When the notice is over, the person elected signs for the seat. The chair stays. The person changes.",
    },
    {
      title: `${who} ${you ? "draw" : "draws"} the grant`,
      button: "Draw 90 USDC",
      lines: [7],
      run: (h) => h.draw(),
      text: "Same desk, same grant, no change to the contract. The money goes into the club's account, not to a person.",
    },
    {
      title: "Two contracts that never heard of us",
      button: "Use both",
      lines: [10],
      run: (h) => h.bothFollow(),
      text: `One is Stellar's own token contract, with meal tokens. The other is an OpenZeppelin contract with an owner, copied without a change. Both were given one address: the treasurer's office. Víctor is refused in both. ${who} ${you ? "are" : "is"} accepted in both.`,
    },
    {
      title: `${who} ${you ? "pay" : "pays"} the roofer`,
      button: "Pay 90 USDC",
      lines: [8],
      run: (h) => h.payRoofer(),
      text: "The bill that was waiting. Nobody had to ask Víctor for anything.",
    },
  ];
};

export default function HandoverPage() {
  const { meet, me } = useSession();
  const { mode, at, busy, auto, log, wrong, record, compare, yours } = useRun();
  const [online, setOnline] = useState<boolean | null>(null);
  const [mine, setMine] = useState(false);
  const [left, setLeft] = useState(0);
  const alive = useRef(true);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    alive.current = true;
    reachable().then((ok) => {
      if (!alive.current) return;
      setOnline(ok);
      if (!ok && getRun().mode === "live" && getRun().at === 0) showRecorded();
    });
    return () => {
      alive.current = false;
    };
  }, []);

  // Once the network has gone quiet, keep asking until it is back.
  useEffect(() => {
    if (online !== false) return;
    let here = true;
    const ask = async () => {
      while (here && !(await reachable())) await new Promise((r) => setTimeout(r, 3000));
      if (here) setOnline(true);
    };
    ask();
    return () => {
      here = false;
    };
  }, [online]);

  const live = mode === "live";
  const who = yours ? "You" : "Mateo";
  const all = steps(who);
  const finished = at === STEPS;

  useEffect(() => {
    const h = getRun().h;
    if (!live || at < 2 || at > 4 || !h) return;
    const tick = () => setLeft(Math.max(0, Math.ceil(h.opened + h.notice - Date.now() / 1000)));
    tick();
    const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, [at, live]);

  const go = useCallback(async () => {
    if (getRun().busy) return;
    setRun({ busy: true, wrong: "" });
    try {
      if (!getRun().h) {
        let newcomer = null;
        if (yours) {
          await me?.seat?.open();
          const person =
            me?.seat ??
            (me?.kind === "passkey" && "sign" in me.person && !("signTransaction" in me.person)
              ? me.person
              : await newPasskey(chain, await feeAccount(), "Treasurer, Club San Miguel"));
          newcomer = { name: "You", address: person.address, sign: person.sign! };
        }
        const h = new Handover(chain, deployment, {
          newcomer,
          powers: deployment.outside.ownable,
          on: (l) => setRun({ log: [...getRun().log, l] }),
        });
        setRun({ h });
        current.run = null;
        current.seated = false;
      }
      const h = getRun().h!;
      if (getRun().sent < at) await all[at]!.run(h);
      setRun({ sent: at });
      if (at === 1) ask(h);
      if (at === 4) Object.assign(current, { run: h, seated: true });
      if (at === STEPS - 1) {
        const r = await h.result();
        setRun({ record: fromLive(r) });
        meet(
          Object.values(h.people).flatMap((p) =>
            p.keypair ? [{ name: p.name, address: p.address, secret: p.keypair.secret() }] : [],
          ),
        );
      }
      setRun({ at: at + 1 });
    } catch (e) {
      setRun({ wrong: said(e), auto: false, ...(at === 0 && { h: null, log: [] }) });
      if (!(await reachable()) && alive.current) setOnline(false);
    } finally {
      setRun({ busy: false });
    }
  }, [all, at, me, meet, yours]);

  // A live run moves on by itself, and so does the recorded one while it plays.
  useEffect(() => {
    if (finished || busy) return;
    if (mode === "playing") {
      const t = setTimeout(() => setRun(at + 1 === STEPS ? { at: STEPS, mode: "recorded" } : { at: at + 1 }), 1700);
      return () => clearTimeout(t);
    }
    if (!live || !auto || online !== true) return;
    const t = setTimeout(go, at === 0 ? 0 : 900);
    return () => clearTimeout(t);
  }, [mode, live, auto, at, busy, finished, online, go]);

  // Keep the current step in view without stealing the page from someone reading.
  useEffect(() => {
    if (mode !== "recorded" && at > 0)
      list.current?.children[at]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [at, mode]);
  useEffect(() => {
    if (live && finished) document.getElementById("paid")?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [live, finished]);

  // The keys of a run live only in this page, so say so before it is closed.
  const running = live && at > 0 && !finished;
  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [running]);

  const waiting = live && at === 4 && left > 0;

  return (
    <main id="main" className="handover">
      <div className="wrap intro no-print">
        <h1>Hand over the office</h1>
        {live ? (
          <p>About two minutes. Every step is a real transaction on Stellar's test network, sent from this page.</p>
        ) : (
          <>
            {online === false && (
              <p className="notice" role="status">
                <strong>The test network is not answering.</strong> The recorded run below still works, and every link
                opens the real transaction.
              </p>
            )}
            <p>
              A real run on Stellar's test network, recorded on {clock(lastRecord.at)}. Play it in fourteen seconds, or
              run a new one with keys made in this page.
            </p>
            <div className="cta">
              <button type="button" className="btn" onClick={play} disabled={mode === "playing"}>
                {mode === "playing" ? "Playing" : "Play the recorded run"}
              </button>
              <button
                type="button"
                className="btn alt"
                onClick={() => goLive(mine)}
                disabled={online !== true || mode === "playing"}
              >
                Run it live
              </button>
              <label className="check">
                <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />
                <span>I'll take the seat myself, with {me?.seat ? "my wallet" : "a passkey"}</span>
              </label>
            </div>
          </>
        )}
      </div>

      <div className="wrap run no-print">
        <Table at={at} busy={busy} you={yours} log={log} left={left} live={live} />
        <div>
          {live && !finished && (
            <div className="options">
              {!yours && (
                <button type="button" className="quiet" onClick={() => setRun({ auto: !auto })} aria-pressed={auto}>
                  {auto ? "Stop after this step" : "Run every step for me"}
                </button>
              )}
              {running && <p className="small">The keys of this run live only in this tab. Reloading ends it.</p>}
            </div>
          )}
          <ol className="steps" ref={list}>
            {all.map((s, i) => {
              const shown = i < at || (live && i === at);
              const lines = shown ? log.filter((l) => s.lines.includes(l.step)) : [];
              const state = i < at ? "done" : i === at ? "now" : "later";
              return (
                <li
                  key={i}
                  data-state={state}
                  data-refused={lines.some((l) => !l.ok) || undefined}
                  aria-current={i === at ? "step" : undefined}
                >
                  <h2>{s.title}</h2>
                  {i <= at && <p>{s.text}</p>}
                  {lines.length > 0 && (
                    <ul className="lines">
                      {lines.map((l) => (
                        <m.li
                          key={l.hash}
                          initial={mode === "recorded" ? false : { opacity: 0, y: 8 }}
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
                  {live && i === at && (
                    <div className="act">
                      <button
                        type="button"
                        className="btn"
                        disabled={busy || online !== true || waiting || auto}
                        onClick={go}
                      >
                        {busy ? (
                          <>
                            <Spinner />
                            {waiting
                              ? `The notice ends in ${left} s`
                              : at === 0
                                ? "Founding, about 40 seconds"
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
      <p className="sr" role="status">
        {busy
          ? "Working"
          : live
            ? finished
              ? "The handover is complete"
              : `Step ${at + 1}: ${all[at]?.title}`
            : mode === "playing"
              ? `Playing step ${at + 1}`
              : ""}
      </p>

      {record && finished && (
        <section className="wrap finish">
          <div className="no-print">
            <h2 id="paid">The roofer is paid.</h2>
            <p>
              Signatures needed from Víctor: 0. The club holds {money(record.balance)} USDC, and this page is what it
              keeps with its minutes.
            </p>
            <div className="cta">
              <button type="button" className="btn" onClick={() => print()}>
                Print the handover sheet
              </button>
              {live && (
                <Link className="btn alt" to={`/club/${record.club}`}>
                  Open this club
                </Link>
              )}
              <Link className="btn alt" to="/break">
                Now try to rob it
              </Link>
              {live && (
                <button type="button" className="quiet" onClick={showRecorded}>
                  Start again
                </button>
              )}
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
function Table({
  at,
  busy,
  you,
  log,
  left,
  live,
}: {
  at: number;
  busy: boolean;
  you: boolean;
  log: Line[];
  left: number;
  live: boolean;
}) {
  // 1: founded. 2: voted. 5: seated. 6: the grant is drawn. 8: the roofer is paid.
  const gone = at >= 2,
    seated = at >= 5,
    voted = (n: string) => (live || at >= 2) && log.some((l) => l.label === `${n} votes yes`);
  const chairs = [
    { office: "Chair", name: "Daniel", vote: voted("Daniel") },
    { office: "Secretary", name: "Lucía", vote: voted("Lucía") },
  ];
  const balance = at === 0 ? 0 : at === 6 || at === 7 ? 550 : 460;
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
            {at > 0 && !seated && (
              <m.g
                key="old"
                initial={{ opacity: 0, x: 60 }}
                animate={{ opacity: gone ? 0.35 : 1, x: 0 }}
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
            {at === 0 ? "Nobody yet" : !gone ? "Víctor" : seated ? (you ? "You" : "Mateo") : "Víctor, cannot sign"}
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
          <dt>{live && gone && !seated ? "Notice" : "Needed from Víctor"}</dt>
          <dd>
            {live && gone && !seated
              ? left > 0
                ? `${left} s left`
                : "Over"
              : at === 0
                ? "Nothing yet"
                : gone
                  ? "0 signatures"
                  : "Holds the seat"}
          </dd>
        </div>
      </dl>
      <span className="sr">{busy ? "Working" : ""}</span>
    </div>
  );
}

/** Lose two people from an ordinary 2-of-3 account and ask the network what is left. */
function ask(h: Handover) {
  setRun({ compare: null });
  const say = (compare: Compare | "failed") => getRun().h === h && setRun({ compare });
  twoOfThree(chain).then(
    (c) => say({ address: c.address, code: c.alone.inner }),
    () => say("failed"),
  );
}

function Comparison({ c }: { c: Compare | "failed" | null }) {
  return (
    <section className="compare no-print">
      <h2>And an ordinary shared account?</h2>
      <p>
        Where two of three must sign, losing one person is fine: the other two can replace them. So we made one and lost
        two people. The one who was left asked the network to replace a signer. This club could also lose two of its
        five members and still vote.
      </p>
      {c === "failed" ? (
        <>
          <p className="notice">The network did not answer, so there is nothing to compare yet.</p>
          <button type="button" className="btn alt" onClick={() => ask(getRun().h!)}>
            Ask again
          </button>
        </>
      ) : c ? (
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
      {c !== "failed" && (
        <p className="small">
          The network turned this request down before it reached a ledger, so there is no transaction to link, only the
          account.
        </p>
      )}
    </section>
  );
}
