/**
 * The money guides' slugs alone, with no guide text: small enough for an entry bundle (the web
 * app's visit counting checks a `learn-open` event against this list). `learnGuides.ts` re-exports
 * them beside the guides themselves.
 */
export const LEARN_SLUGS = [
  "money-habits",
  "reading-your-payslip",
  "costs-that-build-up",
  "understanding-debt",
  "understanding-mortgages",
  "understanding-savings",
  "understanding-pensions",
] as const;

export type LearnSlug = (typeof LEARN_SLUGS)[number];

export const isLearnSlug = (slug: string | undefined): slug is LearnSlug =>
  !!slug && (LEARN_SLUGS as ReadonlyArray<string>).includes(slug);
