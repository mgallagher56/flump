/**
 * The Flump mobile app on the marketing site (feature review, owner, 9 Dec 2026): a page of its own
 * and a band on the home page, showing the app is on Android and iOS. The app is not in the stores
 * yet: the stores' own badges show as pictures, not links, with "Coming soon to both stores" and
 * "Get started" (owner, 9 and 11 Dec 2026). The badges become links at store release. Pure
 * data (no React), so the Express server can read the path.
 *
 * Every fact is a thing the app does today (functionality map, `pages/mobile`). Nothing here
 * promises a feature that is not built.
 */
export const MOBILE_APP = {
  path: "/mobile-app",
  /** The Features menu, the footer and the home band's link. */
  navLabel: "Mobile app",
  menuDescription: "Coming soon to Android and iOS",
  h1: "Flump on your phone",
  /**
   * The line under the h1 (owner, 20 Dec 2026, "Less fog, wherever you go"), with the brand line
   * near it (`tagline`) so the fog reads as Flump's own.
   */
  lead: "Less fog, wherever you go.",
  /** The home band's sentence: the same line, naming the phones the app is for. */
  homeLine: "Less fog, wherever you go. The Flump app is coming soon to Android and iOS.",
  facts: [
    {
      id: "same-figures",
      text: "Your accounts stay up to date on your phone and the website, so your figures are with you wherever you are.",
    },
    {
      id: "hide-amounts",
      text: "When someone can see your screen, Hide amounts covers every figure on Home and the Accounts list.",
    },
    {
      id: "app-lock",
      text: "App lock is always on: Flump asks for your phone's own lock, such as a fingerprint, face or passcode, when you open it.",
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
      "The Flump app is coming soon to Android and iOS. It has the same figures as the website, Hide amounts and App lock. Changes you make offline are kept.",
  },
} as const;
