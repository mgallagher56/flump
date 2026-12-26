/**
 * The e2e fixture server (E12 S2c, plan section 9.5): a WorkOS stand-in and a canned `/v1` on one
 * port, for Maestro flows on an Android emulator and for Jest. CI never signs in to real WorkOS.
 *
 * WorkOS stand-in (the AuthKit routes the app calls, as documented on workos.com/docs):
 *   GET  /user_management/authorize          PKCE (S256 only) and state; redirects back with a code
 *   POST /user_management/authenticate       authorization_code and refresh_token grants, no secret
 *   GET  /sso/jwks/:clientId                 the public signing key
 * Canned /v1:
 *   GET  /v1/app/client-policy               public
 *   GET  /v1/features                        bearer; every rollout area open (backend defaults)
 *   GET  /v1/user-profile                    bearer; 401 or 403 by scenario
 *   PATCH /v1/user-profile                   bearer; the strict UpdateProfileRequest body and,
 *                                           when sent, If-Match against the profile's version
 *                                           (412 precondition_failed); the change is kept until
 *                                           the next reset, so Home follows it (S9); the
 *                                           answer is the whole saved profile, pay facts
 *                                           included, counted as `profileWrites` (S13)
 *   POST /v1/session/sign-out                bearer; revokes the token's session (sid), 204.
 *                                           Like the backend, it serves people who have
 *                                           not agreed to the terms
 *   GET  /v1/accounts                        bearer; six manual accounts, `details: []` (S3)
 *   GET  /v1/account-details                 bearer; their monthly rows, nothing this month
 *   GET  /v1/snapshots/check-ins             bearer; last month started and completed
 *   GET  /v1/budget-entries                  bearer; the household's saved budget (S5b), none for
 *                                           the canned data
 *   POST /v1/budget-entries                  bearer; the strict CreateBudgetEntryRequest body (S10)
 *   PATCH /v1/budget-entries/:id             bearer; the strict UpdateBudgetEntryRequest body and,
 *                                           when sent, If-Match against the row's version (412
 *                                           precondition_failed); 404 for an unknown row (S10)
 *   DELETE /v1/budget-entries/:id            bearer; `{ success: true }`, 404 for an unknown row.
 *                                           Budget writes are kept until the next reset (S10)
 *   GET  /v1/tax-records                     bearer; the household's tax records, one row a page,
 *                                           `?cursor=` and `X-Next-Cursor` as the backend (S13)
 *   POST /v1/tax-records, PATCH and DELETE /v1/tax-records/:id
 *                                            bearer; the strict request bodies, If-Match on PATCH,
 *                                            kept until the next reset (tax-records.ts, S13)
 *   GET and PATCH /v1/invoicing/settings, GET and POST /v1/work-logs, PATCH and DELETE
 *   /v1/work-logs/:id, GET and POST /v1/invoices, PATCH and DELETE /v1/invoices/:id, POST
 *   /v1/invoices/:id/issue, /mark-paid, /change-paid-date, /mark-unpaid,
 *   /void and /sync-to-tax
 *                                            bearer; the household's work log and invoicing (S23
 *                                            PR D, invoicing.ts): strict bodies, If-Match when
 *                                            sent, ETags, `Idempotency-Key` on the creates, a page
 *                                            at a time; a sync adds the tax record; kept until
 *                                            the next reset, counted as `invoicingWrites`
 *   PUT  /v1/snapshots/:month                bearer; applied as the backend does (fixtures.ts)
 *   GET  /v1/account-goals                   bearer; no saved goals for any household (goals are the
 *                                           person's own); 503 while the data is unavailable
 *   GET  /v1/retirement-plan                 bearer; the household's saved plan (owner, renter and
 *                                           pension-only), the default plan otherwise, the
 *                                           person's id in it as the backend sends it (S21)
 *   GET  /v1/ai-data-access                  bearer; what AI may read: nothing shared and names hidden
 *                                           until a PUT (owner, 20 Dec 2026), as the backend
 *   PUT  /v1/ai-data-access                  bearer; the strict UpdateAiDataAccessRequest body, its
 *                                           version (409 conflict when stale) and If-Match when
 *                                           sent (412); kept until the next reset. While nothing
 *                                           is shared, POST /v1/mcp-tokens and the context pack
 *                                           answer 409 ai_data_access_required
 *   PUT  /v1/retirement-plan                 bearer; the strict UpsertRetirementPlanRequest body and,
 *                                           when sent, If-Match against the plan's version (412
 *                                           precondition_failed); kept until the next reset, counted
 *                                           as `retirementPlanWrites` (S21 PR C)
 *   POST /v1/feedback                        bearer; the strict CreateFeedbackRequest body, 201 with
 *                                           the new note's id; under `Idempotency-Key` the same key
 *                                           and body replay the first answer and the same key with
 *                                           another body is 422 idempotency_key_reused, as the
 *                                           backend's interceptor; counted as `feedbackSent`, replays
 *                                           left out (Send feedback, 12 Dec 2026)
 *   GET  /v1/user-profile/legal-documents/:document
 *                                           bearer; a short stand-in for the terms or the privacy
 *                                           notice, open to people who have not agreed
 *   GET  /v1/user-profile/export/csv         bearer; the same as a small CSV file
 *   GET  /v1/user-profile/export             bearer; the export as an attachment with the backend's
 *                                           file name (S9); open to people who have
 *                                           not agreed to the terms, as the backend
 *   POST /v1/accounts, POST /v1/accounts/mortgage-with-property, PATCH and DELETE /v1/accounts/:id
 *                                            bearer; the strict request bodies, If-Match on PATCH,
 *                                            applied as the backend does (account-writes.ts, S8)
 *   DELETE /v1/user-profile                  bearer; `{ confirmation: "DELETE" }`, a sign-in in the
 *                                           last 15 minutes (`auth_time`), then deletes: every
 *                                           later read answers 410 account_deleted and the login
 *                                           (its refresh tokens) is gone (S9)
 *   anything else under /v1                  404 not_found, so a missing fixture is loud
 *   The check-in routes and the budget ignore query strings (`?details=none`, `?limit=`) and answer 401 and
 *   403 terms_not_accepted as the profile does.
 * Scenarios (POST /__fixture/scenario with a JSON patch; every reset restores the defaults):
 *   signIn   ok | denied                    denied: authorize returns error=access_denied
 *   refresh  ok | rejected | unavailable    every refresh invalid_grant, or 503
 *   accessTokenSeconds, minVersion          token lifetime; the client policy's minimum version
 *   data     ok | unavailable | empty       the check-in routes: canned data, 503
 *            | owner | renter | malformed   service_unavailable, or no accounts and no months;
 *            | joint | twoMonths             joint: a joint 50% mortgage and home and an overdrawn
 *                                           current account; twoMonths: two recorded months (S6);
 *                                           owner and renter: personas.ts's home-owning and
 *                                           renting households with six recorded months (S5);
 *                                           everything: personas.ts's EVERYTHING household;
 *                                           malformed: the ok data with one account's balance
 *                                           missing from GET /accounts (out of step)
 *            | sample-homeowner            the marketing site's "Paying a mortgage" sample
 *                                           (finance-engine SAMPLE_HOUSEHOLDS.homeowner: £35,000
 *                                           salary, £40,000 net worth) with six recorded months,
 *                                           for store screenshots and the site's phone capture
 *            | self-employed               self-employed in England with Self Assessment off and
 *                                           two records, £24,000 in 2026/27 (S13); invoicing
 *                                           settings saved with a £60 default rate, and no work
 *                                           log or invoices yet (S23)
 *            | renter-linked | scottish-refused  Home's strip (S5b), all on the renter's accounts:
 *            | no-budget | pension-only     the income line linked to take-home pay; the same in
 *                                           Scotland (refused once the device's date is in
 *                                           2027/28, which has no Scottish rates); no budget; and
 *                                           no debts (the credit card and student loan left out)
 *   backend  current | older | newer        the profile as an older backend sends it (no
 *                                           `partnerMode`), or with a field from a later one
 *   terms    agreed | required              required: authenticated /v1 answers 403
 *                                           terms_not_accepted (PR #939) until
 *                                           POST /v1/user-profile/terms-acceptance agrees them
 *   profile  set-up | not-set-up | none     not-set-up: onboardingCompleted false; none: the
 *                                           profile answers 200 with no body (no profile yet)
 *   export   ok | rate-limited              the export answers 429 (S9)
 *   deletion ok | recent-login              the delete answers deleted; 403 recent_login_required
 *            | identity-pending             until a new sign-in; identity_pending once, then
 *            | unavailable | rate-limited    deleted; 503 account_deletion_unavailable; 429 (S9)
 *   areas    all | site                     site: GET /features answers only the areas the website
 *                                           names whatever is switched on, for its phone pictures
 *   signInAs fixture | other                other: the next sign-ins are a different person (a
 *                                           different `sub`), for the re-authentication (S9)
 * Issued access tokens carry `auth_time`, the sign-in time, unchanged by refreshes (S9).
 * Control (flows set the scenario before they launch the app):
 *   POST /__fixture/scenario, POST /__fixture/revoke, POST /__fixture/reset (also rebuilds the
 *   check-in data), GET /__fixture/stats (with `?signOutsAtLeast=N` it first waits, up to 10
 *   seconds, for that many server sign-outs: the app shows the sign-in screen before its sign-out
 *   call lands, so a flow must not read the count at once; counts, PUTs without `checkIn: true`, the check-in
 *   months, the current London month, the sign-outs and the last authorize's `max_age`)
 *
 * Refresh tokens are replaced on every use. As real WorkOS does (workos.com/docs/authkit/
 * session-resilience, read 26 November 2026; seen on the owner's devices), a used token sent again
 * within 30 seconds returns the same new pair, and is refused with `invalid_grant` after that.
 */
