import type { UsePlusPurchaseResult } from "../../features/plus/usePlusPurchase";
import type { PlanActionProps, PlanPackage } from "./PlanAction";

/** Store packages as RevenueCat gives them, with the store's own price strings. */
export const monthlyPackage: PlanPackage = {
  identifier: "$rc_monthly",
  packageType: "MONTHLY",
  product: { priceString: "£4.99" },
};
export const annualPackage: PlanPackage = {
  identifier: "$rc_annual",
  packageType: "ANNUAL",
  product: { priceString: "£44.99" },
};
const lifetimePackage: PlanPackage = {
  identifier: "$rc_lifetime",
  packageType: "LIFETIME",
  product: { priceString: "£149.00" },
};
export const storePackages: ReadonlyArray<PlanPackage> = [
  monthlyPackage,
  annualPackage,
  lifetimePackage,
];

/** A store that answers nothing: the gallery only draws each state. */
const idleStore: UsePlusPurchaseResult<PlanPackage> = {
  available: true,
  asked: true,
  packages: storePackages,
  loading: false,
  busy: false,
  problem: null,
  purchase: async () => ({ kind: "cancelled" }),
  restore: async () => false,
  refreshEntitlements: async () => null,
  seePlans: () => {},
  reload: () => {},
};

const FREE = { plus: false, until: null, source: null } as const;
const UNTIL = "2027-12-20T10:00:00.000Z";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const planActionStates = {
  notAsked: { entitlements: FREE, store: { ...idleStore, asked: false, packages: null } },
  free: { entitlements: FREE, store: idleStore },
  loading: { entitlements: FREE, store: { ...idleStore, packages: null, loading: true } },
  loadFailed: {
    entitlements: FREE,
    store: { ...idleStore, packages: null },
  },
  purchaseFailed: { entitlements: FREE, store: { ...idleStore, problem: "purchaseFailed" } },
  appStore: {
    entitlements: { plus: true, until: UNTIL, source: "app_store" },
    store: idleStore,
    os: "ios",
  },
  googlePlay: {
    entitlements: { plus: true, until: UNTIL, source: "play" },
    store: idleStore,
    os: "android",
  },
  appStoreOnAndroid: {
    entitlements: { plus: true, until: UNTIL, source: "app_store" },
    store: idleStore,
    os: "android",
  },
  stripe: { entitlements: { plus: true, until: UNTIL, source: "stripe" }, store: idleStore },
  manual: { entitlements: { plus: true, until: null, source: "manual" }, store: idleStore },
  noStore: { entitlements: FREE, store: { ...idleStore, available: false, packages: null } },
} satisfies Record<string, PlanActionProps>;
