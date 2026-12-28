import { useEffect, useState } from "react";
import bundled from "../../../data/runs.json";

export interface Run {
  started: string;
  ok: boolean;
  seconds: number;
  /** The first digits of the club code it ran on, or "earlier" for a version we have replaced. */
  contract: string;
  club?: string;
  error?: string;
  transactions: { label: string; hash: string; ok: boolean; why?: string }[];
}
const LIVE = "https://raw.githubusercontent.com/0xkinno/glebehold/proof/runs.jsonl";

/** When the copy shipped with this page was made. */
export const shipped = Date.parse(bundled.updated) / 1000;

/** Runs that nobody watched. The live log if it can be reached, otherwise the copy shipped with the page. */
export function useRuns() {
  const [runs, setRuns] = useState<Run[]>(bundled.runs as Run[]);
  const [live, setLive] = useState(false);
  useEffect(() => {
    let on = true;
    fetch(LIVE)
      .then((r) => (r.ok ? r.text() : Promise.reject()))
      .then((t) => {
        const list = t
          .trim()
          .split("\n")
          .map((l) => JSON.parse(l) as Run);
        if (on && list.length >= bundled.runs.length) {
          setRuns(list);
          setLive(true);
        }
      })
      .catch(() => {});
    return () => {
      on = false;
    };
  }, []);
  const good = runs.filter((r) => r.ok);
  return {
    runs,
    live,
    good,
    refused: good.reduce((n, r) => n + r.transactions.filter((t) => !t.ok).length, 0),
    last: good.at(-1),
  };
}
