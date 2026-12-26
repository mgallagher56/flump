import { LEGAL_PAGE_LINKS, ukDate } from "./index.js";
import type { LegalPageKey, LegalPageLink } from "./index.js";

/** One version of a legal page. */
export interface LegalPageVersion {
  /** Bumped with every change to the page's wording. */
  version: string;
  /** The day this version was written, en-GB long form. */
  updated: string;
  /**
   * The UK date this version applies from, `YYYY-MM-DD`. The terms promise at least 14 days'
   * notice of a change, so a new terms version normally sets a date 14 days after it is published.
   * Until then the version before it still applies and people may agree to the new one early.
   */
  effectiveFrom: string;
}

export interface LegalPage extends LegalPageLink {
  /** The newest version: the one the page shows. Always `history[0].version`. */
  version: string;
  /** The day the newest version was written. Always `history[0].updated`. */
  updated: string;
  /** Every version, newest first. */
  history: ReadonlyArray<LegalPageVersion>;
}

function withVersion(fields: Omit<LegalPage, "version" | "updated">): LegalPage {
  const [newest] = fields.history;
  if (!newest) {
    throw new Error(`Legal page ${fields.key} has no version`);
  }
  return { ...fields, version: newest.version, updated: newest.updated };
}

/**
 * When privacy notice 0.7 (AI connections can propose changes) applies: the day it was published,
 * as earlier notice versions did (owner, 11 December 2026). The privacy notice is information, so
 * it needs no notice period. The version line on the privacy page states this date too.
 */
const PRIVACY_AI_CHANGES_EFFECTIVE_FROM = "2026-12-11";

/**
 * When terms 0.2 (AI connections can propose changes) applies: 14 days after it was published, as
 * the terms promise. Until then terms 0.1 stays in force. The terms page's version line states this
 * date too.
 */
const TERMS_AI_CHANGES_EFFECTIVE_FROM = "2026-12-25";

/**
 * When terms 0.3 (Flump Plus, the paid plan) applies: 14 days after it was written on 20 December
 * 2026, as the terms promise. Until then terms 0.2 (or 0.1 before 25 December) stays in force and
 * people may agree to 0.3 early. The `plus` rollout flag stays off until 0.3 is in force. The
 * terms page's version line states this date too.
 */
const TERMS_PLUS_EFFECTIVE_FROM = "2027-01-03";

/**
 * When privacy notice 0.10 and terms 0.4 (AI answers) apply: 5 January 2027 for both (owner, 21
 * December 2026). Terms 0.4 was written on 21 December 2026, so this gives the 14 days' notice the
 * terms promise. The privacy notice applies on the same day, so the two new versions ask a person
 * to agree again once, together, not on two separate days. Until then terms 0.3 (from 3 January)
 * or earlier and privacy 0.9 stay in force, and people may agree to the new pair early. The terms
 * page's version line states this date too.
 */
const AI_ANSWERS_EFFECTIVE_FROM = "2027-01-05";

/**
 * When terms 0.5 (Flump Plus without a lifetime option) apply: 12 January 2027. The terms promise 14
 * days' notice on the page, so they must be released by 29 December 2026; released later, the date
 * moves to release day plus 14, here and in the terms page's version line. People may agree early.
 * Privacy 0.19 applies on the same day, so nobody is asked on a third day.
 */
const NO_LIFETIME_EFFECTIVE_FROM = "2027-01-12";

