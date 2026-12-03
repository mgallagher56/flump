import { decodeSeedPayload, encodeSeedPayload } from "./profile.js";
import type { ProfilePersistenceAdapter } from "./profile.js";
import { getStorageDriver, parseCookieValue } from "./storage-driver.js";
import type { FinancialBaseline, OnboardingSeedPayload } from "./types.js";

export { InMemoryProfileAdapter, type ProfilePersistenceAdapter } from "./profile.js";
export * from "./session-presence.js";
export * from "./storage-driver.js";

export const ONBOARDING_SEED_STORAGE_KEY = "flump_onboarding_seed";
/**
 * The seed carries salary, debts and savings, and the cookie is readable by script and sent with
 * every request to the host, so it lives for one hour (long enough to finish sign-up).
 */
export const ONBOARDING_SEED_MAX_AGE_SECONDS = 3600;

/**
 * Safely persists onboarding seed state across both localStorage and root cookies (host-only).
 */
export function persistOnboardingSeed(payload: any): void {
  const driver = getStorageDriver();
  const encoded = encodeSeedPayload(payload);
  driver.setItem(ONBOARDING_SEED_STORAGE_KEY, encoded);
  driver.setCookie(ONBOARDING_SEED_STORAGE_KEY, encoded, ONBOARDING_SEED_MAX_AGE_SECONDS);
}

/**
 * Safely reads the onboarding seed state from cookies or localStorage.
 */
export function readOnboardingSeed(): any | null {
  const driver = getStorageDriver();

  // 1. Try reading from cookie
  const cookieVal = driver.getCookie(ONBOARDING_SEED_STORAGE_KEY);
  if (cookieVal) {
    const decoded = decodeSeedPayload(cookieVal);
    if (decoded) {
      return decoded;
    }
  }

  // 2. Fall back to localStorage
  const raw = driver.getItem(ONBOARDING_SEED_STORAGE_KEY);
  if (raw) {
    const decoded = decodeSeedPayload(raw);
    if (decoded) {
      return decoded;
    }
  }

  return null;
}

/**
 * Reads onboarding seed payload from a server-side request Cookie header.
 */
export function readOnboardingSeedFromHeader(cookieHeader: string | null | undefined): any | null {
  if (!cookieHeader) {
    return null;
  }
  try {
    const raw = parseCookieValue(cookieHeader, ONBOARDING_SEED_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    return decodeSeedPayload(raw);
  } catch {
    return null;
  }
}

/**
 * Safely clears the onboarding seed state from both localStorage and cookies.
 */
export function clearOnboardingSeed(): void {
  const driver = getStorageDriver();
  driver.removeItem(ONBOARDING_SEED_STORAGE_KEY);
  driver.removeCookie(ONBOARDING_SEED_STORAGE_KEY);
}

/**
 * Safely reads and clears the onboarding seed state.
 */
export function readAndClearOnboardingSeed(): any | null {
  const result = readOnboardingSeed();
  clearOnboardingSeed();
  return result;
}

/**
 * Browser cookie adapter implementing ProfilePersistenceAdapter.
 */
export class BrowserCookieSeedAdapter implements ProfilePersistenceAdapter {
  private fallbackBaseline: FinancialBaseline | null = null;

  getBaseline(): FinancialBaseline | null {
    return this.fallbackBaseline;
  }

  saveBaseline(baseline: FinancialBaseline): void {
    this.fallbackBaseline = { ...baseline };
  }

  getSeed(): OnboardingSeedPayload | null {
    return readOnboardingSeed();
  }

  saveSeed(seed: OnboardingSeedPayload): void {
    persistOnboardingSeed(seed);
  }

  clearSeed(): void {
    clearOnboardingSeed();
  }
}
