import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { animate, motion as m, useMotionValue, useReducedMotion, useScroll, useTransform } from "motion/react";
import { money } from "glebehold-client";
import { Chair, Sitter } from "../art/Chair";
import { Field } from "../art/Field";
import { AcceptScene, Ledger, Letter, RefusedScene, VoteScene, WhoSigns } from "../art/Scenes";
import { TxLink } from "../parts/Bits";
import { clock } from "../lib/net";
import { lastRecord } from "../lib/record";
import { useRuns } from "../lib/runs";
import { CaseCard, cases, count, former } from "../parts/CaseCard";
import { Checker } from "../parts/Checker";

const line = (step: number, ok: boolean) => lastRecord.log.find((l) => l.step === step && l.ok === ok)!;

export function Landing() {
  return (
    <main id="main">
      <Hero />
      <ThreeYears />
      <Moves />
      <Limits />
      <Inside />
      <Follows />
      <CheckYours />
      <SomeCases />
      <Record />
      <Close />
    </main>
  );
}

/** The chair is drawn once. One sitter leaves as the page opens, another sits down as you scroll. */
function Hero() {
  const still = useReducedMotion();
  const box = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: box, offset: ["start start", "end end"] });
  const old = useMotionValue(0);
  useEffect(() => {
    if (still) return;
    const run = animate(old, 1, { duration: 2.2, delay: 0.9, ease: [0.6, 0, 0.3, 1] });
    return () => run.stop();
  }, [old, still]);
  const oldX = useTransform(old, [0, 1], [0, -150]),
    oldFade = useTransform(old, [0, 0.55, 1], [0.9, 0.7, 0]);
  const newX = useTransform(scrollYProgress, [0.12, 0.72], [150, 0]),
    newFade = useTransform(scrollYProgress, [0.12, 0.35, 0.72], [0, 0.7, 1]);
  const [seated, setSeated] = useState(false);
  useEffect(() => scrollYProgress.on("change", (v) => setSeated(v > 0.7)), [scrollYProgress]);
  const refused = line(4, false),
    paid = line(8, true);
  return (
    <section className="hero-track" ref={box} data-still={still || undefined}>
      <div className="hero">
        <div className="copy">
          <h1>
            <span>The treasurer left.</span> <span>The money didn’t.</span>
          </h1>
          <p>
            A shared account that belongs to the office, not the person. Members vote, the office moves, and the old key
            stops working.
          </p>
          <div className="cta">
            <Link className="btn" to="/handover">
              Run a handover
            </Link>
            <Link className="btn alt" to="/found">
              Start a club
            </Link>
          </div>
        </div>
        <div className="ground">
          <div className="scene">
            <Field low />
            <svg className="chairs" viewBox="280 530 1040 300" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
              {[
                [330, 668, 0.62],
                [540, 634, 0.5],
                [1060, 634, 0.5],
                [1270, 668, 0.62],
              ].map(([x, y, s]) => (
                <g key={x} className="side" transform={`translate(${x} ${y}) scale(${s})`}>
                  <Chair ink="#6F6484" fill="#F1ECFB" />
                </g>
              ))}
              <g transform="translate(800 812) scale(1.08)">
                <Chair />
                {!still && (
                  <>
                    <m.g style={{ x: oldX, opacity: oldFade }}>
                      <Sitter ink="#1B1524" fill="none" />
                    </m.g>
                    <m.g style={{ x: newX, opacity: newFade }}>
                      <Sitter dashed={false} />
                    </m.g>
                  </>
                )}
              </g>
            </svg>
          </div>
        </div>
        <div className="plate" data-seated={seated}>
          <a href={`https://stellar.expert/explorer/testnet/tx/${refused.hash}`} target="_blank" rel="noreferrer">
            <span>Treasurer voted out</span>
            <strong className="no">Refused</strong>
          </a>
          <a href={`https://stellar.expert/explorer/testnet/tx/${paid.hash}`} target="_blank" rel="noreferrer">
            <span>New treasurer</span>
            <strong className="yes">Paid {money(lastRecord.roofer)} USDC</strong>
          </a>
          <div>
            <span>Signatures needed from the last one</span>
            <strong>0</strong>
          </div>
        </div>
      </div>
    </section>
  );
}