/** Every version of each legal page, newest first. */
const LEGAL_PAGE_HISTORY: Readonly<Record<LegalPageKey, ReadonlyArray<LegalPageVersion>>> = {
  privacy: [
    {
      version: "0.26",
      updated: "26 December 2026",
      effectiveFrom: NO_LIFETIME_EFFECTIVE_FROM,
    },
    {
      version: "0.25",
      updated: "26 December 2026",
      effectiveFrom: NO_LIFETIME_EFFECTIVE_FROM,
    },
    // 0.24 (the advert that brought somebody, round 46 of docs/legal/legal-pages-review.md) applies
    // with 0.19 to 0.23, so people are asked once. A notice needs no 14 days, so it may be released
    // after 29 December 2026. Released on or after 12 January 2027, it takes its release day instead.
    {
      version: "0.24",
      updated: "26 December 2026",
      effectiveFrom: NO_LIFETIME_EFFECTIVE_FROM,
    },
    // 0.23 (no longer says "test phase" or "preview", round 44 of docs/legal/legal-pages-review.md)
    // applies with 0.19 to 0.22 and terms 0.13, so people are asked once.
    {
      version: "0.23",
      updated: "26 December 2026",
      effectiveFrom: NO_LIFETIME_EFFECTIVE_FROM,
    },
    // 0.22 (view-only access, round 43 of docs/legal/legal-pages-review.md) applies with 0.19 to 0.21
    // and terms 0.12, so people are asked once. The area opens only after that day.
    {
      version: "0.22",
      updated: "25 December 2026",
      effectiveFrom: NO_LIFETIME_EFFECTIVE_FROM,
    },
    {
      version: "0.21",
      updated: "25 December 2026",
      effectiveFrom: NO_LIFETIME_EFFECTIVE_FROM,
    },
    // 0.20 (sharing a household, round 38) applies with 0.19 and terms 0.11, so people are asked
    // once. Households open before that day (owner, 25 December 2026).
    {
      version: "0.20",
      updated: "24 December 2026",
      effectiveFrom: NO_LIFETIME_EFFECTIVE_FROM,
    },
    // 0.19 (past pay, round 37 of docs/legal/legal-pages-review.md) applies with terms 0.10, so
    // people are asked once for both. It must be released before 12 January 2027, or it takes its
    // release day.
    {
      version: "0.19",
      updated: "24 December 2026",
      effectiveFrom: NO_LIFETIME_EFFECTIVE_FROM,
    },
    // 0.18 (an approved AI app can propose changes, a disconnected one's record goes after 90 days,
    // and the ICO registration: round 36 of docs/legal/legal-pages-review.md) applies with 0.17, on
    // the same condition.
    {
      version: "0.18",
      updated: "24 December 2026",
      effectiveFrom: AI_ANSWERS_EFFECTIVE_FROM,
    },
    // 0.17 (AI answers taken out, round 35 of docs/legal/legal-pages-review.md) applies with 0.10,
    // which had added them, so AI answers never come into force. Released before 5 January 2027, or
    // it takes a later date of its own.
    {
      version: "0.17",
      updated: "24 December 2026",
      effectiveFrom: AI_ANSWERS_EFFECTIVE_FROM,
    },
    // 0.16 (changing the sign-in email, Flump's own sign-in page, and invites gone: rounds 32 to 34
    // of docs/legal/legal-pages-review.md) was written after 0.15 went into a release and applies with
    // it, so people are still asked to agree once. It must be released before 5 January 2027, or it
    // takes a later date of its own.
    {
      version: "0.16",
      updated: "23 December 2026",
      effectiveFrom: AI_ANSWERS_EFFECTIVE_FROM,
    },
    // 0.15 (Flump Plus for two, round 30 of docs/legal/legal-pages-review.md) applies with 0.14, on
    // the same condition: released before 5 January 2027, or it takes a later date of its own.
    {
      version: "0.15",
      updated: "23 December 2026",
      effectiveFrom: AI_ANSWERS_EFFECTIVE_FROM,
    },
    // 0.14 (Group expenses, and receipt reading taking images only: rounds 28 and 29 of docs/legal/legal-pages-review.md) was written after 0.13 was
    // released and applies with it, so people are still asked to agree to the notice once. It must be released before 5 January 2027,
    // or it takes a later date of its own.
    {
      version: "0.14",
      updated: "23 December 2026",
      effectiveFrom: AI_ANSWERS_EFFECTIVE_FROM,
    },
    // 0.13 (the number of children Child Benefit is paid for, saved by choice; news and offers by
    // email, and receipt reading, rounds 25 and 26 of docs/legal/legal-pages-review.md) applies with 0.10 to 0.12, so people are still asked to agree to the notice once, on 5 January 2027.
    {
      version: "0.13",
      updated: "22 December 2026",
      effectiveFrom: AI_ANSWERS_EFFECTIVE_FROM,
    },
    // 0.12 (RevenueCat hears of a person only on "See plans" or "Restore purchases"; no lifetime
    // plan: rounds 21 and 22 of docs/legal/legal-pages-review.md) applies with 0.10 and 0.11 too.
    {
      version: "0.12",
      updated: "22 December 2026",
      effectiveFrom: AI_ANSWERS_EFFECTIVE_FROM,
    },
    // 0.11 (counting visits with Flump's own Umami) was written the same day as 0.10 and applies
    // with it, so people are still asked to agree once, on 5 January 2027, not twice.
    {
      version: "0.11",
      updated: "21 December 2026",
      effectiveFrom: AI_ANSWERS_EFFECTIVE_FROM,
    },
    // 0.10 (AI answers, Anthropic) applies with terms 0.4, not the day it was written: one date
    // for both, so the pair is one re-agreement (owner, 21 December 2026).
    {
      version: "0.10",
      updated: "21 December 2026",
      effectiveFrom: AI_ANSWERS_EFFECTIVE_FROM,
    },
    // 0.9 (Flump Plus payments through Stripe) applies the day it was written, as earlier notice
    // versions did. If it deploys later, the date moves to the deploy day here and on the page.
    {
      version: "0.9",
      updated: "20 December 2026",
      effectiveFrom: "2026-12-20",
    },
    // 0.8 ("Send feedback" notes) applies the day it was written, as earlier notice versions
    // did. If it deploys later, the date moves to the deploy day here and on the privacy page.
    { version: "0.8", updated: "11 December 2026", effectiveFrom: "2026-12-11" },
    {
      version: "0.7",
      updated: "11 December 2026",
      effectiveFrom: PRIVACY_AI_CHANGES_EFFECTIVE_FROM,
    },
    { version: "0.6", updated: "10 December 2026", effectiveFrom: "2026-12-10" },
    { version: "0.5", updated: "2 December 2026", effectiveFrom: "2026-12-02" },
    { version: "0.4", updated: "26 November 2026", effectiveFrom: "2026-11-26" },
    { version: "0.3", updated: "25 November 2026", effectiveFrom: "2026-11-25" },
    { version: "0.2", updated: "25 November 2026", effectiveFrom: "2026-11-25" },
    { version: "0.1", updated: "25 November 2026", effectiveFrom: "2026-11-25" },
  ],
  terms: [
    {
      version: "0.14",
      updated: "26 December 2026",
      effectiveFrom: NO_LIFETIME_EFFECTIVE_FROM,
    },
    // 0.13 (no longer says "test phase" or "preview", round 44) applies with 0.5 to 0.12, on the same
    // condition: released by 29 December 2026 for 14 days' notice, or its date moves.
    {
      version: "0.13",
      updated: "26 December 2026",
      effectiveFrom: NO_LIFETIME_EFFECTIVE_FROM,
    },
    // 0.12 (view-only access, round 43) applies with 0.5 to 0.11, on the same condition: released by
    // 29 December 2026 for 14 days' notice, or its date moves.
    {
      version: "0.12",
      updated: "25 December 2026",
      effectiveFrom: NO_LIFETIME_EFFECTIVE_FROM,
    },
    // 0.11 (sharing a household, round 38) applies with 0.5 to 0.10, on the same condition: released
    // by 29 December 2026 for 14 days' notice, or its date moves.
    {
      version: "0.11",
      updated: "24 December 2026",
      effectiveFrom: NO_LIFETIME_EFFECTIVE_FROM,
    },
    // 0.10 (an approved AI app can propose changes, round 36) applies with 0.5 to 0.9, on the same
    // condition.
    {
      version: "0.10",
      updated: "24 December 2026",
      effectiveFrom: NO_LIFETIME_EFFECTIVE_FROM,
    },
    // 0.9 (AI answers taken out, round 35) applies with 0.5 to 0.8, on the same condition.
    {
      version: "0.9",
      updated: "24 December 2026",
      effectiveFrom: NO_LIFETIME_EFFECTIVE_FROM,
    },
    // 0.8 (no invite is needed any more, round 34) applies with 0.5 to 0.7, on the same condition.
    {
      version: "0.8",
      updated: "23 December 2026",
      effectiveFrom: NO_LIFETIME_EFFECTIVE_FROM,
    },
    // 0.7 (Flump Plus for two, round 30) applies with 0.5 and 0.6, so people agree once, on the same
    // condition: released by 29 December 2026, or its date moves here and on the page.
    {
      version: "0.7",
      updated: "23 December 2026",
      effectiveFrom: NO_LIFETIME_EFFECTIVE_FROM,
    },
    // 0.6 (Group expenses, round 28) applies with 0.5, so people agree once. It must be released by
    // 29 December 2026 to give 14 days' notice; if it is later, its date moves here and on the page.
    {
      version: "0.6",
      updated: "23 December 2026",
      effectiveFrom: NO_LIFETIME_EFFECTIVE_FROM,
    },
    {
      version: "0.5",
      updated: "22 December 2026",
      effectiveFrom: NO_LIFETIME_EFFECTIVE_FROM,
    },
    {
      version: "0.4",
      updated: "21 December 2026",
      effectiveFrom: AI_ANSWERS_EFFECTIVE_FROM,
    },
    {
      version: "0.3",
      updated: "20 December 2026",
      effectiveFrom: TERMS_PLUS_EFFECTIVE_FROM,
    },
    {
      version: "0.2",
      updated: "11 December 2026",
      effectiveFrom: TERMS_AI_CHANGES_EFFECTIVE_FROM,
    },
    { version: "0.1", updated: "25 November 2026", effectiveFrom: "2026-11-25" },
  ],
  cookies: [
    { version: "0.16", updated: "26 December 2026", effectiveFrom: "2026-12-26" },
    { version: "0.15", updated: "26 December 2026", effectiveFrom: "2026-12-26" },
    { version: "0.14", updated: "26 December 2026", effectiveFrom: "2026-12-26" },
    { version: "0.13", updated: "26 December 2026", effectiveFrom: "2026-12-26" },
    { version: "0.12", updated: "25 December 2026", effectiveFrom: "2026-12-25" },
    { version: "0.11", updated: "25 December 2026", effectiveFrom: "2026-12-25" },
    { version: "0.10", updated: "25 December 2026", effectiveFrom: "2026-12-25" },
    { version: "0.9", updated: "24 December 2026", effectiveFrom: "2026-12-24" },
    { version: "0.8", updated: "23 December 2026", effectiveFrom: "2026-12-23" },
    { version: "0.7", updated: "23 December 2026", effectiveFrom: "2026-12-23" },
    { version: "0.6", updated: "23 December 2026", effectiveFrom: "2026-12-23" },
    { version: "0.5", updated: "21 December 2026", effectiveFrom: "2026-12-21" },
    { version: "0.4", updated: "9 December 2026", effectiveFrom: "2026-12-09" },
    { version: "0.3", updated: "2 December 2026", effectiveFrom: "2026-12-02" },
    { version: "0.2", updated: "28 November 2026", effectiveFrom: "2026-11-28" },
    { version: "0.1", updated: "25 November 2026", effectiveFrom: "2026-11-25" },
  ],
  accessibility: [
    { version: "0.2", updated: "24 December 2026", effectiveFrom: "2026-12-24" },
    { version: "0.1", updated: "25 November 2026", effectiveFrom: "2026-11-25" },
  ],
};

