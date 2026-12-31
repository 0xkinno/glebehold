import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  Address,
  Asset,
  Club,
  Keypair,
  Operation,
  duesAddress,
  isClub,
  money,
  motion,
  motionStatus,
  units,
  type Business,
  type ClubState,
  type Minute,
  type Officer,
  type Person,
} from "glebehold-client";
import { chain, clock, day, feeAccount, lasting, registry, short } from "../lib/net";
import { lastRecord } from "../lib/record";
import { joins, useSession } from "../lib/session";
import { useOffices } from "../lib/offices";
import { usePeople, type Someone } from "../lib/people";
import { because, describe, standing } from "../lib/words";
import { Chair, Sitter } from "../art/Chair";
import { Copy, Problem, Spinner, TxLink } from "../parts/Bits";
import { Glow } from "../parts/Glow";
import { Allowed, OfficePowers } from "../parts/OfficePowers";
import { Tour } from "../parts/Tour";

type Dues = Awaited<ReturnType<Club["dues"]>>;

export default function ClubPage() {
  const { address = "" } = useParams();
  if (!/^C[A-Z2-7]{55}$/.test(address))
    return (
      <main id="main" className="wrap page">
        <header className="lead">
          <h1>That is not a club</h1>
          <Problem>A club's address starts with C and has 56 characters.</Problem>
          <Link className="btn alt" to="/clubs">
            See the clubs
          </Link>
        </header>
      </main>
    );
  return <Open key={address} address={address} />; // a fresh page for each club, so one never shows another's figures
}

