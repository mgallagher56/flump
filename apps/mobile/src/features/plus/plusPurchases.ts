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
 * - RevenueCat's app user id is the Flump user id (`Purchases.logIn`): the backend grants Plus only
 *   to a known Flump user and ignores anonymous ids, so nothing is bought before `logIn`.
 * - RevenueCat gets that id only once the person presses "See plans" (`getPackages`), buys or
 *   restores, never at sign-in (owner, 22 December 2026): most people never buy.
 * - Never link out to the web checkout from the phone (App Store rules): Plus is bought here only
 *   through the store.
 */
import Purchases from "react-native-purchases";
import type { PurchasesPackage } from "react-native-purchases";
import { devicePlusCustomerMark } from "../../device/plusCustomerMark";
import type { PlusCustomerMark } from "../../device/plusCustomerMark";

/**
 * The calls Flump makes on react-native-purchases, so tests can pass a fake. `Pkg` is the store
 * package type: `PurchasesPackage` in the app, a small stand-in in tests.
 */
export interface PurchasesSdk<Pkg> {
  configure(options: { apiKey: string; appUserID: string }): void;
  logIn(appUserID: string): Promise<object>;
  logOut(): Promise<object>;
  getOfferings(): Promise<{
    readonly current: { readonly availablePackages: ReadonlyArray<Pkg> } | null;
    /** Every offering by its RevenueCat name. */
    readonly all?: Readonly<Record<string, { readonly availablePackages: ReadonlyArray<Pkg> }>>;
  }>;
  purchasePackage(aPackage: Pkg): Promise<object>;
  restorePurchases(): Promise<object>;
}

/** The RevenueCat offering that holds the plans for two (docs/runbooks/plus-for-two.md). */
const TWO_OFFERING = "two";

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
  isAvailable(): boolean;
  /**
   * The Flump user signed in on this phone. RevenueCat hears of them now only if it knows them
   * already; otherwise not until they ask for the plans. Never rejects.
   */
  signIn(flumpUserId: string): Promise<void>;
  /**
   * Nobody is signed in: the SDK forgets the user. Never starts the SDK for it, which would contact
   * RevenueCat as an account that may be erased; an id saved in an earlier run stays unused on the
   * phone until the next person's replaces it. Never rejects.
   */
  signOut(): Promise<void>;
  /**
   * The current offering's packages, or null when unavailable. For "Your plan" only: this is what
   * gives RevenueCat the signed-in person's id. `people: 2` reads the plans for two instead.
   */
  getPackages(people?: 1 | 2): Promise<ReadonlyArray<Pkg> | null>;
  purchase(pkg: Pkg): Promise<PurchaseOutcome>;
  /** True when the store answered (whether or not anything was found). */
  restorePurchases(): Promise<boolean>;
}

export function createPlusPurchases<Pkg>(deps: {
  sdk: PurchasesSdk<Pkg>;
  os: string;
  source: RevenueCatKeySource;
  mark: PlusCustomerMark;
}): PlusPurchases<Pkg> {
  const apiKey = revenueCatApiKey(deps.os, deps.source);
  let configured = false;
  /** The SDK was given a Flump user id, confirmed or not, and has not been told to forget it. */
  let holdsUser = false;
  /** The Flump user RevenueCat has confirmed. */
  let userId: string | null = null;
  /** The Flump user signed in now, kept so a failed `logIn` can be tried again before buying. */
  let wantedUserId: string | null = null;

  /** The last identity call: the SDK gets them one at a time, in the order they were asked for. */
  let last: Promise<void> = Promise.resolve();
  const inOrder = (call: () => Promise<void>): Promise<void> => {
    const next = last.then(call);
    last = next.catch(() => {});
    return next;
  };

  /**
   * True once RevenueCat knows this phone as the signed-in Flump user, never an earlier one. A
   * `logIn` that failed (no network, a store hiccup) is tried again at the next call, so buying
   * recovers without a restart. `onlyIfKnown`: not unless RevenueCat already knows them.
   */
  const ensureIdentity = async ({ onlyIfKnown = false } = {}): Promise<boolean> => {
    const wanted = wantedUserId;
    if (wanted === null || !apiKey) {
      return false;
    }
    try {
      await inOrder(async () => {
        if (userId === wanted || (onlyIfKnown && !(await deps.mark.isFor(wanted)))) {
          return;
        }
        // Before the check below, so nothing is awaited between it and the SDK.
        await deps.mark.set(wanted);
        // Signed out, or in as someone else, while waiting: that call has the say now.
        if (wantedUserId !== wanted) {
          return;
        }
        holdsUser = true;
        if (!configured) {
          // Always started as this person: the SDK then replaces an id saved in an earlier run (or
          // restored from a backup) and never contacts RevenueCat as an earlier, maybe erased, user.
          deps.sdk.configure({ apiKey, appUserID: wanted });
          configured = true;
        }
        // Also right after configure: it says whether the SDK holds this person's customer.
        await deps.sdk.logIn(wanted);
        userId = wanted;
      });
    } catch {
      return false;
    }
    return userId === wanted && wantedUserId === wanted;
  };

  return {
    isAvailable: () => apiKey !== null,
    async signIn(flumpUserId) {
      wantedUserId = flumpUserId;
      await ensureIdentity({ onlyIfKnown: true });
    },
    async signOut() {
      wantedUserId = null;
      if (!apiKey) {
        return;
      }
      await inOrder(async () => {
        userId = null;
        if (holdsUser) {
          holdsUser = false;
          try {
            await deps.sdk.logOut();
          } catch {
            // Already anonymous: RevenueCat refuses logOut then, and there is nothing to undo.
          }
        }
        await deps.mark.clear();
      });
    },
    async getPackages(people = 1) {
      if (!apiKey) {
        return null;
      }
      // Prices still show when logIn fails: purchase() and restorePurchases() try it again.
      await ensureIdentity();
      if (!configured) {
        throw new Error("RevenueCat has not started: nobody is signed in, or the SDK failed");
      }
      const offerings = await deps.sdk.getOfferings();
      const offering = people === 2 ? offerings.all?.[TWO_OFFERING] : offerings.current;
      return offering?.availablePackages ?? [];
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
  mark: devicePlusCustomerMark(),
  source: {
    EXPO_PUBLIC_REVENUECAT_IOS_KEY: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
    EXPO_PUBLIC_REVENUECAT_ANDROID_KEY: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
  },
});
