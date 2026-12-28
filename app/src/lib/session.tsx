// Who is using this page: a wallet, a passkey, or a test key made here.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Keypair, type Person } from "glebehold-client";
import { chain, feeAccount } from "./net";

export type Kind = "wallet" | "passkey" | "test";
interface Saved { kind: Kind; address: string; secret?: string; credential?: string }
export interface Me { kind: Kind; name: string; address: string; person: Person; credential?: string }
/** People made by a handover in this browser. Test keys only. */
export interface Neighbour { name: string; address: string; secret: string }

const KEY = "glebehold.me";
const NEAR = "glebehold.neighbours";
const NAMES: Record<Kind, string> = { wallet: "Wallet", passkey: "Passkey", test: "Test wallet" };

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
  return { ...base, person: {
    address: s.address,
    signTransaction: async (xdr) => (await (await kit()).signTransaction(xdr, opts)).signedTxXdr,
    sign: async (preimage) => bytes((await (await kit()).signAuthEntry(preimage.toXDR("base64"), opts)).signedAuthEntry),
  } };
}

interface Session {
  me: Me | null; asking: boolean;
  ask(): void; dismiss(): void;
  connect(kind: Kind): Promise<Me>; leave(): Promise<void>;
  neighbours: Neighbour[]; meet(people: Neighbour[]): void;
}
const Context = createContext<Session>(null!);
export const useSession = () => useContext(Context);

const load = <T,>(key: string): T | null => { try { return JSON.parse(localStorage.getItem(key) ?? "null"); } catch { return null; } };

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [asking, setAsking] = useState(false);
  const [neighbours, setNeighbours] = useState<Neighbour[]>(() => load<Neighbour[]>(NEAR) ?? []);

  useEffect(() => {
    const s = load<Saved>(KEY);
    if (s) wake(s).then(setMe, () => localStorage.removeItem(KEY));
  }, []);

  const connect = useCallback(async (kind: Kind) => {
    let s: Saved;
    if (kind === "test") {
      const k = Keypair.random();
      await chain.friendbot(k.publicKey());
      s = { kind, address: k.publicKey(), secret: k.secret() };
    } else if (kind === "passkey") {
      const { newPasskey } = await import("glebehold-client/passkey");
      const made = await newPasskey(chain, await feeAccount(), "Glebehold officer");
      s = { kind, address: made.address, credential: made.credential };
    } else {
      s = { kind, address: (await (await kit()).authModal()).address };
    }
    localStorage.setItem(KEY, JSON.stringify(s));
    const next = await wake(s);
    setMe(next);
    setAsking(false);
    return next;
  }, []);

  const leave = useCallback(async () => {
    if (me?.kind === "wallet") await kit().then((k) => k.disconnect()).catch(() => {});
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

  const value = useMemo(() => ({ me, asking, ask: () => setAsking(true), dismiss: () => setAsking(false), connect, leave, neighbours, meet }),
    [me, asking, connect, leave, neighbours, meet]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

