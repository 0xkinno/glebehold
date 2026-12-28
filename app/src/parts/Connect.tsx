import { useEffect, useRef, useState } from "react";
import { useSession, type Kind, type Saved } from "../lib/session";
import { said, short } from "../lib/net";
import { Problem, Spinner } from "./Bits";

const WAYS: { kind: Kind; title: string; text: string; wait: string }[] = [
  {
    kind: "passkey",
    title: "Passkey",
    text: "Your fingerprint, face or PIN. No app and no recovery phrase. The key never leaves your device.",
    wait: "Opening your account on the test network",
  },
  {
    kind: "wallet",
    title: "Stellar wallet",
    text: "Varial, xBull, Lobstr and others, set to the test network. Good for founding a club and voting. To pay as an officer, choose a passkey: Varial cannot sign for an office yet.",
    wait: "Waiting for your wallet",
  },
  {
    kind: "test",
    title: "Test wallet",
    text: "A key made in this page and kept in this browser. Good for a quick look.",
    wait: "Making a key and getting test XLM",
  },
];

export function Connect() {
  const { asking, dismiss, connect, kept } = useSession();
  const box = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState<Kind | null>(null);
  const [wrong, setWrong] = useState("");
  const aside = useRef(false); // closed for a moment so the wallet list can be seen
  useEffect(() => {
    if (asking) {
      setWrong("");
      box.current?.showModal();
    } else box.current?.close();
  }, [asking]);

  const go = async (kind: Kind, again?: Saved) => {
    setBusy(kind);
    setWrong("");
    // The wallet list opens in the page itself, which a modal dialog would cover.
    if (kind === "wallet") {
      aside.current = true;
      box.current?.close();
    }
    try {
      await connect(kind, again);
    } catch (e) {
      setWrong(said(e));
      if (kind === "wallet") box.current?.showModal();
    } finally {
      aside.current = false;
      setBusy(null);
    }
  };
  return (
    <dialog
      ref={box}
      className="sheet-box"
      aria-labelledby="connect-title"
      onCancel={dismiss}
      onClose={() => {
        if (!aside.current) dismiss();
      }}
      onClick={(e) => {
        if (e.target === box.current) dismiss();
      }}
    >
      <div className="inside">
        <h2 id="connect-title">How will you sign?</h2>
        {kept.slice(0, 3).map((k) => (
          <button type="button" key={k.address} className="way" disabled={busy !== null} onClick={() => go(k.kind, k)}>
            <strong>
              Use {k.kind === "passkey" ? "passkey" : "test wallet"} {short(k.address)} again
            </strong>
            <span>Its key is on this device.</span>
          </button>
        ))}
        {WAYS.map((w) => (
          <button type="button" key={w.kind} className="way" disabled={busy !== null} onClick={() => go(w.kind)}>
            <strong>
              {w.title}
              {busy === w.kind && <Spinner />}
            </strong>
            <span>{busy === w.kind ? w.wait : w.text}</span>
          </button>
        ))}
        <Problem>{wrong}</Problem>
        <button type="button" className="quiet" onClick={dismiss}>
          Close
        </button>
      </div>
    </dialog>
  );
}
