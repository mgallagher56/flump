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
  /**
   * The line under the h1 (owner, 20 Dec 2026, "Less fog, wherever you go"), with the brand line
   * near it (`tagline`) so the fog reads as Flump's own.
   */
  lead: "Less fog, wherever you go.",
  /** The home band's sentence: the same line, naming the phones the app is for. */
  homeLine: "Less fog, wherever you go, with the Flump app for Android and iOS.",
  /** The line under the badges until the app is in the stores. */
  availability: "Coming soon to both stores.",
  /** The credit both stores ask for wherever their badges show (Apple and Google guidelines). */
  trademarks:
    "Apple and the Apple logo are trademarks of Apple Inc., registered in the U.S. and other countries and regions. App Store is a service mark of Apple Inc. Google Play and the Google Play logo are trademarks of Google LLC.",
  facts: [
    {
      id: "same-figures",
      text: "Your accounts stay up to date on your phone and the website, so your figures are with you wherever you are.",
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
      text: "Offline, your figures stay readable, and everyday changes such as balances, check-ins and budget entries are kept and sent once you are back online.",
    },
    {
      id: "calculators",
      text: "Use a range of UK finance calculators without signing up.",
    },
  ],
  meta: {
    title: "Flump mobile app for Android and iOS | Flump",
    description:
      "The Flump app for Android and iOS, coming soon: the same figures as the website, changes kept offline, Hide amounts and App lock.",
  },
} as const;

export type AppStoreKey = "app-store" | "google-play";

/** The two stores, Apple's first as on most UK sites. */
export const APP_STORES: ReadonlyArray<{ key: AppStoreKey; name: string; platform: string }> = [
  { key: "app-store", name: "App Store", platform: "iOS" },
  { key: "google-play", name: "Google Play", platform: "Android" },
];
