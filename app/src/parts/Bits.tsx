import { useState, type ReactNode } from "react";
import { chain, short } from "../lib/net";

export const TxLink = ({ hash, children = "See it on the explorer" }: { hash: string; children?: ReactNode }) => (
  <a className="tx" href={chain.link(hash)} target="_blank" rel="noreferrer">
    {children}
    <span className="sr"> (opens a new tab)</span>
  </a>
);

export function Copy({ text, label = short(text), what = "address" }: { text: string; label?: string; what?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="copy-btn"
      title={text}
      onClick={() =>
        navigator.clipboard.writeText(text).then(
          () => {
            setDone(true);
            setTimeout(() => setDone(false), 1600);
          },
          () => {},
        )
      }
    >
      <code>{label}</code>
      <span>
        <span aria-live="polite">{done ? "Copied" : "Copy"}</span>
        <span className="sr"> {what}</span>
      </span>
    </button>
  );
}

/** What went wrong, in one sentence, with the contract's own name for it if it has one. */
export const Problem = ({ children }: { children: ReactNode }) =>
  children ? (
    <p className="problem" role="alert">
      {children}
    </p>
  ) : null;

export const Spinner = () => <span className="spinner" aria-hidden="true" />;
