import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Club,
  clubsFrom,
  clubCount,
  functionsOf,
  giveTo,
  givesAway,
  handoverCall,
  isClub,
  makeOfficeAddress,
  powerOf,
  OfficeAddress,
  Operation,
  type ClubState,
  type Officer,
} from "glebehold-client";
import { chain, feeAccount, registry, short } from "../lib/net";
import { keepOffice } from "../lib/offices";
import { usePeople } from "../lib/people";
import { because } from "../lib/words";
import { useSession } from "../lib/session";
import { AcceptScene } from "../art/Scenes";
import { Copy, Problem, Spinner, TxLink } from "../parts/Bits";

const CONTRACT = /^C[A-Z2-7]{55}$/;
/** No more than this many calls fit on the list, because each one is checked at every use. */
const MOST = 20;
/** Calls that only answer a question, by their usual names. Nobody needs a power to make them. */
const QUESTION =
  /^(admin|owner|name|symbol|decimals|balance|allowance|authorized|total_supply|paused|(get|is|has|query|view)_.*)$/;

export default function Give() {
  const [params] = useSearchParams();
  const at = params.get("contract") ?? "";
  if (!CONTRACT.test(at))
    return (
      <main id="main" className="wrap page">
        <header className="lead">
          <h1>Give a contract's power to an office</h1>
          <p>Start by checking the contract. Then the button there brings you back here.</p>
          <Link className="btn" to="/check">
            Check a contract
          </Link>
        </header>
      </main>
    );
  return <Steps key={at} at={at} />;
}

type About = { power: Awaited<ReturnType<typeof powerOf>>; can: Awaited<ReturnType<typeof functionsOf>> };
interface Made {
  club: string;
  name: string;
  office: string;
  address: string;
}

