import { COUNTRY_CODES } from "@flump/api-contract";
import { resolveNameKeyring, resolveReceiptKeyring } from "@flump/banking/server";
import { z } from "zod";
import {
  STRIPE_PORTAL_CONFIG_ID_PATTERN,
  STRIPE_RESTRICTED_KEY_PATTERN,
  STRIPE_WEBHOOK_SIGNING_KEY_PATTERN,
} from "../billing/billing.config";
import { isValidOpenCountries } from "./countries.config";

/**
 * The one schema for every environment variable the backend reads at runtime (M18).
 *
 * `validateBootEnv` (config/boot-guards.ts) parses `process.env` with it once, in main.ts, before
 * Nest starts. Formats are checked everywhere; the variables in PRODUCTION_REQUIRED must also be
 * present when NODE_ENV=production. Each failure names the variable and the rule it broke, never
 * the value. Unset and empty are the same thing (matching how the resolvers already read them).
 *
 * Deeper rules (DB pool bounds, the auth bypass, the banking key) stay in their own resolvers, which
 * run at module init with their own named errors; this schema catches shape errors first and in one
 * report, so a deploy with three bad variables fails once, naming all three.
 *
 * Test-only variables (TEST_DATABASE_URL, REQUIRE_DB_TESTS, ALLOW_DESTRUCTIVE_DB_TESTS) are not
 * part of the runtime contract and are left out. Unknown variables pass through untouched.
 */

type Raw = Record<string, string | undefined>;

const blankToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess(blankToUndefined, schema.optional());

const text = () => optional(z.string());

/** `true` or `false`, trimmed and case-insensitive. */
const bool = () =>
  optional(
    z
      .string()
      .trim()
      .toLowerCase()
      .refine((v) => v === "true" || v === "false", "must be true or false")
      .transform((v) => v === "true"),
  );

/** A whole number from min to max. */
const int = (min: number, max: number) =>
  optional(
    z
      .string()
      .trim()
      .regex(/^\d+$/, "must be a whole number")
      .transform(Number)
      .refine((n) => n >= min && n <= max, `must be from ${min} to ${max}`),
  );

