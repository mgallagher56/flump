/**
 * What every page needs to know about the feature pages: their names, addresses and menu lines. The
 * routes, the header, the footer and the sitemap read them here. Each feature page's own words are
 * in `featureAreas.ts` and `mobileApp.ts`, which only the pages that show them load, so a page such
 * as Privacy does not carry the copy of six others. Pure data (no React, no imports).
 */

export type MoneyAreaKey =
  | "accounts"
  | "budget"
  | "pay"
  | "savings-and-pension"
  | "debt-and-borrowing";

type FeatureKey = MoneyAreaKey | "ai-connection";

export interface FeatureLink {
  key: FeatureKey;
  /** The app's own name for the area, used as the small label, menu label and strip label. */
  name: string;
  path: `/features/${FeatureKey}`;
  /** One line under the name in the desktop Features menu. */
  menuDescription: string;
}

/** The five areas, in the order the app's own navigation gives them. */
export const MONEY_AREA_LINKS = {
  accounts: {
    key: "accounts",
    name: "Accounts",
    path: "/features/accounts",
    menuDescription: "Every account and your net worth",
  },
  budget: {
    key: "budget",
    name: "Budget",
    path: "/features/budget",
    menuDescription: "What is left over each month",
  },
  pay: {
    key: "pay",
    name: "Income",
    path: "/features/pay",
    menuDescription: "Take-home pay and Self Assessment",
  },
  "savings-and-pension": {
    key: "savings-and-pension",
    name: "Savings and retirement",
    path: "/features/savings-and-pension",
    menuDescription: "Savings, pension pots and retirement plan",
  },
  "debt-and-borrowing": {
    key: "debt-and-borrowing",
    name: "Debt and borrowing",
    path: "/features/debt-and-borrowing",
    menuDescription: "What you owe and when it could be paid off",
  },
} as const satisfies { [K in MoneyAreaKey]: FeatureLink & { key: K } };

/** Whether an area's page keeps a calculator to try (D9): Pay, and Debt and borrowing. */
export const hasTryIt = (key: MoneyAreaKey): key is "pay" | "debt-and-borrowing" =>
  key === "pay" || key === "debt-and-borrowing";

/** The AI connection, presented like any other feature (owner, 20 November 2026). */
export const AI_CONNECTION_LINK = {
  key: "ai-connection",
  // One name with the app (feature review, 9 Dec 2026): the page keeps its address.
  name: "Connect AI",
  path: "/features/ai-connection",
  menuDescription: "Use your own AI assistant with your saved figures",
} as const satisfies FeatureLink;

/** The five areas, then the AI connection: the order of the Features menu and the footer. */
export const FEATURE_LINKS: ReadonlyArray<FeatureLink> = [
  ...Object.values(MONEY_AREA_LINKS),
  AI_CONNECTION_LINK,
];

/** The "Flump features" page (D1: never "What Flump covers"). */
export const FEATURES_INDEX_LINK = {
  path: "/features",
  navLabel: "Features",
  /** The home page's features band and its link name the page this way. */
  title: "Flump features",
  /** The Features menu and the footer (the approved features prototype, 27 Nov 2026). */
  menuLabel: "All features",
  menuDescription: "The full list of features",
} as const;

/** The mobile app's page. */
export const MOBILE_APP_LINK = {
  path: "/mobile-app",
  /** The Features menu, the footer and the home band's link. */
  navLabel: "Mobile app",
  menuDescription: "Coming soon to Android and iOS",
} as const;
