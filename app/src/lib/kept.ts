import { useEffect, useState } from "react";

/** Like useState, but what was typed survives a reload of this tab. With `localStorage`, closing it too. */
export function useKept<T>(name: string, first: T, store: Storage = sessionStorage) {
  const key = `glebehold.form.${name}`;
  const [value, set] = useState<T>(() => {
    try {
      const saved = store.getItem(key);
      return saved ? (JSON.parse(saved) as T) : first;
    } catch {
      return first;
    }
  });
  useEffect(() => store.setItem(key, JSON.stringify(value)), [key, value, store]);
  return [value, set] as const;
}
