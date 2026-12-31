// The office addresses this browser knows for a club. Nothing on the network lists them, so they come from
// a link, from making one here, or from pasting one. Each is checked on the network before it is shown.
import { useCallback, useEffect, useState } from "react";
import { OfficeAddress, type OfficeAbout } from "glebehold-client";
import { chain, said } from "./net";

const KEY = "glebehold.offices";
const kept = (): Record<string, string[]> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
};
export function keepOffice(club: string, office: string) {
  const all = kept();
  all[club] = [...new Set([office, ...(all[club] ?? [])])].slice(0, 20);
  localStorage.setItem(KEY, JSON.stringify(all));
}

/** The office behind an address, or an error in plain words if it is not this club's. */
async function read(club: string, office: string): Promise<OfficeAbout> {
  const about = await new OfficeAddress(chain, office).about();
  if (about.body !== club) throw new Error("This office address belongs to another club.");
  return about;
}
export interface Offices {
  /** Null while they are being read. */
  seats: OfficeAbout[] | null;
  wrong: string;
  add(office: string): Promise<boolean>;
}
export function useOffices(club: string, linked: string | null): Offices {
  const [seats, setSeats] = useState<OfficeAbout[] | null>(null);
  const [wrong, setWrong] = useState("");
  const add = useCallback(
    async (office: string) => {
      setWrong("");
      try {
        if (!/^C[A-Z2-7]{55}$/.test(office)) throw new Error("An office address starts with C and has 56 characters.");
        const about = await read(club, office);
        keepOffice(club, office);
        setSeats((old) => [about, ...(old ?? []).filter((o) => o.address !== office)]);
        return true;
      } catch (e) {
        setWrong(said(e));
        return false;
      }
    },
    [club],
  );
  useEffect(() => {
    let here = true;
    const mine = kept()[club] ?? [];
    Promise.allSettled(mine.map((o) => read(club, o))).then(async (all) => {
      if (!here) return;
      if (linked && !mine.includes(linked)) await add(linked);
      if (!here) return;
      const good = all.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
      setSeats((old) => [...(old ?? []), ...good.filter((g) => !old?.some((o) => o.address === g.address))]);
    });
    return () => {
      here = false;
    };
  }, [club, linked, add]);
  return { seats, wrong, add };
}
