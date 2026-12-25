/**
 * THE single source of truth for Flump's business details. Every legal entity, contact and price
 * string shown anywhere (marketing site, web app footer, legal copy) reads from here. Do not
 * hardcode these values elsewhere.
 *
 * Each field carries `isPlaceholder`. While any field is a placeholder the launch guard
 * (scripts/check-launch-placeholders.ts and `assertLaunchReady`) fails a public launch, which means
 * a build or boot with ALLOW_INDEXING=true or FLUMP_LAUNCH=true.
 *
 * To go live: replace the `value` and set `isPlaceholder: false`. Owner steps:
 * docs/runbooks/business-details.md.
 */

export interface BusinessField<T> {
  value: T;
  /** True while `value` is a stand-in, not a real detail. */
  isPlaceholder: boolean;
}

/**
 * Flump Plus prices in pounds, VAT included (owner, 11 December 2026). Stripe charges the same
 * figures through the prices with lookup keys `flump_plus_monthly` and `flump_plus_annual`: change
 * both together, never one alone.
 */
export interface BusinessPrice {
  /** Paid every month until cancelled. */
  monthly: number;
  /** Paid every year until cancelled. */
  annual: number;
}

export interface BusinessDetails {
  legalName: BusinessField<string>;
  tradingName: BusinessField<string>;
  companyNumber: BusinessField<string>;
  /** The data protection fee registration with the ICO, named in the privacy notice. */
  icoRegistration: BusinessField<string>;
  registeredOffice: BusinessField<string>;
  supportEmail: BusinessField<string>;
  securityContact: BusinessField<string>;
  price: BusinessField<BusinessPrice>;
  priceForTwo: BusinessField<BusinessPrice>;
}

/**
 * Real details (company registered 22 December 2026). A future stand-in must read naturally but
 * never pass for a real one: an all-zero company number, or an RFC 2606 `.invalid` mailbox.
 */
export const BUSINESS_DETAILS: BusinessDetails = {
  legalName: { value: "Flump Tech Ltd", isPlaceholder: false },
  tradingName: { value: "Flump", isPlaceholder: false },
  companyNumber: { value: "17648881", isPlaceholder: false },
  icoRegistration: { value: "ZC335894", isPlaceholder: false },
  registeredOffice: { value: "124 City Road, London, EC1V 2NX", isPlaceholder: false },
  supportEmail: { value: "support@flump.io", isPlaceholder: false },
  securityContact: { value: "security@flump.io", isPlaceholder: false },
  price: {
    value: { monthly: 4.99, annual: 44.99 },
    isPlaceholder: false,
  },
  // One payment for two accounts (owner, 22 December 2026). Stripe's lookup keys are
  // `flump_plus_two_monthly` and `flump_plus_two_annual`.
  priceForTwo: {
    value: { monthly: 7.49, annual: 64.99 },
    isPlaceholder: false,
  },
};

/**
 * The free plan's limits on invoices and receipts (owner, 11 December 2026) and on saved plans
 * (owner, 22 December 2026); Flump Plus has none. The backend
 * enforces them (apps/backend/src/billing/plan.service.ts) and the web app and marketing site quote
 * them, all from here.
 */
export const FREE_PLAN_LIMITS = {
  /** Invoices someone on the free plan can issue each calendar month (UK time). */
  invoicesPerMonth: 3,
  /** Receipts someone on the free plan can attach each UK tax year. */
  receiptsPerTaxYear: 20,
  /** Saved "Plan a change" plans someone on the free plan can keep at a time. */
  savedPlans: 1,
} as const;

/**
 * AI answers ("Ask about this page") each calendar month (UK time), by plan. The backend enforces
 * them (apps/backend/src/billing/plan.service.ts, where everyone gets the Flump Plus allowance while
 * `plus` is not enforced). AI answers are switched off for users (owner, 24 December 2026), so no
 * page quotes these. Before they are switched on again, the terms of use and the privacy notice must
 * describe them again, in new versions with their notice period.
 */
export const AI_QUESTIONS_PER_MONTH = {
  /** The free plan. */
  free: 3,
  /** Flump Plus. */
  plus: 30,
} as const;

/**
 * Flump's public addresses on its own domain, flump.io (bought 17 December 2026). Each app reads
 * its deployed address from the environment first; these are the fallbacks when it is unset, so a
 * production build never points people at a Railway-generated host.
 */
export const SITE_ORIGINS = {
  /** The marketing site, which is also the home of the legal pages. */
  marketing: "https://flump.io",
  /** The signed-in web app. */
  app: "https://app.flump.io",
  /** The backend API (no `/v1`). */
  api: "https://api.flump.io",
} as const;

export type LegalPageKey = "privacy" | "terms" | "cookies" | "accessibility";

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

/**
 * A legal page's place and names, without its versions: all that links to it need. The web app's
 * first load reads only these (`LEGAL_PAGE_LINKS`), so the version history stays out of it.
 */
