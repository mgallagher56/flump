/**
 * Whether RevenueCat knows the signed-in person. Their Flump user id goes to RevenueCat only once
 * the app asks for the plans for sale to show them; from then on this mark makes the app log them in
 * at each launch, so a payment the store settles later still reaches their account.
 *
 * It holds a one-way hash of the id, never the id, so a mark left behind (a failed clear) never
 * counts for the next person on the phone.
 */
import * as Crypto from "expo-crypto";
import { base64Url } from "../auth/pkce";
import { PLUS_CUSTOMER_KEY } from "./storageKeys";
import { deviceSecureStore } from "./themePreference";
import type { SyncSecureStoreLike } from "./themePreference";

export interface PlusCustomerMark {
  /** False too when the store cannot be read: that person is logged in at "Your plan". */
  isFor(userId: string): Promise<boolean>;
  /** Never throws: unstored, the person is logged in only at "Your plan". */
  set(userId: string): Promise<void>;
  /** Never throws. */
  clear(): Promise<void>;
}

/** `accessible` is expo-secure-store's WHEN_UNLOCKED_THIS_DEVICE_ONLY, as the theme store's. */
export function createPlusCustomerMark(
  store: SyncSecureStoreLike,
  accessible: number,
  sha256: (text: string) => Promise<Uint8Array>,
): PlusCustomerMark {
  const options = { keychainAccessible: accessible };
  const hashOf = async (userId: string) => base64Url(await sha256(userId));
  return {
    async isFor(userId) {
      try {
        const stored = store.getItem(PLUS_CUSTOMER_KEY, options);
        return stored !== null && stored === (await hashOf(userId));
      } catch {
        return false;
      }
    },
    async set(userId) {
      try {
        await store.setItemAsync(PLUS_CUSTOMER_KEY, await hashOf(userId), options);
      } catch {
        // Not stored: see above.
      }
    },
    async clear() {
      try {
        await store.deleteItemAsync(PLUS_CUSTOMER_KEY, options);
      } catch {
        // Left behind: it counts for nobody else, and the next sign-out tries again.
      }
    },
  };
}

/** In memory only: tests, and a host app without the native module (Expo Go). */
export function memoryPlusCustomerMark(initial: string | null = null): PlusCustomerMark {
  let known = initial;
  return {
    isFor: async (userId) => known === userId,
    async set(userId) {
      known = userId;
    },
    async clear() {
      known = null;
    },
  };
}

/** SHA-256 of an ASCII text, such as a WorkOS user id. */
async function sha256(text: string): Promise<Uint8Array> {
  const bytes = Uint8Array.from(text, (char) => char.charCodeAt(0));
  return new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes));
}

export function devicePlusCustomerMark(): PlusCustomerMark {
  const device = deviceSecureStore();
  return device
    ? createPlusCustomerMark(device.store, device.accessible, sha256)
    : memoryPlusCustomerMark();
}
