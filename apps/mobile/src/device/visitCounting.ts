/**
 * The person's "Count my visits" choice on this phone (privacy notice 0.11; web's
 * `VisitCountSetting`): on by default, as on web, under the statistical exception (PECR Schedule A1
 * paragraph 5), which needs a simple, free way to object. Switching it off stores
 * `VISIT_COUNTING_OFF_KEY` in expo-secure-store, the store the app keeps its other choices in;
 * switching it on again removes the key. Read synchronously, so the first screen view already
 * knows, and read again before every send, so turning it off stops counting at once.
 */
import { useSyncExternalStore } from "react";
import { VISIT_COUNTING_OFF_KEY } from "./storageKeys";
import { deviceSecureStore } from "./themePreference";
import type { SyncSecureStoreLike } from "./themePreference";

/** The stored value while counting is switched off; absent while on. */
const OFF = "off";

export interface VisitCountingStore {
  /**
   * True when the person switched counting off. A store that cannot be read (a locked iPhone's
   * Keychain) also answers true: nothing is counted while the choice is unknown. Never throws.
   */
  readOff(): boolean;
  /** Stores the choice (on removes the key). Never throws: the choice applies while the app runs. */
  writeOff(off: boolean): Promise<void>;
}

/** `accessible` is expo-secure-store's WHEN_UNLOCKED_THIS_DEVICE_ONLY, as the theme store's. */
export function createVisitCountingStore(
  store: SyncSecureStoreLike,
  accessible: number,
): VisitCountingStore {
  const options = { keychainAccessible: accessible };
  return {
    readOff() {
      try {
        return typeof store.getItem(VISIT_COUNTING_OFF_KEY, options) === "string";
      } catch {
        return true;
      }
    },
    async writeOff(off) {
      try {
        if (off) {
          await store.setItemAsync(VISIT_COUNTING_OFF_KEY, OFF, options);
        } else {
          await store.deleteItemAsync(VISIT_COUNTING_OFF_KEY, options);
        }
      } catch {
        // Not stored: it still applies until the app is closed.
      }
    },
  };
}

/** A store in memory only: tests, the gallery, and a host without the module. */
export function memoryVisitCountingStore(initialOff = false): VisitCountingStore {
  let off = initialOff;
  return {
    readOff: () => off,
    async writeOff(next) {
      off = next;
    },
  };
}

/** The choice as the app holds it while it runs: read, changed and watched. */
export interface VisitCountingChoice {
  /** True while counting is switched off on this phone. */
  readonly isOff: () => boolean;
  /** Switches counting off or on, at once, and stores the choice. */
  readonly setOff: (off: boolean) => void;
  /** Calls `listener` when the choice changes. Returns the unsubscribe. */
  readonly subscribe: (listener: () => void) => () => void;
}

export function createVisitCountingChoice(store: VisitCountingStore): VisitCountingChoice {
  let off: boolean | null = null;
  const listeners = new Set<() => void>();
  return {
    isOff: () => {
      off ??= store.readOff();
      return off;
    },
    setOff: (next) => {
      off = next;
      void store.writeOff(next);
      for (const listener of listeners) {
        listener();
      }
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

let appChoice: VisitCountingChoice | null = null;

/**
 * The app's one choice, on expo-secure-store, made when first asked for. A host app without the
 * native module (Expo Go) keeps it in memory, on by default, for that run.
 */
export function visitCountingChoice(): VisitCountingChoice {
  if (!appChoice) {
    const device = deviceSecureStore();
    appChoice = createVisitCountingChoice(
      device
        ? createVisitCountingStore(device.store, device.accessible)
        : memoryVisitCountingStore(),
    );
  }
  return appChoice;
}

/** The choice for a component: whether counting is off, and how to change it. */
export function useVisitCountingOff(
  choice: VisitCountingChoice = visitCountingChoice(),
): [off: boolean, setOff: (off: boolean) => void] {
  const off = useSyncExternalStore(choice.subscribe, choice.isOff, choice.isOff);
  return [off, choice.setOff];
}