import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { FEATURE_KEYS } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import {
  AcceptTermsRequest,
  AcceptTermsResponse,
  LegalDocumentKey,
  LegalDocumentResponse,
  TermsStatusResponse,
  AccountGoalListResponse,
  CreateAccountRequest,
  CreateBudgetEntryRequest,
  CreateFeedbackRequest,
  CreateMcpTokenRequest,
  CreateMortgageWithPropertyRequest,
  UpdateAiDataAccessRequest,
  etagFor,
  IdempotencyKey,
  PayHistoryListResponse,
  SnapshotMonth,
  UpdateAccountRequest,
  UpdateBudgetEntryRequest,
  UpdateProfileRequest,
  UpsertRetirementPlanRequest,
  UpsertSnapshotRequest,
  WRITE_STAGE_SCOPE,
} from "@flump/api-contract";
import type {
  AiDataAccessResponse,
  BudgetEntryListResponse,
  McpTokenDto,
  RetirementPlanDto,
  UserProfileResponse,
} from "@flump/api-contract";
import {
  createAccount,
  createMortgageWithProperty,
  deleteAccount,
  updateAccount,
} from "./account-writes";
import {
  applySnapshot,
  buildCheckInStore,
  cannedAccountDetails,
  cannedAccounts,
  cannedBudgetEntries,
  cannedCheckIns,
  cannedClientPolicy,
  cannedProfile,
  cannedRetirementPlan,
  EVERYTHING_BUDGET,
  EVERYTHING_FACTS,
  FIXTURE_PERSON,
  HOMEOWNER_BIRTH_YEAR,
  HOMEOWNER_BUDGET,
  HOMEOWNER_FACTS,
  SAMPLE_HOMEOWNER_BUDGET,
  SAMPLE_HOMEOWNER_FACTS,
  londonMonth,
  malformedAccounts,
  OWNER_RETIREMENT_PLAN,
  PENSION_ONLY_RETIREMENT_PLAN,
  RENTER_BIRTH_YEAR,
  RENTER_BUDGET,
  RENTER_FACTS,
  RENTER_RETIREMENT_PLAN,
} from "./fixtures";
import type {
  CheckInStore,
  CheckInStoreKind,
  PersonaBudgetRow,
  RetirementPlanFields,
} from "./fixtures";
import {
  createInvoice,
  createWorkLog,
  deleteInvoice,
  deleteWorkLog,
  invoicePage,
  isInvoiceTransition,
  isRefused,
  seedInvoicingStore,
  transitionInvoice,
  updateInvoice,
  updateSettings,
  updateWorkLog,
  workLogPage,
} from "./invoicing";
import type { InvoicingResult, InvoicingSettingsSeed, RefusedResult } from "./invoicing";
import {
  createTaxRecord,
  deleteTaxRecord,
  seedTaxRecords,
  taxRecordPage,
  updateTaxRecord,
} from "./tax-records";
import type { TaxRecordSeed, TaxWriteResult } from "./tax-records";
import { newSigningKey, opaque, publicJwk, signJwt, verifyJwt } from "./tokens";
import type { SigningKey } from "./tokens";

/** The port flows and the `e2e` build profile use. The production bundle must not contain it. */
export const FIXTURE_PORT = 8787;
/** The Android emulator's name for the computer it runs on. */
export const EMULATOR_HOST = "10.0.2.2";
/**
 * The iOS simulator's name for the computer it runs on. The simulator shares the Mac's network, so
 * its loopback is the Mac's; 10.0.2.2 is Android's alias only and goes nowhere there.
 */
export const SIMULATOR_HOST = "localhost";

/**
 * The host the app on `platform` ("android", the default, or "ios": `FIXTURE_PLATFORM` in
 * `main.ts`) reaches this server by. `run-local.sh` and `run-local-ios.sh` give Metro the same.
 */
export function appHost(platform: string | undefined): string {
  if (platform === undefined || platform === "android") {
    return EMULATOR_HOST;
  }
  if (platform === "ios") {
    return SIMULATOR_HOST;
  }
  throw new Error(`Unknown FIXTURE_PLATFORM ${platform}: use android or ios`);
}
/** The app's sign-in redirect (plan section 5.2, owner step OS1 registers it with real WorkOS). */
const APP_REDIRECT = "flump://auth/callback";

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "::1", "localhost"]);

const CODE_LIFETIME_MS = 10 * 60 * 1000;
/** WorkOS's refresh token grace period: "The grace period is 30 seconds." */
const REFRESH_GRACE_MS = 30 * 1000;
/** How long a stats request waits for an expected sign-out (real time: the app's call is real). */
const SIGN_OUT_WAIT_MS = 10 * 1000;

/**
 * The areas the website names whatever is switched on. A newer area joins once it is on for
 * everyone, so the site's phone pictures never show something people cannot open.
 */
const SITE_AREAS: ReadonlyArray<FeatureKey> = [
  "pay",
  "budget",
  "checkIn",
  "calculators",
  "savings",
  "savingsGoals",
  "accountsList",
  "netWorthHistory",
  "debt",
  "mortgage",
  "mortgageEstimates",
  "pension",
  "retirement",
  "selfAssessment",
  "workLog",
  "imports",
  "connectAi",
];

/** The `data` scenarios. */
const DATA_SCENARIOS = [
  "ok",
  "unavailable",
  "empty",
  "owner",
  "sample-homeowner",
  "everything",
  "renter",
  "malformed",
  "renter-linked",
  "scottish-refused",
  "no-budget",
  "pension-only",
  "joint",
  "twoMonths",
  "self-employed",
] as const;
type DataScenario = (typeof DATA_SCENARIOS)[number];

/**
 * The self-employed household's records (S13): £1,500 and £500 a month of self-employed income
 * from 6 April 2026, £24,000 in 2026/27 with no expenses, on two pages of `GET /tax-records`.
 */
const SELF_EMPLOYED_RECORDS: ReadonlyArray<TaxRecordSeed> = [
  {
    name: "Design work",
    source: "self-employed",
    type: "income",
    category: "self_employed_income",
    amount: 1500,
    frequency: "monthly",
    date: "2026-04-06",
  },
  {
    name: "Workshops",
    source: "self-employed",
    type: "income",
    category: "self_employed_income",
    amount: 500,
    frequency: "monthly",
    date: "2026-04-06",
  },
];

/**
 * The self-employed household's invoicing settings (S23): saved once, with a £60 default rate so
 * a new work entry starts with a rate, and the first invoice numbered INV-0001.
 */
const SELF_EMPLOYED_INVOICING: InvoicingSettingsSeed = {
  defaultHourlyRate: 60,
  businessName: "Sam Taylor Design",
  businessAddress: null,
  businessEmail: "sam@taylordesign.example",
  vatNumber: null,
  invoicePrefix: "INV-",
  nextInvoiceSequence: 1,
  defaultPaymentTermsDays: 30,
};

/** The version of both legal pages the stand-in asks a person to agree to. */
const FIXTURE_LEGAL_PAGE = {
  version: "0.7",
  updated: "1 December 2026",
  effectiveFrom: "2026-12-01",
};

/**
 * What a data scenario's household holds beyond its accounts: which store, its budget (with the
 * income line linked to take-home pay or not) and the profile answers laid over the canned ones.
 */
const HOUSEHOLDS: Record<
  Exclude<DataScenario, "unavailable">,
  {
    store: CheckInStoreKind;
    budget: ReadonlyArray<PersonaBudgetRow>;
    linkTakeHome?: boolean;
    facts?: Partial<UserProfileResponse>;
    /** Its Self Assessment records (S13); none when not named. */
    taxRecords?: ReadonlyArray<TaxRecordSeed>;
    /** Its saved retirement plan (S21); the default plan when not named. */
    retirementPlan?: RetirementPlanFields;
    /** Its saved invoicing settings (S23); never saved when not named. */
    invoicingSettings?: InvoicingSettingsSeed;
  }
> = {
  ok: { store: "ok", budget: [] },
  malformed: { store: "ok", budget: [] },
  empty: { store: "empty", budget: [] },
  owner: {
    store: "owner",
    budget: HOMEOWNER_BUDGET,
    facts: { ...HOMEOWNER_FACTS, birthYear: HOMEOWNER_BIRTH_YEAR },
    retirementPlan: OWNER_RETIREMENT_PLAN,
  },
  "sample-homeowner": {
    store: "sample-homeowner",
    budget: SAMPLE_HOMEOWNER_BUDGET,
    facts: SAMPLE_HOMEOWNER_FACTS,
  },
  everything: { store: "everything", budget: EVERYTHING_BUDGET, facts: EVERYTHING_FACTS },
  renter: {
    store: "renter",
    budget: RENTER_BUDGET,
    facts: { ...RENTER_FACTS, birthYear: RENTER_BIRTH_YEAR },
    retirementPlan: RENTER_RETIREMENT_PLAN,
  },
  "renter-linked": {
    store: "renter",
    budget: RENTER_BUDGET,
    linkTakeHome: true,
    facts: RENTER_FACTS,
  },
  "scottish-refused": {
    store: "renter",
    budget: RENTER_BUDGET,
    linkTakeHome: true,
    facts: { ...RENTER_FACTS, taxRegion: "SCOTLAND" },
  },
  "no-budget": { store: "renter", budget: [], facts: RENTER_FACTS },
  "pension-only": {
    store: "pension-only",
    budget: RENTER_BUDGET,
    facts: { ...RENTER_FACTS, birthYear: RENTER_BIRTH_YEAR },
    retirementPlan: PENSION_ONLY_RETIREMENT_PLAN,
  },
  joint: { store: "joint", budget: [] },
  twoMonths: { store: "twoMonths", budget: [] },
  // Self-employed in England, with Self Assessment switched off since: the pages set-up's Finish
  // saves for them (`inferModules`) less `tax`. The invoicing switch alone shows Work log and
  // invoicing (owner, 16 Dec 2026).
  "self-employed": {
    store: "renter",
    budget: [],
    facts: {
      employmentType: "self-employed",
      enabledPages: ["accounts", "budget", "savings", "invoicing"],
      annualSalary: null,
      taxRegion: "ENGLAND",
      birthYear: RENTER_BIRTH_YEAR,
    },
    taxRecords: SELF_EMPLOYED_RECORDS,
    invoicingSettings: SELF_EMPLOYED_INVOICING,
  },
};

interface Scenario {
  /** `denied`: authorize sends the browser back with `error=access_denied`. */
  signIn: "ok" | "denied";
  /** `rejected`: every refresh is `invalid_grant`. `unavailable`: 503, the token stays usable. */
  refresh: "ok" | "rejected" | "unavailable";
  /** Access token lifetime. 0 issues tokens that are already expired. */
  accessTokenSeconds: number;
  /** The client policy's minimum version, for the update-required screen. */
  minVersion: string;
  /**
   * The check-in routes: canned data, 503 service_unavailable, no accounts at all, a persona's
   * household (Home, S5), or the canned data with an account missing its balance.
   */
  data: DataScenario;
  /** `required`: authenticated `/v1` answers 403 terms_not_accepted until the terms are agreed. */
  terms: "agreed" | "required";
  /**
   * Version skew (PR #951): `older` leaves out `partnerMode`, which a backend from before it was
   * added does not send; `newer` adds a field the app has never heard of.
   */
  backend: "current" | "older" | "newer";
  /** A person who has not finished setup on the website, or has no profile at all yet. */
  profile: "set-up" | "not-set-up" | "none";
  /** The export: the file, or 429 (S9). */
  export: "ok" | "rate-limited";
  /** The delete's answer (S9); see the header comment. */
  deletion: "ok" | "recent-login" | "identity-pending" | "unavailable" | "rate-limited";
  /** `other`: sign-ins from now are a different person, for the re-authentication (S9). */
  signInAs: "fixture" | "other";
  /** The areas switched on: every one, or those the website names (its phone pictures). */
  areas: "all" | "site";
}