/** Each legal page with its versions, in `LEGAL_PAGE_LINKS` order. */
export const LEGAL_PAGES: ReadonlyArray<LegalPage> = /* @__PURE__ */ LEGAL_PAGE_LINKS.map((link) =>
  withVersion({ ...link, history: LEGAL_PAGE_HISTORY[link.key] }),
);

export function legalPage(key: LegalPageKey): LegalPage {
  const page = LEGAL_PAGES.find((candidate) => candidate.key === key);
  if (!page) {
    throw new Error(`Unknown legal page: ${key}`);
  }
  return page;
}

/** A page from a list of pages (`LEGAL_PAGES`, or a test's own list with other versions). */
export function pageIn(pages: ReadonlyArray<LegalPage>, key: LegalPageKey): LegalPage {
  const page = pages.find((candidate) => candidate.key === key);
  if (!page) {
    throw new Error(`Unknown legal page: ${key}`);
  }
  return page;
}

/** Builds a page entry from its history (tests use it for versions not yet published). */
export const legalPageFromHistory = (fields: Omit<LegalPage, "version" | "updated">): LegalPage =>
  withVersion(fields);

/** The pages a person agrees to or is shown before using Flump (terms acceptance). */
export type AcceptanceDocument = "terms" | "privacy";

/**
 * The version of a page that applies on this date: the newest whose `effectiveFrom` has come. The
 * first version has nothing before it, so it applies to any earlier date too (a test clock, or a
 * date before the page was published); there is always a version in force.
 */
