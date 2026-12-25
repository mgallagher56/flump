import { plusBenefitsOn } from "@flump/copy/plusBenefits";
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
export const storePackages: ReadonlyArray<PlanPackage> = [monthlyPackage, annualPackage];

/** The plans for two. RevenueCat names its packages alike in every offering. */
export const packagesForTwo: ReadonlyArray<PlanPackage> = [
  { ...monthlyPackage, product: { priceString: "£7.49" } },
  { ...annualPackage, product: { priceString: "£64.99" } },
];

/** A store that answers nothing: the gallery only draws each state. */
const idleStore: UsePlusPurchaseResult<PlanPackage> = {
  available: true,
  asked: true,
  packages: storePackages,
  packagesForTwo: null,
  loading: false,
  busy: false,
  problem: null,
  purchase: async () => ({ kind: "cancelled" }),
  restore: async () => false,
  refreshEntitlements: async () => null,
  seePlans: () => {},
  reload: () => {},
};

const ORIGIN = "https://flump.io";
const FREE = { plus: false, until: null, source: null, shared: false } as const;
const EVERYTHING = plusBenefitsOn(() => true, { country: "GB" });
const JUST_WORK = plusBenefitsOn((area) => area === "workLog" || area === "selfAssessment", {
  country: "GB",
});
const onFree = { entitlements: FREE, marketingOrigin: ORIGIN, benefits: JUST_WORK };
const UNTIL = "2027-12-20T10:00:00.000Z";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const planActionStates = {
  notAsked: { ...onFree, store: { ...idleStore, asked: false, packages: null } },
  free: { ...onFree, store: idleStore },
  /** The areas Plus adds to are open too, so the list above the plans has every line. */
  everythingOpen: { ...onFree, store: idleStore, benefits: EVERYTHING, askOpen: true },
  forTwoOnSale: { ...onFree, store: { ...idleStore, packagesForTwo } },
  paidForByOther: {
    marketingOrigin: ORIGIN,
    benefits: JUST_WORK,
    entitlements: { plus: true, until: UNTIL, source: null, shared: true },
    store: { ...idleStore, asked: false, packages: null },
  },
  loading: { ...onFree, store: { ...idleStore, packages: null, loading: true } },
  loadFailed: {
    ...onFree,
    store: { ...idleStore, packages: null },
  },
  purchaseFailed: { ...onFree, store: { ...idleStore, problem: "purchaseFailed" } },
  appStore: {
    marketingOrigin: ORIGIN,
    benefits: JUST_WORK,
    entitlements: { plus: true, until: UNTIL, source: "app_store", shared: false },
    store: idleStore,
    os: "ios",
  },
  googlePlay: {
    marketingOrigin: ORIGIN,
    benefits: JUST_WORK,
    entitlements: { plus: true, until: UNTIL, source: "play", shared: false },
    store: idleStore,
    os: "android",
  },
  appStoreOnAndroid: {
    marketingOrigin: ORIGIN,
    benefits: JUST_WORK,
    entitlements: { plus: true, until: UNTIL, source: "app_store", shared: false },
    store: idleStore,
    os: "android",
  },
  stripe: {
    marketingOrigin: ORIGIN,
    benefits: JUST_WORK,
    entitlements: { plus: true, until: UNTIL, source: "stripe", shared: false },
    store: idleStore,
  },
  manual: {
    marketingOrigin: ORIGIN,
    benefits: JUST_WORK,
    entitlements: { plus: true, until: null, source: "manual", shared: false },
    store: idleStore,
  },
  noStore: { ...onFree, store: { ...idleStore, available: false, packages: null } },
} satisfies Record<string, PlanActionProps>;
