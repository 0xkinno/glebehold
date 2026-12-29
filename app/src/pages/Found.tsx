import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Address, Keypair, Operation, found, sharedAccount, units, type Person } from "glebehold-client";
import { NETS, chain, feeAccount, lasting, registry, said, short } from "../lib/net";
import { useKept } from "../lib/kept";
import { joins, useSession } from "../lib/session";
import { AcceptScene } from "../art/Scenes";
import { Copy, Problem, Spinner } from "../parts/Bits";

const DAY = 86_400n;
const NOTICES = [
  ["60", "1 minute (to try it out)"],
  ["3600", "1 hour"],
  ["259200", "3 days"],
  ["604800", "7 days"],
] as const;
/** Each notice comes with a longer one, for filling an empty seat when too few people answer. */
const LATER: Record<string, bigint> = {
  "60": 300n,
  "3600": DAY,
  "259200": 30n * DAY,
  "604800": 60n * DAY,
};
const TERMS = [
  ["180", "6 months"],
  ["365", "1 year"],
  ["730", "2 years"],
] as const;
const START = [
  { name: "treasurer", one: "100", period: "250" },
  { name: "chair", one: "0", period: "0" },
  { name: "secretary", one: "0", period: "0" },
];

/** A form of its own for each account and network it is opened from. */
export default function Found() {
  const [params] = useSearchParams();
  return <Form key={params.toString()} />;
}