export function versionInEffect(
  key: AcceptanceDocument,
  now: Date,
  pages: ReadonlyArray<LegalPage> = LEGAL_PAGES,
): LegalPageVersion {
  const today = ukDate(now);
  const history = pageIn(pages, key).history;
  const found = history.find((entry) => entry.effectiveFrom <= today) ?? history.at(-1);
  if (!found) {
    throw new Error(`Legal page ${key} has no version`);
  }
  return found;
}

/**
 * Versions that satisfy the one in effect: it and every newer one (an early agreement to a version
 * not yet in force counts). Newest first.
 */
export function versionsAtLeastInEffect(
  key: AcceptanceDocument,
  now: Date,
  pages: ReadonlyArray<LegalPage> = LEGAL_PAGES,
): Array<string> {
  const history = pageIn(pages, key).history;
  const inEffect = versionInEffect(key, now, pages);
  return history.slice(0, history.indexOf(inEffect) + 1).map((entry) => entry.version);
}

/**
 * True when the terms or the privacy notice has a version published but not yet in effect, so the
 * apps can offer it early without asking the backend on every page while nothing is coming.
 */
export function hasUpcomingAcceptanceChange(
  now: Date,
  pages: ReadonlyArray<LegalPage> = LEGAL_PAGES,
): boolean {
  const today = ukDate(now);
  return (["terms", "privacy"] as const).some(
    (key) => (pageIn(pages, key).history[0]?.effectiveFrom ?? today) > today,
  );
}