const DEFAULT_SCENARIO: Scenario = {
  signIn: "ok",
  refresh: "ok",
  accessTokenSeconds: 300,
  minVersion: "0.0.0",
  data: "ok",
  terms: "agreed",
  backend: "current",
  profile: "set-up",
  export: "ok",
  deletion: "ok",
  signInAs: "fixture",
  areas: "all",
};

const ALLOWED: { [K in keyof Scenario]: (v: unknown) => boolean } = {
  signIn: (v) => v === "ok" || v === "denied",
  refresh: (v) => v === "ok" || v === "rejected" || v === "unavailable",
  accessTokenSeconds: (v) => typeof v === "number" && Number.isInteger(v) && v >= 0,
  minVersion: (v) => typeof v === "string" && /^\d{1,5}(\.\d{1,5}){0,2}$/.test(v),
  data: (v) => (DATA_SCENARIOS as ReadonlyArray<unknown>).includes(v),
  terms: (v) => v === "agreed" || v === "required",
  backend: (v) => v === "current" || v === "older" || v === "newer",
  profile: (v) => v === "set-up" || v === "not-set-up" || v === "none",
  export: (v) => v === "ok" || v === "rate-limited",
  deletion: (v) =>
    v === "ok" ||
    v === "recent-login" ||
    v === "identity-pending" ||
    v === "unavailable" ||
    v === "rate-limited",
  signInAs: (v) => v === "fixture" || v === "other",
  areas: (v) => v === "all" || v === "site",
};

/** A scenario patch, or undefined when any key or value is unknown. */
function parseScenarioPatch(input: unknown): Partial<Scenario> | undefined {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return undefined;
  }
  for (const [key, value] of Object.entries(input)) {
    // Own keys only: `constructor` or `toString` must not pass through the prototype.
    if (!Object.hasOwn(ALLOWED, key)) {
      return undefined;
    }
    if (!ALLOWED[key as keyof Scenario](value)) {
      return undefined;
    }
  }
  return input;
}

interface FixtureCounts {
  exchanges: number;
  refreshes: number;
  apiRequests: number;
  /** `PUT /v1/snapshots/:month` requests past the sign-in and scenario checks. */
  snapshotPuts: number;
  /** Of those, the ones whose body did not carry `checkIn: true`. */
  putsWithoutCheckIn: number;
  /** `POST /v1/session/sign-out` requests that revoked a session. */
  signOuts: number;
  /** Export files served (S9). */
  exports: number;
  /** Deletions that removed the login (S9). */
  deletions: number;
  /** Account adds, changes and deletes that were applied (S8). */
  accountWrites: number;
  /** Budget writes that changed the saved budget: adds, edits and deletes (S10). */
  budgetWrites: number;
  /** Profile saves that were applied (`PATCH /user-profile`; S13's pay details). */
  profileWrites: number;
  /** Tax record adds, changes and deletes that were applied (S13). */
  taxWrites: number;
  /** Retirement plan saves that were applied (`PUT /retirement-plan`; S21 PR C). */
  retirementPlanWrites: number;
  /** Invoicing writes that were applied, replays left out (S23 PR D). */
  invoicingWrites: number;
  /** Feedback notes stored (`POST /feedback`), replays left out (Send feedback). */
  feedbackSent: number;
}

interface FixtureStats extends FixtureCounts {
  latestStartedMonth: string | null;
  latestCompletedMonth: string | null;
  /** The London month of the server's clock: the month a check-in now writes. */
  currentMonth: string;
  /** The `max_age` of the last authorize request, or null when it had none (or none yet). */
  lastAuthorizeMaxAge: string | null;
  /** True once a delete answered `deleted` or `identity_pending` (S9). */
  erased: boolean;
}

const ZERO_COUNTS: FixtureCounts = {
  exchanges: 0,
  refreshes: 0,
  apiRequests: 0,
  snapshotPuts: 0,
  putsWithoutCheckIn: 0,
  signOuts: 0,
  exports: 0,
  deletions: 0,
  accountWrites: 0,
  budgetWrites: 0,
  profileWrites: 0,
  taxWrites: 0,
  retirementPlanWrites: 0,
  invoicingWrites: 0,
  feedbackSent: 0,
};

/** The backend's recent sign-in window for a deletion (`auth/recent-login.ts`). */
const RECENT_LOGIN_MS = 15 * 60 * 1000;

const CHECK_IN_ROUTES = new Set([
  "/accounts",
  "/account-details",
  "/snapshots/check-ins",
  "/budget-entries",
]);

export interface FixtureServerOptions {
  /** 0 picks a free port (tests). */
  port: number;
  /**
   * Loopback only (127.0.0.1 by default): the emulator reaches the host's loopback as 10.0.2.2,
   * the iOS simulator as localhost.
   */
  host?: string;
  clientId: string;
  /** The origin the app uses to reach this server, used in the token issuer. */
  publicOrigin?: string;
  redirectUris?: ReadonlyArray<string>;
  /** Injected clock in milliseconds, so tests never wait. */
  now?: () => number;
  /**
   * The token signing key. Made fresh by default; tests pass one made once per file, because an
   * RSA key per test costs seconds of CPU on CI that other suites then wait for.
   */
  signingKey?: SigningKey;
}

export interface FixtureServer {
  readonly origin: string;
  readonly publicOrigin: string;
  setScenario(patch: Partial<Scenario>): void;
  stats(): FixtureStats;
  close(): Promise<void>;
}

interface PendingCode {
  challenge: string;
  redirectUri: string;
  issuedAt: number;
}

interface Session {
  id: string;
  userId: string;
  revoked: boolean;
  /** When this sign-in happened (its tokens' `auth_time`); refreshes keep it (S9). */
  authTimeMs: number;
}