const isUrl = (value: string, protocols: ReadonlyArray<string>) => {
  try {
    return protocols.includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

/** An absolute URL with one of the given schemes. The message never echoes the input. */
const url = (protocols: ReadonlyArray<string>) =>
  optional(
    z
      .string()
      .trim()
      .refine((v) => isUrl(v, protocols), `must be a ${protocols.join(" or ")} URL`),
  );

const lowerEnum = <const T extends readonly [string, ...Array<string>]>(values: T) =>
  optional(
    z
      .string()
      .trim()
      .toLowerCase()
      .refine((v): v is T[number] => values.includes(v), `must be one of: ${values.join(", ")}`)
      .transform((v) => v),
  );

const HTTP = ["http:", "https:"] as const;

const backendEnvSchema = z.looseObject({
  // Runtime
  NODE_ENV: text(),
  PORT: int(1, 65_535),
  TZ: text(),
  LOG_FORMAT: lowerEnum(["json", "text"]),

  // Database (config/db.config.ts checks the deeper rules and bounds)
  DATABASE_URL: url(["postgres:", "postgresql:"]),
  DB_HOST: text(),
  DB_PORT: int(1, 65_535),
  DB_USER: text(),
  DB_PASSWORD: text(),
  DB_NAME: text(),
  DB_SSL: lowerEnum(["true", "false", "no-verify"]),
  DB_SSL_CA: text(),
  DB_SYNCHRONIZE: bool(),
  DB_MIGRATIONS_RUN: bool(),
  DB_POOL_MAX: int(1, 100),
  DB_POOL_CONNECTION_TIMEOUT_MS: int(100, 60_000),
  DB_POOL_IDLE_TIMEOUT_MS: int(1000, 600_000),
  DB_STATEMENT_TIMEOUT_MS: int(100, 600_000),
  DB_LOCK_TIMEOUT_MS: int(100, 60_000),
  DB_IDLE_IN_TRANSACTION_TIMEOUT_MS: int(1000, 600_000),
  DB_SLOW_QUERY_MS: int(1, 600_000),

  // Keys
  BANKING_TOKEN_ENCRYPTION_KEY: optional(z.string().min(32, "must be at least 32 characters")),
  /** Required in production when encrypting/decrypting tax receipts (SEC-D, finding L4). */
  RECEIPT_ENCRYPTION_KEY: optional(z.string().min(32, "must be at least 32 characters")),
  /**
   * E36 H4 name encryption. Unset mode changes nothing and needs no key; write or strict needs the
   * name keyring (nameKeyringIssue). `NAME_ENCRYPTION_KEYS` is the versioned form.
   */
  NAME_ENCRYPTION_MODE: lowerEnum(["write", "strict"]),
  NAME_ENCRYPTION_KEY: optional(z.string().min(32, "must be at least 32 characters")),
  NAME_ENCRYPTION_KEYS: text(),
  /** Required in production, at least 32 characters there (SEC-A). Never rotate it. */
  DELETION_TOMBSTONE_KEY: text(),
  MCP_AUDIT_HMAC_KEY: text(),
  /** Shared with the web service: verifies the signed client-IP header (BE-07, M9). */
  WEB_CLIENT_IP_HMAC_KEY: optional(z.string().min(32, "must be at least 32 characters")),

  // HTTP edge
  CORS_ALLOWED_ORIGINS: text(),
  TRUST_PROXY_HOPS: int(0, 100),
  BACKEND_URL: url(HTTP),
  WEB_ORIGIN: url(HTTP),

  // Mobile client policy (GET /app/client-policy). A malformed value means no minimum.
  CLIENT_POLICY_IOS_MIN_VERSION: text(),
  CLIENT_POLICY_IOS_RECOMMENDED_VERSION: text(),
  CLIENT_POLICY_ANDROID_MIN_VERSION: text(),
  CLIENT_POLICY_ANDROID_RECOMMENDED_VERSION: text(),

  // Auth
  AUTH_DEV_BYPASS: bool(),
  WORKOS_CLIENT_ID: text(),
  WORKOS_API_KEY: text(),
  WORKOS_ISSUER: url(["https:"]),
  // Signing in on Flump's own pages (modules/sign-in): off unless true, and then it also needs
  // Cloudflare Turnstile's secret key and WEB_ORIGIN (OwnSignInConfigError).
  OWN_SIGN_IN: bool(),
  TURNSTILE_SECRET_KEY: text(),

  // MCP
  MCP_ENABLED: bool(),
  MCP_OPEN_ACCESS: bool(),
  MCP_ALLOWED_USER_IDS: text(),
  MCP_ALLOWED_ORIGINS: text(),
  // Ignored since OAuth (20 Dec 2026): MCP_RESOURCE_URL and MCP_OAUTH_ISSUER replaced them. Still
  // accepted so an old value left in Railway does not fail boot.
  MCP_AUDIENCE: text(),
  AUTH_SERVER_URL: url(["https:"]),
  // OAuth sign-in for AI apps (auth/mcp-oauth.config.ts): off unless MCP_OAUTH_ENABLED=true and
  // both URLs are valid; a production-like process also needs an https MCP_RESOURCE_URL.
  MCP_OAUTH_ENABLED: bool(),
  MCP_OAUTH_ISSUER: url(["https:"]),
  MCP_RESOURCE_URL: url(HTTP),
  // Optional host allow-list for OAuth clients (readMcpOAuthClientHosts), e.g. claude.ai,chatgpt.com.
  MCP_OAUTH_CLIENT_HOSTS: text(),
  // Ignored since BE-06 (the purge moved to the retention cron); still accepted so an old value
  // left in Railway does not fail boot.
  AGENT_AUDIT_PURGE_ENABLED: bool(),

  // Retention (D5 revised, 25 Nov 2026): the backend's own daily purge. On unless set to false,
  // which stops the schedule without a code change (read at each check). The optional Railway
  // cron command is not affected.
  RETENTION_SCHEDULE_ENABLED: bool(),
  // Umami's retention (jobs/umami-retention.ts, docs/runbooks/umami.md): off unless set. The
  // private URL of Umami's own Postgres; the same daily schedule deletes visit rows past 25 months.
  // UMAMI_DB_SSL follows DB_SSL's rules for that database.
  UMAMI_DATABASE_URL: url(["postgres:", "postgresql:"]),
  UMAMI_DB_SSL: lowerEnum(["true", "false", "no-verify"]),

  // Check-in reminder emails (E30 PR3, O2): off unless exactly true. Sending also needs the mailer
  // (RESEND_API_KEY and MAIL_FROM). Only the owner turns it on, once the PECR opinion lands
  // (docs/runbooks/email.md). Read at each check.
  CHECK_IN_REMINDERS_ENABLED: bool(),

  // The mailing list at Resend (news-emails.config.ts): a key that can manage contacts (RESEND_API_KEY
  // can only send), the segment that is the list, and the webhook's signing secret. Nobody can join
  // until all three are set. docs/runbooks/email.md.
  RESEND_CONTACTS_API_KEY: optional(
    z
      .string()
      .trim()
      .regex(/^re_\S+$/, "must be a Resend API key starting with re_"),
  ),
  RESEND_NEWS_SEGMENT_ID: optional(z.string().trim().uuid("must be a Resend segment id")),
  RESEND_WEBHOOK_SECRET: optional(
    z
      .string()
      .trim()
      .regex(/^whsec_[A-Za-z0-9+/=]+$/, "must be a Resend webhook secret starting with whsec_"),
  ),

  // Ignored since terms acceptance (versions come from LEGAL_PAGES); still accepted, whatever its
  // value, so an old value left in Railway does not fail boot. Logged once at boot when set.
  TERMS_VERSION: text(),

  // Access gates
  BETA_ALLOWED_EMAILS: text(),
  BETA_ALLOWED_USER_IDS: text(),
  BETA_OPEN: bool(),
  /** Comma-separated WorkOS user ids who create and cancel beta invite links. Sets invite-only. */
  BETA_ADMIN_USER_IDS: text(),
  BANK_CONNECTIONS_ENABLED: bool(),
  BANK_CONNECTIONS_ALLOWED_USER_IDS: text(),
  /** Households (E34 C3). Off unless exactly true; only the owner turns it on (household-gate.ts). */
  HOUSEHOLD_ENABLED: text(),
  STARLING_USE_SANDBOX: bool(),
  /** Countries a person may choose besides the UK (config/countries.config.ts), e.g. "IE". */
  OPEN_COUNTRIES: optional(
    z
      .string()
      .refine(
        isValidOpenCountries,
        `must list only country codes Flump knows (${COUNTRY_CODES.join(", ")})`,
      ),
  ),

  // In-app AI questions (config/ask.config.ts): off unless ASK_ENABLED is true and a key is set.
  ASK_ENABLED: bool(),
  ANTHROPIC_API_KEY: text(),
  /** Whole dollars a day across everyone before questions answer busy (default 5). */
  ASK_DAILY_SPEND_CAP_USD: int(0, 10_000),
  // Reading receipts with AI (config/receipt-reading.config.ts): the same key, its own switch.
  RECEIPT_READING_ENABLED: bool(),
  /** Whole dollars a day across everyone before receipts answer busy (default 1). */
  RECEIPT_READING_DAILY_SPEND_CAP_USD: int(0, 10_000),

  // API contract
  CONTRACT_MODE: lowerEnum(["enforce", "shadow", "off"]),
  CONTRACT_ENFORCE_GROUPS: text(),

  // Observability
  SENTRY_DSN: url(HTTP),
  SENTRY_ENVIRONMENT: text(),
  SENTRY_SELFTEST_ON_BOOT: lowerEnum(["0", "1"]),
  SENTRY_TRACES_SAMPLE_RATE: optional(
    z
      .string()
      .trim()
      .regex(/^(?:0(?:\.\d+)?|1(?:\.0+)?)$/, "must be a number from 0 to 1")
      .transform(Number),
  ),

  // Receipt storage (Railway Buckets, S3-compatible). Required in production and on Railway
  // (ReceiptStorageNotConfiguredError); without them elsewhere, receipts go to RECEIPT_STORAGE_DIR.
  // http is allowed for a local S3 stand-in only: production and Railway need https
  // (bucketEndpointIssue).
  AWS_ENDPOINT_URL: url(HTTP),
  AWS_ACCESS_KEY_ID: text(),
  AWS_SECRET_ACCESS_KEY: text(),
  AWS_S3_BUCKET_NAME: text(),
  AWS_DEFAULT_REGION: text(),
  AWS_S3_URL_STYLE: lowerEnum(["virtual", "path"]),
  RECEIPT_STORAGE_DIR: text(),

  // Platform (set by Railway)
  RAILWAY_ENVIRONMENT: text(),
  RAILWAY_ENVIRONMENT_NAME: text(),
  RAILWAY_GIT_COMMIT_SHA: text(),

  // Billing (Stripe, optional; all three required together in production-like environments)
  STRIPE_SECRET_KEY: optional(
    z
      .string()
      .trim()
      .refine(
        (v) => STRIPE_RESTRICTED_KEY_PATTERN.test(v),
        "must be a Stripe restricted key starting with rk_test_ or rk_live_",
      ),
  ),
  STRIPE_WEBHOOK_SECRET: optional(
    z
      .string()
      .trim()
      .refine((v) => STRIPE_WEBHOOK_SIGNING_KEY_PATTERN.test(v), "must start with whsec_"),
  ),
  STRIPE_PORTAL_CONFIG_ID: optional(
    z
      .string()
      .trim()
      .refine((v) => STRIPE_PORTAL_CONFIG_ID_PATTERN.test(v), "must start with bpc_"),
  ),
  // The portal configuration that also offers the plan for two (docs/runbooks/staging.md). Apart
  // from the one above so that Stripe's page never offers that plan while Flump does not.
  STRIPE_PORTAL_FOR_TWO_CONFIG_ID: optional(
    z
      .string()
      .trim()
      .refine((v) => STRIPE_PORTAL_CONFIG_ID_PATTERN.test(v), "must start with bpc_"),
  ),

  // RevenueCat's API (billing/revenuecat.client.ts), used only to delete the customer of a deleted
  // account. Both or neither; REVENUECAT_WEBHOOK_AUTH is separate (docs/runbooks/revenuecat.md).
  REVENUECAT_SECRET_KEY: optional(
    z
      .string()
      .trim()
      .regex(/^sk_\S+$/, "must be a RevenueCat secret key starting with sk_"),
  ),
  REVENUECAT_PROJECT_ID: optional(
    z
      .string()
      .trim()
      .regex(/^\S{1,255}$/, "must be a RevenueCat project id with no spaces"),
  ),
});

export type BackendEnv = z.infer<typeof backendEnvSchema>;

/**
 * Present when NODE_ENV=production, or boot fails. `DATABASE_URL` may be replaced by DB_HOST.
 * The last three joined with SEC-A (findings N1, N2, M9): without them account erasure cannot write
 * its tombstone, the signed client address cannot be verified (every web user shares one rate-limit
 * bucket) and an erased account keeps its WorkOS login. RECEIPT_ENCRYPTION_KEY joined by the same
 * rule (SEC-D, L4): without it the first receipt read or write fails rather than boot;
 * `RECEIPT_ENCRYPTION_KEYS` (the versioned keyring) may replace it.
 */
export const PRODUCTION_REQUIRED = [
  "DATABASE_URL",
  "CORS_ALLOWED_ORIGINS",
  "MCP_AUDIT_HMAC_KEY",
  "WORKOS_CLIENT_ID",
  "BANKING_TOKEN_ENCRYPTION_KEY",
  "RECEIPT_ENCRYPTION_KEY",
  "DELETION_TOMBSTONE_KEY",
  "WEB_CLIENT_IP_HMAC_KEY",
  "WORKOS_API_KEY",
] as const;

/** A required variable that another one may stand in for. */
const PRODUCTION_ALTERNATIVES: Partial<Record<(typeof PRODUCTION_REQUIRED)[number], string>> = {
  DATABASE_URL: "DB_HOST",
  RECEIPT_ENCRYPTION_KEY: "RECEIPT_ENCRYPTION_KEYS",
};

/** Required variables whose missing-message also names the alternative an operator may set instead. */
const NAMED_ALTERNATIVES: ReadonlySet<string> = new Set(["RECEIPT_ENCRYPTION_KEY"]);

const MIN_PRODUCTION_HMAC_KEY = 32;
const MIN_RECEIPT_KEY = 32;
/** HMAC keys with a production minimum length. WEB_CLIENT_IP_HMAC_KEY has one in every environment. */
const PRODUCTION_HMAC_KEYS = ["MCP_AUDIT_HMAC_KEY", "DELETION_TOMBSTONE_KEY"] as const;

export interface EnvIssue {
  variable: string;
  problem: string;
}

/** Boot refused: one or more variables are missing or malformed. Lists names, never values. */
export class EnvValidationError extends Error {
  override readonly name = "EnvValidationError";
  constructor(readonly issues: ReadonlyArray<EnvIssue>) {
    super(`Invalid environment: ${issues.map((i) => `${i.variable} ${i.problem}`).join("; ")}`);
  }
}

export const isProduction = (env: Raw): boolean => env.NODE_ENV?.trim() === "production";

/**
 * Resolves the receipt keyring the way the encrypt and decrypt paths will (SEC-D, L4), so a malformed
 * or short key fails boot instead of the first receipt read. Skipped when neither variable is set
 * (the required check reports that). The problem is a fixed string: no resolver text, no key material.
 */
function receiptKeyringIssue(env: Raw, present: (name: string) => boolean): EnvIssue | undefined {
  const usesKeyring = present("RECEIPT_ENCRYPTION_KEYS");
  if (!usesKeyring && !present("RECEIPT_ENCRYPTION_KEY")) {
    return undefined;
  }
  try {
    resolveReceiptKeyring(env);
    return undefined;
  } catch {
    return usesKeyring
      ? {
          variable: "RECEIPT_ENCRYPTION_KEYS",
          problem: `must be comma-separated <version>:<secret> entries, each secret at least ${MIN_RECEIPT_KEY} characters`,
        }
      : {
          variable: "RECEIPT_ENCRYPTION_KEY",
          problem: `must be at least ${MIN_RECEIPT_KEY} characters in production`,
        };
  }
}

/**
 * Resolves the name keyring (E36 H4) the way name-cipher.ts will, in every environment, whenever
 * NAME_ENCRYPTION_MODE is set or a name key is configured. With the mode unset and no key nothing is
 * checked, so a deploy without a key boots as before. Fixed strings only: no key material.
 */
function nameKeyringIssue(env: Raw): EnvIssue | undefined {
  const present = (name: string) => (env[name]?.trim() ?? "") !== "";
  const usesKeyring = present("NAME_ENCRYPTION_KEYS");
  if (!present("NAME_ENCRYPTION_MODE") && !usesKeyring && !present("NAME_ENCRYPTION_KEY")) {
    return undefined;
  }
  try {
    resolveNameKeyring(env);
    return undefined;
  } catch {
    return usesKeyring
      ? {
          variable: "NAME_ENCRYPTION_KEYS",
          problem: `must be comma-separated <version>:<secret> entries, each secret at least ${MIN_RECEIPT_KEY} characters`,
        }
      : {
          variable: "NAME_ENCRYPTION_KEY",
          problem: `must be set to at least ${MIN_RECEIPT_KEY} characters when NAME_ENCRYPTION_MODE is set`,
        };
  }
}

/** NODE_ENV=production or any Railway environment (the same test as isProductionLike). */
const isProductionLikeEnv = (env: Raw): boolean =>
  isProduction(env) || (env.RAILWAY_ENVIRONMENT?.trim() ?? "") !== "";

/**
 * Receipts travel to the bucket in the clear at the transport layer only if the endpoint is http,
 * so production and Railway refuse anything but https. A malformed URL is the schema's issue.
 */
function bucketEndpointIssue(env: Raw): EnvIssue | undefined {
  const endpoint = env.AWS_ENDPOINT_URL?.trim() ?? "";
  if (endpoint === "" || !isProductionLikeEnv(env) || !URL.canParse(endpoint)) {
    return undefined;
  }
  return new URL(endpoint).protocol === "https:"
    ? undefined
    : {
        variable: "AWS_ENDPOINT_URL",
        problem: "must be an https URL in production and on Railway",
      };
}

function productionIssues(env: Raw): Array<EnvIssue> {
  if (!isProduction(env)) {
    return [];
  }
  const present = (name: string) => (env[name]?.trim() ?? "") !== "";
  const issues: Array<EnvIssue> = [];
  for (const name of PRODUCTION_REQUIRED) {
    const alternative = PRODUCTION_ALTERNATIVES[name];
    if (alternative && present(alternative)) {
      continue;
    }
    if (present(name)) {
      continue;
    }
    const problem = NAMED_ALTERNATIVES.has(name)
      ? `is required in production (or ${alternative})`
      : "is required in production";
    issues.push({ variable: name, problem });
  }
  const receiptIssue = receiptKeyringIssue(env, present);
  if (receiptIssue) {
    issues.push(receiptIssue);
  }
  for (const name of PRODUCTION_HMAC_KEYS) {
    const key = env[name]?.trim() ?? "";
    if (key !== "" && key.length < MIN_PRODUCTION_HMAC_KEY) {
      issues.push({
        variable: name,
        problem: `must be at least ${MIN_PRODUCTION_HMAC_KEY} characters in production`,
      });
    }
  }
  return issues;
}

/**
 * Parses and checks the environment. Throws EnvValidationError listing every bad variable (format
 * errors plus production-required ones). Pure: env is a parameter.
 */
export function parseBackendEnv(env: Raw): BackendEnv {
  const result = backendEnvSchema.safeParse(env);
  const issues: Array<EnvIssue> = result.success
    ? []
    : result.error.issues.map((issue) => ({
        variable: String(issue.path[0] ?? "environment"),
        // zod's own messages for these schemas never contain the input; ours are fixed strings.
        problem: issue.message,
      }));
  issues.push(...productionIssues(env));
  const nameIssue = nameKeyringIssue(env);
  if (nameIssue) {
    issues.push(nameIssue);
  }
  const endpointIssue = bucketEndpointIssue(env);
  if (endpointIssue) {
    issues.push(endpointIssue);
  }
  if (issues.length > 0 || !result.success) {
    throw new EnvValidationError(issues);
  }
  return result.data;
}
