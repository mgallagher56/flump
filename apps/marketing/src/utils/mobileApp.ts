/**
 * The Flump mobile app on the marketing site (feature review, owner, 9 Dec 2026): a page of its own
 * and a band on the home page, showing the app is on Android and iOS. The app is not in the stores
 * yet: the stores' own badges show as pictures, not links, with "Coming soon to both stores" and
 * "Join the waitlist" (owner, 9 and 11 Dec 2026). The badges become links at store release. Pure
 * data (no React), so the Express server can read the path.
 *
 * Every fact is a thing the app does today (functionality map, `pages/mobile`). Nothing here
 * promises a feature that is not built.
 */
export const MOBILE_APP = {
  path: "/mobile-app",
  /** The Features menu, the footer and the home band's link. */
  navLabel: "Mobile app",
  menuDescription: "Android and iOS, coming soon",
  h1: "Flump on your phone",
  lead: "The Flump app for Android and iOS, with the same five areas and the same saved figures as the website.",
  /** The line under the badges until the app is in the stores. */
  availability: "Coming soon to both stores.",
  /** The credit both stores ask for wherever their badges show (Apple and Google guidelines). */
  trademarks:
    "Apple and the Apple logo are trademarks of Apple Inc., registered in the U.S. and other countries and regions. App Store is a service mark of Apple Inc. Google Play and the Google Play logo are trademarks of Google LLC.",
  facts: [
    {
      id: "same-figures",
      text: "Sign in with the same account. Figures you save on your phone show on the website, and the other way round.",
    },
    {
      id: "five-areas",
      text: "The same five areas as the website, from your accounts and budget to your income, savings, pension and debts.",
    },
    {
      id: "hide-amounts",
      text: "Hide amounts covers every figure on Home and the Accounts list, for when someone can see your screen.",
    },
    {
      id: "app-lock",
      text: "App lock keeps Flump covered until you open it with your phone's own lock, such as a fingerprint, face or passcode.",
    },
    {
      id: "offline",
      text: "With no signal, your saved figures stay readable, with how old they are.",
    },
    {
      id: "calculators",
      text: "The eight UK calculators work without an account.",
    },
  ],
  meta: {
    title: "Flump mobile app for Android and iOS | Flump",
    description:
      "The Flump app for Android and iOS, coming soon: the same five areas and saved figures as the website, with Hide amounts and App lock.",
  },
} as const;

export type AppStoreKey = "app-store" | "google-play";

/** The two stores, Apple's first as on most UK sites. */
export const APP_STORES: ReadonlyArray<{ key: AppStoreKey; name: string; platform: string }> = [
  { key: "app-store", name: "App Store", platform: "iOS" },
  { key: "google-play", name: "Google Play", platform: "Android" },
];
