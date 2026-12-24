import { useCallback, useState } from "react";
import type { Dispatch, SetStateAction } from "react";

/** Runs `adjust` while rendering when `value` changes; for state a person types in, use `useFollowed`. */
export function useWhenChanged<Value>(
  value: Value,
  adjust: () => void,
  comparedFirst: Value = value,
): void {
  const [seen, setSeen] = useState(() => comparedFirst);
  if (!Object.is(seen, value)) {
    setSeen(() => value);
    adjust();
  }
}

interface Followed<Value> {
  saved: Value;
  value: Value;
}

const isUpdater = <Value>(next: SetStateAction<Value>): next is (current: Value) => Value =>
  typeof next === "function";

/** State the person can change, which starts again from `saved` whenever the saved value changes. */
export function useFollowed<Value>(saved: Value): [Value, Dispatch<SetStateAction<Value>>] {
  const [held, setHeld] = useState<Followed<Value>>({ saved, value: saved });
  if (!Object.is(held.saved, saved)) {
    setHeld({ saved, value: saved });
  }
  const setValue = useCallback(
    (next: SetStateAction<Value>) =>
      setHeld((now) => ({ saved: now.saved, value: isUpdater(next) ? next(now.value) : next })),
    [],
  );
  return [held.value, setValue];
}
