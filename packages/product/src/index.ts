/**
 * What makes this product this one: its name, addresses, inboxes and the names it sells under.
 * Shared code reads them from here and never types them, so another product replaces this file
 * (docs/agents/layers.md). Values only: no functions, and no import from the rest of the repo.
 *
 * Some of these are held outside the code as well. Changing one here alone breaks something:
 * - `paidPlan.priceKey` starts the lookup keys of the live Stripe prices and the store product ids.
 * - `fileSlug` is only the start of a downloaded file's name, so it is safe to change.
 */
export const PRODUCT = {
  /** The product's name, as people read it. */
  name: "Flump",
  /** The start of the name of a file people download: `flump-export-2026-12-23.json`. */
  fileSlug: "flump",
  /**
   * The public addresses (the domain was bought on 17 December 2026). Each app reads its deployed
   * address from the environment first; these are the fallbacks when it is unset, so a production
   * build never points people at a host the hosting service made up.
   */
  origins: {
    /** The marketing site, which is also the home of the legal pages. */
    marketing: "https://flump.io",
    /** The signed-in web app. */
    app: "https://app.flump.io",
    /** The backend API (no `/v1`). */
    api: "https://api.flump.io",
  },
  /** The inboxes people can write to. */
  emails: {
    support: "support@flump.io",
    security: "security@flump.io",
    /** An example of the sender address, for a message about a wrong one. */
    sender: "hello@flump.io",
  },
  /** The plan people pay for. */
  paidPlan: {
    name: "Flump Plus",
    /** `<priceKey>_monthly`, `<priceKey>_two_annual` and so on. */
    priceKey: "flump_plus",
  },
} as const;