export async function startFixtureServer(options: FixtureServerOptions): Promise<FixtureServer> {
  const now = options.now ?? Date.now;
  const host = options.host ?? "127.0.0.1";
  // Test tokens and a scenario switch must never be reachable from another machine.
  if (!LOOPBACK_HOSTS.has(host)) {
    throw new Error(`The fixture server listens on loopback only, not ${host}.`);
  }
  const redirectUris = new Set(options.redirectUris ?? [APP_REDIRECT]);
  const key = options.signingKey ?? newSigningKey();
  const userId = `user_${opaque(12)}`;
  /** A different person, for `signInAs: "other"` (S9). */
  const otherUserId = `user_${opaque(12)}`;

  /** The check-in data for each data scenario, rebuilt (with new ids) on every reset. */
  const buildStores = () => ({
    ok: buildCheckInStore(userId, new Date(now()), "ok"),
    empty: buildCheckInStore(userId, new Date(now()), "empty"),
    owner: buildCheckInStore(userId, new Date(now()), "owner"),
    "sample-homeowner": buildCheckInStore(userId, new Date(now()), "sample-homeowner"),
    everything: buildCheckInStore(userId, new Date(now()), "everything"),
    renter: buildCheckInStore(userId, new Date(now()), "renter"),
    "pension-only": buildCheckInStore(userId, new Date(now()), "pension-only"),
    joint: buildCheckInStore(userId, new Date(now()), "joint"),
    twoMonths: buildCheckInStore(userId, new Date(now()), "twoMonths"),
  });

  /** The data scenario's household, or the canned data's while the data is unavailable. */
  const householdKey = () => (scenario.data === "unavailable" ? "ok" : scenario.data);
  const household = () => HOUSEHOLDS[householdKey()];
  /**
   * Each household's saved budget, with ids made once, so an edit or delete finds its row; writes
   * are kept until a reset (S10). Built now, so a contract change fails the start, not a flow.
   */
  const buildBudgets = () =>
    Object.fromEntries(
      Object.entries(HOUSEHOLDS).map(([key, h]) => [
        key,
        cannedBudgetEntries(userId, new Date(now()), h.budget, { linkTakeHome: h.linkTakeHome }),
      ]),
    ) as Record<keyof typeof HOUSEHOLDS, BudgetEntryListResponse>;
  for (const h of Object.values(HOUSEHOLDS)) {
    cannedProfile(userId, new Date(now()), h.facts);
  }
  cannedClientPolicy(DEFAULT_SCENARIO.minVersion);
  /** Each household's tax records, with ids made once; writes are kept until a reset (S13). */
  const buildTaxRecords = () =>
    Object.fromEntries(
      Object.entries(HOUSEHOLDS).map(([key, h]) => [
        key,
        seedTaxRecords(userId, new Date(now()), h.taxRecords ?? []),
      ]),
    );
  /** Each household's work log and invoicing, kept until a reset (S23 PR D). */
  const buildInvoicing = () =>
    Object.fromEntries(
      Object.entries(HOUSEHOLDS).map(([key, h]) => [
        key,
        seedInvoicingStore(new Date(now()), h.invoicingSettings),
      ]),
    );
  let stores = buildStores();
  let budgets = buildBudgets();
  let taxRecords = buildTaxRecords();
  let invoicing = buildInvoicing();

  let scenario: Scenario = { ...DEFAULT_SCENARIO };
  let counts: FixtureCounts = { ...ZERO_COUNTS };
  /** Profile changes saved by PATCH, and the profile's version: both kept until a reset (S9). */
  let profileEdits: UpdateProfileRequest = {};
  let profileUpdatedAt = new Date(now()).toISOString();
  /** Retirement plans saved by PUT, per household, kept until a reset (S21 PR C). */
  let retirementPlans: Partial<Record<keyof typeof HOUSEHOLDS, RetirementPlanDto>> = {};
  /** MCP connection tokens created during a flow, kept until a reset (S16). */
  let mcpTokens: Array<McpTokenDto> = [];
  /** What AI may read (owner, 20 Dec 2026): nothing until a PUT, kept until a reset. */
  const NO_AI_DATA_ACCESS: AiDataAccessResponse = {
    dataSets: [],
    showPersonalDetails: false,
    version: 0,
    updatedAt: null,
  };
  let aiDataAccess: AiDataAccessResponse = { ...NO_AI_DATA_ACCESS };
  /** Each `Idempotency-Key` sent with a note: the body it came with and the id it was given. */
  const feedbackKeys = new Map<string, { body: string; id: string }>();
  let lastAuthorizeMaxAge: string | null = null;
  /** The account is erased (S9): reads answer 410 account_deleted. */
  let erased = false;
  /** `identity-pending` answers identity_pending once, then the repeat finishes the deletion. */
  let identityPendingSent = false;
  /** With `deletion: "recent-login"`, sign-ins before this moment are not recent enough. */
  let recentLoginAfter = 0;
  /** Stats requests waiting for the next sign-out. */
  const signOutWaiters: Array<() => void> = [];

  /** Resolves once `signOuts` reaches `target`, or after `SIGN_OUT_WAIT_MS` (the caller then fails). */
  async function untilSignOuts(target: number) {
    const deadline = Date.now() + SIGN_OUT_WAIT_MS;
    while (counts.signOuts < target && Date.now() < deadline) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, deadline - Date.now());
        timer.unref();
        signOutWaiters.push(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
  }
  const store = (): CheckInStore => stores[household().store];
  const stats = (): FixtureStats => ({
    ...counts,
    latestStartedMonth: store().latestStartedMonth,
    latestCompletedMonth: store().latestCompletedMonth,
    currentMonth: londonMonth(new Date(now())),
    lastAuthorizeMaxAge,
    erased,
  });
  const codes = new Map<string, PendingCode>();
  /** Refresh token to session. A used token moves to `spent`. */
  const refreshTokens = new Map<string, Session>();
  /** A used refresh token, the answer it got and when: replayed within the grace period. */
  const spent = new Map<string, { session: Session; body: unknown; usedAt: number }>();
  const sessions = new Map<string, Session>();
  let publicOrigin = options.publicOrigin ?? "";

  const issuer = () => `${publicOrigin}/user_management/${options.clientId}`;

  function issueTokens(session: Session) {
    const iat = Math.floor(now() / 1000);
    const accessToken = signJwt(key, {
      iss: issuer(),
      sub: session.userId,
      sid: session.id,
      auth_time: Math.floor(session.authTimeMs / 1000),
      client_id: options.clientId,
      iat,
      exp: iat + scenario.accessTokenSeconds,
    });
    const refreshToken = opaque();
    refreshTokens.set(refreshToken, session);
    return {
      user: {
        object: "user",
        id: session.userId,
        email: FIXTURE_PERSON.email,
        first_name: FIXTURE_PERSON.firstName,
        last_name: FIXTURE_PERSON.lastName,
        email_verified: true,
      },
      access_token: accessToken,
      refresh_token: refreshToken,
      authentication_method: "Password",
    };
  }

  /**
   * The signed-in session for a bearer token, or undefined (missing, forged, expired, revoked).
   * Stricter than real life: the backend checks access tokens locally, so after a revoke it still
   * accepts one until it expires (at most 300 seconds). Here a revoke ends them at once.
   */
  function sessionFor(req: IncomingMessage): Session | undefined {
    const auth = req.headers.authorization ?? "";
    if (!auth.startsWith("Bearer ")) {
      return undefined;
    }
    const claims = verifyJwt(key, auth.slice("Bearer ".length));
    if (!claims || claims.iss !== issuer() || claims.client_id !== options.clientId) {
      return undefined;
    }
    if (typeof claims.exp !== "number" || now() >= claims.exp * 1000) {
      return undefined;
    }
    const session = sessions.get(String(claims.sid));
    return session && !session.revoked ? session : undefined;
  }

  function handleAuthorize(url: URL, res: ServerResponse) {
    const q = url.searchParams;
    const redirectUri = q.get("redirect_uri") ?? "";
    const state = q.get("state") ?? "";
    const challenge = q.get("code_challenge") ?? "";
    lastAuthorizeMaxAge = q.get("max_age");
    // Anything wrong with the request itself is refused here, never sent to the redirect address.
    if (
      q.get("client_id") !== options.clientId ||
      !redirectUris.has(redirectUri) ||
      q.get("response_type") !== "code" ||
      q.get("code_challenge_method") !== "S256" ||
      !/^[A-Za-z0-9_-]{43}$/.test(challenge) ||
      state === ""
    ) {
      return oauthError(res, 400, "invalid_request");
    }
    const back = new URL(redirectUri);
    back.searchParams.set("state", state);
    if (scenario.signIn === "denied") {
      back.searchParams.set("error", "access_denied");
    } else {
      const code = opaque();
      codes.set(code, { challenge, redirectUri, issuedAt: now() });
      back.searchParams.set("code", code);
    }
    res.writeHead(302, { location: back.toString() }).end();
  }

  function handleAuthenticate(body: Record<string, string>, res: ServerResponse) {
    if (body.client_id !== options.clientId) {
      return oauthError(res, 400, "invalid_client");
    }
    // The app is a public client: a secret in the request means one was shipped in the bundle.
    if (body.client_secret !== undefined) {
      return oauthError(res, 400, "invalid_client");
    }

    if (body.grant_type === "authorization_code") {
      const pending = codes.get(body.code ?? "");
      codes.delete(body.code ?? "");
      const verifier = body.code_verifier ?? "";
      const expected = createHash("sha256").update(verifier).digest("base64url");
      if (
        !pending ||
        now() - pending.issuedAt >= CODE_LIFETIME_MS ||
        expected !== pending.challenge
      ) {
        return oauthError(res, 400, "invalid_grant");
      }
      counts.exchanges += 1;
      const session: Session = {
        id: `session_${opaque(12)}`,
        userId: scenario.signInAs === "other" ? otherUserId : userId,
        revoked: false,
        authTimeMs: now(),
      };
      sessions.set(session.id, session);
      return json(res, 200, issueTokens(session));
    }

    if (body.grant_type === "refresh_token") {
      counts.refreshes += 1;
      const session = refreshTokens.get(body.refresh_token ?? "");
      if (scenario.refresh === "unavailable") {
        return json(res, 503, { error: "service_unavailable" });
      }
      const token = body.refresh_token ?? "";
      if (scenario.refresh === "rejected") {
        refreshTokens.delete(token);
        return oauthError(res, 400, "invalid_grant");
      }
      const replay = spent.get(token);
      if (replay && !replay.session.revoked && now() - replay.usedAt < REFRESH_GRACE_MS) {
        return json(res, 200, replay.body);
      }
      refreshTokens.delete(token);
      if (!session || session.revoked) {
        return oauthError(res, 400, "invalid_grant");
      }
      const issued = issueTokens(session);
      spent.set(token, { session, body: issued, usedAt: now() });
      return json(res, 200, issued);
    }

    return oauthError(res, 400, "unsupported_grant_type");
  }

  /** The signed-in session that may read data, or undefined once the 401 or 403 has been sent. */
  function agreedSession(req: IncomingMessage, res: ServerResponse): Session | undefined {
    const session = sessionFor(req);
    if (!session) {
      apiError(res, 401, "unauthorized", "Sign in to continue.");
      return undefined;
    }
    if (erased) {
      apiError(res, 410, "account_deleted", "This account has been deleted.");
      return undefined;
    }
    // The backend's order of refusals: erased, then terms not agreed (PR #939).
    if (scenario.terms === "required") {
      apiError(res, 403, "terms_not_accepted", "Agree to the terms to continue.");
      return undefined;
    }
    return session;
  }

  /** Both routes are open to a person who has not agreed yet, as the backend's are. */
  function handleLegalDocument(name: string, req: IncomingMessage, res: ServerResponse) {
    if (!sessionFor(req)) {
      return apiError(res, 401, "unauthorized", "Sign in to continue.");
    }
    const key = LegalDocumentKey.safeParse(name);
    if (!key.success) {
      return apiError(res, 404, "not_found", "Not found.");
    }
    const { version, updated } = FIXTURE_LEGAL_PAGE;
    const answer: LegalDocumentResponse = {
      title: key.data === "terms" ? "Terms of use" : "Privacy notice",
      version,
      updated,
      reviewNote: "A solicitor has not reviewed this page.",
      intro: `The fixture's ${key.data} words.`,
      sections: [
        {
          id: "fixture",
          title: "A fixture section",
          blocks: [{ kind: "paragraph", lines: [[{ text: "Words to read in the app." }]] }],
        },
      ],
    };
    return json(res, 200, LegalDocumentResponse.parse(answer));
  }

  async function handleTerms(req: IncomingMessage, res: ServerResponse) {
    if (!sessionFor(req)) {
      return apiError(res, 401, "unauthorized", "Sign in to continue.");
    }
    const required = scenario.terms === "required";
    if (req.method === "GET") {
      return json(
        res,
        200,
        TermsStatusResponse.parse({
          required,
          agreed: !required,
          firstTime: required,
          terms: { ...FIXTURE_LEGAL_PAGE, path: "/terms", changed: false },
          privacyNotice: { ...FIXTURE_LEGAL_PAGE, path: "/privacy", changed: false },
        }),
      );
    }
    const body = AcceptTermsRequest.safeParse(await readJson(req));
    if (!body.success) {
      return apiError(res, 400, "validation_failed", "The request is not valid.");
    }
    const { termsVersion, privacyNoticeVersion } = body.data;
    if ([termsVersion, privacyNoticeVersion].some((v) => v !== FIXTURE_LEGAL_PAGE.version)) {
      return apiError(res, 409, "terms_version_mismatch", "The terms have changed.");
    }
    scenario = { ...scenario, terms: "agreed" };
    return json(
      res,
      200,
      AcceptTermsResponse.parse({ termsVersion, privacyNoticeVersion, recorded: required }),
    );
  }

  async function handleV1(
    path: string,
    query: URLSearchParams,
    req: IncomingMessage,
    res: ServerResponse,
  ) {
    counts.apiRequests += 1;
    if (req.method === "GET" && path === "/app/client-policy") {
      return json(res, 200, cannedClientPolicy(scenario.minVersion));
    }
    if (req.method === "POST" && path === "/session/sign-out") {
      // As the backend: the session comes from the verified token only, and a person who has
      // not agreed to the terms can still sign out.
      const session = sessionFor(req);
      if (!session) {
        return apiError(res, 401, "unauthorized", "Sign in to continue.");
      }
      session.revoked = true;
      counts.signOuts += 1;
      for (const wake of signOutWaiters.splice(0)) {
        wake();
      }
      return void res.writeHead(204).end();
    }
    if (path === "/user-profile/terms-acceptance") {
      return handleTerms(req, res);
    }
    if (req.method === "GET" && path.startsWith("/user-profile/legal-documents/")) {
      return handleLegalDocument(path.slice(path.lastIndexOf("/") + 1), req, res);
    }
    if (req.method === "GET" && path === "/user-profile/export") {
      return handleExport(req, res);
    }
    if (req.method === "GET" && path === "/user-profile/export/csv") {
      return handleExport(req, res, "csv");
    }
    if (req.method === "DELETE" && path === "/user-profile") {
      return handleDelete(req, res);
    }
    if (req.method === "GET" && path === "/user-profile") {
      const session = agreedSession(req, res);
      if (!session) {
        return;
      }
      const profile: Record<string, unknown> = currentProfile(session.userId);
      if (scenario.backend === "older") {
        delete profile.partnerMode;
      }
      if (scenario.backend === "newer") {
        profile.fieldFromALaterBackend = "something new";
      }
      if (scenario.profile === "none") {
        return void res.writeHead(200).end();
      }
      return json(res, 200, profile);
    }
    if (req.method === "GET" && path === "/user-profile/pay-history") {
      if (!agreedSession(req, res)) {
        return;
      }
      return json(res, 200, PayHistoryListResponse.parse({ entries: [] }));
    }
    if (req.method === "PATCH" && path === "/user-profile") {
      const session = agreedSession(req, res);
      if (!session) {
        return;
      }
      return handleProfilePatch(session, req, res);
    }
    if (req.method === "POST" && path === "/feedback") {
      const session = agreedSession(req, res);
      if (!session) {
        return;
      }
      return handleFeedbackPost(session, req, res);
    }
    if (req.method === "GET" && path === "/account-goals") {
      // Savings goals (owner, 10 December 2026) are set by the person, so no household starts
      // with one. Without this route the Savings page showed its "could not load" state.
      if (!agreedSession(req, res)) {
        return;
      }
      if (scenario.data === "unavailable") {
        return apiError(res, 503, "service_unavailable", "The service is not available.");
      }
      return json(res, 200, AccountGoalListResponse.parse({ goals: [] }));
    }
    if (req.method === "GET" && path === "/retirement-plan") {
      const session = agreedSession(req, res);
      if (!session) {
        return;
      }
      if (scenario.data === "unavailable") {
        return apiError(res, 503, "service_unavailable", "The service is not available.");
      }
      const plan = currentRetirementPlan(session.userId);
      if (plan.updatedAt !== null) {
        res.setHeader("etag", etagFor(plan.updatedAt));
      }
      return json(res, 200, { plan });
    }
    if (req.method === "GET" && path === "/features") {
      // The rollout flags: every area open, as the backend's defaults have them, unless `areas` says.
      if (!agreedSession(req, res)) {
        return;
      }
      return json(res, 200, { features: scenario.areas === "site" ? SITE_AREAS : FEATURE_KEYS });
    }
    if (req.method === "PUT" && path === "/retirement-plan") {
      const session = agreedSession(req, res);
      if (!session) {
        return;
      }
      if (scenario.data === "unavailable") {
        return apiError(res, 503, "service_unavailable", "The service is not available.");
      }
      return handleRetirementPlanPut(session, req, res);
    }
    if (path === "/ai-data-access" && (req.method === "GET" || req.method === "PUT")) {
      const session = agreedSession(req, res);
      if (!session) {
        return;
      }
      return handleAiDataAccess(req, res);
    }
    const nothingShared = aiDataAccess.dataSets.length === 0;
    if (
      nothingShared &&
      ((path === "/mcp-tokens" && req.method === "POST") ||
        (path === "/mcp-tokens/context-pack" && req.method === "GET"))
    ) {
      if (!agreedSession(req, res)) {
        return;
      }
      return apiError(
        res,
        409,
        "ai_data_access_required",
        "Share at least one set of data with AI first.",
      );
    }
    const mcpTokenId = /^\/mcp-tokens\/([^/]+)$/.exec(path)?.[1];
    if (path === "/mcp-tokens/context-pack" && req.method === "GET") {
      const session = agreedSession(req, res);
      if (!session) {
        return;
      }
      if (scenario.data === "unavailable") {
        return apiError(res, 503, "service_unavailable", "The service is not available.");
      }
      const anonymize = query.get("anonymize") !== "false";
      const at = new Date(now()).toISOString();
      return json(res, 200, {
        pack: {
          metadata: {
            generatedAt: at,
            schemaVersion: "1.0.0",
            isAnonymized: anonymize,
            currency: "GBP",
          },
          baseline: { userId: "anonymous-user" },
          observations: [],
          portfolio: {
            netWorth: 0,
            totalAssets: 0,
            homeEstimate: 0,
            totalLiabilities: 0,
            totalLiquidCash: 0,
            totalInvestments: 0,
            totalPensions: 0,
            totalConsumerDebt: 0,
            totalMortgageBalance: 0,
            totalStudentLoans: 0,
            totalSavings: 0,
            monthlySavingsContributions: 0,
            weightedSavingsRate: null,
            monthlyHistory: [],
            netWorthBasis: { countProperty: true, countStudentLoan: false, countPension: true },
            netWorthLeavesOut: [],
            accounts: [],
          },
          debtSummary: {
            consumerDebts: [],
            totalStartingDebtGbp: 0,
            monthlyMinimumsGbp: null,
            monthlyMinimumsEstimated: false,
            debtFreeDate: null,
            debtFreeDateUnknownReason: null,
            totalInterestGbp: null,
            avalancheVsSnowballComparison: null,
            promoCliffAlerts: [],
          },
          budgetSummary: {
            monthlyIncome: null,
            essentialBillsMonthly: null,
            discretionarySpendMonthly: null,
            plannedSavingsMonthly: null,
            monthlySurplus: null,
            safeToSpend: null,
            emergencyRunwayMonths: null,
            entries: [],
          },
          taxSummary: { currentTaxYear: "2026/27", ukTaxCalculation: {} },
          isaAllowance: { allowanceGbp: 20_000, usedGbp: null, remainingGbp: null },
        },
        markdown: `# Flump summary\nAnonymised: ${anonymize ? "yes" : "no"}\n`,
      });
    }
    if (
      (path === "/mcp-tokens" && (req.method === "GET" || req.method === "POST")) ||
      (req.method === "DELETE" && mcpTokenId !== undefined)
    ) {
      const session = agreedSession(req, res);
      if (!session) {
        return;
      }
      if (scenario.data === "unavailable") {
        return apiError(res, 503, "service_unavailable", "The service is not available.");
      }
      return handleMcpTokens(mcpTokenId ? decodeURIComponent(mcpTokenId) : null, req, res);
    }
    const accountId = /^\/accounts\/([^/]+)$/.exec(path)?.[1];
    const isAccountWrite =
      (req.method === "POST" &&
        (path === "/accounts" || path === "/accounts/mortgage-with-property")) ||
      ((req.method === "PATCH" || req.method === "DELETE") &&
        accountId !== undefined &&
        accountId !== "mortgage-with-property");
    if (isAccountWrite) {
      const session = agreedSession(req, res);
      if (!session) {
        return;
      }
      if (scenario.data === "unavailable") {
        return apiError(res, 503, "service_unavailable", "The service is not available.");
      }
      return handleAccountWrite(path, accountId, session, req, res);
    }
    const budgetId = /^\/budget-entries\/([^/]+)$/.exec(path)?.[1];
    const isBudgetWrite =
      (req.method === "POST" && path === "/budget-entries") ||
      ((req.method === "PATCH" || req.method === "DELETE") && budgetId !== undefined);
    if (isBudgetWrite) {
      const session = agreedSession(req, res);
      if (!session) {
        return;
      }
      if (scenario.data === "unavailable") {
        return apiError(res, 503, "service_unavailable", "The service is not available.");
      }
      return handleBudgetWrite(session, budgetId ? decodeURIComponent(budgetId) : null, req, res);
    }
    const taxRecordId = /^\/tax-records\/([^/]+)$/.exec(path)?.[1];
    const isTaxRoute =
      (path === "/tax-records" && (req.method === "GET" || req.method === "POST")) ||
      ((req.method === "PATCH" || req.method === "DELETE") && taxRecordId !== undefined);
    if (isTaxRoute) {
      const session = agreedSession(req, res);
      if (!session) {
        return;
      }
      if (scenario.data === "unavailable") {
        return apiError(res, 503, "service_unavailable", "The service is not available.");
      }
      return handleTaxRecords(
        session,
        taxRecordId ? decodeURIComponent(taxRecordId) : null,
        query,
        req,
        res,
      );
    }
    if (isInvoicingRoute(req.method ?? "", path)) {
      const session = agreedSession(req, res);
      if (!session) {
        return;
      }
      if (scenario.data === "unavailable") {
        return apiError(res, 503, "service_unavailable", "The service is not available.");
      }
      return handleInvoicing(session, path, query, req, res);
    }
    const snapshotMonth = /^\/snapshots\/([^/]+)$/.exec(path)?.[1];
    const isSnapshotPut = req.method === "PUT" && snapshotMonth !== undefined;
    if ((req.method === "GET" && CHECK_IN_ROUTES.has(path)) || isSnapshotPut) {
      const session = agreedSession(req, res);
      if (!session) {
        return;
      }
      if (scenario.data === "unavailable") {
        return apiError(res, 503, "service_unavailable", "The service is not available.");
      }
      if (isSnapshotPut) {
        return handleSnapshotPut(snapshotMonth, session, req, res);
      }
      if (path === "/accounts") {
        if (scenario.data === "malformed") {
          return json(res, 200, malformedAccounts(store()));
        }
        return json(res, 200, cannedAccounts(store()));
      }
      if (path === "/account-details") {
        return json(res, 200, cannedAccountDetails(store()));
      }
      if (path === "/budget-entries") {
        return json(res, 200, budgets[householdKey()]);
      }
      return json(res, 200, cannedCheckIns(store()));
    }
    return apiError(res, 404, "not_found", "No canned response for this route.");
  }

  async function handleSnapshotPut(
    rawMonth: string,
    session: Session,
    req: IncomingMessage,
    res: ServerResponse,
  ) {
    const raw = await readJson(req);
    counts.snapshotPuts += 1;
    const checkIn = typeof raw === "object" && raw !== null && "checkIn" in raw && raw.checkIn;
    // Anything but the boolean true counts, a string "true" included.
    if (checkIn !== true) {
      counts.putsWithoutCheckIn += 1;
    }
    if (raw === undefined) {
      return apiError(res, 400, "invalid_json", "The body is not JSON.");
    }
    const month = SnapshotMonth.safeParse(rawMonth);
    const body = UpsertSnapshotRequest.safeParse(raw);
    if (!month.success || !body.success) {
      const issues = [
        ...(month.success ? [] : month.error.issues.map((i) => ({ ...i, part: "params.month" }))),
        ...(body.success ? [] : body.error.issues.map((i) => ({ ...i, part: "body" }))),
      ].map((i) => ({
        path: [i.part, ...i.path.map(String)].join("."),
        code: i.code,
        message: i.message,
      }));
      return apiError(res, 400, "validation_failed", "The request is not valid.", issues);
    }
    const result = applySnapshot(store(), session.userId, month.data, body.data, new Date(now()));
    if ("status" in result) {
      return apiError(res, result.status, result.code, result.message);
    }
    return json(res, 200, result);
  }

  /** The account writes, each body parsed with the contract's strict request schema first (S8). */
  async function handleAccountWrite(
    path: string,
    accountId: string | undefined,
    session: Session,
    req: IncomingMessage,
    res: ServerResponse,
  ) {
    const at = new Date(now());
    if (req.method === "DELETE") {
      counts.accountWrites += 1;
      return deleteAccount(store(), accountId ?? "")
        ? json(res, 200, { success: true })
        : apiError(res, 404, "not_found", "Account not found");
    }
    const raw = await readJson(req);
    if (raw === undefined) {
      return apiError(res, 400, "invalid_json", "The body is not JSON.");
    }
    const schema =
      req.method === "PATCH"
        ? UpdateAccountRequest
        : path === "/accounts"
          ? CreateAccountRequest
          : CreateMortgageWithPropertyRequest;
    const body = schema.safeParse(raw);
    if (!body.success) {
      const issues = body.error.issues.map((i) => ({
        path: ["body", ...i.path.map(String)].join("."),
        code: i.code,
        message: i.message,
      }));
      return apiError(res, 400, "validation_failed", "The request is not valid.", issues);
    }
    counts.accountWrites += 1;
    if (req.method === "PATCH") {
      const ifMatch = req.headers["if-match"];
      const result = updateAccount(
        store(),
        session.userId,
        accountId ?? "",
        body.data as UpdateAccountRequest,
        typeof ifMatch === "string" ? ifMatch : undefined,
        at,
      );
      if ("status" in result) {
        return apiError(res, result.status, result.code, result.message);
      }
      return json(res, 200, result);
    }
    if (path === "/accounts") {
      return json(
        res,
        201,
        createAccount(store(), session.userId, body.data as CreateAccountRequest, at),
      );
    }
    return json(
      res,
      201,
      createMortgageWithProperty(
        store(),
        session.userId,
        body.data as CreateMortgageWithPropertyRequest,
        at,
      ),
    );
  }

  /**
   * The budget's writes (S10), as the backend: the strict body first (a server-owned key such as
   * `isPrimaryIncome` is refused), then the row, then the version in If-Match when one is sent.
   */
  async function handleBudgetWrite(
    session: Session,
    id: string | null,
    req: IncomingMessage,
    res: ServerResponse,
  ) {
    const key = householdKey();
    const rows = budgets[key];
    const iso = () => new Date(now()).toISOString();
    if (req.method === "DELETE") {
      if (!rows.some((r) => r.id === id)) {
        return apiError(res, 404, "not_found", "No such entry.");
      }
      budgets = { ...budgets, [key]: rows.filter((r) => r.id !== id) };
      counts.budgetWrites += 1;
      return json(res, 200, { success: true });
    }
    const raw = await readJson(req);
    if (raw === undefined) {
      return apiError(res, 400, "invalid_json", "The body is not JSON.");
    }
    const parsed =
      req.method === "POST"
        ? CreateBudgetEntryRequest.safeParse(raw)
        : UpdateBudgetEntryRequest.safeParse(raw);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => ({
        path: ["body", ...i.path.map(String)].join("."),
        code: i.code,
        message: i.message,
      }));
      return apiError(res, 400, "validation_failed", "The request is not valid.", issues);
    }
    const body = parsed.data;
    if (req.method === "POST") {
      const row = {
        id: randomUUID(),
        userId: session.userId,
        category: body.category ?? "expenses",
        name: body.name ?? body.title ?? "",
        amount: body.linkKind ? 0 : (body.amount ?? 0),
        frequency: body.frequency ?? "monthly",
        isIncome: body.isIncome ?? false,
        isPrimaryIncome: false,
        isEssential: body.isEssential ?? false,
        notes: body.notes ?? null,
        isDefault: false,
        ownership: body.ownership ?? "sole",
        sharePercent: body.ownership === "joint" ? (body.sharePercent ?? 50) : null,
        linkKind: body.linkKind ?? null,
        linkAccountId: body.linkAccountId ?? null,
        startMonth: body.startMonth ?? null,
        endMonth: body.endMonth ?? null,
        amountChanges: body.linkKind ? [] : (body.amountChanges ?? []),
        dueMonths: body.dueMonths ?? [],
        oneOff: body.oneOff ?? false,
        paymentDay: body.paymentDay ?? null,
        createdAt: iso(),
        updatedAt: iso(),
      };
      budgets = { ...budgets, [key]: [...rows, row] };
      counts.budgetWrites += 1;
      return json(res, 200, row);
    }
    const current = rows.find((r) => r.id === id);
    if (!current) {
      return apiError(res, 404, "not_found", "No such entry.");
    }
    const ifMatch = req.headers["if-match"];
    if (ifMatch !== undefined && ifMatch !== etagFor(current.updatedAt)) {
      return apiError(res, 412, "precondition_failed", "The entry changed since it was read.");
    }
    const { title, ...fields } = body as typeof body & { title?: string };
    const next = {
      ...current,
      ...Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)),
      ...(title && !fields.name && { name: title }),
      // Linking clears a line's changes of amount, as the backend.
      ...(fields.linkKind && { amountChanges: [] }),
      // A new version, always later than the last, as the backend's updatedAt.
      updatedAt: new Date(Math.max(now(), Date.parse(current.updatedAt) + 1)).toISOString(),
    };
    budgets = { ...budgets, [key]: rows.map((r) => (r.id === id ? next : r)) };
    counts.budgetWrites += 1;
    return json(res, 200, next);
  }

  /**
   * The tax records (S13): a page at a time with `X-Next-Cursor`, and the writes as the backend
   * (`tax-records.ts`), kept until a reset.
   */
  async function handleTaxRecords(
    session: Session,
    id: string | null,
    query: URLSearchParams,
    req: IncomingMessage,
    res: ServerResponse,
  ) {
    const key = householdKey();
    const rows = taxRecords[key] ?? [];
    const at = new Date(now());
    if (req.method === "GET") {
      const page = taxRecordPage(rows, query.get("cursor"));
      if (page.status === 400) {
        return apiError(res, 400, "invalid_cursor", "The cursor is not valid.");
      }
      if (page.nextCursor !== null) {
        res.setHeader("X-Next-Cursor", page.nextCursor);
      }
      return json(res, 200, page.data);
    }
    let result: TaxWriteResult;
    if (req.method === "DELETE" && id !== null) {
      result = deleteTaxRecord(rows, id);
    } else {
      const raw = await readJson(req);
      if (raw === undefined) {
        return apiError(res, 400, "invalid_json", "The body is not JSON.");
      }
      const ifMatch = req.headers["if-match"];
      result =
        id === null
          ? createTaxRecord(rows, raw, session.userId, at)
          : updateTaxRecord(rows, id, raw, ifMatch, at);
    }
    if (result.status === 400) {
      return apiError(res, 400, "validation_failed", "The request is not valid.", result.issues);
    }
    if (result.status === 404) {
      return apiError(res, 404, "not_found", "No such record.");
    }
    if (result.status === 412) {
      return apiError(res, 412, "precondition_failed", "The record changed since it was read.");
    }
    taxRecords = { ...taxRecords, [key]: result.rows };
    counts.taxWrites += 1;
    return json(res, 200, result.body);
  }

  /**
   * Work log and invoicing (S23 PR D), as the backend (`invoicing.ts`): reads a page at a time,
   * writes kept until a reset. Settings send their ETag once saved, as the backend.
   */
  async function handleInvoicing(
    session: Session,
    path: string,
    query: URLSearchParams,
    req: IncomingMessage,
    res: ServerResponse,
  ) {
    const key = householdKey();
    const store = invoicing[key] ?? seedInvoicingStore(new Date(now()));
    const at = new Date(now());
    const method = req.method ?? "";
    const header = (name: string) => {
      const value = req.headers[name];
      return typeof value === "string" ? value : undefined;
    };
    if (method === "GET") {
      if (path === "/invoicing/settings") {
        if (store.settings.updatedAt !== null) {
          res.setHeader("etag", etagFor(store.settings.updatedAt));
        }
        return json(res, 200, { settings: store.settings });
      }
      const listed =
        path === "/work-logs"
          ? workLogPage(store, query.get("cursor"))
          : invoicePage(store, query.get("cursor"));
      if (!listed) {
        return apiError(res, 400, "invalid_cursor", "The cursor is not valid.");
      }
      if (listed.nextCursor !== null) {
        res.setHeader("X-Next-Cursor", listed.nextCursor);
      }
      return json(res, 200, listed.body);
    }
    const workLogId = /^\/work-logs\/([^/]+)$/.exec(path)?.[1];
    const invoiceMatch =
      /^\/invoices\/([^/]+)(?:\/(issue|mark-paid|change-paid-date|mark-unpaid|void|sync-to-tax))?$/.exec(
        path,
      );
    const invoiceId = invoiceMatch?.[1] ? decodeURIComponent(invoiceMatch[1]) : undefined;
    const named = invoiceMatch?.[2];
    const transition = isInvoiceTransition(named) ? named : undefined;
    let result: InvoicingResult;
    if (method === "DELETE") {
      result = workLogId
        ? deleteWorkLog(store, decodeURIComponent(workLogId))
        : deleteInvoice(store, invoiceId ?? "", at);
    } else {
      const raw = await readJson(req);
      if (raw === undefined) {
        return apiError(res, 400, "invalid_json", "The body is not JSON.");
      }
      const ifMatch = header("if-match");
      const idempotencyKey = header("idempotency-key");
      if (path === "/invoicing/settings") {
        result = updateSettings(store, raw, ifMatch, at);
      } else if (path === "/work-logs") {
        result = createWorkLog(store, raw, idempotencyKey, at);
      } else if (workLogId) {
        result = updateWorkLog(store, decodeURIComponent(workLogId), raw, ifMatch, at);
      } else if (path === "/invoices") {
        result = createInvoice(store, raw, idempotencyKey, at);
      } else if (transition) {
        const rows = taxRecords[key] ?? [];
        result = transitionInvoice(store, invoiceId ?? "", transition, raw, ifMatch, at, {
          userId: session.userId,
          exists: (id) => rows.some((r) => r.id === id),
        });
      } else {
        result = updateInvoice(store, invoiceId ?? "", raw, ifMatch, at);
      }
    }
    if (isRefused(result)) {
      return invoicingError(res, result);
    }
    if (result.movedTaxRecord) {
      const { id, date } = result.movedTaxRecord;
      taxRecords = {
        ...taxRecords,
        [key]: (taxRecords[key] ?? []).flatMap((r) =>
          r.id !== id ? [r] : date === null ? [] : [{ ...r, date }],
        ),
      };
    }
    if (result.taxRecord) {
      taxRecords = { ...taxRecords, [key]: [...(taxRecords[key] ?? []), result.taxRecord] };
    }
    if (result.replayed) {
      res.setHeader("Idempotent-Replayed", "true");
    } else {
      invoicing = { ...invoicing, [key]: result.store };
      counts.invoicingWrites += 1;
    }
    if (result.etag) {
      res.setHeader("etag", result.etag);
    }
    return json(res, result.status, result.body);
  }

  /** AI data access (owner, 20 Dec 2026): read, and saved against its version as the backend. */
  async function handleAiDataAccess(req: IncomingMessage, res: ServerResponse) {
    if (req.method === "GET") {
      if (aiDataAccess.updatedAt) {
        res.setHeader("etag", etagFor(aiDataAccess.updatedAt));
      }
      return json(res, 200, aiDataAccess);
    }
    const raw = await readJson(req);
    if (raw === undefined) {
      return apiError(res, 400, "invalid_json", "The body is not JSON.");
    }
    const body = UpdateAiDataAccessRequest.safeParse(raw);
    if (!body.success) {
      return apiError(res, 400, "validation_failed", "The request is not valid.");
    }
    const ifMatch = req.headers["if-match"];
    if (
      ifMatch !== undefined &&
      (aiDataAccess.updatedAt === null || ifMatch !== etagFor(aiDataAccess.updatedAt))
    ) {
      return apiError(res, 412, "precondition_failed", "It changed since it was read.");
    }
    if (body.data.version !== aiDataAccess.version) {
      return apiError(res, 409, "conflict", "It changed since it was read.");
    }
    const updatedAt = new Date(now()).toISOString();
    aiDataAccess = {
      dataSets: body.data.dataSets,
      showPersonalDetails: body.data.showPersonalDetails,
      version: aiDataAccess.version + 1,
      updatedAt,
    };
    res.setHeader("etag", etagFor(updatedAt));
    return json(res, 200, aiDataAccess);
  }

  /** MCP connection tokens (S16): list, create and revoke against contract schemas. */
  async function handleMcpTokens(id: string | null, req: IncomingMessage, res: ServerResponse) {
    if (req.method === "GET") {
      return json(res, 200, mcpTokens);
    }
    if (req.method === "DELETE" && id !== null) {
      const existing = mcpTokens.find((t) => t.id === id);
      if (!existing) {
        return apiError(res, 404, "not_found", "No such token.");
      }
      mcpTokens = mcpTokens.map((t) => (t.id === id ? { ...t, isRevoked: true } : t));
      return json(res, 200, { success: true });
    }
    const raw = await readJson(req);
    if (raw === undefined) {
      return apiError(res, 400, "invalid_json", "The body is not JSON.");
    }
    const body = CreateMcpTokenRequest.safeParse(raw);
    if (!body.success) {
      const issues = body.error.issues.map((i) => ({
        path: ["body", ...i.path.map(String)].join("."),
        code: i.code,
        message: i.message,
      }));
      return apiError(res, 400, "validation_failed", "The request is not valid.", issues);
    }
    const atMs = now();
    const createdAt = new Date(atMs).toISOString();
    const expiresAt = new Date(atMs + (body.data.expiryDays ?? 90) * 86_400_000).toISOString();
    const suffix = String(mcpTokens.length % 100).padStart(2, "0");
    const tokenPrefix = ["flump", "pat", "0000...0000"].join("_");
    const rawToken = `flump_pat_${"0".repeat(30)}${suffix}`;
    const scopes = body.data.allowStaging
      ? ["mcp:read:anonymized", WRITE_STAGE_SCOPE]
      : ["mcp:read:anonymized"];
    const listed: McpTokenDto = {
      id: randomUUID(),
      name: body.data.name,
      tokenPrefix,
      scopes,
      anonymizeInstitutions: body.data.anonymizeInstitutions ?? true,
      expiresAt,
      lastUsedAt: null,
      totalToolCalls: 0,
      createdAt,
      isRevoked: false,
      isExpired: false,
    };
    mcpTokens = [listed, ...mcpTokens];
    return json(res, 201, {
      id: listed.id,
      name: listed.name,
      tokenPrefix: listed.tokenPrefix,
      rawToken,
      scopes: listed.scopes,
      anonymizeInstitutions: listed.anonymizeInstitutions,
      expiresAt,
      createdAt,
    });
  }

  /**
   * The whole saved profile, which PATCH answers with and GET starts from: the household's pay facts
   * included, so a save never reads back as a profile with no salary (S13), and not set up until
   * the app's own setup (S15) saves onboardingCompleted, so an earlier save (the tour's) never
   * reads back as a finished setup.
   */
  function currentProfile(uid: string) {
    return {
      ...cannedProfile(uid, new Date(now()), household().facts),
      ...(scenario.profile !== "set-up" && { onboardingCompleted: false }),
      ...profileEdits,
      updatedAt: profileUpdatedAt,
    };
  }

  /** As the backend: the strict body first, then the version in If-Match when one is sent. */
  async function handleProfilePatch(session: Session, req: IncomingMessage, res: ServerResponse) {
    const raw = await readJson(req);
    if (raw === undefined) {
      return apiError(res, 400, "invalid_json", "The body is not JSON.");
    }
    const body = UpdateProfileRequest.safeParse(raw);
    if (!body.success) {
      const issues = body.error.issues.map((i) => ({
        path: ["body", ...i.path.map(String)].join("."),
        code: i.code,
        message: i.message,
      }));
      return apiError(res, 400, "validation_failed", "The request is not valid.", issues);
    }
    const ifMatch = req.headers["if-match"];
    if (ifMatch !== undefined && ifMatch !== etagFor(profileUpdatedAt)) {
      return apiError(res, 412, "precondition_failed", "The profile changed since it was read.");
    }
    profileEdits = { ...profileEdits, ...body.data };
    counts.profileWrites += 1;
    // A new version, always later than the last, as the backend's updatedAt.
    const previous = Date.parse(profileUpdatedAt);
    profileUpdatedAt = new Date(Math.max(now(), previous + 1)).toISOString();
    return json(res, 200, currentProfile(session.userId));
  }

  function currentRetirementPlan(uid: string): RetirementPlanDto {
    const stored = retirementPlans[householdKey()];
    return stored
      ? { ...stored, userId: uid }
      : cannedRetirementPlan(uid, household().retirementPlan).plan;
  }

  /** As the backend: strict UpsertRetirementPlanRequest, If-Match when sent, age order check. */
  async function handleRetirementPlanPut(
    session: Session,
    req: IncomingMessage,
    res: ServerResponse,
  ) {
    const raw = await readJson(req);
    if (raw === undefined) {
      return apiError(res, 400, "invalid_json", "The body is not JSON.");
    }
    const body = UpsertRetirementPlanRequest.safeParse(raw);
    if (!body.success) {
      const issues = body.error.issues.map((i) => ({
        path: ["body", ...i.path.map(String)].join("."),
        code: i.code,
        message: i.message,
      }));
      return apiError(res, 400, "validation_failed", "The request is not valid.", issues);
    }
    const existing = currentRetirementPlan(session.userId);
    const ifMatch = req.headers["if-match"];
    if (
      ifMatch !== undefined &&
      (existing.updatedAt === null || ifMatch !== etagFor(existing.updatedAt))
    ) {
      return apiError(
        res,
        412,
        "precondition_failed",
        "The retirement plan changed since it was read.",
      );
    }
    const nextRetirementAge =
      body.data.retirementAge !== undefined ? body.data.retirementAge : existing.retirementAge;
    const nextPlanToAge =
      body.data.planToAge !== undefined ? body.data.planToAge : existing.planToAge;
    if (
      nextRetirementAge !== null &&
      nextPlanToAge !== null &&
      nextPlanToAge <= nextRetirementAge
    ) {
      return apiError(
        res,
        400,
        "validation_failed",
        "planToAge must be greater than retirementAge.",
      );
    }
    const patch = Object.fromEntries(
      Object.entries(body.data).filter(([, value]) => value !== undefined),
    );
    const previous = existing.updatedAt ? Date.parse(existing.updatedAt) : Number.NEGATIVE_INFINITY;
    const nextIso = new Date(Math.max(now(), previous + 1)).toISOString();
    const updated: RetirementPlanDto = {
      ...existing,
      ...patch,
      id: existing.id ?? "8d0f1f6e-1b2c-4d3e-9f40-5a6b7c8d9e01",
      userId: session.userId,
      createdAt: existing.createdAt ?? nextIso,
      updatedAt: nextIso,
    };
    retirementPlans[householdKey()] = updated;
    counts.retirementPlanWrites += 1;
    res.setHeader("etag", etagFor(nextIso));
    return json(res, 200, { plan: updated });
  }

  /**
   * `POST /feedback` as the backend: the strict body, then 201 with the new note's id. The words
   * are never kept, only the count. Under `Idempotency-Key` (keyed per person, as the backend's
   * interceptor) the same body replays the first answer and another body is refused; a key that is
   * not 1 to 255 printable ASCII characters is 400 validation_failed, as there.
   */
  async function handleFeedbackPost(session: Session, req: IncomingMessage, res: ServerResponse) {
    const raw = await readJson(req);
    if (raw === undefined) {
      return apiError(res, 400, "invalid_json", "The body is not JSON.");
    }
    // The key before the body, as the backend's interceptor runs before its body pipe.
    const key = req.headers["idempotency-key"];
    if (typeof key === "string" && !IdempotencyKey.safeParse(key).success) {
      return apiError(res, 400, "validation_failed", "Request failed validation", [
        {
          path: "headers.idempotency-key",
          code: "invalid_string",
          message: "must be 1 to 255 printable ASCII characters",
        },
      ]);
    }
    const body = CreateFeedbackRequest.safeParse(raw);
    if (!body.success) {
      const issues = body.error.issues.map((i) => ({
        path: ["body", ...i.path.map(String)].join("."),
        code: i.code,
        message: i.message,
      }));
      return apiError(res, 400, "validation_failed", "The request is not valid.", issues);
    }
    const slot = typeof key === "string" ? `${session.userId}:${key}` : undefined;
    const sent = JSON.stringify(body.data);
    const seen = slot === undefined ? undefined : feedbackKeys.get(slot);
    if (seen) {
      if (seen.body !== sent) {
        return apiError(
          res,
          422,
          "idempotency_key_reused",
          "This Idempotency-Key was used with another request.",
        );
      }
      return json(res, 201, { id: seen.id });
    }
    const id = randomUUID();
    if (slot !== undefined) {
      feedbackKeys.set(slot, { body: sent, id });
    }
    counts.feedbackSent += 1;
    return json(res, 201, { id });
  }

  /**
   * The export (S9): as the backend, open to a person who has not agreed to the terms
   * (`@AllowWithoutTerms`), but not to an erased account.
   */
  function handleExport(
    req: IncomingMessage,
    res: ServerResponse,
    format: "json" | "csv" = "json",
  ) {
    const session = sessionFor(req);
    if (!session) {
      return apiError(res, 401, "unauthorized", "Sign in to continue.");
    }
    if (erased) {
      return apiError(res, 410, "account_deleted", "This account has been deleted.");
    }
    if (scenario.export === "rate-limited") {
      return apiError(res, 429, "rate_limited", "Too many requests. Try again later.");
    }
    counts.exports += 1;
    const today = new Date(now()).toISOString().slice(0, 10);
    const body = {
      exportedAt: new Date(now()).toISOString(),
      profile: { email: FIXTURE_PERSON.email, firstName: FIXTURE_PERSON.firstName },
      accounts: cannedAccounts(store()),
    };
    res
      .writeHead(200, {
        "content-type": `${format === "csv" ? "text/csv" : "application/json"}; charset=utf-8`,
        "content-disposition": `attachment; filename="flump-export-${today}.${format}"`,
        "cache-control": "no-store",
      })
      .end(format === "csv" ? "section,notes\r\n" : JSON.stringify(body));
  }

  /**
   * The deletion (S9), in the backend's order: a signed-in caller (erased and terms-refusing
   * accounts included), the typed phrase, the rate limit, a recent sign-in, then
   * the erase. `deleted` removes the login: every session is revoked, so refreshes are refused.
   */
  async function handleDelete(req: IncomingMessage, res: ServerResponse) {
    const session = sessionFor(req);
    if (!session) {
      return apiError(res, 401, "unauthorized", "Sign in to continue.");
    }
    const raw = await readJson(req);
    const confirmation =
      typeof raw === "object" && raw !== null && "confirmation" in raw ? raw.confirmation : null;
    if (confirmation !== "DELETE") {
      return apiError(res, 400, "validation_failed", "Type DELETE to confirm.");
    }
    if (scenario.deletion === "rate-limited") {
      return apiError(res, 429, "rate_limited", "Too many requests. Try again later.");
    }
    const recent =
      now() - session.authTimeMs <= RECENT_LOGIN_MS && session.authTimeMs >= recentLoginAfter;
    if (!recent) {
      return apiError(
        res,
        403,
        "recent_login_required",
        "For your security, sign in again, then try again.",
      );
    }
    if (scenario.deletion === "unavailable") {
      return apiError(
        res,
        503,
        "account_deletion_unavailable",
        "Account deletion is not available right now. Try again later.",
      );
    }
    erased = true;
    if (scenario.deletion === "identity-pending" && !identityPendingSent) {
      identityPendingSent = true;
      return json(res, 200, { status: "identity_pending" });
    }
    counts.deletions += 1;
    for (const each of sessions.values()) {
      if (each.userId === session.userId) {
        each.revoked = true;
      }
    }
    refreshTokens.clear();
    spent.clear();
    return json(res, 200, { status: "deleted" });
  }

  /** A sign-in made before a `recent-login` scenario is set is no longer recent (S9). */
  function noteScenario(patch: Partial<Scenario>) {
    if (patch.deletion === "recent-login") {
      recentLoginAfter = now() + 1;
    }
  }

  async function route(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? "/", "http://fixture.invalid");
    const path = url.pathname;

    if (req.method === "GET" && path === "/user_management/authorize") {
      return handleAuthorize(url, res);
    }
    if (req.method === "POST" && path === "/user_management/authenticate") {
      return handleAuthenticate(await readForm(req), res);
    }
    if (req.method === "GET" && path === `/sso/jwks/${options.clientId}`) {
      return json(res, 200, { keys: [publicJwk(key)] });
    }
    if (path.startsWith("/v1/")) {
      return handleV1(path.slice("/v1".length), url.searchParams, req, res);
    }

    if (req.method === "POST" && path === "/__fixture/scenario") {
      const patch = parseScenarioPatch(await readJson(req));
      if (!patch) {
        return json(res, 400, { error: "unknown scenario key or value" });
      }
      scenario = { ...scenario, ...patch };
      noteScenario(patch);
      return void res.writeHead(204).end();
    }
    if (req.method === "POST" && path === "/__fixture/revoke") {
      for (const session of sessions.values()) {
        session.revoked = true;
      }
      return void res.writeHead(204).end();
    }
    if (req.method === "POST" && path === "/__fixture/reset") {
      reset();
      return void res.writeHead(204).end();
    }
    if (req.method === "GET" && path === "/__fixture/stats") {
      const wanted = Number(url.searchParams.get("signOutsAtLeast") ?? "0");
      if (Number.isInteger(wanted) && wanted > 0) {
        await untilSignOuts(wanted);
      }
      return json(res, 200, stats());
    }

    return json(res, 404, { error: "not_found" });
  }

  function reset() {
    scenario = { ...DEFAULT_SCENARIO };
    counts = { ...ZERO_COUNTS };
    stores = buildStores();
    budgets = buildBudgets();
    taxRecords = buildTaxRecords();
    invoicing = buildInvoicing();
    profileEdits = {};
    profileUpdatedAt = new Date(now()).toISOString();
    retirementPlans = {};
    mcpTokens = [];
    aiDataAccess = { ...NO_AI_DATA_ACCESS };
    feedbackKeys.clear();
    codes.clear();
    refreshTokens.clear();
    spent.clear();
    sessions.clear();
    lastAuthorizeMaxAge = null;
    erased = false;
    identityPendingSent = false;
    recentLoginAfter = 0;
  }

  const server = createServer((req, res) => {
    route(req, res).catch(() => {
      if (!res.headersSent) {
        json(res, 500, { error: "fixture_error" });
      }
    });
  });
  await new Promise<void>((resolve) => {
    server.listen(options.port, host, resolve);
  });
  const { port } = server.address() as AddressInfo;
  const origin = `http://${host}:${port}`;
  if (!publicOrigin) {
    publicOrigin = origin;
  }

  return {
    origin,
    publicOrigin,
    setScenario(patch) {
      const checked = parseScenarioPatch(patch);
      if (!checked) {
        throw new Error("unknown scenario key or value");
      }
      scenario = { ...scenario, ...checked };
      noteScenario(checked);
    },
    stats,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections();
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
}

