/**
 * The phone app's two stores, for the marketing site and the web app. The app is not in the stores
 * yet (owner, 9 and 11 Dec 2026): the badges are pictures, not links, until store release.
 */
export type AppStoreKey = "app-store" | "google-play";

/** Apple's first, as on most UK sites. */
export const APP_STORES: ReadonlyArray<{ key: AppStoreKey; name: string }> = [
  { key: "app-store", name: "App Store" },
  { key: "google-play", name: "Google Play" },
];

/** The line under the badges until the app is in the stores. */
export const STORE_AVAILABILITY = "Coming soon to both stores.";

/** The credit both stores ask for wherever their badges show (Apple and Google guidelines). */
export const STORE_TRADEMARKS =
  "Apple and the Apple logo are trademarks of Apple Inc., registered in the U.S. and other countries and regions. App Store is a service mark of Apple Inc. Google Play and the Google Play logo are trademarks of Google LLC.";