function Form() {
  const { me: person, ask, meet, neighbours } = useSession();
  const go = useNavigate();
  // Coming from an account that several people already share: they are the members.
  const [params] = useSearchParams();
  const from = params.get("from") ?? "";
  const on = params.get("on") === "testnet" ? "testnet" : "public";
  const me = from ? null : person;
  const [name, setName] = useKept(`${from}${on}name`, "");
  const [members, setMembers] = useKept<{ label: string; address: string }[]>(`${from}${on}members`, []);
  const [adding, setAdding] = useState("");
  const [offices, setOffices] = useKept(
    `${from}${on}offices`,
    START.map((o) => ({ ...o, holder: "" })),
  );
  const [joint, setJoint] = useKept("joint", "400");
  const [notice, setNotice] = useState<string>("60");
  const [quorum, setQuorum] = useState(50);
  const [term, setTerm] = useState<string>("365");
  const [busy, setBusy] = useState("");
  const [wrong, setWrongAt] = useState({ text: "", at: "" });
  const [ownKey, setOwnKey] = useState(false);
  useEffect(() => {
    if (!from) return;
    let here = true;
    sharedAccount(from, NETS[on]).then(
      (a) => {
        if (!here) return;
        // The account's own key is a signer too, but its address is the shared account:
        // it cannot vote or pay alone, so that person needs an address of their own.
        const alone = (s: { key: string; weight: number }) => s.key !== from || s.weight >= a.needed;
        setOwnKey(!a.signers.every(alone));
        if (!members.length)
          setMembers(
            a.signers
              .filter(alone)
              .map((s, i) => ({
                label: neighbours.find((n) => n.address === s.key)?.name ?? `Signer ${i + 1}`,
                address: s.key,
              }))
              .sort((x, y) => x.label.localeCompare(y.label)),
          );
      },
      (e) => here && setWrongAt({ text: said(e), at: "member" }),
    );
    return () => {
      here = false;
    };
    // Once: after that the list is the visitor's to change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, on]);
  /** Say what is wrong next to the field it is about, and go there. */
  const setWrong = (text: string, at = "") => {
    setWrongAt({ text, at });
    if (at) document.getElementById(at)?.focus();
  };
  const near = (at: string) => <Problem>{wrong.at === at && wrong.text}</Problem>;
  const seats = () =>
    offices.flatMap((o): [string, string][] => (all.some((m) => m.address === o.holder) ? [[o.name, o.holder]] : []));
  const all = me ? [{ label: "You", address: joins(me) }, ...members] : members;

  const add = () => {
    const a = adding.trim();
    setWrong("");
    try {
      Address.fromString(a);
    } catch {
      return setWrong("That is not a Stellar address. It starts with G or C.", "member");
    }
    if (all.some((m) => m.address === a)) return setWrong("This person is already on the list.", "member");
    setMembers([...members, { label: `Member ${all.length + 1}`, address: a }]);
    setAdding("");
  };
  const makeTest = async () => {
    setBusy("Making two test members");
    setWrong("");
    try {
      const made = [0, 1].map((i) => ({ name: `Test member ${members.length + i + 1}`, k: Keypair.random() }));
      await chain.classic(
        made.map((x) => Operation.createAccount({ destination: x.k.publicKey(), startingBalance: "20" })),
        [await feeAccount()],
      );
      meet(made.map((x) => ({ name: x.name, address: x.k.publicKey(), secret: x.k.secret() })));
      setMembers([...members, ...made.map((x) => ({ label: x.name, address: x.k.publicKey() }))]);
    } catch (e) {
      setWrong(said(e));
    } finally {
      setBusy("");
    }
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setWrong("");
    if (!me && !from) return ask();
    if (!name.trim()) return setWrong("Give the club a name.", "club-name");
    if (all.length < 3) return setWrong("A club needs at least three members.", "member");
    if (new TextEncoder().encode(name.trim()).length > 64) return setWrong("That name is too long.", "club-name");
    for (const [id, text] of [
      ...offices.flatMap((o) => [
        [`${o.name}-one`, o.one],
        [`${o.name}-period`, o.period],
      ]),
      ["joint", joint],
    ])
      try {
        units(text!);
      } catch (err) {
        return setWrong((err as Error).message, id);
      }
    const over = offices.find((o) => units(o.one) > units(o.period));
    if (over) return setWrong("One payment cannot be more than the total for 30 days.", `${over.name}-one`);
    if (!seats().length)
      return setWrong(
        "Choose who holds at least one office. Until then nobody can pay without a vote.",
        "treasurer-by",
      );
    try {
      if (me?.seat) {
        setBusy("Opening your seat account. If your wallet asks, approve it there");
        await me.seat.open();
      }
      setBusy("Founding the club");
      // Someone who signs as a contract account, with a passkey or a seat, has the fee account press the button.
      const founder: Person =
        me && !me.seat && ("keypair" in me.person || "signTransaction" in me.person)
          ? me.person
          : await feeAccount().then((keypair) => ({ address: keypair.publicKey(), keypair }));
      const r = await found(chain, registry, founder, {
        name: name.trim(),
        members: all.map((m) => m.address),
        rules: {
          notice: BigInt(notice),
          adjourned_notice: LATER[notice]!,
          window: 7n * DAY,
          quorum_bps: quorum * 100,
          term: BigInt(term) * DAY,
          period: 30n * DAY,
          joint_limit: units(joint),
        },
        offices: offices.map((o) => ({ name: o.name, per_payment: units(o.one), per_period: units(o.period) })),
        first: seats(),
      });
      setName("");
      setMembers([]);
      setOffices(START.map((o) => ({ ...o, holder: "" })));
      go(from && on === "testnet" ? `/move?from=${from}&to=${r.club.address}` : `/club/${r.club.address}`);
    } catch (err) {
      setWrong(
        /BadRules|#21/.test(String((err as { detail?: string }).detail))
          ? "The club did not accept these rules. Check that no limit for one payment is higher than the limit per period."
          : said(err),
      );
    } finally {
      setBusy("");
    }
  };
  const set = (i: number, patch: object) => setOffices(offices.map((o, k) => (k === i ? { ...o, ...patch } : o)));

  return (
    <main id="main" className="wrap page">
      <header className="lead with-art">
        <div>
          <h1>{from ? "Give this account seats" : "Start a club"}</h1>
          {from && (
            <p className="notice">
              The people who sign for <code>{short(from, 6)}</code> are filled in as members.{" "}
              {on === "testnet"
                ? "Name the offices, then move the money in."
                : "That account is on the main network and Glebehold runs on the test network, so this is a rehearsal. No money moves."}
            </p>
          )}
          {ownKey && !members.some((x) => x.address === from) && (
            <p className="notice">
              One signer is the shared account’s own key. In a club that address could not act alone, because it needs
              the others’ signatures. Add that person below with a wallet address of their own.
            </p>
          )}
          <p>
            Set who belongs, which offices there are and how much each may send. After founding, only a vote of the
            members can change it. We cannot, and neither can the officers.
          </p>
        </div>
        <AcceptScene />
      </header>
      <form className="form found" onSubmit={submit}>
        <section>
          <h2>The club</h2>
          <label>
            Name
            <input
              id="club-name"
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              placeholder="Club San Miguel"
            />
          </label>
          {name.length === 60 && <p className="small">A name can have 60 characters.</p>}
          {near("club-name")}
        </section>
        <section>
          <h2>Members</h2>
          {!me && !from && (
            <p>
              Connect first, so you are a member yourself.{" "}
              <button type="button" className="btn small" onClick={ask}>
                Connect
              </button>
            </p>
          )}
          <ul className="roll">
            {all.map((m) => (
              <li key={m.address}>
                <b>{m.label}</b>
                <Copy text={m.address} />
                {m.label !== "You" && (
                  <button
                    type="button"
                    className="quiet"
                    onClick={() => {
                      setMembers(members.filter((x) => x !== m));
                      setOffices(offices.map((o) => (o.holder === m.address ? { ...o, holder: "" } : o)));
                    }}
                  >
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ul>
          <div className="row">
            <label htmlFor="member" className="sr">
              Stellar address of a member
            </label>
            <input
              id="member"
              value={adding}
              onChange={(e) => setAdding(e.target.value)}
              placeholder="G… or C…"
              autoComplete="off"
              spellCheck={false}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  add();
                }
              }}
            />
            <button type="button" className="btn alt" onClick={add}>
              Add
            </button>
          </div>
          {near("member")}
          <button type="button" className="quiet" disabled={!!busy} onClick={makeTest}>
            Add two test members for me
          </button>
        </section>
        <section>
          <h2>Offices</h2>
          {offices.map((o, i) => (
            <fieldset className="office" key={o.name}>
              <legend>{o.name}</legend>
              <label>
                Held first by
                <select
                  id={`${o.name}-by`}
                  value={all.some((m) => m.address === o.holder) ? o.holder : ""}
                  onChange={(e) => set(i, { holder: e.target.value })}
                >
                  <option value="">Nobody yet</option>
                  {all.map((m) => (
                    <option key={m.address} value={m.address}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
              {me?.kind === "wallet" && o.holder === joins(me) && (
                <p className="small">
                  {me.seat
                    ? "Your wallet signs for this office. It will show each payment in words: how much, to whom and from which club."
                    : "This wallet can vote and take the seat, but it cannot sign payments for an office. To pay bills, use Varial or a passkey."}
                </p>
              )}
              {near(`${o.name}-by`)}
              <label>
                Alone, per payment
                <input
                  id={`${o.name}-one`}
                  value={o.one}
                  inputMode="decimal"
                  onChange={(e) => set(i, { one: e.target.value })}
                />
              </label>
              <label>
                Alone, per 30 days
                <input
                  id={`${o.name}-period`}
                  value={o.period}
                  inputMode="decimal"
                  onChange={(e) => set(i, { period: e.target.value })}
                />
              </label>
              {near(`${o.name}-one`)}
              {near(`${o.name}-period`)}
            </fieldset>
          ))}
          <label>
            Two officers together, per 30 days
            <input id="joint" value={joint} inputMode="decimal" onChange={(e) => setJoint(e.target.value)} />
          </label>
          {near("joint")}
        </section>
        <section>
          <h2>Votes</h2>
          <div className="thirds">
            <label>
              Notice before a vote takes effect
              <select value={notice} onChange={(e) => setNotice(e.target.value)}>
                {NOTICES.map(([v, t]) => (
                  <option key={v} value={v}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Members who must vote
              <select value={quorum} onChange={(e) => setQuorum(Number(e.target.value))}>
                {[34, 50, 67].map((q) => (
                  <option key={q} value={q}>
                    {q}%
                  </option>
                ))}
              </select>
            </label>
            <label>
              Length of a term
              <select value={term} onChange={(e) => setTerm(e.target.value)}>
                {TERMS.map(([v, t]) => (
                  <option key={v} value={v}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="small">
            Members who have died or left still count until the others vote them out. If you expect to lose touch with
            people, choose the lower figure. Money, members and limits always take more than half of everyone.
          </p>
          <p className="small">
            If a seat is empty and too few people answer, any two members can still fill it after a longer notice of{" "}
            {lasting(LATER[notice]!)}.
          </p>
        </section>
        {near("")}
        <button className="btn" disabled={!!busy}>
          {busy ? (
            <>
              <Spinner />
              {busy}
            </>
          ) : me || from ? (
            "Found the club"
          ) : (
            "Connect and found the club"
          )}
        </button>
      </form>
    </main>
  );
}
