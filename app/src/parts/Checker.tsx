import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { makeShared, sharedAccount, verdict, type Fragility } from "glebehold-client";
import { KeyRing } from "../art/Scenes";
import { NETS, chain, said, short, type Where } from "../lib/net";
import { useSession } from "../lib/session";
import { Problem, Spinner } from "./Bits";

export function Checker({ start = "" }: { start?: string }) {
  const { meet } = useSession();
  const [text, setText] = useState(start);
  const [where, setWhere] = useState<Where>("public");
  const [busy, setBusy] = useState("");
  const [wrong, setWrong] = useState("");
  const [answer, setAnswer] = useState<{ address: string; f: Fragility; on: Where } | null>(null);

  const ask = async (e: FormEvent) => {
    e.preventDefault();
    const address = text.trim().toUpperCase();
    setWrong("");
    setAnswer(null);
    if (/^C[A-Z2-7]{55}$/.test(address))
      return setWrong("This is a contract. Its own code decides who may sign, so there are no signers to count.");
    if (!/^G[A-Z2-7]{55}$/.test(address))
      return setWrong(`A Stellar account starts with G and has 56 characters. This has ${address.length}.`);
    await read(address, where);
  };
  const read = async (address: string, on: Where) => {
    setBusy("Reading");
    try {
      setAnswer({ address, on, f: (await sharedAccount(address, NETS[on])).fragility });
    } catch (err) {
      setWrong(err instanceof TypeError ? "The network cannot be reached from here." : (err as Error).message);
    } finally {
      setBusy("");
    }
  };
  const makeOne = async () => {
    setWrong("");
    setAnswer(null);
    setBusy("Making a test account");
    try {
      const { address, people } = await makeShared(chain);
      meet(people.map((k, i) => ({ name: `Signer ${i + 1}`, address: k.publicKey(), secret: k.secret() })));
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
        <label htmlFor="account">Stellar account</label>
        <div className="row">
          <input
            id="account"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="G…"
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
        <button type="button" className="quiet" disabled={!!busy} onClick={makeOne}>
          Make a test account that two of three people must sign
        </button>
      </p>
      <Problem>{wrong}</Problem>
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
