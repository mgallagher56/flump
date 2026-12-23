/**
 * The pass Flump's server gives this phone when someone signs in with an emailed code. Sent with the
 * next request for a code, it gives the phone its own allowance, so a stranger asking for codes to
 * the same address cannot use up the owner's. It signs nobody in. Kept through sign-out, which is
 * when it is needed; cleared when the account is deleted, by the reinstall wipe, and once it is 180
 * days old, which is looked at whenever the app starts.
 */
import { SIGN_IN_DEVICE_KEY } from "./storageKeys";
import type { SyncSecureStoreLike } from "./themePreference";

/** As long as the server takes it (`DEVICE_MS`). A phone's store never drops anything by itself. */
const KEEP_MS = 180 * 24 * 60 * 60_000;

export interface SignInDevicePass {
  /** Null when there is none or the store cannot be read: the shared allowance then applies. */
  read(): string | null;
  /** Never throws. */
  save(pass: string): Promise<void>;
  /** Never throws. */
  clear(): Promise<void>;
}

export function createSignInDevicePass(
  store: SyncSecureStoreLike,
  accessible: number,
  now: () => number = Date.now,
): SignInDevicePass {
  const options = { keychainAccessible: accessible };
  const devicePass: SignInDevicePass = {
    read() {
      try {
        const [, savedAt, pass] =
          /^(\d+):(.+)$/.exec(store.getItem(SIGN_IN_DEVICE_KEY, options) ?? "") ?? [];
        if (!pass) {
          return null;
        }
        if (now() - Number(savedAt) >= KEEP_MS) {
          void devicePass.clear();
          return null;
        }
        return pass;
      } catch {
        return null;
      }
    },
    async save(pass) {
      try {
        await store.setItemAsync(SIGN_IN_DEVICE_KEY, `${now()}:${pass}`, options);
      } catch {
        // Not kept: the next code counts towards the shared allowance.
      }
    },
    async clear() {
      try {
        await store.deleteItemAsync(SIGN_IN_DEVICE_KEY, options);
      } catch {
        // Left behind: it signs nobody in, and the next sign-in replaces it.
      }
    },
  };
  // Clears one that has run out, even if nobody asks for a code again.
  devicePass.read();
  return devicePass;
}
