import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Club,
  Keypair,
  UNIT,
  buildMove,
  isClub,
  mergeMoves,
  money,
  readMove,
  sharedAccount,
  signedBy,
  trimMove,
  type ClubState,
  type Shared,
} from "glebehold-client";
import { NETS, chain, lasting, registry, short } from "../lib/net";
import { useKept } from "../lib/kept";
import { useSession } from "../lib/session";
import { because } from "../lib/words";
import { KeyRing } from "../art/Scenes";
import { Copy, Problem, Spinner, TxLink } from "../parts/Bits";

type Stage = "test" | "rest";
interface Done {
  stage: Stage;
  /** In the smallest unit, as text so it can be kept. */
  amount: string;
  hash: string;
}

/** The transaction kept on this device, if it is still the one this page shows. */
function open(code: string, from: string, to: string) {
  try {
    return code ? readMove(chain, code, from, to) : null;
  } catch {
    return null;
  }
}

/** Move the money of an account several people share into the club they have just founded. */
export default function Move() {
  const [params] = useSearchParams();
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const { me, neighbours } = useSession();
  const [account, setAccount] = useState<Shared | null>(null);
  const [club, setClub] = useState<ClubState | null>(null);
  const [genuine, setGenuine] = useState(false);
  // Signatures can take a day to collect, so they survive a reload and closing the page.
  const [code, setCode] = useKept(`move.${from}.${to}`, "", localStorage);
  const [paste, setPaste] = useState("");
  const [busy, setBusy] = useState("");
  const [wrong, setWrong] = useState("");
  const [done, setDone] = useKept<Done[]>(`moved.${from}.${to}`, [], localStorage);

  const load = useCallback(async () => {
    const [a, s, ok] = await Promise.all([
      sharedAccount(from, NETS.testnet),
      new Club(chain, to).state(),
      isClub(chain, registry, to),
    ]);
    setAccount(a);
    setClub(s);
    setGenuine(ok);
  }, [from, to]);
  // A payment that has just arrived is news. Show it from the top.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [done.length]);
  useEffect(() => {
    if (!from || !to) return;
    load().catch((e) => setWrong(because(e, to)));
  }, [load, to]);

  const stage: Stage = done.length ? "rest" : "test";
  const amount = !account ? 0n : stage === "test" && account.usdc > 2n * UNIT ? UNIT : account.usdc;
  const finished = done.length > 0 && account?.usdc === 0n;

  const attempt = async (label: string, work: () => Promise<void>) => {
    setBusy(label);
    setWrong("");
    try {
      await work();
    } catch (e) {
      setWrong(because(e, to));
    } finally {
      setBusy("");
    }
  };

  if (!from || !to)
    return (
      <main id="main" className="wrap page">
        <header className="lead">
          <h1>Move a shared account’s money</h1>
          <p>Start by checking the account. The next steps bring you back here.</p>
          <Link className="btn" to="/check">
            Check an account
          </Link>
        </header>
      </main>
    );
  if (!account || !club || !genuine)
    return (
      <main id="main" className="wrap page">
        <header className="lead">
          <h1>{wrong || (club && !genuine) ? "This move cannot be made" : "Reading both accounts"}</h1>
          {wrong || (club && !genuine) ? (
            <>
              <Problem>
                {wrong || "The receiving contract did not come from our registry, so nothing should be sent there."}
              </Problem>
              <Link className="btn alt" to="/check">
                Check an account
              </Link>
            </>
          ) : (
            <p role="status">
              <Spinner /> One moment
            </p>
          )}
        </header>
      </main>
    );

  if (finished)
    return (
      <main id="main" className="wrap page move">
        <header className="lead">
          <h1>The money is in the club</h1>
          <p>
            {done.map((d) => (
              <span key={d.hash}>
                {money(BigInt(d.amount))} USDC{d.stage === "test" && " as a test"}:{" "}
                <TxLink hash={d.hash}>transaction</TxLink>.{" "}
              </span>
            ))}
          </p>
        </header>
        <div className="before-after">
          <section>
            <h2>Before</h2>
            <KeyRing
              total={account.fragility.signers}
              lost={Math.min(account.fragility.toLoseControl, account.fragility.signers)}
            />
            <p className="big">
              {account.fragility.toLoseControl === 0
                ? "Nobody could change who controls it."
                : `Could lose ${account.fragility.toLoseControl - 1} ${account.fragility.toLoseControl === 2 ? "person" : "people"}.`}
            </p>
            {account.fragility.toLoseControl > 0 && (
              <p>After {account.fragility.toLoseControl}, nobody could change who controls it.</p>
            )}
          </section>
          <section>
            <h2>Now</h2>
            <KeyRing total={club.roll} lost={club.roll - 1} />
            <p className="big">
              Can lose {club.roll - 2} {club.roll === 3 ? "person" : "people"} and still fill a seat.
            </p>
            {club.roll - 1 <= account.fragility.toLoseControl && (
              <p>
                No better than before yet. Add members: each one is one more the club can lose, and a member without an
                office cannot spend.
              </p>
            )}
            <p>
              By vote after {lasting(club.rules.notice)}. If too few answer, any two can fill an empty seat after{" "}
              {lasting(club.rules.adjourned_notice)}. A seat empties by itself when its term ends.
            </p>
          </section>
        </div>
        <Link className="btn" to={`/club/${to}`}>
          Open {club.name}
        </Link>
      </main>
    );

  const read = open(code, from, to);
  const late = !!read && Number(read.tx.timeBounds?.maxTime ?? 0) < Date.now() / 1000;
  const signed = read ? signedBy(read.tx, account.signers) : { keys: [], weight: 0 };
  const enough = signed.weight >= account.needed;
  const equal = account.signers.every((s) => s.weight === 1);
  const local = (key: string) => neighbours.find((n) => n.address === key);
  const label = (key: string, i: number) => local(key)?.name ?? `Signer ${i + 1}`;
  const sign = (key: string) =>
    attempt("Signing", async () => {
      const n = local(key);
      if (n) {
        const { tx } = readMove(chain, code, from, to);
        tx.sign(Keypair.fromSecret(n.secret));
        return setCode(tx.toXDR());
      }
      if (me?.address !== key) return;
      if ("keypair" in me.person) {
        const { tx } = readMove(chain, code, from, to);
        tx.sign(me.person.keypair);
        return setCode(tx.toXDR());
      }
      if ("signTransaction" in me.person) add(await me.person.signTransaction(code));
    });
  const add = (text: string) => {
    readMove(chain, text, from, to);
    setCode(mergeMoves(chain, code, text));
  };
  const send = () =>
    attempt("Sending", async () => {
      const { tx, amount: sum } = readMove(chain, code, from, to);
      const r = await chain.submit(trimMove(tx, account.signers, account.needed));
      setCode("");
      setDone([...done, { stage, amount: sum.toString(), hash: r.hash }]);
      // If the network cannot be read right now, what was sent is still known.
      setAccount({ ...account, usdc: account.usdc - sum });
      await load().catch(() => {});
    });

  return (
    <main id="main" className="wrap page move">
      <header className="lead">
        <h1>Move the money in</h1>
        <p>
          The people who share the old account approve this the way they always do.{" "}
          {equal
            ? `It takes ${account.needed} of its ${account.signers.length} signers`
            : `Their signatures must add up to a weight of ${account.needed}`}
          , and each signature is checked here before anything is sent.
        </p>
      </header>
      <dl className="move-facts">
        <div>
          <dt>From</dt>
          <dd>
            <code className="whole">{from}</code>
          </dd>
        </div>
        <div>
          <dt>To</dt>
          <dd>
            {club.name}
            <br />
            <code className="whole">{to}</code>
          </dd>
        </div>
        <div>
          <dt>Network</dt>
          <dd>Stellar test network</dd>
        </div>
        <div>
          <dt>Amount</dt>
          <dd>
            <strong>{money(amount)} USDC</strong>
            {stage === "test" &&
              amount < account.usdc &&
              ` first, as a test. Then the other ${money(account.usdc - amount)}.`}
            {stage === "rest" && ", all that is left"}
          </dd>
        </div>
      </dl>
      {done.map((d) => (
        <p className="notice good" key={d.hash}>
          The test arrived: {money(BigInt(d.amount))} USDC. <TxLink hash={d.hash}>transaction</TxLink>
        </p>
      ))}
      <Problem>{wrong}</Problem>
      {account.usdc === 0n ? (
        <p className="notice">This account holds no USDC, so there is nothing to move.</p>
      ) : !read ? (
        <button
          type="button"
          className="btn"
          disabled={!!busy}
          onClick={() => attempt("Preparing", async () => setCode(await buildMove(chain, from, to, amount)))}
        >
          {busy ? (
            <>
              <Spinner />
              {busy}
            </>
          ) : stage === "test" && amount < account.usdc ? (
            `Prepare the test of ${money(amount)} USDC`
          ) : (
            `Prepare the move of ${money(amount)} USDC`
          )}
        </button>
      ) : (
        <section>
          <h2>{enough ? "Everyone needed has signed" : `Signed: ${signed.weight} of ${account.needed}`}</h2>
          <ul className="roll">
            {account.signers.map((s, i) => (
              <li key={s.key}>
                <b>{label(s.key, i)}</b>
                <code>{short(s.key, 6)}</code>
                {signed.keys.includes(s.key) ? (
                  <span className="yes">Signed</span>
                ) : local(s.key) || me?.address === s.key ? (
                  <button
                    type="button"
                    className="btn alt small"
                    disabled={!!busy || enough}
                    onClick={() => sign(s.key)}
                  >
                    Sign as {label(s.key, i)}
                  </button>
                ) : (
                  <span className="small">Signs in their own wallet</span>
                )}
              </li>
            ))}
          </ul>
          <button type="button" className="btn" disabled={!enough || late || !!busy} onClick={send}>
            {busy ? (
              <>
                <Spinner />
                {busy}
              </>
            ) : (
              `Send ${money(read.amount)} USDC to the club`
            )}
          </button>
          {late && <p className="notice">This transaction was good for a day, and that day is over.</p>}
          <button type="button" className="quiet" disabled={!!busy} onClick={() => setCode("")}>
            Throw it away and prepare a new one
          </button>
          <details>
            <summary>Someone signs on another device</summary>
            <div className="form">
              <p>
                Send them this transaction. Any Stellar wallet that signs transactions can open it. It works for a day,
                as long as the account sends nothing else meanwhile.
              </p>
              <Copy text={code} label={`${code.slice(0, 18)}…`} what="transaction" />
              <label>
                Paste the signed copy they send back
                <textarea rows={3} value={paste} onChange={(e) => setPaste(e.target.value)} spellCheck={false} />
              </label>
              <button
                type="button"
                className="btn alt"
                disabled={!paste.trim() || !!busy}
                onClick={() =>
                  attempt("Checking", async () => {
                    add(paste);
                    setPaste("");
                  })
                }
              >
                Add their signature
              </button>
            </div>
          </details>
        </section>
      )}
    </main>
  );
}
