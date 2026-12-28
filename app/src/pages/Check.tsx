import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { fragility, verdict, type Fragility } from "glebehold-client";
import survey from "../../../data/survey.json";
import { KeyRing } from "../art/Scenes";
import { Problem, Spinner } from "../parts/Bits";
import { day, short } from "../lib/net";

type Where = "public" | "testnet";
const HORIZON: Record<Where, string> = { public: "https://horizon.stellar.org", testnet: "https://horizon-testnet.stellar.org" };

export function Checker({ start = "" }: { start?: string }) {
  const [text, setText] = useState(start);
  const [where, setWhere] = useState<Where>("public");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState("");
  const [answer, setAnswer] = useState<{ address: string; f: Fragility } | null>(null);

  const ask = async (e: FormEvent) => {
    e.preventDefault();
    const address = text.trim();
    setWrong(""); setAnswer(null);
    if (address.startsWith("C")) return setWrong("This is a contract. Its own code decides who may sign, so there are no signers to count.");
    if (!/^G[A-Z2-7]{55}$/.test(address)) return setWrong("A Stellar account starts with G and has 56 characters.");
    setBusy(true);
    try {
      const res = await fetch(`${HORIZON[where]}/accounts/${address}`);
      if (res.status === 404) throw new Error(`There is no such account on the ${where === "public" ? "main" : "test"} network.`);
      if (!res.ok) throw new Error("The network did not answer. Try again in a moment.");
      setAnswer({ address, f: fragility(await res.json()) });
    } catch (err) { setWrong(err instanceof TypeError ? "The network cannot be reached from here." : (err as Error).message); }
    finally { setBusy(false); }
  };
  return <div className="checker">
    <form onSubmit={ask}>
      <label htmlFor="account">Stellar account</label>
      <div className="row"><input id="account" value={text} onChange={(e) => setText(e.target.value)} placeholder="G…" autoComplete="off" spellCheck={false} />
        <button className="btn" disabled={busy}>{busy ? <><Spinner />Reading</> : "Check it"}</button></div>
      <fieldset className="pick"><legend className="sr">Network</legend>{(["public", "testnet"] as const).map((w) => <label key={w}><input type="radio" name="net" checked={where === w} onChange={() => setWhere(w)} />{w === "public" ? "Main network" : "Test network"}</label>)}</fieldset>
    </form>
    <Problem>{wrong}</Problem>
    {answer && <div className="answer" role="status">
      <KeyRing total={answer.f.signers} lost={Math.min(answer.f.toLoseControl, answer.f.signers)} />
      <div><p className="big">{verdict(answer.f)}</p>
        <p>{short(answer.address, 6)} has {answer.f.signers} {answer.f.signers === 1 ? "signer" : "signers"} with weights {answer.f.weights.join(", ") || "none"}. Changing them takes a weight of {answer.f.toChangeSigners}. Paying takes {answer.f.toPay}.</p>
        <p className="small">Counted from public data in your browser. Nothing is stored or sent to us.</p></div>
    </div>}
  </div>;
}

export default function Check() {
  const [params] = useSearchParams();
  return <main id="main" className="wrap page">
    <header className="lead"><h1>How many people can this account lose?</h1>
      <p>Paste any ordinary Stellar account. You get the smallest number of signers whose loss would leave nobody able to change who controls it.</p></header>
    <Checker start={params.get("account") ?? ""} />
    <section className="survey"><h2>We asked the same of the main network</h2>
      <p>We read {survey.read.toLocaleString("en-GB")} accounts set up to hold USDC. {survey.shared.toLocaleString("en-GB")} of them have more than one signer. Of those:</p>
      <dl className="figures"><div><dt>stuck after losing one signer</dt><dd>{survey.shareAfterOne}%</dd></div><div><dt>stuck after losing two</dt><dd>{survey.shareAfterTwo}%</dd></div></dl>
      <p className="small">Many of these belong to exchanges, wallets and services, not to clubs. 93% of them have exactly three signers, which looks like a wallet’s default setup rather than a committee. Read on {day(Date.parse(survey.ran) / 1000)}. The question was written down and committed before the data was read.</p></section>
  </main>;
}
