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

import { PRODUCT } from "@flump/product";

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
  tradingName: { value: PRODUCT.name, isPlaceholder: false },
  companyNumber: { value: "17648881", isPlaceholder: false },
  icoRegistration: { value: "ZC335894", isPlaceholder: false },
  registeredOffice: { value: "124 City Road, London, EC1V 2NX", isPlaceholder: false },
  supportEmail: { value: PRODUCT.emails.support, isPlaceholder: false },
  securityContact: { value: PRODUCT.emails.security, isPlaceholder: false },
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

/** The public addresses, from the product's settings. */
export const SITE_ORIGINS = PRODUCT.origins;

export type LegalPageKey = "privacy" | "terms" | "cookies" | "accessibility";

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

/**
 * The legal pages (E19): their places and names, which both apps' footers and the pages themselves
 * read from here. Their versions are in `legalPages.ts`, a separate entry point, so a page that only
 * links to the legal pages never loads their history. Change a page's wording and add a version at
 * the top of its `history` there in the same commit, change the newest version in
 * `legalVersions.ts`, and add its change summary for the legal change notice email in
 * `legalChangeSummaries.ts`.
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

/** A legal page's place and names, without its versions (see `LEGAL_PAGE_LINKS`). */
export function legalPageLink(key: LegalPageKey): LegalPageLink {
  const link = LEGAL_PAGE_LINKS.find((candidate) => candidate.key === key);
  if (!link) {
    throw new Error(`Unknown legal page: ${key}`);
  }
  return link;
}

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
