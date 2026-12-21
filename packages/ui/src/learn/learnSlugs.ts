/**
 * The money guides' slugs alone, with no guide text: small enough for an entry bundle (the web
 * app's visit counting checks a `learn-open` event against it). `learnGuides.ts` must stay free of
 * runtime imports (the mobile app reads it as pure data), so this is a second copy of its
 * `LEARN_SLUGS`, held equal to it by `learnSlugs.test.ts`.
 */
import type { LearnSlug } from "./learnGuides";

const SLUGS: ReadonlyArray<LearnSlug> = [
  "money-habits",
  "reading-your-payslip",
  "costs-that-build-up",
  "understanding-debt",
  "understanding-mortgages",
  "understanding-savings",
  "understanding-pensions",
];

/** True only for the slug of one of the money guides. */
export const isLearnGuideSlug = (slug: string): slug is LearnSlug =>
  (SLUGS as ReadonlyArray<string>).includes(slug);