function oauthError(res: ServerResponse, status: number, error: string) {
  json(res, status, { error, error_description: error.replaceAll("_", " ") });
}

/** The backend's one error body (`ErrorResponse` in the contract), with the matching header. */
function apiError(
  res: ServerResponse,
  status: number,
  code: string,
  message: string,
  issues?: Array<{ path: string; code: string; message: string }>,
) {
  const requestId = randomUUID();
  res
    .writeHead(status, { "content-type": "application/json", "x-request-id": requestId })
    .end(
      JSON.stringify(issues ? { code, message, issues, requestId } : { code, message, requestId }),
    );
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Array<Buffer> = [];
  for await (const chunk of req) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  try {
    return JSON.parse(await readBody(req));
  } catch {
    return undefined;
  }
}

/** A JSON or form-encoded body as string fields. Other value types are dropped. */
async function readForm(req: IncomingMessage): Promise<Record<string, string>> {
  const text = await readBody(req);
  const type = req.headers["content-type"] ?? "";
  const entries: Array<[string, unknown]> = type.includes("application/x-www-form-urlencoded")
    ? [...new URLSearchParams(text).entries()]
    : Object.entries(safeObject(text));
  return Object.fromEntries(entries.filter((e): e is [string, string] => typeof e[1] === "string"));
}

