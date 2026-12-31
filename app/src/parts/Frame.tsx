import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useSession } from "../lib/session";
import { deployment, registry, short } from "../lib/net";

const LINKS = [
  ["/handover", "Handover"],
  ["/clubs", "Clubs"],
  ["/check", "Check an account"],
  ["/cases", "Cases"],
  ["/proof", "Proof"],
] as const;

const Mark = () => (
  <svg width="24" height="26" viewBox="-60 -215 120 222" aria-hidden="true">
    <path d="M-40 -178Q0 -212 40 -178L36 -72H-36Z" fill="#5B3DF5" />
    <path d="M-46 -72H46L52 -52H-52Z" fill="#1B1524" />
    <path d="M-46 -52L-50 2M46 -52L50 2" stroke="#1B1524" strokeWidth="13" strokeLinecap="round" />
    <circle cy="-132" r="13" fill="#F6F3EC" />
  </svg>
);

export function Nav() {
  const { me, ask, leave } = useSession();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        toggle.current?.focus();
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [open]);
  return (
    <header className="top">
      <nav className="capsule" aria-label="Main" data-open={open}>
        <Link className="brand" to="/">
          <Mark />
          Glebehold
        </Link>
        <span className="testnet">Test network</span>
        <div className="links" id="links">
          {LINKS.map(([to, text]) => (
            <NavLink key={to} to={to}>
              {text}
            </NavLink>
          ))}
        </div>
        {me ? (
          <div className="who">
            <span title={me.address}>
              <i />
              {short(me.address)}
            </span>
            <button
              type="button"
              className="power"
              onClick={leave}
              aria-label={`Disconnect ${short(me.address)}`}
              title="Disconnect"
            >
              <svg
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M12 3v9M6.6 6.6a8 8 0 1 0 10.8 0" />
              </svg>
            </button>
          </div>
        ) : (
          <button type="button" className="btn small" onClick={ask}>
            <span>
              Connect<span className="wide"> wallet</span>
            </span>
          </button>
        )}
        <button
          ref={toggle}
          type="button"
          className="menu"
          aria-expanded={open}
          aria-controls="links"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen(!open)}
        >
          <svg
            viewBox="0 0 24 24"
            width="22"
            height="22"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d={open ? "M6 6L18 18M18 6L6 18" : "M4 8H20M4 16H20"} />
          </svg>
        </button>
      </nav>
    </header>
  );
}

export const Footer = () => (
  <footer className="foot">
    <div className="wrap">
      <div>
        <p className="brand">
          <Mark />
          Glebehold
        </p>
        <p>
          An account that belongs to the office, not the person. It runs on Stellar's test network with test money.
          Nobody outside our team has reviewed the code, so do not keep real money in it.
        </p>
      </div>
      <nav aria-label="Pages">
        {[...LINKS, ["/found", "Start a club"], ["/break", "Try to break it"]].map(([to, text]) => (
          <Link key={to} to={to!}>
            {text}
          </Link>
        ))}
        <a href="https://youtu.be/dL8ZRN69lEY" target="_blank" rel="noreferrer">
          Watch the film
        </a>
        <a href="/hand-over-once.mp4" target="_blank" rel="noreferrer">
          Hand over once, 36 seconds
        </a>
      </nav>
      <dl>
        <dt>Registry</dt>
        <dd>
          <a href={`https://stellar.expert/explorer/testnet/contract/${registry}`} target="_blank" rel="noreferrer">
            {short(registry, 6)}
          </a>
        </dd>
        <dt>Club code</dt>
        <dd>
          <code>{short(deployment.wasm.glebehold, 6)}</code>
        </dd>
      </dl>
    </div>
  </footer>
);
