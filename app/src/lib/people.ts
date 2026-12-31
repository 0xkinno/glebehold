// Everyone this browser can sign for.
import { useMemo } from "react";
import { Keypair, type Person } from "glebehold-client";
import { useSession } from "./session";

export interface Someone {
  name: string;
  address: string;
  person: Person;
  test: boolean;
}
export function usePeople(): Someone[] {
  const { me, neighbours } = useSession();
  return useMemo(
    () => [
      ...(me ? [{ name: "You", address: me.address, person: me.person, test: me.kind === "test" }] : []),
      ...(me?.seat ? [{ name: "You", address: me.seat.address, person: me.seat, test: false }] : []),
      ...neighbours.map((n) => ({
        name: n.name,
        address: n.address,
        person: { address: n.address, keypair: Keypair.fromSecret(n.secret) },
        test: true,
      })),
    ],
    [me, neighbours],
  );
}
