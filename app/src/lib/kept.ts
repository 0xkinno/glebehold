import { useEffect, useState } from "react";

/** Like useState, but what was typed survives a reload of this tab. */
export function useKept<T>(name: string, first: T) {
  const key = `glebehold.form.${name}`;
  const [value, set] = useState<T>(() => {
    try {
      const saved = sessionStorage.getItem(key);
      return saved ? (JSON.parse(saved) as T) : first;
    } catch {
      return first;
    }
  });
  useEffect(() => sessionStorage.setItem(key, JSON.stringify(value)), [key, value]);
  return [value, set] as const;
}
