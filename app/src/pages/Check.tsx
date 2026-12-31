import { useSearchParams } from "react-router-dom";
import survey from "../../../data/survey.json";
import { day } from "../lib/net";
import { Checker } from "../parts/Checker";

export default function Check() {
  const [params] = useSearchParams();
  return (
    <main id="main" className="wrap page">
      <header className="lead">
        <h1>How many people can this account or contract lose?</h1>
        <p>
          Paste any ordinary Stellar account. You get the smallest number of signers whose loss would leave nobody able
          to change who controls it. Paste a contract, and you get the same answer for the address it names as its
          admin.
        </p>
      </header>
      <Checker start={params.get("account") ?? params.get("contract") ?? ""} />
      <section className="survey">
        <h2>We asked the same of the main network</h2>
        <p>
          We read {survey.read.toLocaleString("en-GB")} accounts set up to hold USDC.{" "}
          {survey.shared.toLocaleString("en-GB")} of them have more than one signer. Of those:
        </p>
        <dl className="figures">
          <div>
            <dt>stuck after losing one signer</dt>
            <dd>{survey.shareAfterOne}%</dd>
          </div>
          <div>
            <dt>stuck after losing two</dt>
            <dd>{survey.shareAfterTwo}%</dd>
          </div>
        </dl>
        <p className="small">
          Many of these belong to exchanges, wallets and services, not to clubs. 93% of them have exactly three signers,
          which looks like a wallet’s default setup rather than a committee. Read on{" "}
          {day(Date.parse(survey.ran) / 1000)}. The question was written down and committed before the data was read.
        </p>
      </section>
    </main>
  );
}