function Open({ address }: { address: string }) {
  const { me, ask } = useSession();
  const [params] = useSearchParams();
  const offices = useOffices(address, params.get("office"));
  const club = useMemo(() => new Club(chain, address), [address]);
  const [s, setS] = useState<ClubState | null>(null);
  const [genuine, setGenuine] = useState<boolean | null>(null);
  const [dues, setDues] = useState<Dues>([]);
  const [now, setNow] = useState(() => Date.now() / 1000);
  const [busy, setBusy] = useState("");
  const [wrong, setWrong] = useState("");
  const [last, setLast] = useState<{ text: string; hash: string } | null>(null);
  const [acting, setActing] = useState("");

  const load = useCallback(async () => {
    const [state, ok] = await Promise.all([club.state(), isClub(chain, registry, address)]);
    setS(state);
    setGenuine(ok);
    club.dues().then(setDues, () => {});
  }, [club, address]);
  useEffect(() => {
    load().catch((e) => setWrong(because(e, address)));
    const t = setInterval(() => setNow(Date.now() / 1000), 1000);
    return () => clearInterval(t);
  }, [load, address]);

  const people = usePeople();
  const name = useCallback((a: string) => people.find((p) => p.address === a)?.name ?? short(a), [people]);

  if (!s)
    return (
      <main id="main" className="wrap page">
        <header className="lead">
          <h1>{wrong ? "This club did not open" : "Opening the club"}</h1>
          {wrong ? (
            <>
              <Problem>{wrong}</Problem>
              <Link className="btn alt" to="/clubs">
                See other clubs
              </Link>
            </>
          ) : (
            <p role="status">
              <Spinner /> Reading it from the network
            </p>
          )}
        </header>
      </main>
    );

  const here = people.filter((p) => s.members.some((m) => m.who === p.address));
  const actor = here.find((p) => p.address === acting) ?? here[0] ?? null;
  const off = !!busy || genuine !== true;
  const inFull = (a: string) => people.find((p) => p.address === a)?.name ?? a;

  /** Do one thing on the network, then read the club again. */
  const act = async (label: string, work: () => Promise<{ hash: string }>) => {
    setBusy(label);
    setWrong("");
    setLast(null);
    try {
      const r = await work();
      setLast({ text: label, hash: r.hash });
    } catch (e) {
      setWrong(
        because(
          e,
          address,
          offices.seats?.map((o) => o.address),
        ),
      );
      setBusy("");
      return false;
    }
    await load().catch(() =>
      setWrong("That worked, but the page could not read the club again. Reload to see the change."),
    );
    setBusy("");
    return true;
  };
  const payer = async () => (actor && "keypair" in actor.person ? actor.person.keypair : feeAccount());
  const asActor = async <T,>(work: (p: Person, o: { payer: Keypair }) => Promise<T>) => {
    if (!actor) throw new Error("Only a member can do this");
    return work(actor.person, { payer: "keypair" in actor.person ? actor.person.keypair : await feeAccount() });
  };

  // Test money for the club, bought with this browser's own fee account.
  const gift = units("20");
  const addMoney = (
    <button
      type="button"
      className="btn small"
      disabled={off}
      onClick={() =>
        act("Add 20 test USDC", async () => {
          const k = await feeAccount();
          if ((await chain.balance(k.publicKey()).catch(() => 0n)) < gift)
            await chain.buyUsdc(k, gift).catch(() => {
              throw new Error("The test market had no USDC to sell just now. Try again in a minute.");
            });
          return chain.invoke(chain.transferOp(k.publicKey(), address, gift), k);
        })
      }
    >
      Add 20 test USDC
    </button>
  );

  return (
    <main id="main" className="wrap page club">
      <header className="club-head">
        <div>
          <h1>{s.name}</h1>
          <Copy text={address} label={short(address, 8)} what="club address" />
          {genuine === false && (
            <p className="notice" role="alert">
              <strong>Careful.</strong> This contract did not come from our registry, so its code may differ from what
              this page describes. You can look, but nothing here can be signed.
            </p>
          )}
        </div>
        <div className="balance" data-tour="balance">
          <span>In the account</span>
          <strong>{money(s.balance)} USDC</strong>
          {actor && s.balance < units("5") && addMoney}
        </div>
      </header>

      <div className="acting" data-tour="acting">
        {here.length ? (
          <>
            <label htmlFor="acting">Acting as</label>
            <select id="acting" value={actor?.address} onChange={(e) => setActing(e.target.value)}>
              {here.map((p) => (
                <option key={p.address} value={p.address}>
                  {p.name}, {s.offices.find((o) => o.seat?.holder === p.address)?.name ?? "member"}
                </option>
              ))}
            </select>
            {actor?.test && <span className="small">A test key kept in this browser</span>}
          </>
        ) : (
          <p>
            {me ? (
              <>
                You are not a member of this club, so you can look but not act. To be let in, give a member your
                address: <Copy text={joins(me)} label={short(joins(me), 6)} what="your address" />
              </>
            ) : (
              "You are looking at this club from outside."
            )}{" "}
            {!me && (
              <button type="button" className="quiet" onClick={ask}>
                Connect
              </button>
            )}
          </p>
        )}
        <Tour />
      </div>
      <div className="toast" aria-live="polite">
        {busy && (
          <p className="notice">
            <Spinner /> {busy}
          </p>
        )}
        {last && !busy && (
          <p className="notice good">
            {last.hash ? (
              <>
                {last.text}: done. <TxLink hash={last.hash}>transaction</TxLink>
              </>
            ) : (
              "Signed. One more person has to sign before it can be sent."
            )}
          </p>
        )}
        {!busy && wrong && (
          <Problem>
            {wrong}
            {/not enough USDC/.test(wrong) && addMoney}
          </Problem>
        )}
        {!busy && (last || wrong) && (
          <button
            type="button"
            className="shut"
            aria-label="Close this message"
            onClick={() => {
              setLast(null);
              setWrong("");
            }}
          >
            ×
          </button>
        )}
      </div>

      <section data-tour="seats">
        <h2>Who holds each office</h2>
        <ul className="seats">
          {s.offices.map((o) => {
            const live = o.seat && Number(o.seat.until) > now;
            return (
              <Glow as="li" key={o.name} className="seat">
                <svg viewBox="-80 -265 160 285" aria-hidden="true">
                  <Chair />
                  {live && <Sitter dashed={false} />}
                </svg>
                <div>
                  <h3>{o.name}</h3>
                  {live ? (
                    <>
                      <p className="holder">
                        {o.seat!.holder.startsWith("C") ? (
                          <Body address={o.seat!.holder} name={name} />
                        ) : (
                          name(o.seat!.holder)
                        )}
                      </p>
                      {o.acting ? (
                        <p className="small">Until {day(o.seat!.until)}</p>
                      ) : (
                        <p className="held">The members have voted. This officer can no longer sign.</p>
                      )}
                    </>
                  ) : (
                    <p className="holder">{o.seat ? "Term is over" : "Empty"}</p>
                  )}
                  <p className="small">
                    {o.per_payment > 0n
                      ? `Alone: up to ${money(o.per_payment)} USDC a payment, ${money(o.per_period)} every ${lasting(s.rules.period)}. Sent so far: ${money(o.spent.total)}.`
                      : "Cannot pay alone."}
                  </p>
                  {live && actor?.address === o.seat!.holder && (
                    <button
                      type="button"
                      className="quiet"
                      disabled={off}
                      onClick={() =>
                        confirm(`Give up the ${o.name}'s seat? It empties at once.`) &&
                        act(`Resign as ${o.name}`, () => asActor((p, x) => club.resign(p, o.name, x)))
                      }
                    >
                      Resign
                    </button>
                  )}
                </div>
              </Glow>
            );
          })}
        </ul>
      </section>

      <div className="two">
        <Pay s={s} club={club} people={people} name={name} act={act} busy={off} now={now} payer={payer} />
        <section data-tour="motions">
          <h2>Votes</h2>
          <p className="small">
            Who sits: at least {Math.round(s.rules.quorum_bps / 100)}% of members must vote, and more yes than no.
            Money, members and limits: more than half of everyone. The notice is {lasting(s.rules.notice)}.
          </p>
          <ul className="motions">
            {s.minutes.map((m) => (
              <Motion
                key={m.id}
                m={m}
                s={s}
                now={now}
                name={inFull}
                busy={off || !actor}
                actor={actor?.address}
                permit={(ballot) => (
                  <Allowed
                    ballot={ballot}
                    passed={m.done}
                    seats={offices.seats}
                    s={s}
                    people={people}
                    busy={off}
                    act={act}
                    payer={payer}
                  />
                )}
                vote={(aye) =>
                  act(`Vote ${aye ? "yes" : "no"} on motion ${m.id}`, () =>
                    asActor((p, x) => club.vote(p, m.id, aye, x)),
                  )
                }
                finish={() =>
                  m.business.tag === "Elect" || m.business.tag === "ElectAdjourned"
                    ? act("Take the seat", () => asActor((p, x) => club.takeOffice(p, m.id, x)))
                    : act(`Put motion ${m.id} into effect`, () => asActor((p, x) => club.enact(p, m.id, x)))
                }
              />
            ))}
            {!s.minutes.length && <li className="none">No votes yet.</li>}
          </ul>
          {actor && (
            <Call
              s={s}
              name={name}
              busy={off}
              call={(b) => act("Call a vote", () => asActor((p, x) => club.callMotion(p, b, x)))}
            />
          )}
        </section>
      </div>

      <OfficePowers
        s={s}
        offices={offices}
        people={people}
        busy={off}
        act={act}
        payer={payer}
        ask={
          actor
            ? (ballot) =>
                asActor((p, x) => club.callMotion(p, motion.permit(ballot), x)).then((r) => ({ hash: r.hash }))
            : null
        }
      />
      <section data-tour="members">
        <h2>Members and dues</h2>
        <p>
          Each member has their own address for paying dues. It is the club's address with the member's number in it, so
          a payment arrives already labelled. Few wallets accept these addresses yet. This page can pay one for you.
        </p>
        <div>
          <table className="stack">
            <thead>
              <tr>
                <th scope="col">No.</th>
                <th scope="col">Member</th>
                <th scope="col">Dues address</th>
                <th scope="col">Paid in the last day</th>
              </tr>
            </thead>
            <tbody>
              {s.members.map((m) => {
                const mine = dues.filter((d) => d.number === Number(m.number));
                return (
                  <tr key={m.who}>
                    <td data-label="No.">{Number(m.number)}</td>
                    <td data-label="Member">{name(m.who)}</td>
                    <td>
                      <Copy text={duesAddress(address, m.number)} what="dues address" />
                    </td>
                    <td data-label="Paid in the last day">
                      {mine.length ? (
                        <>
                          {money(mine.reduce((a, d) => a + d.amount, 0n))} USDC{" "}
                          <TxLink hash={mine.at(-1)!.hash}>last</TxLink>
                        </>
                      ) : (
                        "Nothing"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {actor && "keypair" in actor.person && (
          <PayDues
            key={actor.address}
            busy={off}
            name={actor.name}
            pay={(amount) =>
              act(`${actor.name === "You" ? "Your" : `${actor.name}'s`} dues`, async () => {
                const k = (actor.person as { keypair: Keypair }).keypair;
                if ((await chain.balance(k.publicKey()).catch(() => 0n)) < amount)
                  await chain
                    .buyUsdc(k, amount, "15")
                    .catch(async () => {
                      // A test member holds little XLM, and the test market's price moves. Lend them more, once.
                      await chain.classic(
                        [Operation.payment({ destination: k.publicKey(), asset: Asset.native(), amount: "150" })],
                        [await feeAccount()],
                      );
                      return chain.buyUsdc(k, amount, "150");
                    })
                    .catch(() => {
                      throw new Error("This page could not get that much test USDC. Try a smaller amount.");
                    });
                const n = s.members.find((m) => m.who === actor.address)!.number;
                return chain.invoke(chain.transferOp(actor.address, duesAddress(address, n), amount), k);
              })
            }
          />
        )}
      </section>
    </main>
  );
}

/** An office can be held by another club. Its own officers sign for it. */
function Body({ address, name }: { address: string; name(a: string): string }) {
  const [club, setClub] = useState("");
  const [kind, setKind] = useState("Reading what this is");
  useEffect(() => {
    isClub(chain, registry, address)
      .then(async (yes) => {
        if (yes) setClub((await new Club(chain, address).state()).name);
        else setKind("Signs with a passkey or a wallet");
      })
      .catch(() => setKind("The network did not say what this is"));
  }, [address]);
  return club ? (
    <>
      <Link to={`/club/${address}`}>{club}</Link>
      <br />
      <span className="small">Another club. Its officers sign.</span>
    </>
  ) : (
    <>
      {name(address)}
      <br />
      <span className="small">{kind}</span>
    </>
  );
}

/** Seconds the network's clock may trail the browser's. */
const LEDGER_LAG = 8;

function Motion({
  m,
  s,
  now,
  name,
  busy,
  actor,
  vote,
  finish,
  permit,
}: {
  m: Minute;
  s: ClubState;
  now: number;
  name(a: string): string;
  busy: boolean;
  actor?: string;
  vote(aye: boolean): void;
  finish(): void;
  /** What a vote about another contract or one exact call really allows. */
  permit(ballot: string): ReactNode;
}) {
  const election = m.business.tag === "Elect" || m.business.tag === "ElectAdjourned";
  const at = motionStatus(m, s.rules, now),
    open = at === "notice";
  // A transaction is checked against the last closed ledger, a few seconds behind this clock.
  const ready = at === "carried" && motionStatus(m, s.rules, now - LEDGER_LAG) === "carried";
  const canFinish = ready && (!election || m.business.values[1] === actor);
  return (
    <li data-at={at}>
      <p>
        <b>{m.id}.</b>{" "}
        {m.business.tag === "Permit" ? "Permission" : describe(m.business, name, lasting(s.rules.period))}
      </p>
      {m.business.tag === "Permit" && permit(m.business.values[0])}
      <div className="bar" role="img" aria-label={`${m.yes} yes, ${m.no} no, ${m.roll} members`}>
        <i style={{ width: `${(100 * m.yes) / m.roll}%` }} />
        <i style={{ width: `${(100 * m.no) / m.roll}%` }} />
      </div>
      <p className="small">
        {m.yes} yes, {m.no} no, {m.roll} members. {standing(m, s.rules, now)}. Opened {clock(m.opened)}.
      </p>
      {(open || canFinish) && !busy && (
        <div className="cta">
          {open && (
            <>
              <button type="button" className="btn alt small" onClick={() => vote(true)}>
                Yes
              </button>
              <button type="button" className="btn alt small" onClick={() => vote(false)}>
                No
              </button>
            </>
          )}
          {canFinish && (
            <button type="button" className="btn small" onClick={finish}>
              {election ? "Take the seat" : "Put into effect"}
            </button>
          )}
        </div>
      )}
    </li>
  );
}

export type Act = (label: string, work: () => Promise<{ hash: string }>) => Promise<boolean>;
function Pay({
  s,
  club,
  people,
  name,
  act,
  busy,
  now,
  payer,
}: {
  s: ClubState;
  club: Club;
  people: Someone[];
  name(a: string): string;
  act: Act;
  busy: boolean;
  now: number;
  payer(): Promise<Keypair>;
}) {
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  const [ticked, setChosen] = useState<string[]>([]);
  const [code, setCode] = useState("");
  const [made, setMade] = useState("");
  const [wrong, setWrong] = useState("");
  const seated = s.offices.filter((o) => o.seat && Number(o.seat.until) > now);
  const holders = [...new Map(seated.map((o) => [o.seat!.holder, o])).values()];
  // Someone ticked earlier may have lost the office since.
  const chosen = ticked.filter((a) => holders.some((o) => o.seat!.holder === a));
  const local = (a: string) => people.find((p) => p.address === a);
  const officer = (a: string): Officer => ({ address: a, ...(local(a)?.person as object) });
  const missing = chosen.filter((a) => !local(a));
  const read = useMemo(() => {
    try {
      return code.trim() ? club.readPayment(code.trim()) : null;
    } catch {
      return undefined;
    }
  }, [code, club]);
  const [hours, setHours] = useState<number | null>(null);
  const until = read?.untilLedger;
  useEffect(() => {
    let here = true;
    setHours(null);
    if (until)
      club.hoursLeft(until).then(
        (h) => here && setHours(h),
        () => {},
      );
    return () => {
      here = false;
    };
  }, [until, club]);
  const next = read?.signers.find((x) => !x.signed && local(x.address));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setWrong("");
    setMade("");
    let value: bigint;
    try {
      value = units(amount);
      if (!value) throw new Error("The amount must be more than zero");
      Address.fromString(to.trim());
    } catch (err) {
      return setWrong(
        /amount/.test(String(err))
          ? (err as Error).message
          : "The receiver must be a Stellar address starting with G or C.",
      );
    }
    if (!chosen.length) return setWrong("Choose who signs.");
    if (missing.length === chosen.length) return setWrong("Nobody you chose can sign on this device.");
    if (missing.length) {
      try {
        setMade(
          (await club.signPayment(to.trim(), value, chosen.map(officer), await payer(), 17_280)).entry.toXDR("base64"),
        );
      } catch (err) {
        setWrong(because(err, s.address));
      }
      return;
    }
    if (await act(`Pay ${amount} USDC`, async () => club.pay(to.trim(), value, chosen.map(officer), await payer()))) {
      setTo("");
      setAmount("");
      setChosen([]);
    }
  };
  const finish = async () => {
    let passOn = "";
    setWrong("");
    const ok = await act(`Pay ${money(read!.amount)} USDC`, async () => {
      const r = await club.finishPayment(code.trim(), officer(next!.address), await payer());
      if ("hash" in r) return r;
      passOn = r.code;
      return { hash: "" };
    });
    if (ok) {
      setCode("");
      setMade(passOn);
    }
  };
  return (
    <section data-tour="pay">
      <h2>Pay a bill</h2>
      <form className="form" onSubmit={submit}>
        <label>
          Receiver
          <input
            value={to}
            onChange={(e) => setTo(e.target.value)}
            placeholder="G… or C…"
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        {!to && (
          <button type="button" className="quiet" onClick={() => setTo(lastRecord.supplier)}>
            Use a test supplier: the roofer from the recorded handover
          </button>
        )}
        <label>
          Amount in USDC
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="decimal"
            placeholder="40"
            autoComplete="off"
          />
        </label>
        <fieldset>
          <legend>Who signs</legend>
          {holders.map((o) => (
            <label className="check" key={o.name}>
              <input
                type="checkbox"
                checked={chosen.includes(o.seat!.holder)}
                onChange={(e) =>
                  setChosen(e.target.checked ? [...chosen, o.seat!.holder] : chosen.filter((a) => a !== o.seat!.holder))
                }
              />
              <span>
                {name(o.seat!.holder)}, {o.name}
                {!local(o.seat!.holder) && " (signs on their own device)"}
              </span>
            </label>
          ))}
        </fieldset>
        <p className="small">
          One officer: up to their own limit. Two officers: up to {money(s.rules.joint_limit)} USDC every{" "}
          {lasting(s.rules.period)}. More than that goes to a vote.
        </p>
        {chosen.some((a) => local(a)?.person && "open" in local(a)!.person) && (
          <p className="small">
            Your wallet will show this payment as a message: how much, to whom and from which club. Check it there, then
            confirm. The network refuses the signature if any of it differs.
          </p>
        )}
        <Problem>{wrong}</Problem>
        <button className="btn" disabled={busy}>
          {missing.length ? "Sign, then pass it on" : "Pay"}
        </button>
      </form>
      {made && (
        <div className="notice good" role="status">
          <p>
            Signed. Send this code to whoever still has to sign. They paste it below on their own device. It works for
            about a day.
          </p>
          <Copy text={made} label={`${made.slice(0, 18)}…`} what="payment code" />
        </div>
      )}
      <details>
        <summary>Finish a payment someone else signed</summary>
        <div className="form">
          <label>
            Payment code
            <textarea rows={3} value={code} onChange={(e) => setCode(e.target.value)} spellCheck={false} />
          </label>
          {read === undefined && <Problem>This code is not a payment from this club.</Problem>}
          {read && (
            <>
              <p>
                Pays <strong>{money(read.amount)} USDC</strong> to <code className="whole">{read.to}</code>. Marked as
                signed by{" "}
                {read.signers
                  .filter((x) => x.signed)
                  .map((x) => name(x.address))
                  .join(", ") || "nobody"}
                .
                {hours !== null &&
                  ` It can be sent for about ${hours === 1 ? "one more hour" : `${hours} more hours`}.`}
              </p>
              {next ? (
                <button type="button" className="btn" disabled={busy} onClick={finish}>
                  Sign as {name(next.address)}
                </button>
              ) : (
                <p>Nobody on this device is asked to sign it.</p>
              )}
            </>
          )}
        </div>
      </details>
    </section>
  );
}

const KINDS = {
  Elect: "Put someone in an office",
  ElectAdjourned: "Fill an empty office when too few answer",
  Vacate: "Empty an office",
  Admit: "Let someone in",
  Expel: "Remove a member",
  Spend: "Pay a large bill",
  Mandate: "Change an office's limit",
  Permit: "Allow another contract",
  Forbid: "Stop using a contract",
} as const;
type Tag = keyof typeof KINDS;
function Call({
  s,
  name,
  busy,
  call,
}: {
  s: ClubState;
  name(a: string): string;
  busy: boolean;
  call(b: Business): Promise<boolean>;
}) {
  const [tag, setTag] = useState<Tag>("Elect");
  const [office, setOffice] = useState(s.offices[0]!.name);
  const [who, setWho] = useState("");
  const [amount, setAmount] = useState("");
  const [period, setPeriod] = useState("");
  const [wrong, setWrong] = useState("");
  const pick = tag === "Elect" || tag === "ElectAdjourned" || tag === "Expel";
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setWrong("");
    try {
      const a = who.trim();
      if (tag !== "Vacate" && tag !== "Mandate") Address.fromString(a);
      const b: Business =
        tag === "Elect"
          ? motion.elect(office, a)
          : tag === "ElectAdjourned"
            ? motion.electAdjourned(office, a)
            : tag === "Vacate"
              ? motion.vacate(office)
              : tag === "Admit"
                ? motion.admit(a)
                : tag === "Expel"
                  ? motion.expel(a)
                  : tag === "Spend"
                    ? motion.spend(a, units(amount))
                    : tag === "Permit"
                      ? motion.permit(a)
                      : tag === "Forbid"
                        ? motion.forbid(a)
                        : motion.mandate({ name: office, per_payment: units(amount), per_period: units(period) });
      if (await call(b)) {
        setWho("");
        setAmount("");
      }
    } catch (err) {
      setWrong(
        /amount/.test(String(err))
          ? (err as Error).message
          : pick
            ? "Choose a member."
            : "That is not a Stellar address.",
      );
    }
  };
  return (
    <details>
      <summary>Call a vote</summary>
      <form className="form" onSubmit={submit}>
        <label>
          What about
          <select
            value={tag}
            onChange={(e) => {
              setTag(e.target.value as Tag);
              setWho("");
            }}
          >
            {Object.entries(KINDS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {(tag === "Elect" || tag === "ElectAdjourned" || tag === "Vacate" || tag === "Mandate") && (
          <label>
            Office
            <select value={office} onChange={(e) => setOffice(e.target.value)}>
              {s.offices.map((o) => (
                <option key={o.name}>{o.name}</option>
              ))}
            </select>
          </label>
        )}
        {pick && (
          <label>
            Member
            <select value={who} onChange={(e) => setWho(e.target.value)}>
              <option value="">Choose</option>
              {s.members.map((m) => (
                <option key={m.who} value={m.who}>
                  {name(m.who)}
                </option>
              ))}
            </select>
          </label>
        )}
        {!pick && tag !== "Vacate" && tag !== "Mandate" && (
          <label>
            {tag === "Spend" ? "Receiver" : tag === "Admit" ? "Their Stellar address" : "Contract address"}
            <input value={who} onChange={(e) => setWho(e.target.value)} autoComplete="off" spellCheck={false} />
          </label>
        )}
        {(tag === "Spend" || tag === "Mandate") && (
          <label>
            {tag === "Spend" ? "Amount in USDC" : "Most in one payment, USDC"}
            <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" />
          </label>
        )}
        {tag === "Mandate" && (
          <label>
            Most every {lasting(s.rules.period)}, USDC
            <input value={period} onChange={(e) => setPeriod(e.target.value)} inputMode="decimal" />
          </label>
        )}
        {tag === "ElectAdjourned" && (
          <p className="small">
            Only for an office nobody holds. Two yes votes are enough if more are not against, after a longer notice of{" "}
            {lasting(s.rules.adjourned_notice)}.
          </p>
        )}
        <Problem>{wrong}</Problem>
        <button className="btn alt" disabled={busy}>
          Call the vote
        </button>
      </form>
    </details>
  );
}

function PayDues({ busy, name, pay }: { busy: boolean; name: string; pay(amount: bigint): void }) {
  const [amount, setAmount] = useState("5");
  const [wrong, setWrong] = useState("");
  return (
    <form
      className="row dues"
      onSubmit={(e) => {
        e.preventDefault();
        try {
          setWrong("");
          if (!units(amount)) throw new Error("The amount must be more than zero");
          pay(units(amount));
        } catch (err) {
          setWrong((err as Error).message);
        }
      }}
    >
      <label htmlFor="dues">Pay {name === "You" ? "your" : `${name}'s`} dues, USDC</label>
      <input id="dues" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" />
      <button className="btn alt" disabled={busy}>
        Pay dues
      </button>
      <Problem>{wrong}</Problem>
    </form>
  );
}