export interface LegalPageLink {
  key: LegalPageKey;
  /** Path on the marketing site, which is the one home of the legal pages. */
  path: string;
  /** Link text in footers and in the pages' own navigation. */
  label: string;
  /** The page's h1. */
  title: string;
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

/**
 * The legal pages (E19). Both apps' footers and the pages themselves read paths, names and version
 * lines from here, and the backend reads the terms and privacy versions people must agree to or be
 * shown (terms acceptance). Change a page's wording and add a version at the top of its `history`
 * in the same commit, and its change summary for the legal change notice email in
 * `legalChangeSummaries.ts` (a separate entry point, so the marketing site does not bundle it).
 *
 * The pages' places and names are `LEGAL_PAGE_LINKS` and their versions `LEGAL_PAGE_HISTORY`;
 * `LEGAL_PAGES` puts the two together. A module that only links to the pages reads
 * `LEGAL_PAGE_LINKS`, so a bundle for the browser leaves the history out (the web weight check).
 */
export const LEGAL_PAGE_LINKS: ReadonlyArray<LegalPageLink> = [
  { key: "privacy", path: "/privacy", label: "Privacy", title: "Privacy notice" },
  { key: "terms", path: "/terms", label: "Terms", title: "Terms of use" },
  {
    key: "cookies",
    path: "/cookies",
    label: "Cookies and storage",
    title: "Cookies and browser storage",
  },
  {
    key: "accessibility",
    path: "/accessibility",
    label: "Accessibility",
    title: "Accessibility statement",
  },
];

/** Every version of each legal page, newest first. */
const LEGAL_PAGE_HISTORY: Readonly<Record<LegalPageKey, ReadonlyArray<LegalPageVersion>>> = {
  privacy: [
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

/** A legal page's place and names, without its versions (see `LEGAL_PAGE_LINKS`). */
export function legalPageLink(key: LegalPageKey): LegalPageLink {
  const link = LEGAL_PAGE_LINKS.find((candidate) => candidate.key === key);
  if (!link) {
    throw new Error(`Unknown legal page: ${key}`);
  }
  return link;
}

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

/** Today's date in the UK, `YYYY-MM-DD`: version dates are UK dates. */
export function ukDate(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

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
 * Who reviewed the legal pages. Stated on every page so nobody takes them for a solicitor's work.
 * Change it only when a different review has actually happened.
 */
export const LEGAL_REVIEW_NOTE =
  "Written and checked with AI tools for Flump's test phase. A solicitor has not reviewed this page.";

/** Formats a price in pounds, en-GB: whole pounds without pence, otherwise two decimals. */
export function formatPrice(amount: number): string {
  const whole = Number.isInteger(amount);
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(amount);
}

/**
 * One line for footers and emails: the registered name, the part of the UK the company is
 * registered in, its number and its registered office. A company must show all four on its website
 * and business emails (Company, LLP and Business (Names and Trading Disclosures) Regulations 2015).
 */
export function companyLine(year: number, details: BusinessDetails = BUSINESS_DETAILS): string {
  return `© ${year} ${details.legalName.value}. Registered in England and Wales, company number ${details.companyNumber.value}. Registered office: ${details.registeredOffice.value}.`;
}

/**
 * The short form for a one-line footer: "© 2026 Flump Tech Ltd". The full `companyLine` (number and
 * registered office) stays on the marketing and signed-out footers.
 */
export function shortCompanyLine(
  year: number,
  details: BusinessDetails = BUSINESS_DETAILS,
): string {
  return `© ${year} ${details.legalName.value}`;
}

export interface PlaceholderField {
  key: keyof BusinessDetails;
  /** Text that would appear in a build if this placeholder reached it. */
  strings: Array<string>;
}

function stringsFor(key: keyof BusinessDetails, details: BusinessDetails): Array<string> {
  const { value } = details[key];
  // A stand-in price would reach a build as its figures ("£4.99").
  return typeof value === "string" ? [value] : [value.monthly, value.annual].map(formatPrice);
}

/** Fields still marked as placeholders. Empty means the config is launch-ready. */
export function placeholderFields(
  details: BusinessDetails = BUSINESS_DETAILS,
): Array<PlaceholderField> {
  return (Object.keys(details) as Array<keyof BusinessDetails>)
    .filter((key) => details[key].isPlaceholder)
    .map((key) => ({ key, strings: stringsFor(key, details) }));
}

type Env = Record<string, string | undefined>;

/** A public launch: indexing allowed or the launch flag set (both exactly "true"). */
export function isPublicLaunch(env: Env): boolean {
  return env.ALLOW_INDEXING === "true" || env.FLUMP_LAUNCH === "true";
}

/**
 * Throws when this is a public launch and any business detail is still a placeholder. A no-op
 * otherwise, so development, CI and noindex staging keep working.
 */
export function assertLaunchReady(env: Env, details: BusinessDetails = BUSINESS_DETAILS): void {
  if (!isPublicLaunch(env)) {
    return;
  }
  const remaining = placeholderFields(details).map((f) => f.key);
  if (remaining.length > 0) {
    throw new Error(
      `Launch blocked: business details are still placeholders (${remaining.join(", ")}). ` +
        "Edit packages/business-details/src/index.ts, see docs/runbooks/business-details.md.",
    );
  }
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
