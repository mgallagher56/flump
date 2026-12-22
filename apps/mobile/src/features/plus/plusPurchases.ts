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
  /** No SDK key in this build, nobody signed in, or RevenueCat still refuses the sign-in. */
  | { kind: "unavailable" };

/**
 * RevenueCat's code for a payment the store has not settled yet (`PURCHASES_ERROR_CODE.
 * PAYMENT_PENDING_ERROR`, "20" in purchases-typescript-internal 20.16.0).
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
  /**
   * Makes RevenueCat forget the signed-in user. `forgetSaved`: also forget an id the SDK saved in an
   * earlier run of the app, which could make the customer of an erased account again.
   */
  logOut(options?: { forgetSaved?: boolean }): Promise<void>;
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
  /** The Flump user RevenueCat has confirmed. */
  let userId: string | null = null;
  /** The Flump user signed in now, kept so a failed `logIn` can be tried again before buying. */
  let wantedUserId: string | null = null;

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

  /** The last identity call: the SDK gets them one at a time, in the order they were asked for. */
  let last: Promise<void> = Promise.resolve();
  const inOrder = (call: () => Promise<void>): Promise<void> => {
    const next = last.then(call);
    last = next.catch(() => {});
    return next;
  };

  const logIn = async (flumpUserId: string): Promise<void> => {
    if (!configure()) {
      return;
    }
    wantedUserId = flumpUserId;
    await inOrder(async () => {
      // Signed out, or in as someone else, while waiting: that call has the say now.
      if (wantedUserId !== flumpUserId || userId === flumpUserId) {
        return;
      }
      await deps.sdk.logIn(flumpUserId);
      userId = flumpUserId;
    });
  };

  /**
   * True once RevenueCat knows this phone as the signed-in Flump user, never an earlier one. A
   * `logIn` that failed at sign-in (no network, a store hiccup) is tried again here, so buying
   * recovers without a restart.
   */
  const ensureIdentity = async (): Promise<boolean> => {
    if (!configure()) {
      return false;
    }
    if (wantedUserId !== null && userId !== wantedUserId) {
      try {
        await logIn(wantedUserId);
      } catch {
        return false;
      }
    }
    return userId !== null && userId === wantedUserId;
  };

  return {
    configure,
    isAvailable: () => apiKey !== null,
    currentUserId: () => (userId === wantedUserId ? userId : null),
    logIn,
    async logOut({ forgetSaved = false } = {}) {
      wantedUserId = null;
      // An ordinary signed-out launch never starts the SDK; an ended or erased account does.
      const forget = forgetSaved && configure();
      await inOrder(async () => {
        if (!forget && userId === null) {
          return;
        }
        userId = null;
        try {
          await deps.sdk.logOut();
        } catch {
          // Already anonymous: RevenueCat refuses logOut then, and there is nothing to undo.
        }
      });
    },
    async getPackages() {
      if (!configure()) {
        return null;
      }
      const offerings = await deps.sdk.getOfferings();
      return offerings.current?.availablePackages ?? [];
    },
    async purchase(pkg) {
      if (!(await ensureIdentity())) {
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
      if (!(await ensureIdentity())) {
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
