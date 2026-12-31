import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Club,
  OfficeAddress,
  Operation,
  codeOf,
  functionsOf,
  givesAway,
  type ClubState,
  type Exact,
  type Keypair,
  type Officer,
  type OfficeAbout,
} from "glebehold-client";
import { chain, short } from "../lib/net";
import type { Offices } from "../lib/offices";
import type { Someone } from "../lib/people";
import type { Act } from "../pages/ClubPage";
import { Copy, Problem, Spinner } from "./Bits";

interface Shared {
  s: ClubState;
  people: Someone[];
  busy: boolean;
  act: Act;
  payer(): Promise<Keypair>;
}
/** The person who can sign for an office on this device, or null. */
function holderHere(s: ClubState, office: string, people: Someone[]): (Officer & { name: string }) | null {
  const who = s.offices.find((o) => o.name === office)?.acting;
  const p = who && people.find((x) => x.address === who);
  return p ? { ...(p.person as Officer), name: p.name } : null;
}
const callOp = ({ contract, call, args }: Exact) =>
  Operation.invokeContractFunction({ contract, function: call, args });

type Meaning =
  | { kind: "call"; seat: OfficeAbout; exact: Exact; values: string[]; fresh: boolean }
  | { kind: "contract" }
  | { kind: "unknown" }
  | { kind: "wrong" }
  | { kind: "silent" };

/** What a vote with the word Permit really allows. It never shows words that do not lead to the address voted on. */
export function Allowed({
  ballot,
  passed,
  seats,
  s,
  people,
  busy,
  act,
  payer,
}: Shared & { ballot: string; passed: boolean; seats: OfficeAbout[] | null }) {
  const [means, setMeans] = useState<Meaning | null>(null);
  useEffect(() => {
    if (!seats) return;
    let here = true;
    (async (): Promise<Meaning> => {
      for (const seat of seats) {
        const at = new OfficeAddress(chain, seat.address);
        let got;
        try {
          got = await at.asked(ballot);
        } catch (e) {
          return { kind: /does not match/.test(String(e)) ? "wrong" : "silent" };
        }
        if (got) {
          const { values, ...exact } = got;
          return { kind: "call", seat, exact, values, fresh: (await at.ballot(exact)) === ballot };
        }
      }
      return codeOf(chain, ballot).then(
        () => ({ kind: "contract" }),
        (e) => ({ kind: /no contract at this address/.test(String(e)) ? "unknown" : "silent" }),
      );
    })().then(
      (m) => here && setMeans(m),
      () => here && setMeans({ kind: "silent" }),
    );
    return () => {
      here = false;
    };
  }, [ballot, seats, passed, busy]);

  if (!means)
    return (
      <p className="small">
        <Spinner /> Reading what this allows
      </p>
    );
  if (means.kind === "unknown") return <p className="held">Nobody has said what this allows. Vote no.</p>;
  if (means.kind === "wrong")
    return <p className="held">What was written down for this vote is not what it allows. Vote no.</p>;
  if (means.kind === "silent") return <p className="held">The network did not say what this allows. Reload to ask.</p>;
  if (means.kind !== "call")
    return (
      <p>
        Let two officers use the contract <code className="whole">{ballot}</code>
      </p>
    );
  const { seat, exact, values, fresh } = means;
  const holder = holderHere(s, seat.office, people);
  return (
    <div className="allowed">
      <p>Let the {seat.office} make this exact call, once:</p>
      <dl>
        <dt>Contract</dt>
        <dd>
          <code className="whole">{exact.contract}</code>
        </dd>
        <dt>Call</dt>
        <dd>
          <code>{exact.call}</code>
          {givesAway(exact.call) && " (this can give the power over that contract to somebody else)"}
        </dd>
        <dt>Values</dt>
        <dd>
          {values.length
            ? values.map((v, i) => (
                <code className="whole" key={i}>
                  {v}
                </code>
              ))
            : "None"}
        </dd>
      </dl>
      {!fresh && <p className="small">Used. Another one needs another vote.</p>}
      {passed && fresh && holder && (
        <button
          type="button"
          className="btn small"
          disabled={busy}
          onClick={() =>
            act(`Call ${exact.call}`, async () =>
              new OfficeAddress(chain, seat.address).use(callOp(exact), holder, await payer()),
            )
          }
        >
          Make this call as {holder.name}
        </button>
      )}
      {passed && fresh && !holder && <p className="small">Allowed. The {seat.office} can make it now.</p>}
    </div>
  );
}

