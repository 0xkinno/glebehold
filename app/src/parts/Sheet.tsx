import { money } from "glebehold-client";
import type { Record } from "../lib/record";
import { clock, day, short } from "../lib/net";
import { TxLink } from "./Bits";

/** One page for the club's minutes: who held the seat, by which vote, and what was in the account. */
export function Sheet({ r }: { r: Record }) {
  const name = (address: string) => r.people.find((p) => p.address === address)?.name ?? short(address);
  const step = (n: number, ok = true) => r.log.filter((l) => l.step === n && l.ok === ok);
  const seated = step(6)[0]!,
    votes = step(3).slice(1),
    refused = r.log.filter((l) => !l.ok),
    drawn = step(7)[0]!,
    paid = step(8)[0]!;
  const treasurer = r.seats.find((s) => s.office === "treasurer")!;
  return (
    <article className="handover-sheet" aria-labelledby="sheet-title">
      <header>
        <div>
          <p>Handover sheet</p>
          <h2 id="sheet-title">{r.name}</h2>
        </div>
        <p>
          {clock(seated.at)}
          <br />
          <code>{short(r.club, 8)}</code>
        </p>
      </header>
      <table>
        <caption>The treasurer's seat</caption>
        <thead>
          <tr>
            <th scope="col">Held by</th>
            <th scope="col">From</th>
            <th scope="col">Until</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Víctor</td>
            <td>{clock(r.at)}</td>
            <td>{clock(seated.at)}, by vote</td>
          </tr>
          <tr>
            <td>{name(treasurer.holder)}</td>
            <td>{clock(treasurer.since)}</td>
            <td>{day(treasurer.until)}, end of term</td>
          </tr>
        </tbody>
      </table>
      <dl>
        <div>
          <dt>Decided by</dt>
          <dd>
            Motion {r.motion}: {votes.length} of {r.people.length} members voted yes{" "}
            <TxLink hash={step(3)[0]!.hash}>motion</TxLink>{" "}
            {votes.map((v) => (
              <TxLink key={v.hash} hash={v.hash}>
                {v.label.split(" ")[0]}
              </TxLink>
            ))}
          </dd>
        </div>
        <div>
          <dt>Accepted</dt>
          <dd>
            {seated.label} <TxLink hash={seated.hash}>transaction</TxLink>
          </dd>
        </div>
        <div>
          <dt>Other seats</dt>
          <dd>
            {r.seats
              .filter((s) => s.office !== "treasurer")
              .map((s) => `${name(s.holder)}, ${s.office}`)
              .join("; ")}
          </dd>
        </div>
        <div>
          <dt>In the account now</dt>
          <dd>
            <code>{money(r.balance)} USDC</code>
          </dd>
        </div>
        <div>
          <dt>Grant drawn</dt>
          <dd>
            Into the club's account <TxLink hash={drawn.hash}>transaction</TxLink>
          </dd>
        </div>
        <div>
          <dt>First bill paid</dt>
          <dd>
            Roofer, <code>{money(r.roofer)} USDC</code> <TxLink hash={paid.hash}>transaction</TxLink>
          </dd>
        </div>
        <div>
          <dt>Refused</dt>
          <dd>
            {refused.map((l) => (
              <span key={l.hash}>
                {l.label} <TxLink hash={l.hash}>{l.why?.name ?? "refused"}</TxLink>
                <br />
              </span>
            ))}
          </dd>
        </div>
      </dl>
      <p className="zero">
        <strong>0</strong> signatures needed from the former treasurer
      </p>
      <p className="small">
        SeatHeld means the members had already voted when this officer signed. NobodyActing is the grant desk's answer
        to the same. Stellar test network, test money. Anyone can check each line on stellar.expert.
      </p>
    </article>
  );
}
