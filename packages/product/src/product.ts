/** What makes this product this one. Read as `PRODUCT.name` (index.ts says how these files work). */

/** The product's name, as people read it. */
export const name = "Flump";

/** The start of the name of a file people download: `flump-export-2026-12-23.json`. */
export const fileSlug = "flump";

/**
 * The public addresses (the domain was bought on 17 December 2026). Each app reads its deployed
 * address from the environment first; these are the fallbacks when it is unset, so a production
 * build never points people at a host the hosting service made up.
 */
export const origins = {
  /** The marketing site, which is also the home of the legal pages. */
  marketing: "https://flump.io",
  /** The signed-in web app. */
  app: "https://app.flump.io",
  /** The backend API (no `/v1`). */
  api: "https://api.flump.io",
} as const;

/** The inboxes people can write to. */
export const emails = {
  support: "support@flump.io",
  security: "security@flump.io",
} as const;

/** Ends the made-up address each AI app sign-in is finished with. No mail is received here. */
export const aiAppSignInEmailHost = "ai-sign-in.flump.io";

/** An example of the address email is sent from, for a message about a wrong one. */
export const senderExample = "hello@flump.io";

/**
 * The plan people pay for. `priceKey` starts the lookup keys of the live Stripe prices and the
 * store product ids (`<priceKey>_monthly`, `<priceKey>_two_annual`), so it changes only with them.
 */
export const paidPlan = { name: "Flump Plus", priceKey: "flump_plus" } as const;