function ThreeYears() {
  return (
    <section className="spread">
      <div className="wrap">
        <div className="art">
          <Ledger />
        </div>
        <div>
          <h2>Three years without a signature</h2>
          <p className="lede">
            William Ashwin’s Charity has helped people in a Lincolnshire village since 1724. Then the person who dealt
            with the bank died. The bank also questioned a founding document.
          </p>
          <ol className="timeline">
            <li>
              <b>1724</b> The charity is founded.
            </li>
            <li>
              <b>June 2022</b> The form to change who signs is refused. The bank says it “wasn’t signed by an existing
              trustee”.
            </li>
            <li>
              <b>April 2024</b> About £4,000 is still out of reach after almost three years. The administrator says: “we
              don’t know the signatories”.
            </li>
          </ol>
          <p className="small">
            Reported by{" "}
            <a
              href="https://civilsociety.co.uk/news/centuries-old-charity-unable-to-access-bank-account-for-three-years.html"
              target="_blank"
              rel="noreferrer"
            >
              Civil Society, 10 April 2024
            </a>
            .
          </p>
          <p className="stat">
            <strong>53%</strong>
            <span>
              of 2,416 people who run charity bank accounts in the UK said changing the signatories was a problem, down
              from 75% in 2024.{" "}
              <a
                href="https://cfg.org.uk/news/banking_administration_takes_up_12_million_hours_of_charity_time_each_year"
                target="_blank"
                rel="noreferrer"
              >
                Charity Finance Group, 2026
              </a>
            </span>
          </p>
        </div>
      </div>
    </section>
  );
}

