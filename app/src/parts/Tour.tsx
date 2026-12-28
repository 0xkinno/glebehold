import { useEffect, useState } from "react";

const STOPS = [
  ["balance", "The money sits here", "This account has no key of its own. Nobody can log in to it."],
  [
    "seats",
    "Offices, not people",
    "Whoever sits in a chair can sign, up to that office's limit. When the seat moves, so does the power.",
  ],
  [
    "acting",
    "Who you are here",
    "Choose which member you act as. After a handover on this site, the five members are kept in this browser.",
  ],
  [
    "pay",
    "Paying a bill",
    "One officer for small bills, two for larger ones. The second officer can sign on their own device.",
  ],
  [
    "motions",
    "Votes",
    "Any member can call one. A person who is elected has to accept, and the former holder is not asked.",
  ],
  ["members", "Dues", "Every member has an address of their own, so money arrives with their number on it."],
] as const;

export function Tour() {
  const [at, setAt] = useState(-1);
  useEffect(() => {
    if (at < 0) return;
    const el = document.querySelector(`[data-tour="${STOPS[at]![0]}"]`);
    el?.classList.add("toured");
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    return () => el?.classList.remove("toured");
  }, [at]);
  if (at < 0)
    return (
      <button type="button" className="quiet" onClick={() => setAt(0)}>
        Show me around
      </button>
    );
  const [, title, text] = STOPS[at]!,
    end = at === STOPS.length - 1;
  return (
    <div className="tour" role="dialog" aria-label="Tour" onKeyDown={(e) => e.key === "Escape" && setAt(-1)}>
      <p className="small">
        {at + 1} of {STOPS.length}
      </p>
      <h2>{title}</h2>
      <p>{text}</p>
      <div className="cta">
        <button type="button" className="btn small" autoFocus onClick={() => setAt(end ? -1 : at + 1)}>
          {end ? "Done" : "Next"}
        </button>
        {!end && (
          <button type="button" className="quiet" onClick={() => setAt(-1)}>
            Skip
          </button>
        )}
      </div>
    </div>
  );
}
