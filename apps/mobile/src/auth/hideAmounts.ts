/**
 * Hide amounts (E12 S18 rulings 1 and 2): a switch on this phone, off by default. While on, Home
 * and the Accounts list draw a fixed mask in place of every amount. It changes nothing on the
 * server and asks for nothing: turning it on hides at once.
 *
 * The flag is `HIDE_AMOUNTS_KEY` in the secure store, "on" or absent, with the app lock's keychain
 * option, read once before the first signed-in frame (`HideAmountsProvider`). Rules it keeps:
 * - Only the exact value "on" counts.
 * - A flag that cannot be read hides for this run and writes nothing (fails closed, as app lock).
 * - A write that fails still hides (or shows) for this run.
 * - Cleared on sign-out, session end and deletion (the device wipe), and by the reinstall wipe
 *   (`deviceKeys.ts`).
 * - While on it holds `"hideAmounts"` in the shared screen capture guard (`screenCaptureGuard.ts`,
 *   Android FLAG_SECURE via `authDeps.ts`), and releases it when off or cleared.
 */
import { HIDE_AMOUNTS_KEY } from "../device/storageKeys";
import type { ScreenCaptureGuard } from "./screenCaptureGuard";
import type { SecureStoreLike } from "./tokenStore";

/** `checking`: the flag is being read on a cold start; nothing with a figure is drawn yet. */
type HideAmountsPhase = "checking" | "on" | "off";

const FLAG_ON = "on";

export interface HideAmountsDeps {
  store: SecureStoreLike;
  /** expo-secure-store's WHEN_UNLOCKED_THIS_DEVICE_ONLY, as for the app lock flag. */
  accessible: number;
  /** The shared guard (Android FLAG_SECURE); absent in isolated tests. */
  screenCapture?: ScreenCaptureGuard;
}

export interface HideAmounts {
  getPhase: () => HideAmountsPhase;
  subscribe: (listener: (phase: HideAmountsPhase) => void) => () => void;
  /** Once, before the first signed-in frame: reads the flag. */
  start(): Promise<void>;
  /** Hides at once, then stores the flag. */
  turnOn(): Promise<void>;
  /** Shows at once, then removes the flag. */
  turnOff(): Promise<void>;
  /** Sign-out, session end and deletion: shows again and removes the flag. */
  clear(): Promise<void>;
}

export function createHideAmounts(deps: HideAmountsDeps): HideAmounts {
  let phase: HideAmountsPhase = "checking";
  const listeners = new Set<(phase: HideAmountsPhase) => void>();
  const options = { keychainAccessible: deps.accessible };

  function set(next: HideAmountsPhase) {
    if (next === phase) {
      return;
    }
    phase = next;
    if (phase === "on") {
      deps.screenCapture?.hold("hideAmounts");
    } else {
      deps.screenCapture?.release("hideAmounts");
    }
    for (const listener of listeners) {
      listener(phase);
    }
  }

  async function start() {
    if (phase !== "checking") {
      return;
    }
    let flag: string | null;
    try {
      flag = await deps.store.getItemAsync(HIDE_AMOUNTS_KEY, options);
    } catch {
      // Fail closed for this run; nothing is written, so the next launch reads again.
      if (phase === "checking") {
        set("on");
      }
      return;
    }
    // Cleared (signed out) or switched while the flag was read: that choice stands.
    if (phase === "checking") {
      set(flag === FLAG_ON ? "on" : "off");
    }
  }

  /** Deletes the flag; if that fails, empties it, which reads as off. */
  async function removeFlag() {
    try {
      await deps.store.deleteItemAsync(HIDE_AMOUNTS_KEY, options);
    } catch {
      try {
        await deps.store.setItemAsync(HIDE_AMOUNTS_KEY, "", options);
      } catch {
        // Left as it was: figures show for this run, and a flag still "on" hides them on the next
        // launch, for whoever signs in. That fails towards hiding, so nothing is shown that should not be.
      }
    }
  }

  return {
    getPhase: () => phase,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start,
    async turnOn() {
      set("on");
      try {
        await deps.store.setItemAsync(HIDE_AMOUNTS_KEY, FLAG_ON, options);
      } catch {
        // Not stored: it still hides until the app is closed.
      }
    },
    async turnOff() {
      set("off");
      await removeFlag();
    },
    async clear() {
      set("off");
      await removeFlag();
    },
  };
}