function Steps({ at }: { at: string }) {
  const { me, ask } = useSession();
  const people = usePeople();
  const [about, setAbout] = useState<About | null>(null);
  const [mine, setMine] = useState<ClubState[]>([]);
  const [clubText, setClubText] = useState("");
  const [club, setClub] = useState<ClubState | null>(null);
  const [office, setOffice] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [made, setMade] = useState<Made | null>(null);
  const [given, setGiven] = useState("");
  const [accepted, setAccepted] = useState("");
  const [busy, setBusy] = useState("");
  const [wrong, setWrong] = useState("");

  useEffect(() => {
    Promise.all([powerOf(chain, at), functionsOf(chain, at)]).then(
      ([power, can]) => {
        setAbout({ power, can });
        setPicked(can.functions.some((f) => f.name === "mint") ? ["mint"] : []);
      },
      (e) => setWrong(because(e, at)),
    );
  }, [at]);

  // Clubs that somebody in this browser belongs to, among the newest.
  const known = people.map((p) => p.address).join();
  useEffect(() => {
    if (!known) return;
    let here = true;
    (async () => {
      const n = await clubCount(chain, registry);
      const recent = await clubsFrom(chain, registry, Math.max(1, n - 11), 12);
      const all = await Promise.all(recent.reverse().map((a) => new Club(chain, a).state()));
      if (here) setMine(all.filter((s) => s.members.some((m) => known.includes(m.who))).slice(0, 4));
    })().catch(() => {}); // only a shortcut: the address can always be pasted
    return () => {
      here = false;
    };
  }, [known]);

  const choose = async (text: string) => {
    setClubText(text);
    setClub(null);
    setWrong("");
    if (!CONTRACT.test(text)) return;
    try {
      if (!(await isClub(chain, registry, text))) throw new Error("That club did not come from our registry.");
      const s = await new Club(chain, text).state();
      setClub(s);
      setOffice(s.offices[0]!.name);
    } catch (e) {
      setWrong(because(e, text));
    }
  };

  const step = useMemo(() => about && handoverCall(about.can.functions), [about]);
  const holder = about?.power?.holder ?? null;
  const admin = people.find((p) => p.address === holder);
  const seated = club?.offices.find((o) => o.name === (made?.office ?? office))?.acting;
  const officer = people.find((p) => p.address === seated);
  const done = given && (!step?.accept || accepted);

  const go = async (label: string, work: () => Promise<void>) => {
    setBusy(label);
    setWrong("");
    try {
      await work();
    } catch (e) {
      setWrong(because(e, club?.address ?? at, made ? [made.address] : []));
    } finally {
      setBusy("");
    }
  };
  const create = (e: FormEvent) => {
    e.preventDefault();
    if (!club) return setWrong("Choose a club first.");
    const calls = [...picked, ...(step?.accept ? [step.accept] : [])];
    if (calls.length > MOST) return setWrong(`Choose at most ${MOST} calls.`);
    void go("Creating the office address", async () => {
      const { seat } = await makeOfficeAddress(chain, await feeAccount(), {
        body: club.address,
        office,
        locks: calls.map((call) => ({ contract: at, call })),
      });
      keepOffice(club.address, seat.address);
      setMade({ club: club.address, name: club.name, office, address: seat.address });
    });
  };
  const give = () =>
    go("Giving it the power", async () => {
      const op = await giveTo(chain, at, step!, made!.address);
      const r = await new Club(chain, at).act(op, admin!.person, { payer: await feeAccount() });
      setGiven(r.hash);
    });
  const accept = () =>
    go("Accepting", async () => {
      const op = Operation.invokeContractFunction({ contract: at, function: step!.accept!, args: [] });
      const r = await new OfficeAddress(chain, made!.address).use(op, officer!.person as Officer, await feeAccount());
      setAccepted(r.hash);
    });

  const cannot =
    about &&
    (!holder
      ? "This contract does not name an admin or owner that we can read, so there is nothing to give."
      : !step
        ? "This contract has no call we know for changing its admin or owner."
        : null);
  return (
    <main id="main" className="wrap page give">
      <header className="lead with-art">
        <div>
          <h1>Give this contract's power to an office</h1>
          <p>
            The contract is not changed. It gets one address as its admin, and that address obeys whoever the members
            elect. Test network only.
          </p>
          <Copy text={at} label={short(at, 8)} what="contract address" />
        </div>
        <AcceptScene />
      </header>
      {!about && !wrong && (
        <p role="status">
          <Spinner /> Reading the contract
        </p>
      )}
      <Problem>{cannot}</Problem>
      {about && !cannot && (
        <>
          <section>
            <h2>1. Choose the office</h2>
            {made ? (
              <p>
                The {made.office} of {made.name} now has an address:{" "}
                <Copy text={made.address} label={short(made.address, 8)} what="office address" />
              </p>
            ) : (
              <form className="form" onSubmit={create}>
                {mine.length > 0 && (
                  <div className="cta">
                    {mine.map((s) => (
                      <button
                        type="button"
                        className="btn alt small"
                        key={s.address}
                        onClick={() => choose(s.address)}
                        aria-pressed={club?.address === s.address}
                      >
                        {s.name}
                      </button>
                    ))}
                  </div>
                )}
                <label>
                  Club address
                  <input
                    value={clubText}
                    onChange={(e) => choose(e.target.value.trim())}
                    placeholder="C…"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </label>
                <p className="small">
                  No club yet? <Link to="/found">Start one</Link>.
                </p>
                {club && (
                  <label>
                    Office in {club.name}
                    <select value={office} onChange={(e) => setOffice(e.target.value)}>
                      {club.offices.map((o) => (
                        <option key={o.name}>{o.name}</option>
                      ))}
                    </select>
                  </label>
                )}
                <fieldset>
                  <legend>What may the holder do alone?</legend>
                  <p className="small">
                    Everything you leave out needs a vote on the exact call. This list cannot be changed later. A call
                    on it can be used without limit while in office.
                  </p>
                  {about.can.functions
                    .filter((f) => !givesAway(f.name) && !QUESTION.test(f.name) && f.name !== step!.accept)
                    .map((f) => (
                      <label className="check" key={f.name}>
                        <input
                          type="checkbox"
                          checked={picked.includes(f.name)}
                          onChange={(e) =>
                            setPicked(e.target.checked ? [...picked, f.name] : picked.filter((x) => x !== f.name))
                          }
                        />
                        <code>{f.name}</code>
                      </label>
                    ))}
                  <p className="small never">
                    {about.can.functions
                      .filter((f) => givesAway(f.name))
                      .map((f) => (
                        <code key={f.name}>{f.name}</code>
                      ))}{" "}
                    can give the power away, so one person can never make them alone. They always need a vote.
                  </p>
                </fieldset>
                <button className="btn" disabled={!!busy || !club}>
                  {busy ? (
                    <>
                      <Spinner /> {busy}
                    </>
                  ) : (
                    "Create the office address"
                  )}
                </button>
              </form>
            )}
          </section>
          {made && (
            <section>
              <h2>2. The present admin signs</h2>
              {given ? (
                <p>
                  Signed. <TxLink hash={given}>transaction</TxLink>
                </p>
              ) : (
                <>
                  <p>
                    <code>{step!.name}</code> hands this contract's power from{" "}
                    <Copy text={holder!} label={short(holder!, 6)} what="present admin" /> to the new address. After
                    that, only a vote can give it to anyone else.
                  </p>
                  {admin ? (
                    <button type="button" className="btn" disabled={!!busy} onClick={give}>
                      {busy ? (
                        <>
                          <Spinner /> {busy}
                        </>
                      ) : (
                        `Sign as ${admin.name === "You" ? "the admin" : admin.name}`
                      )}
                    </button>
                  ) : (
                    <p className="notice">
                      The present admin is not signed in here.{" "}
                      {!me && (
                        <button type="button" className="quiet" onClick={ask}>
                          Connect that wallet
                        </button>
                      )}
                    </p>
                  )}
                </>
              )}
            </section>
          )}
          {given && step!.accept && (
            <section>
              <h2>3. The office accepts</h2>
              {accepted ? (
                <p>
                  Accepted. <TxLink hash={accepted}>transaction</TxLink>
                </p>
              ) : officer ? (
                <button type="button" className="btn" disabled={!!busy} onClick={accept}>
                  {busy || `Accept as ${officer.name}, ${made!.office}`}
                </button>
              ) : (
                <p>
                  This contract waits until the new owner accepts, for about a day. The {made!.office} opens the club
                  page on their own device and calls <code>{step!.accept}</code>.
                </p>
              )}
            </section>
          )}
          {done && made && (
            <p className="notice good" role="status">
              Done. This contract now obeys whoever is {made.office} of {made.name}.
            </p>
          )}
          {given && made && (
            <div className="cta">
              <Link className="btn alt" to={`/club/${made.club}?office=${made.address}`}>
                Open {made.name}
              </Link>
            </div>
          )}
        </>
      )}
      <Problem>{wrong}</Problem>
    </main>
  );
}
