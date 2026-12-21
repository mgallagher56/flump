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

/**
 * The person's choice as read: "off" when they switched counting off, "on" when nothing is stored,
 * and "unknown" when the store cannot be read (a locked iPhone's Keychain). Unknown is not an
 * objection: nothing is counted while it lasts, but the switch never says the person chose off.
 */
export type VisitCountingState = "on" | "off" | "unknown";

export interface VisitCountingStore {
  /** The stored choice, or "unknown" when the store cannot be read. Never throws. */
  read(): VisitCountingState;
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
    read() {
      try {
        return typeof store.getItem(VISIT_COUNTING_OFF_KEY, options) === "string" ? "off" : "on";
      } catch {
        return "unknown";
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
    read: () => (off ? "off" : "on"),
    async writeOff(next) {
      off = next;
    },
  };
}

/** The choice as the app holds it while it runs: read, changed and watched. */
export interface VisitCountingChoice {
  /** The choice on this phone, read again on each call until a read succeeds. */
  readonly state: () => VisitCountingState;
  /** True while nothing may be sent: switched off, or the choice cannot be read yet. */
  readonly isOff: () => boolean;
  /** Switches counting off or on, at once, and stores the choice. */
  readonly setOff: (off: boolean) => void;
  /** Calls `listener` when the choice changes. Returns the unsubscribe. */
  readonly subscribe: (listener: () => void) => () => void;
}

export function createVisitCountingChoice(store: VisitCountingStore): VisitCountingChoice {
  // Only a successful read is kept: an unreadable store is asked again next time.
  let off: boolean | null = null;
  const listeners = new Set<() => void>();
  const state = (): VisitCountingState => {
    if (off === null) {
      const read = store.read();
      if (read === "unknown") {
        return read;
      }
      off = read === "off";
    }
    return off ? "off" : "on";
  };
  return {
    state,
    isOff: () => state() !== "on",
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

/** The choice for a component: on, off or unknown, and how to change it. */
export function useVisitCountingState(
  choice: VisitCountingChoice = visitCountingChoice(),
): [state: VisitCountingState, setOff: (off: boolean) => void] {
  const state = useSyncExternalStore(choice.subscribe, choice.state, choice.state);
  return [state, choice.setOff];
}
