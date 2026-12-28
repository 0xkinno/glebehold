// The handover on the page. It lives outside the page, so looking at another page does not lose it.
import { useSyncExternalStore } from "react";
import type { Handover, Line } from "glebehold-client";
import { lastRecord, recordedCompare, type Record } from "./record";

export type Compare = { address: string; code?: string };
/** recorded: a finished real run, shown whole. playing: the same run, step by step. live: a new one. */
export type Mode = "recorded" | "playing" | "live";
interface Run {
  mode: Mode;
  h: Handover | null;
  at: number;
  /** The last step whose transactions are all in. What is left of it only reads, so it is never sent again. */
  sent: number;
  busy: boolean;
  auto: boolean;
  yours: boolean;
  log: Line[];
  wrong: string;
  record: Record | null;
  compare: Compare | "failed" | null;
}
export const STEPS = 7;
const BLANK: Omit<Run, "mode"> = {
  h: null,
  at: 0,
  sent: -1,
  busy: false,
  auto: false,
  yours: false,
  log: [],
  wrong: "",
  record: null,
  compare: null,
};
const RECORDED: Run = {
  ...BLANK,
  mode: "recorded",
  at: STEPS,
  log: lastRecord.log,
  record: lastRecord,
  compare: recordedCompare,
};
let now = RECORDED;
const watching = new Set<() => void>();
const watch = (f: () => void) => {
  watching.add(f);
  return () => void watching.delete(f);
};

export const getRun = () => now;
export const setRun = (patch: Partial<Run>) => {
  now = { ...now, ...patch };
  watching.forEach((f) => f());
};
export const showRecorded = () => setRun(RECORDED);
export const play = () => setRun({ ...RECORDED, mode: "playing", at: 0 });
export const goLive = (yours: boolean) => setRun({ ...BLANK, mode: "live", yours, auto: !yours });
export const useRun = () => useSyncExternalStore(watch, getRun);
