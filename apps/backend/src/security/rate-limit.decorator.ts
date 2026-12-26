import { SetMetadata } from "@nestjs/common";
import type { RateLimitWindow } from "./rate-limit.store";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** The E20 draft section 6 table. Reads and writes are the defaults chosen by HTTP method. */
export const RATE_LIMIT_POLICIES = {
  credential: [
    { limit: 3, windowMs: 15 * MINUTE },
    { limit: 10, windowMs: DAY },
  ],
  /** Emailing a code to a new sign-in address: as strict as `credential`, with its own budget. */
  emailChangeStart: [
    { limit: 3, windowMs: 15 * MINUTE },
    { limit: 10, windowMs: DAY },
  ],
  /** Typing that code: room for a few slips, too few tries to guess six digits. */
  emailChangeConfirm: [
    { limit: 5, windowMs: 15 * MINUTE },
    { limit: 20, windowMs: DAY },
  ],
  destructive: [{ limit: 10, windowMs: HOUR }],
  aiAppSignIn: [{ limit: 10, windowMs: HOUR }],
  tokenMint: [{ limit: 5, windowMs: HOUR }],
  bank: [{ limit: 10, windowMs: HOUR }],
  /** Bulk record writes (copy tax year); a large copy is several chunked requests. */
  bulkWrite: [{ limit: 30, windowMs: HOUR }],
  /** Import staging (E17 re-plan section 7): 30 stage calls an hour per user. */
  importStage: [{ limit: 30, windowMs: HOUR }],
  write: [{ limit: 120, windowMs: MINUTE }],
  read: [{ limit: 600, windowMs: MINUTE }],
  /** The full data export (BE-04) reads every table the user has: 10 an hour per user. */
  dataExport: [{ limit: 10, windowMs: HOUR }],
  /**
   * Whether the caller has anything to export (GET /user-profile/export/summary), read on each load
   * of the terms screen: its own budget, so page loads never use up the
   * export's ten an hour. Shared like the export, so replicas cannot multiply it.
   */
  dataExportSummary: [{ limit: 120, windowMs: HOUR }],
  /** Receipt downloads move up to 5 MB each, so they get a tighter read class. */
  receiptRead: [{ limit: 30, windowMs: MINUTE }],
  /**
   * Receipt uploads move up to 4 MB each into object storage: 120 an hour per user, enough to add
   * a year's receipts in one sitting, while one person cannot fill the bucket's bandwidth.
   */
  receiptWrite: [{ limit: 120, windowMs: HOUR }],
  /** Account email lookups may reach WorkOS, so they get a tighter per-user read class. */
  accountEmail: [{ limit: 30, windowMs: MINUTE }],
  /**
   * Previewing and accepting a household invitation link (E34 C3), one budget for both: five tries
   * an hour, counted per user and also per client address (ADDRESS_KEYED_RATE_LIMIT_CLASSES), so
   * guessing links from many accounts is slow too.
   */
  householdInviteAccept: [{ limit: 5, windowMs: HOUR }],
  /** Making a household invitation link (each replaces the last): ten an hour per user. */
  householdInviteCreate: [{ limit: 10, windowMs: HOUR }],
  /**
   * Looking at a Split costs group by its share link, with no account: 60 a minute per client
   * address, in place of the general ceiling. A link cannot be guessed (256 random bits); this keeps
   * one address from reading a large group over and over.
   */
  splitLinkOpen: [{ limit: 60, windowMs: MINUTE }],
  /** Joining a group by its link: 20 an hour, per user and per client address. */
  splitLinkJoin: [{ limit: 20, windowMs: HOUR }],
  /**
   * Opening and accepting a link to a Flump Plus plan for two, one budget for both: as strict as
   * `householdInviteAccept`, per user and per client address.
   */
  plusInviteAccept: [{ limit: 5, windowMs: HOUR }],
  /** Making a link to a Flump Plus plan for two (each replaces the last): ten an hour per user. */
  plusInviteCreate: [{ limit: 10, windowMs: HOUR }],
  /** Giving somebody view-only access makes a secret link: ten an hour per user. */
  viewAccessGive: [{ limit: 10, windowMs: HOUR }],
  /**
   * Opening a view-only link: as strict as `householdInviteAccept`, per user and per client
   * address, because a link opened by the wrong person shows them somebody's finances.
   */
  viewAccessOpen: [{ limit: 5, windowMs: HOUR }],
  /**
   * Opening and accepting a link to join a business, one budget for both, per user. An address has
   * its own, larger one (ADDRESS_RATE_LIMITS).
   */
  businessInviteAccept: [{ limit: 5, windowMs: HOUR }],
  businessInviteCreate: [{ limit: 20, windowMs: HOUR }],
  /**
   * The mobile app's own sign-out (E12 S2b), which calls WorkOS: ten an hour per user. Shared so
   * replicas cannot multiply it; fails open, so a database fault never stops a person signing out.
   */
  sessionSignOut: [{ limit: 10, windowMs: HOUR }],
  sessionSignOutEverywhere: [{ limit: 5, windowMs: HOUR }],
  /**
   * Sending a "Send feedback" note: five an hour per user, shared so replicas cannot multiply it.
   * Fails open to the in-memory counters: a note is not a credential or an irreversible action.
   */
  feedbackSubmit: [{ limit: 5, windowMs: HOUR }],
  /**
   * Asking an in-app AI question (POST /ask) loads the person's whole financial picture before any
   * allowance is checked: 30 an hour per user. At most 10 a day reach the model (ASK_DAILY_CAP);
   * the rest are saved answers and missing-figure stops, which are free but still load the picture.
   * Shared so replicas cannot multiply it; fails open, as the allowance and caps still hold.
   */
  askQuestion: [{ limit: 30, windowMs: HOUR }],
  /**
   * Sending a receipt to be read with AI (POST /tax-records/read-receipt) costs money: 40 an hour
   * per user, the most the day allows (RECEIPT_READS_A_DAY). Shared so replicas cannot multiply it;
   * fails open, as the daily limit and the spend cap still hold.
   */
  receiptScan: [{ limit: 40, windowMs: HOUR }],
  /** Billing checkout and portal session creation call Stripe: ten an hour per user. */
  billing: [{ limit: 10, windowMs: HOUR }],
  /**
   * Stripe webhook deliveries come in bursts from a small pool of Stripe egress IPs and are
   * authenticated per request via `Stripe-Signature`: raise the per-IP ceiling to 3,000/min so
   * webhook bursts do not hit the 300/min general IP ceiling.
   */
  stripeWebhook: [{ limit: 3000, windowMs: MINUTE }],
} as const satisfies Record<string, ReadonlyArray<RateLimitWindow>>;

