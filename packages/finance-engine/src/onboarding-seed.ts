/**
 * The onboarding seed's storage key and its clear, on their own (`@flump/finance-engine/onboarding-seed`).
 * The web app's shell clears the seed on sign-out on every route, so this entry reaches only the
 * storage driver: no seed decoding, no tax year rules and no vector catalogue. `persistence.ts`
 * re-exports both, so the package root hands out the same functions.
 */
import { STORAGE_KEYS } from "@flump/product";
import { getStorageDriver } from "./storage-driver.js";

export const ONBOARDING_SEED_STORAGE_KEY = STORAGE_KEYS.onboardingSeed;

/**
 * Safely clears the onboarding seed state from both localStorage and cookies.
 */
export function clearOnboardingSeed(): void {
  const driver = getStorageDriver();
  driver.removeItem(ONBOARDING_SEED_STORAGE_KEY);
  driver.removeCookie(ONBOARDING_SEED_STORAGE_KEY);
}
