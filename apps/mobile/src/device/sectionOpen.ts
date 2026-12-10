/**
 * Which collapsible sections the person opened or closed on this phone (collapsible sections, owner
 * decision A, 9 December 2026), as web's `useRememberedOpen` and its `flump.section-open` key. Kept
 * like the colour theme choice (`themePreference.ts`): under `SECTION_OPEN_KEY` in expo-secure-store,
 * read synchronously so a section draws open or closed on its first frame, and kept through
 * sign-out. The key holds one JSON map of fixed section names to true or false, only for a change
 * from a section's default, and is removed once none is left.
 */
import { SECTION_OPEN_KEY } from "./storageKeys";
import { deviceSecureStore } from "./themePreference";
import type { SyncSecureStoreLike } from "./themePreference";

export interface SectionOpenStore {
  /** The remembered state for `name`, or undefined when none is kept. Never throws. */
  read(name: string): boolean | undefined;
  /**
   * Remembers `open` for `name`. A state equal to the section's default is removed rather than
   * kept. Never throws: the section still opens and closes, it is just not remembered.
   */
  write(name: string, open: boolean, defaultOpen: boolean): Promise<void>;
}

/** Section name to open or closed. Anything stored that is not a map of booleans is dropped. */
export function parseSectionOpen(raw: string | null): Map<string, boolean> {
  const map = new Map<string, boolean>();
  if (raw === null) {
    return map;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return map;
    }
    for (const [name, value] of Object.entries(parsed)) {
      if (typeof value === "boolean") {
        map.set(name, value);
      }
    }
  } catch {
    // Unreadable: start again from nothing remembered.
  }
  return map;
}

/** The map after `name` changes: a state equal to the default is dropped. */
function nextMap(
  map: ReadonlyMap<string, boolean>,
  name: string,
  open: boolean,
  defaultOpen: boolean,
): Map<string, boolean> {
  const next = new Map(map);
  if (open === defaultOpen) {
    next.delete(name);
  } else {
    next.set(name, open);
  }
  return next;
}

/** `accessible` is expo-secure-store's WHEN_UNLOCKED_THIS_DEVICE_ONLY, as the theme store's. */
export function createSectionOpenStore(
  store: SyncSecureStoreLike,
  accessible: number,
): SectionOpenStore {
  const options = { keychainAccessible: accessible };
  // Read once, then kept here, so quick presses build on each other rather than on the store.
  let cached: Map<string, boolean> | null = null;
  const current = (): Map<string, boolean> => {
    if (cached === null) {
      try {
        cached = parseSectionOpen(store.getItem(SECTION_OPEN_KEY, options));
      } catch {
        // A locked iPhone cannot read the Keychain: each section starts at its default for now.
        return new Map();
      }
    }
    return cached;
  };
  // Writes go one after another, so two quick presses are stored in the order they were made.
  let writes: Promise<void> = Promise.resolve();
  return {
    read: (name) => current().get(name),
    write(name, open, defaultOpen) {
      const next = nextMap(current(), name, open, defaultOpen);
      cached = next;
      const value = next.size === 0 ? null : JSON.stringify(Object.fromEntries(next));
      writes = writes.then(async () => {
        try {
          if (value === null) {
            await store.deleteItemAsync(SECTION_OPEN_KEY, options);
          } else {
            await store.setItemAsync(SECTION_OPEN_KEY, value, options);
          }
        } catch {
          // Not stored: the section keeps its state until the app is closed.
        }
      });
      return writes;
    },
  };
}

/** A store that keeps the map in memory only: tests, the gallery, and a host without the module. */
export function memorySectionOpenStore(
  initial: Readonly<Record<string, boolean>> = {},
): SectionOpenStore {
  let map = new Map(Object.entries(initial));
  return {
    read: (name) => map.get(name),
    async write(name, open, defaultOpen) {
      map = nextMap(map, name, open, defaultOpen);
    },
  };
}

/**
 * The app's store: expo-secure-store with the theme store's keychain option. Loaded only when asked
 * for, so a host app without the native module (Expo Go) still opens, remembering for this run.
 */
export function deviceSectionOpenStore(): SectionOpenStore {
  const device = deviceSecureStore();
  return device
    ? createSectionOpenStore(device.store, device.accessible)
    : memorySectionOpenStore();
}