/**
 * Per-IP ceiling for every non-exempt request. Requests from the web server are keyed by the
 * browser's address when they carry a valid signed client-IP header (signed-client-ip.ts, M9);
 * otherwise by the socket address, which for the web server is one IP shared by every user.
 */
export const IP_RATE_LIMIT: ReadonlyArray<RateLimitWindow> = [{ limit: 300, windowMs: MINUTE }];

export type RateLimitClass = keyof typeof RATE_LIMIT_POLICIES;

/**
 * Classes counted in the shared Postgres store (BE-07, M10): low-volume buckets whose limit must
 * hold across replicas and restarts. The rest (reads, writes, receipt reads and the per-IP
 * ceiling) are cheap high-volume buckets that stay in process memory, where a deploy resetting
 * them or a replica multiplying them costs little. `importStage` stays in memory too because the
 * MCP import adapter shares that budget through the in-memory RateLimitStore.
 */
export const SHARED_RATE_LIMIT_CLASSES: ReadonlySet<RateLimitClass> = new Set<RateLimitClass>([
  "credential",
  "emailChangeStart",
  "emailChangeConfirm",
  "tokenMint",
  "destructive",
  "aiAppSignIn",
  "bank",
  "bulkWrite",
  "dataExport",
  "dataExportSummary",
  "householdInviteAccept",
  "householdInviteCreate",
  "splitLinkJoin",
  "plusInviteAccept",
  "plusInviteCreate",
  "viewAccessGive",
  "viewAccessOpen",
  "businessInviteAccept",
  "businessInviteCreate",
  "sessionSignOut",
  "sessionSignOutEverywhere",
  "feedbackSubmit",
  "askQuestion",
  "receiptScan",
  "billing",
]);

/**
 * Shared classes that fail closed: when Postgres errors, the request is refused with 503 rather
 * than let through, because these guard credentials, token minting and irreversible actions.
 * Every other shared class fails open to the in-memory store.
 */
export const FAIL_CLOSED_RATE_LIMIT_CLASSES: ReadonlySet<RateLimitClass> = new Set<RateLimitClass>([
  "credential",
  "emailChangeStart",
  "emailChangeConfirm",
  "tokenMint",
  "destructive",
  "aiAppSignIn",
  "householdInviteAccept",
  "householdInviteCreate",
  "splitLinkJoin",
  "plusInviteAccept",
  "plusInviteCreate",
  "viewAccessGive",
  "viewAccessOpen",
  "businessInviteAccept",
  "businessInviteCreate",
]);

/**
 * Classes counted twice: per user, and per client address (the same address the per-IP ceiling
 * uses), each against the class's own windows, or an address's in ADDRESS_RATE_LIMITS. A request is refused when either is spent.
 */
export const ADDRESS_KEYED_RATE_LIMIT_CLASSES: ReadonlySet<RateLimitClass> =
  new Set<RateLimitClass>([
    "householdInviteAccept",
    "splitLinkJoin",
    "plusInviteAccept",
    "viewAccessOpen",
    "businessInviteAccept",
  ]);

export const ADDRESS_RATE_LIMITS: Partial<Record<RateLimitClass, ReadonlyArray<RateLimitWindow>>> =
  {
    businessInviteAccept: [{ limit: 60, windowMs: HOUR }],
  };

/**
 * Classes whose `@RateLimit(cls)` policy replaces the default `IP_RATE_LIMIT` ceiling in
 * `IpRateLimitGuard` under their own per-IP bucket (`ip:<addr>:<cls>`).
 */
export const IP_OVERRIDE_RATE_LIMIT_CLASSES: ReadonlySet<RateLimitClass> = new Set<RateLimitClass>([
  "stripeWebhook",
  "splitLinkOpen",
]);

export const RATE_LIMIT_CLASS = "rate-limit-class";
export const RATE_LIMIT_SKIP = "rate-limit-skip";

/** Puts a route in a stricter class than its HTTP-method default. */
export const RateLimit = (cls: RateLimitClass) => SetMetadata(RATE_LIMIT_CLASS, cls);

/** Exempts a handler or controller (health probes). */
export const SkipRateLimit = () => SetMetadata(RATE_LIMIT_SKIP, true);

/** `/mcp` keeps its own limiter, so it is exempt by path rather than by decorator. */
export function isExemptPath(path: string | undefined): boolean {
  const p = (path ?? "").split("?")[0] ?? "";
  return p === "/mcp" || p.startsWith("/mcp/");
}
