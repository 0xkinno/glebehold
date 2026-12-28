import { useState, type FormEvent } from "react";
import { fragility, verdict, type Fragility } from "glebehold-client";
import { KeyRing } from "../art/Scenes";
import { short } from "../lib/net";
import { Problem, Spinner } from "./Bits";

type Where = "public" | "testnet";
const HORIZON: Record<Where, string> = {
  public: "https://horizon.stellar.org",
  testnet: "https://horizon-testnet.stellar.org",
};

export function Checker({ start = "" }: { start?: string }) {
  const [text, setText] = useState(start);
  const [where, setWhere] = useState<Where>("public");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState("");
  const [answer, setAnswer] = useState<{ address: string; f: Fragility } | null>(null);

  const ask = async (e: FormEvent) => {
    e.preventDefault();
    const address = text.trim().toUpperCase();
    setWrong("");
    setAnswer(null);
    if (/^C[A-Z2-7]{55}$/.test(address))
      return setWrong("This is a contract. Its own code decides who may sign, so there are no signers to count.");
    if (!/^G[A-Z2-7]{55}$/.test(address))
      return setWrong(`A Stellar account starts with G and has 56 characters. This has ${address.length}.`);
    setBusy(true);
    try {
      const res = await fetch(`${HORIZON[where]}/accounts/${address}`);
      if (res.status === 404)
        throw new Error(`There is no such account on the ${where === "public" ? "main" : "test"} network.`);
      if (!res.ok) throw new Error("The network did not answer. Try again in a moment.");
      setAnswer({ address, f: fragility(await res.json()) });
    } catch (err) {
      setWrong(err instanceof TypeError ? "The network cannot be reached from here." : (err as Error).message);
    } finally {
      setBusy(false);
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
          <button className="btn" disabled={busy}>
            {busy ? (
              <>
                <Spinner />
                Reading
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
            <p className="small">Counted from public data in your browser. Nothing is stored or sent to us.</p>
          </div>
        </div>
      )}
    </div>
  );
}
