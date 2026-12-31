import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  Club,
  OfficeAddress,
  isClub,
  makeShared,
  makeToken,
  powerOf,
  sharedAccount,
  verdict,
  type Fragility,
} from "glebehold-client";
import { KeyRing } from "../art/Scenes";
import { NETS, chain, chains, registry, said, short, type Where } from "../lib/net";
import { useSession } from "../lib/session";
import { Problem, Spinner } from "./Bits";

interface Power {
  at: string;
  on: Where;
  /** The address the contract names, how many people it can lose, or what else it is. */
  holder: string | null;
  text: ReactNode;
  canGive: boolean;
}
/** Who holds the power over a contract, as far as the contract itself says. */
async function whoRuns(at: string, on: Where): Promise<Power> {
  const found = await powerOf(chains[on], at);
  const answer = (text: ReactNode, holder: string | null = null, canGive = false) => ({
    at,
    on,
    text,
    holder,
    canGive,
  });
  if (!found) return answer("This contract does not say who its admin is, so we cannot tell who holds the power.");
  if (!found.holder) return answer("This contract says that nobody is its owner.");
  const { holder } = found;
  if (holder.startsWith("G"))
    return answer(
      <>The address this contract names as its admin: {verdict((await sharedAccount(holder, NETS[on])).fragility)}</>,
      holder,
      on === "testnet",
    );
  if (on === "testnet") {
    const about = await new OfficeAddress(chain, holder).about().catch(() => null);
    if (about && (await isClub(chain, registry, about.body))) {
      const { name } = await new Club(chain, about.body).state();
      return answer(
        <>
          The address this contract names as its admin is an office: whoever is {about.office} of{" "}
          <Link to={`/club/${about.body}?office=${holder}`}>{name}</Link>. One vote moves it.
        </>,
        holder,
      );
    }
  }
  return answer(
    "The address this contract names as its admin is another contract. Its own code decides who may sign, so we cannot count its people.",
    holder,
  );
}

export function Checker({ start = "" }: { start?: string }) {
  const { meet } = useSession();
  const [text, setText] = useState(start);
  const [where, setWhere] = useState<Where>("public");
  const [busy, setBusy] = useState("");
  const [wrong, setWrong] = useState("");
  const [answer, setAnswer] = useState<{ address: string; f: Fragility; on: Where } | null>(null);

  const [power, setPower] = useState<Power | null>(null);

  const ask = async (e: FormEvent) => {
    e.preventDefault();
    const address = text.trim().toUpperCase();
    setWrong("");
    setAnswer(null);
    setPower(null);
    if (!/^[GC][A-Z2-7]{55}$/.test(address))
      return setWrong(
        `A Stellar account starts with G, a contract with C, and both have 56 characters. This has ${address.length}.`,
      );
    await read(address, where);
  };
  const read = async (address: string, on: Where) => {
    setBusy("Reading");
    try {
      if (address.startsWith("C")) setPower(await whoRuns(address, on));
      else setAnswer({ address, on, f: (await sharedAccount(address, NETS[on])).fragility });
    } catch (err) {
      setWrong(err instanceof TypeError ? "The network cannot be reached from here." : (err as Error).message);
    } finally {
      setBusy("");
    }
  };
  const makeOne = async (what: "account" | "token") => {
    setWrong("");
    setAnswer(null);
    setPower(null);
    setBusy(`Making a test ${what}`);
    try {
      let address: string;
      if (what === "token") {
        const made = await makeToken(chain);
        address = made.address;
        meet([{ name: "The token's admin", address: made.admin.publicKey(), secret: made.admin.secret() }]);
      } else {
        const made = await makeShared(chain);
        address = made.address;
        meet(made.people.map((k, i) => ({ name: `Signer ${i + 1}`, address: k.publicKey(), secret: k.secret() })));
      }
      setText(address);
      setWhere("testnet");
      await read(address, "testnet");
    } catch (err) {
      setWrong(said(err));
      setBusy("");
    }
  };
  return (
    <div className="checker">
      <form onSubmit={ask}>
        <label htmlFor="account">Stellar account or contract</label>
        <div className="row">
          <input
            id="account"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="G… or C…"
            autoComplete="off"
            spellCheck={false}
          />
          <button className="btn" disabled={!!busy}>
            {busy ? (
              <>
                <Spinner />
                {busy}
              </>
            ) : (
              "Check it"
            )}
          </button>
        </div>
        <fieldset className="pick">
          <legend className="sr">Network</legend>
          {(["public", "testnet"] as const).map((w) => (
            <label key={w}>
              <input type="radio" name="net" checked={where === w} onChange={() => setWhere(w)} />
              {w === "public" ? "Main network" : "Test network"}
            </label>
          ))}
        </fieldset>
      </form>
      <p className="small">
        No account at hand?{" "}
        <button type="button" className="quiet" disabled={!!busy} onClick={() => makeOne("account")}>
          Make a test account that two of three people must sign
        </button>{" "}
        or{" "}
        <button type="button" className="quiet" disabled={!!busy} onClick={() => makeOne("token")}>
          a test token with one admin key
        </button>
      </p>
      <Problem>{wrong}</Problem>
      {power && (
        <div className="answer contract" role="status">
          <div>
            <p className="big">{power.text}</p>
            {power.holder && (
              <p>
                {short(power.at, 6)} names <code className="whole">{power.holder}</code>
              </p>
            )}
            {power.canGive && (
              <Link className="btn" to={`/give?contract=${power.at}`}>
                Give this power to an office
              </Link>
            )}
            <p className="small">
              {power.holder && "A contract can have other powers that this does not show. "}
              Read from public data in your browser. Nothing is stored or sent to us.
              {power.on === "public" &&
                " Glebehold runs on the test network, so there you can try giving a power away."}
            </p>
          </div>
        </div>
      )}
      {answer && (
        <div className="answer" role="status">
          <KeyRing total={answer.f.signers} lost={Math.min(answer.f.toLoseControl, answer.f.signers)} />
          <div>
            <p className="big">{verdict(answer.f)}</p>
            <p>
              {short(answer.address, 6)} has{" "}
              {answer.f.signers === 0
                ? "no signers"
                : answer.f.signers === 1
                  ? `1 signer with weight ${answer.f.weights[0]}`
                  : `${answer.f.signers} signers with weights ${answer.f.weights.join(", ")}`}
              . Changing them takes a weight of {answer.f.toChangeSigners}. Paying takes {answer.f.toPay}.
            </p>
            {answer.f.signers > 0 && (
              <Link className="btn" to={`/found?from=${answer.address}&on=${answer.on}`}>
                Give this account seats
              </Link>
            )}
            <p className="small">
              Counted from public data in your browser. Nothing is stored or sent to us.
              {answer.on === "public" &&
                " Glebehold runs on the test network, so from the main network you can rehearse with the same people. No money moves."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