/** Contracts outside the club that obey one of its offices. */
export function OfficePowers({
  offices,
  ask,
  ...shared
}: Shared & { offices: Offices; ask: ((ballot: string) => Promise<{ hash: string }>) | null }) {
  const [text, setText] = useState("");
  const { s } = shared;
  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (await offices.add(text.trim())) setText("");
  };
  return (
    <section className="powers">
      <h2>Other contracts this club runs</h2>
      <p>
        An office can have an address of its own. Any Stellar contract that has it as admin or owner obeys whoever holds
        the office, and that contract is not changed.
      </p>
      {offices.seats === null ? (
        <p role="status">
          <Spinner /> Reading them from the network
        </p>
      ) : (
        <ul>
          {offices.seats.map((o) => (
            <li key={o.address}>
              <h3>{o.office}</h3>
              <Copy text={o.address} label={short(o.address, 8)} what="office address" />
              <p>
                {o.locks.length ? (
                  <>
                    Alone, the {o.office} may call{" "}
                    {o.locks.map((l, i) => (
                      <span key={i}>
                        {i > 0 && ", "}
                        <code>{l.call}</code> on {short(l.contract)}
                      </span>
                    ))}
                    . Anything else needs a vote.
                  </>
                ) : (
                  `The ${o.office} may do nothing alone. Every call needs a vote.`
                )}
              </p>
              <p className="small">
                Other members need this address to see what a vote allows.{" "}
                <Copy
                  text={`${location.origin}/club/${s.address}?office=${o.address}`}
                  label="Link for members"
                  what="link for members"
                />
              </p>
              <UseIt o={o} ask={ask} {...shared} />
            </li>
          ))}
        </ul>
      )}
      <details>
        <summary>Add an office address someone gave you</summary>
        <form className="form" onSubmit={add}>
          <label>
            Office address
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="C…"
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <button className="btn alt">Add it</button>
        </form>
      </details>
      <Problem>{offices.wrong}</Problem>
    </section>
  );
}

const PLACEHOLDER: Record<string, string> = {
  address: "G… or C…",
  muxedaddress: "G… or C…",
  bool: "yes or no",
};
const NUMBERS = /^[iu](32|64|128|256)$/;
/** One typed value, in the form the contract's own list of functions asks for. */
function value(type: string, text: string): unknown {
  const t = text.trim();
  if (!t) throw new Error("Fill in every value.");
  if (type === "bool") {
    if (!/^(yes|no)$/i.test(t)) throw new Error("Write yes or no.");
    return /^yes$/i.test(t);
  }
  if (NUMBERS.test(type)) {
    if (!/^-?\d+$/.test(t)) throw new Error("A number here is whole, without commas or points.");
    return /32$/.test(type) ? Number(t) : t;
  }
  if (/address$/.test(type)) {
    if (!/^[GC][A-Z2-7]{55}$/.test(t)) throw new Error("That is not a Stellar address.");
    return t;
  }
  if (type === "string" || type === "symbol") return t;
  throw new Error("This page cannot fill in a value of this kind.");
}