function Moves() {
  const steps = [
    {
      art: <VoteScene />,
      title: "Members vote",
      text: "Any member can call a vote. A notice runs first, so nobody is replaced in secret.",
    },
    {
      art: <AcceptScene />,
      title: "The person elected accepts",
      text: "They sign once, with their own wallet. In that same transaction the seat is theirs.",
    },
    {
      art: <RefusedScene />,
      title: "The old key is refused",
      text: "Once more than half of all members say yes, the old key stops working, even before the notice ends. A payment signed earlier fails too.",
    },
  ];
  return (
    <section className="moves">
      <div className="wrap">
        <h2>How a seat moves</h2>
        <ol>
          {steps.map((s) => (
            <li key={s.title}>
              <div className="art">{s.art}</div>
              <div>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <Link className="btn" to="/handover">
          See it happen on the network
        </Link>
      </div>
    </section>
  );
}

function Limits() {
  const [amount, setAmount] = useState(60);
  const level = amount <= 100 ? 1 : amount <= 400 ? 2 : 3;
  return (
    <section className="limits-band">
      <div className="wrap">
        <div>
          <h2>Who has to sign</h2>
          <p>Each club sets its own limits when it starts. These are the ones in our example club. Drag the amount.</p>
          <label htmlFor="bill">
            A bill of <output htmlFor="bill">{amount} USDC</output>
          </label>
          <input
            id="bill"
            type="range"
            min="10"
            max="800"
            step="10"
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            aria-valuetext={`${amount} USDC`}
            style={{ ["--at" as string]: `${((amount - 10) / 790) * 100}%` }}
          />
          <p className="who-signs" aria-live="polite">
            <strong>{["The treasurer alone", "Any two officers together", "The members, by vote"][level - 1]}</strong>
            <span>
              {
                [
                  "Up to 100 USDC a payment and 250 a month.",
                  "Up to 400 USDC a month between them.",
                  "Too large for one payment by officers. In parts, they could send at most 650 USDC a month.",
                ][level - 1]
              }
            </span>
          </p>
        </div>
        <div className="art">
          <WhoSigns level={level as 1 | 2 | 3} />
        </div>
      </div>
    </section>
  );
}

function Inside() {
  const [two, setTwo] = useState(true);
  return (
    <section className="inside-pay">
      <div className="wrap">
        <div className="art">
          <Letter seals={two ? 2 : 1} />
        </div>
        <div>
          <h2>Inside one payment</h2>
          <p>
            The account has no key. When it pays, the entry names the people who answer for it, and the club’s code
            looks up which offices they hold at that moment.
          </p>
          <pre tabIndex={0} aria-label="One delegated entry">
            <code>
              {`credentials: addressWithDelegates
  addressCredentials
    address     the club, C…
    signature   none
  delegates
    G…  treasurer   signed`}
              {two
                ? `
    G…  chair       signed`
                : ""}
              {`
rootInvocation
  transfer(club, roofer, 90 USDC)`}
            </code>
          </pre>
          <button type="button" className="btn alt" aria-pressed={!two} onClick={() => setTwo(!two)}>
            {two ? "Take one name off" : "Put the name back"}
          </button>
          <p className="small">
            {two
              ? "The names are not part of the text that gets signed, so whoever sends the entry could remove one."
              : "Still a valid entry, but now it carries one office’s power, not two. A name taken off can only leave what the others may do by themselves."}{" "}
            This is Stellar’s delegated authentication, added in Protocol 27.
          </p>
        </div>
      </div>
    </section>
  );
}

/** Two contracts nobody changed, moved by the same vote. Then the one line for contracts that want to ask. */
function Follows() {
  const both = lastRecord.log.filter((l) => l.step === 10);
  return (
    <section className="inside-pay follows">
      <div className="wrap">
        <div>
          <h2>Hand over once. Every contract follows, even the ones that never heard of us</h2>
          <p>
            An office can have an address of its own. Give it to any Stellar contract as its admin or owner, and that
            contract obeys whoever the members elect. We did it with Stellar’s own token contract and with an
            OpenZeppelin contract, both unchanged. One vote moved both.
          </p>
          <ul className="lines">
            {both.map((l) => (
              <li key={l.hash} data-ok={l.ok}>
                <span>{l.label}</span>
                <TxLink hash={l.hash}>{l.ok ? "accepted" : "refused"}</TxLink>
              </li>
            ))}
          </ul>
          <p>
            The person in office cannot keep the power. Giving it away needs a vote on that exact call, and the vote
            works once.
          </p>
          <Link className="btn" to="/check">
            Check who runs your contract
          </Link>
        </div>
        <div>
          <p>Writing a new contract? It can ask for the office itself, with one line. Our grant desk does:</p>
          <pre tabIndex={0} aria-label="How a contract asks for the office">
            <code>{`office_gate::require_office(
  &env, &club, &symbol_short!("treasurer"));`}</code>
          </pre>
          <a
            href="https://github.com/0xkinno/glebehold/blob/main/docs/USE_THE_OFFICE.md"
            target="_blank"
            rel="noreferrer"
          >
            Both ways, and how to use them
          </a>
        </div>
      </div>
    </section>
  );
}

function CheckYours() {
  return (
    <section className="check-band">
      <div className="wrap">
        <h2>How many people can your account lose?</h2>
        <p>Paste any Stellar account, or a contract with an admin. It takes a few seconds and nothing is stored.</p>
        <Checker />
      </div>
    </section>
  );
}

function SomeCases() {
  const pick = ["DRN-3761642", "DRN-4309758", "DRN-5663289"].map((id) => cases.find((c) => c.id === id)!);
  return (
    <section className="cases-band">
      <div className="wrap">
        <h2>We read {cases.length} published cases</h2>
        <p>
          Clubs, charities and associations in trouble with their account, from ombudsman decisions and press reports.
          In {former}, the bank wanted someone who had died or left, but never only that. A limit would have stopped the
          loss in {count("limit")}. In {count("no")}, by our own strict rules, nothing here would have helped: most were
          a bank’s own checks, mistakes or closures.
        </p>
        <div className="case-grid">
          {pick.map((c) => (
            <CaseCard key={c.id} c={c} />
          ))}
        </div>
        <Link className="btn alt" to="/cases">
          Read all {cases.length}
        </Link>
      </div>
    </section>
  );
}

function Record() {
  const { good, refused, runs, last } = useRuns();
  return (
    <section className="record">
      <div className="wrap">
        <div>
          <h2>A script does it alone</h2>
          <p>
            A script founded a club, moved its office and tried the old key four ways, again and again on the test
            network. These are scripted runs, not customers. The ones that fail stay in the log, and the log still
            grows.
          </p>
          <Link className="btn alt" to="/proof">
            Check the proof
          </Link>
        </div>
        <dl>
          <div>
            <dt>handovers finished</dt>
            <dd>{good.length}</dd>
          </div>
          <div>
            <dt>attempts by a treasurer voted out, all refused, in those finished runs</dt>
            <dd>{refused}</dd>
          </div>
          <div>
            <dt>runs that failed</dt>
            <dd>{runs.length - good.length}</dd>
          </div>
        </dl>
        {last && (
          <p className="small">
            Last one: {clock(Date.parse(last.started) / 1000)}, {last.seconds} seconds.{" "}
            <TxLink hash={last.transactions.at(-1)!.hash}>Its last payment</TxLink>
          </p>
        )}
      </div>
    </section>
  );
}

function Close() {
  return (
    <section className="close">
      <Field dusk>
        <g transform="translate(800 812) scale(1.08)">
          <Chair fill="#F6F3EC" />
        </g>
      </Field>
      <div className="copy">
        <h2>Who holds it after you?</h2>
        <p>Sit five people down, lose one, and see who can still pay the roofer.</p>
        <div className="cta">
          <Link className="btn" to="/handover">
            Run a handover
          </Link>
        </div>
      </div>
    </section>
  );
}
