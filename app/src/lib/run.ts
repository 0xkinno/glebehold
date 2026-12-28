// The handover in progress. It lives outside the page, so looking at another page does not lose it.
import { useSyncExternalStore } from "react";
import type { Handover, Line } from "glebehold-client";
import type { Record } from "./record";

export type Compare = { address: string; code?: string };
interface Run {
  h: Handover | null;
  at: number;
  busy: boolean;
  auto: boolean;
  yours: boolean;
  log: Line[];
  wrong: string;
  record: Record | null;
  compare: Compare | null;
}
const FRESH: Run = {
  h: null,
  at: 0,
  busy: false,
  auto: false,
  yours: false,
  log: [],
  wrong: "",
  record: null,
  compare: null,
};
let now = FRESH;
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
export const newRun = () => setRun(FRESH);
export const useRun = () => useSyncExternalStore(watch, getRun);
