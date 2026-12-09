import { useCallback, useState } from "react";
import { optionalLocalStorage, SECTION_OPEN_STORAGE_KEY } from "./optionalStorage";
import { useIsomorphicLayoutEffect } from "./useIsomorphicLayoutEffect";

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
 * rather than stored, so the key holds only the sections someone changed, and goes once none are.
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
 *
 * `defaultOpen` is read once, on mount: a section's default is fixed in the code, and what is stored
 * is only ever a change from it. Pass `remember: false` to the setter for an opening the reader did
 * not choose (a link to the section). The first render uses `defaultOpen` so server and client
 * markup match; a remembered state is applied in a layout effect, so on a full page load the
 * server's markup shows the default until the page hydrates.
 */
export function useRememberedOpen(
  key: string | undefined,
  defaultOpen: boolean,
): [boolean, (open: boolean, remember?: boolean) => void] {
  const [initialDefault] = useState(defaultOpen);
  const [open, setOpenState] = useState(initialDefault);

  useIsomorphicLayoutEffect(() => {
    if (key === undefined) {
      return;
    }
    setOpenState(getRememberedOpen(key) ?? initialDefault);
  }, [key, initialDefault]);

  const setOpen = useCallback(
    (next: boolean, remember = true) => {
      setOpenState(next);
      if (key !== undefined && remember) {
        storeRememberedOpen(key, next, initialDefault);
      }
    },
    [key, initialDefault],
  );

  return [open, setOpen];
}
