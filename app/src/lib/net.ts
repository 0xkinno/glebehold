// The page talks to Stellar directly. There is no server of ours in between.
import { Chain, Keypair } from "glebehold-client";
import testnet from "../../../deployments/testnet.json";

export const chain = new Chain();
export const deployment = testnet;
export const registry = testnet.registry;

export const short = (a: string, n = 4) => `${a.slice(0, n)}…${a.slice(-n)}`;
export const day = (seconds: number | bigint) =>
  new Date(Number(seconds) * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
export const clock = (seconds: number | bigint) =>
  new Date(Number(seconds) * 1000).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
export const lasting = (seconds: number | bigint) => {
  const s = Number(seconds);
  const [n, unit] =
    s >= 86_400 * 2
      ? [s / 86_400, "days"]
      : s >= 7200
        ? [s / 3600, "hours"]
        : s >= 120
          ? [s / 60, "minutes"]
          : [s, "seconds"];
  return `${Math.round(n)} ${unit}`;
};

/** A throwaway account in this browser that pays test network fees. */
let paying: Promise<Keypair> | null = null;
export function feeAccount(): Promise<Keypair> {
  paying ??= (async () => {
    const saved = localStorage.getItem("glebehold.fee");
    if (saved) {
      const k = Keypair.fromSecret(saved);
      // The test network is reset now and then, so ask before trusting it.
      if (
        await chain.rpc.getAccount(k.publicKey()).then(
          () => true,
          () => false,
        )
      )
        return k;
    }
    const k = Keypair.random();
    await chain.friendbot(k.publicKey());
    localStorage.setItem("glebehold.fee", k.secret());
    return k;
  })();
  paying.catch(() => {
    paying = null;
  });
  return paying;
}

export const reachable = () =>
  Promise.race([
    chain.rpc.getLatestLedger().then(
      () => true,
      () => false,
    ),
    new Promise<boolean>((r) => setTimeout(() => r(false), 12_000)),
  ]);

export const said = (e: unknown) => {
  const text =
    e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String(e.message) : String(e);
  return /NotAllowedError|not allowed by the user|timed out or was not allowed/i.test(text) ||
    (e as Error)?.name === "NotAllowedError"
    ? "Your device cancelled the request. Nothing was signed."
    : text;
};