function UseIt({
  o,
  s,
  people,
  busy,
  act,
  payer,
  ask,
}: Shared & { o: OfficeAbout; ask: ((ballot: string) => Promise<{ hash: string }>) | null }) {
  const contracts = useMemo(() => [...new Set(o.locks.map((l) => l.contract))], [o]);
  const [on, setOn] = useState(contracts[0] ?? "");
  const [can, setCan] = useState<Awaited<ReturnType<typeof functionsOf>> | null>(null);
  const [call, setCall] = useState("");
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [wrong, setWrong] = useState("");
  const seat = useMemo(() => new OfficeAddress(chain, o.address), [o]);
  const valid = /^C[A-Z2-7]{55}$/.test(on);
  useEffect(() => {
    let here = true;
    setCan(null);
    if (valid)
      functionsOf(chain, on).then(
        (f) => {
          if (!here) return;
          setCan(f);
          setCall(o.locks.find((l) => l.contract === on)?.call ?? f.functions[0]?.name ?? "");
        },
        () => here && setWrong("The network did not say what this contract can do."),
      );
    return () => {
      here = false;
    };
  }, [on, valid, o]);
  const fn = can?.functions.find((f) => f.name === call);
  const alone = o.locks.some((l) => l.contract === on && l.call === call);
  const holder = holderHere(s, o.office, people);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setWrong("");
    let exact: Exact;
    try {
      const values = Object.fromEntries(fn!.inputs.map((i) => [i.name, value(i.type, typed[i.name] ?? "")]));
      exact = { contract: on, call, args: can!.args(call, values) };
    } catch (err) {
      return setWrong((err as Error).message);
    }
    if (alone) {
      if (!holder) return setWrong(`Only the ${o.office} can do this, on their own device.`);
      return void act(`Call ${call}`, async () => seat.use(callOp(exact), holder, await payer()));
    }
    if (!ask) return setWrong("Only a member can call a vote.");
    await act(`Ask the members to allow ${call}`, async () => {
      const ballot = await seat.ballot(exact);
      if (await new Club(chain, s.address).read("is_permitted", { contract: ballot }))
        throw new Error("The members have already allowed this. It is in the list of votes.");
      await seat.ask(exact, await payer());
      return ask(ballot);
    });
  };
  return (
    <details>
      <summary>Use this power</summary>
      <form className="form" onSubmit={submit}>
        <label>
          Contract
          <input
            value={on}
            onChange={(e) => setOn(e.target.value.trim())}
            list={`on-${o.address}`}
            placeholder="C…"
            autoComplete="off"
            spellCheck={false}
          />
          <datalist id={`on-${o.address}`}>
            {contracts.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        {valid && !can && !wrong && (
          <p className="small">
            <Spinner /> Reading what it can do
          </p>
        )}
        {can && (
          <label>
            Call
            <select
              value={call}
              onChange={(e) => {
                setCall(e.target.value);
                setTyped({});
              }}
            >
              {can.functions.map((f) => (
                <option key={f.name}>{f.name}</option>
              ))}
            </select>
          </label>
        )}
        {fn?.inputs.map((i) => (
          <label key={`${call}-${i.name}`}>
            {i.name.replace(/_/g, " ")}
            <input
              value={typed[i.name] ?? ""}
              onChange={(e) => setTyped({ ...typed, [i.name]: e.target.value })}
              placeholder={PLACEHOLDER[i.type] ?? ""}
              inputMode={NUMBERS.test(i.type) ? "numeric" : undefined}
              autoComplete="off"
              spellCheck={false}
            />
          </label>
        ))}
        {fn?.inputs.some((i) => /128$/.test(i.type)) && (
          <p className="small">Amounts are in the smallest unit. For most Stellar tokens, 10000000 is one token.</p>
        )}
        {fn && (
          <p className="small">
            {alone
              ? `This is on the list, so the ${o.office} may do it alone.`
              : `The ${o.office} may not do this alone. The members vote on this exact call first, and it works once.`}
          </p>
        )}
        <Problem>{wrong}</Problem>
        <button className="btn alt" disabled={busy || !fn}>
          {alone ? `Do it as ${holder?.name ?? o.office}` : "Ask the members"}
        </button>
      </form>
    </details>
  );
}
