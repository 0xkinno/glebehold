import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Club, clubCount, clubsFrom, money } from "glebehold-client";
import { chain, registry, said, short } from "../lib/net";
import { useSession } from "../lib/session";
import { MinuteBook } from "../art/Scenes";
import { Problem, Spinner } from "../parts/Bits";

interface Row {
  address: string;
  name: string;
  members: number;
  number: number;
  balance: bigint;
  mine: boolean;
}

/** Clubs founded through the registry, newest first. */
export default function ClubsPage() {
  const { me, neighbours } = useSession();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [total, setTotal] = useState(0);
  const [wrong, setWrong] = useState("");
  const [address, setAddress] = useState("");
  const go = useNavigate();

  useEffect(() => {
    let on = true;
    (async () => {
      const n = await clubCount(chain, registry);
      const recent = (await clubsFrom(chain, registry, Math.max(1, n - 11), 12)).reverse();
      const list = await Promise.all(
        recent.map(async (a, i) => {
          const s = await new Club(chain, a).state();
          const known = [me?.address, me?.seat?.address, ...neighbours.map((p) => p.address)];
          return {
            address: a,
            name: s.name,
            members: s.roll,
            number: n - i,
            balance: s.balance,
            mine: s.members.some((m) => known.includes(m.who)),
          };
        }),
      );
      if (on) {
        setTotal(n);
        setRows(list);
      }
    })().catch((e) => on && setWrong(said(e)));
    return () => {
      on = false;
    };
  }, [me, neighbours]);

  const open = (e: FormEvent) => {
    e.preventDefault();
    if (/^C[A-Z2-7]{55}$/.test(address.trim())) go(`/club/${address.trim()}`);
    else setWrong("A club's address starts with C and has 56 characters.");
  };
  return (
    <main id="main" className="wrap page">
      <header className="lead with-art">
        <div>
          <h1>Clubs</h1>
          <p>
            Every club founded through our registry on the test network. Most of these are test runs, including our own
            unattended ones.
          </p>
          <div className="cta">
            <Link className="btn" to="/found">
              Start a club
            </Link>
          </div>
        </div>
        <MinuteBook />
      </header>
      <form className="checker" onSubmit={open}>
        <label htmlFor="club">Open a club by its address</label>
        <div className="row">
          <input
            id="club"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="C…"
            autoComplete="off"
            spellCheck={false}
          />
          <button className="btn alt">Open</button>
        </div>
      </form>
      <Problem>{wrong}</Problem>
      {!rows && !wrong && (
        <p role="status">
          <Spinner /> Reading the registry
        </p>
      )}
      {rows && (
        <>
          <h2>Newest of {total}</h2>
          <ul className="club-list">
            {rows.map((r) => (
              <li key={r.address}>
                <Link to={`/club/${r.address}`}>
                  <strong>{r.name}</strong>
                  <span>No. {r.number}</span>
                  <span>
                    {r.members} members, {money(r.balance)} USDC
                  </span>
                  <code>{short(r.address)}</code>
                  {r.mine && <b>You are in this club</b>}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
