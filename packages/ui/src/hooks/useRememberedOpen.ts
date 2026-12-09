import { useCallback, useState } from "react";
import { optionalLocalStorage } from "./optionalStorage";
import { useIsomorphicLayoutEffect } from "./useIsomorphicLayoutEffect";

/** The one optional localStorage key: a map of section names to open (true) or closed (false). */
export const SECTION_OPEN_STORAGE_KEY = "flump.section-open";

/** Section name to open (true) or closed (false). Anything stored that is not a boolean is dropped. */
function readMap(storage: Storage): Map<string, boolean> {
  const map = new Map<string, boolean>();
  try {
    const parsed: unknown = JSON.parse(storage.getItem(SECTION_OPEN_STORAGE_KEY) ?? "{}");
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return map;
    }
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "boolean") {
        map.set(key, value);
      }
    }
  } catch {
    // Unreadable: start again from nothing remembered.
  }
  return map;
}

/** The remembered state for `key`, or undefined when none is stored or storage is off. */
export function getRememberedOpen(key: string): boolean | undefined {
  const storage = optionalLocalStorage();
  return storage ? readMap(storage).get(key) : undefined;
}

/**
 * Remembers `open` for `key` on this device. A state equal to the section's default is removed
 * rather than stored, so the key holds only the sections someone changed.
 */
export function storeRememberedOpen(key: string, open: boolean, defaultOpen: boolean): void {
  const storage = optionalLocalStorage();
  if (!storage) {
    return;
  }
  try {
    const map = readMap(storage);
    if (open === defaultOpen) {
      map.delete(key);
    } else {
      map.set(key, open);
    }
    if (map.size === 0) {
      storage.removeItem(SECTION_OPEN_STORAGE_KEY);
    } else {
      storage.setItem(SECTION_OPEN_STORAGE_KEY, JSON.stringify(Object.fromEntries(map)));
    }
  } catch {
    // Storage full or blocked: the section still opens and closes, it is just not remembered.
  }
}

/**
 * Open state for a collapsible section, remembered on this device under `key` (optional storage:
 * nothing is kept when the person switched optional storage off). Without a key it is plain state.
 * Pass `remember: false` for an opening the reader did not choose (a link to the section).
 * The first render uses `defaultOpen` so server and client markup match; the remembered state is
 * applied before the browser paints on later navigations.
 */
export function useRememberedOpen(
  key: string | undefined,
  defaultOpen: boolean,
): [boolean, (open: boolean, remember?: boolean) => void] {
  const [open, setOpenState] = useState(defaultOpen);

  useIsomorphicLayoutEffect(() => {
    if (key === undefined) {
      return;
    }
    const remembered = getRememberedOpen(key);
    if (remembered !== undefined) {
      setOpenState(remembered);
    }
  }, [key]);

  const setOpen = useCallback(
    (next: boolean, remember = true) => {
      setOpenState(next);
      if (key !== undefined && remember) {
        storeRememberedOpen(key, next, defaultOpen);
      }
    },
    [key, defaultOpen],
  );

  return [open, setOpen];
}
