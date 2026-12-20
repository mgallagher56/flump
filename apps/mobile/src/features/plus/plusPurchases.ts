import { Platform } from "react-native";
/**
 * Flump Plus in the phone apps, sold through the App Store and Google Play by RevenueCat (owner, 11
 * and 20 December 2026). The phone only buys; the backend learns of each purchase from RevenueCat's
 * webhook (`POST /v1/webhooks/revenuecat`), and `GET /v1/me/entitlements` stays the one answer to
 * "has Plus".
 *
 * - The RevenueCat public SDK keys are `EXPO_PUBLIC_REVENUECAT_IOS_KEY` and
 *   `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` (public, inlined into the bundle like every
 *   `EXPO_PUBLIC_*`). With no key for the platform everything here is a quiet no-op.
 * - RevenueCat's app user id is the Flump user id (`Purchases.logIn` after sign-in): the backend
 *   grants Plus only to a known Flump user and ignores anonymous ids, so nothing is bought before
 *   `logIn`.
 * - Never link out to the web checkout from the phone (App Store rules): Plus is bought here only
 *   through the store.
 */
import Purchases from "react-native-purchases";
import type { PurchasesPackage } from "react-native-purchases";

/**
 * The calls Flump makes on react-native-purchases, so tests can pass a fake. `Pkg` is the store
 * package type: `PurchasesPackage` in the app, a small stand-in in tests.
 */
export interface PurchasesSdk<Pkg> {
  configure(options: { apiKey: string }): void;
  logIn(appUserID: string): Promise<object>;
  logOut(): Promise<object>;
  getOfferings(): Promise<{
    readonly current: { readonly availablePackages: ReadonlyArray<Pkg> } | null;
  }>;
  purchasePackage(aPackage: Pkg): Promise<object>;
  restorePurchases(): Promise<object>;
}

export interface RevenueCatKeySource {
  readonly EXPO_PUBLIC_REVENUECAT_IOS_KEY?: string;
  readonly EXPO_PUBLIC_REVENUECAT_ANDROID_KEY?: string;
}

/** The SDK key for this platform, or null where none is set (or on any other platform). */
export function revenueCatApiKey(os: string, source: RevenueCatKeySource): string | null {
  const raw =
    os === "ios"
      ? source.EXPO_PUBLIC_REVENUECAT_IOS_KEY
      : os === "android"
        ? source.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY
        : undefined;
  const key = raw?.trim() ?? "";
  return key.length > 0 ? key : null;
}

export type PurchaseOutcome =
  /** The store took the payment; the backend hears from RevenueCat's webhook. */
  | { kind: "purchased" }
  /** The person closed the store sheet. Not an error. */
  | { kind: "cancelled" }
  /** Waiting on the store (Ask to Buy, a slow payment method). */
  | { kind: "pending" }
  | { kind: "failed" }
  /** No SDK key in this build, or nobody signed in yet. */
  | { kind: "unavailable" };

/**
 * RevenueCat's code for a payment the store has not settled yet (`PURCHASES_ERROR_CODE.
 * PAYMENT_PENDING_ERROR`, "20" in purchases-typescript-internal 21.8.0).
 */
const PAYMENT_PENDING_CODE = "20";

const isCancelled = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "userCancelled" in error &&
  error.userCancelled === true;

const isPending = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  String(error.code) === PAYMENT_PENDING_CODE;

export interface PlusPurchases<Pkg = PurchasesPackage> {
  /** Configures the SDK once. False (and nothing happens) without a key. */
  configure(): boolean;
  isAvailable(): boolean;
  /** The Flump user RevenueCat knows this phone as, or null. */
  currentUserId(): string | null;
  logIn(flumpUserId: string): Promise<void>;
  logOut(): Promise<void>;
  /** The current offering's packages, or null when unavailable. */
  getPackages(): Promise<ReadonlyArray<Pkg> | null>;
  purchase(pkg: Pkg): Promise<PurchaseOutcome>;
  /** True when the store answered (whether or not anything was found). */
  restorePurchases(): Promise<boolean>;
}

export function createPlusPurchases<Pkg>(deps: {
  sdk: PurchasesSdk<Pkg>;
  os: string;
  source: RevenueCatKeySource;
}): PlusPurchases<Pkg> {
  const apiKey = revenueCatApiKey(deps.os, deps.source);
  let configured = false;
  let userId: string | null = null;

  const configure = (): boolean => {
    if (!apiKey) {
      return false;
    }
    if (!configured) {
      deps.sdk.configure({ apiKey });
      configured = true;
    }
    return true;
  };

  return {
    configure,
    isAvailable: () => apiKey !== null,
    currentUserId: () => userId,
    async logIn(flumpUserId) {
      if (!configure() || userId === flumpUserId) {
        return;
      }
      await deps.sdk.logIn(flumpUserId);
      userId = flumpUserId;
    },
    async logOut() {
      if (!configured || userId === null) {
        return;
      }
      userId = null;
      try {
        await deps.sdk.logOut();
      } catch {
        // Already anonymous: RevenueCat refuses logOut then, and there is nothing to undo.
      }
    },
    async getPackages() {
      if (!configure()) {
        return null;
      }
      const offerings = await deps.sdk.getOfferings();
      return offerings.current?.availablePackages ?? [];
    },
    async purchase(pkg) {
      if (!configure() || userId === null) {
        return { kind: "unavailable" };
      }
      try {
        await deps.sdk.purchasePackage(pkg);
        return { kind: "purchased" };
      } catch (error) {
        if (isCancelled(error)) {
          return { kind: "cancelled" };
        }
        if (isPending(error)) {
          return { kind: "pending" };
        }
        return { kind: "failed" };
      }
    },
    async restorePurchases() {
      if (!configure() || userId === null) {
        return false;
      }
      try {
        await deps.sdk.restorePurchases();
        return true;
      } catch {
        return false;
      }
    },
  };
}

/** The app's one instance, with the keys Expo inlined at bundle time. */
export const plusPurchases: PlusPurchases = createPlusPurchases<PurchasesPackage>({
  sdk: Purchases,
  os: Platform.OS,
  source: {
    EXPO_PUBLIC_REVENUECAT_IOS_KEY: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
    EXPO_PUBLIC_REVENUECAT_ANDROID_KEY: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
  },
});
