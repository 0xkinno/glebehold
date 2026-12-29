// Who is using this page: a wallet, a passkey, or a test key made here.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Keypair, type Person } from "glebehold-client";
import type { SeatPerson } from "glebehold-client/wallet-seat";
import { chain, feeAccount } from "./net";

export type Kind = "wallet" | "passkey" | "test";
export interface Saved {
  kind: Kind;
  address: string;
  secret?: string;
  credential?: string;
  /** Which wallet app, for the few that cannot sign a message. */
  app?: string;
}
export interface Me {
  kind: Kind;
  name: string;
  address: string;
  person: Person;
  credential?: string;
  /** A wallet's own account for holding seats. It signs for an office, which the wallet alone cannot. */
  seat?: SeatPerson;
}
/** The address this person joins clubs with. */
export const joins = (me: Me) => me.seat?.address ?? me.address;
/** People made by a handover in this browser. Test keys only. */
export interface Neighbour {
  name: string;
  address: string;
  secret: string;
}

const KEY = "glebehold.me";
/** Accounts whose only key is here. Kept after disconnecting, or their owner could never come back. */
const KEPT = "glebehold.kept";
const NEAR = "glebehold.neighbours";
const NAMES: Record<Kind, string> = { wallet: "Wallet", passkey: "Passkey", test: "Test wallet" };

/** Wallets without message signing, as their own modules say. */
const NO_MESSAGES = ["albedo", "rabet"];
const bytes = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

async function kit() {
  const { kit } = await import("./kit");
  return kit;
}

async function wake(s: Saved): Promise<Me> {
  const base = { kind: s.kind, name: NAMES[s.kind], address: s.address, credential: s.credential };
  if (s.kind === "test") return { ...base, person: { address: s.address, keypair: Keypair.fromSecret(s.secret!) } };
  if (s.kind === "passkey") {
    const { passkey } = await import("glebehold-client/passkey");
    return { ...base, person: passkey(s.address, s.credential!) };
  }
  const opts = { networkPassphrase: chain.net.passphrase, address: s.address };
  const signTransaction = async (xdr: string) => (await (await kit()).signTransaction(xdr, opts)).signedTxXdr;
  const { walletSeat } = await import("glebehold-client/wallet-seat");
  const seat = walletSeat(chain, {
    address: s.address,
    signTransaction,
    signMessage: async (text) => (await (await kit()).signMessage(text, opts)).signedMessage,
  });
  return {
    ...base,
    ...(!NO_MESSAGES.includes(s.app ?? "") && { seat }),
    person: {
      address: s.address,
      signTransaction,
      sign: async (preimage) => {
        try {
          return bytes((await (await kit()).signAuthEntry(preimage.toXDR("base64"), opts)).signedAuthEntry);
        } catch {
          // Wallets report "I cannot sign this" and "the person said no" with the same words.
          throw new Error(
            NO_MESSAGES.includes(s.app ?? "")
              ? "Your wallet did not sign, so nothing was sent. It may not be able to sign for an office. Varial can, and so can a passkey."
              : `Your wallet did not sign, so nothing was sent. It cannot sign for an office from its own address, but it can from your seat account. Ask the club to let in ${seat.address} and vote it into the office.`,
          );
        }
      },
    },
  };
}

interface Session {
  me: Me | null;
  asking: boolean;
  ask(): void;
  dismiss(): void;
  kept: Saved[];
  connect(kind: Kind, again?: Saved): Promise<Me>;
  leave(): Promise<void>;
  neighbours: Neighbour[];
  meet(people: Neighbour[]): void;
}
const Context = createContext<Session>(null!);
export const useSession = () => useContext(Context);

const load = <T,>(key: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
};

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [asking, setAsking] = useState(false);
  const [kept, setKept] = useState<Saved[]>(() => load<Saved[]>(KEPT) ?? []);
  const [neighbours, setNeighbours] = useState<Neighbour[]>(() => load<Neighbour[]>(NEAR) ?? []);

  useEffect(() => {
    const s = load<Saved>(KEY);
    if (s) wake(s).then(setMe, () => {}); // keep it: a page that failed to load must not cost anyone their key
  }, []);

  const connect = useCallback(async (kind: Kind, again?: Saved) => {
    let s: Saved;
    if (again) s = again;
    else if (kind === "test") {
      const k = Keypair.random();
      await chain.friendbot(k.publicKey());
      s = { kind, address: k.publicKey(), secret: k.secret() };
    } else if (kind === "passkey") {
      const { newPasskey } = await import("glebehold-client/passkey");
      const made = await newPasskey(chain, await feeAccount(), "Glebehold officer");
      s = { kind, address: made.address, credential: made.credential };
    } else {
      const wallets = await kit();
      const { address } = await wallets.authModal();
      s = { kind, address, app: wallets.selectedModule.productId };
    }
    localStorage.setItem(KEY, JSON.stringify(s));
    if (s.kind !== "wallet")
      setKept((old) => {
        const all = [s, ...old.filter((x) => x.address !== s.address)];
        localStorage.setItem(KEPT, JSON.stringify(all));
        return all;
      });
    const next = await wake(s);
    setMe(next);
    setAsking(false);
    return next;
  }, []);

  const leave = useCallback(async () => {
    if (me?.kind === "wallet")
      await kit()
        .then((k) => k.disconnect())
        .catch(() => {});
    localStorage.removeItem(KEY);
    setMe(null);
  }, [me]);

  const meet = useCallback((people: Neighbour[]) => {
    setNeighbours((old) => {
      const all = [...people, ...old].slice(0, 40);
      localStorage.setItem(NEAR, JSON.stringify(all));
      return all;
    });
  }, []);

  const value = useMemo(
    () => ({
      me,
      asking,
      kept,
      ask: () => setAsking(true),
      dismiss: () => setAsking(false),
      connect,
      leave,
      neighbours,
      meet,
    }),
    [me, asking, kept, connect, leave, neighbours, meet],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