function safeObject(text: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** A refused invoicing write in the backend's error body. */
function invoicingError(res: ServerResponse, result: RefusedResult) {
  switch (result.status) {
    case 400:
      return apiError(
        res,
        400,
        "validation_failed",
        result.message ?? "The request is not valid.",
        result.issues,
      );
    case 404:
      return apiError(res, 404, "not_found", "No such work log entry or invoice.");
    case 409:
      return apiError(res, 409, "conflict", result.message);
    case 412:
      return apiError(res, 412, "precondition_failed", "It changed since it was read.");
    case 422:
      return apiError(
        res,
        422,
        "idempotency_key_reused",
        "This Idempotency-Key was used with another request.",
      );
  }
}

/** The invoicing routes the backend serves (S23 PR D); anything else falls through to 404. */
function isInvoicingRoute(method: string, path: string): boolean {
  if (path === "/invoicing/settings") {
    return method === "GET" || method === "PATCH";
  }
  if (path === "/work-logs" || path === "/invoices") {
    return method === "GET" || method === "POST";
  }
  if (/^\/(work-logs|invoices)\/[^/]+$/.test(path)) {
    return method === "PATCH" || method === "DELETE";
  }
  return (
    method === "POST" &&
    /^\/invoices\/[^/]+\/(issue|mark-paid|change-paid-date|mark-unpaid|void|sync-to-tax)$/.test(
      path,
    )
  );
}
