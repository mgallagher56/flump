// seed-synthetic.ts: replace ALL user data in the STAGING database with synthetic personas
// (E18-N11, "switch before friends"). Never run it against production.
//
// Usage (bun, from the repo root; owner step, see docs/runbooks/staging.md):
//   STAGING_PGURL='<staging url>' [PGURL='<production url>'] \
//     bun scripts/ops/seed-synthetic.ts --persona P1=<WorkOS user id> [--persona P2=<id> ...]
//
// Once staging runs with NAME_ENCRYPTION_MODE set (E36 H4), set the same NAME_ENCRYPTION_MODE and
// NAME_ENCRYPTION_KEYS here too, so account names are written encrypted as the backend expects.
//
// Refuses (exit 2, nothing written) unless ALL hold:
//   - STAGING_PGURL is a plain single-host postgres URL (no host=, port=, dbname=, service=
//     parameters, no host list) and, when PGURL is also set, names a different host:port/database
//   - the database comment is exactly 'flump-staging', checked on the SAME connection and inside
//     the same transaction that writes (staging-marker.ts)
//   - every public table is known to this script (a new table must be added here on purpose)
//   - every --persona id looks like a WorkOS user id and no id is used twice
// Then, in ONE transaction: deletes every row of the user-data tables (never `migrations`), child
// tables first, and inserts the chosen personas with parameterised SQL. Running it again gives
// the same state. Prints table counts only, never row data or connection strings.
import { randomUUID } from "node:crypto";
import {
  frozenEncryptName,
  frozenNameMode,
  NAME_TARGETS,
  resolveFrozenNameKeyring,
} from "../../apps/backend/src/integrity/name-encryption-sweep";
import { assertDistinctTargets, assertStagingMarker, connectionTarget } from "./staging-marker";
import type { MarkerQueryable } from "./staging-marker";
import { PERSONA_KEYS, SYNTHETIC_PERSONAS } from "./synthetic-personas";
import type { PersonaKey, SyntheticPersona } from "./synthetic-personas";

// Children first: account_details.account_id and transactions.account_id are uuid foreign keys
// to accounts with ON DELETE CASCADE (BE-08), and the order stays child-before-parent.
export const USER_DATA_TABLES = [
  // E34 C5 matches to a shared account (switched off; child of accounts and of the shares).
  "household_account_matches",
  // E34 C4 per-account household shares (switched off; child of accounts and of households, both
  // ON DELETE CASCADE). Cleared so a reseed starts with nothing shared.
  "household_shared_accounts",
  // E34 C5 per-line household shares (switched off; child of budget_entries and of households).
  "household_shared_budget_entries",
  "transactions",
  "snapshot_checkins",
  "account_goals",
  "account_details",
  "import_batches",
  // BE-05 before-image of re-signed liability rows (child of accounts, ON DELETE CASCADE).
  "liability_sign_backfill",
  // System audit slice 4 before-image (kinds, links and repayment types its migrations filled, and
  // the accounts and history rows they added; child of accounts, ON DELETE CASCADE).
  "account_home_backfill",
  // Before-image of the repayment types copied to sole residential mortgages (child of accounts,
  // ON DELETE CASCADE).
  "mortgage_repayment_type_backfill",
  // System audit slice 7 before-image (sole rental Property accounts given the profile's share;
  // child of accounts, ON DELETE CASCADE).
  "rental_share_onto_property_backfill",
  "accounts",
  "bank_connections",
  // BE-12 pending bank OAuth consents (random state hash and PKCE verifier, ten minutes).
  "bank_oauth_states",
  // System audit slice 5 before-image (renters' linked rent lines it set to sole; child of
  // budget_entries, ON DELETE CASCADE).
  "rent_share_backfill",
  // E34 C1 before-image (budget lines set to sole with no share; child of budget_entries,
  // ON DELETE CASCADE).
  "budget_entry_share_backfill",
  "budget_entries",
  "plans",
  "agent_audit_events",
  // In-app AI questions: saved answers and the usage log (user_id is a plain column, no foreign
  // key). Cleared so a persona starts with AI answers off and nothing asked.
  "ask_answers",
  "ask_usage",
  // The log of receipts read with AI (user_id is a plain column, no foreign key).
  "receipt_reads",
  // AI data access choices (user_id is a plain column, no foreign key). Cleared so a persona starts
  // with nothing shared with AI and personal details hidden.
  "ai_data_access",
  // BE-06 sensitive-action records and consents (user_id is null only for user.deleted rows).
  "audit_events",
  "consents",
  // Terms acceptance: cleared, never written. A persona's user agrees on the acceptance page at
  // their first sign-in, so no agreement is recorded that a person did not make.
  "terms_acceptances",
  "mcp_tokens",
  // AI apps connected through Flump sign-in (user_id is a plain column, no foreign key). Cleared so
  // a persona starts with no AI app connected.
  "mcp_oauth_connections",
  "mcp_sign_in_approvals",
  // Send feedback notes (user_id is a plain column, no foreign key). Cleared so a reseed starts
  // with an empty feedback inbox.
  "feedback_reports",
  // BE-09 stored create responses for Idempotency-Key retries (they echo the rows they created).
  "idempotency_keys",
  // The running work timer (user_id is a plain column; its entry link is ON DELETE SET NULL).
  "work_timers",
  "work_log_entries",
  // The Business area: payments, then costs and the rest, before the business they belong to.
  "business_payments",
  "business_costs",
  "business_dates",
  "business_money_in",
  "business_members",
  "businesses",
  // The hours log for hourly pay (user_id is a plain column, no foreign key).
  "pay_hours",
  // The pay history (user_id is a plain column too).
  "pay_history",
  "invoices",
  "invoicing_settings",
  // Before-image of the invoice-linked tax records moved to self-employed income (child of
  // tax_records, ON DELETE CASCADE).
  "invoice_tax_record_category_backfill",
  "tax_records",
  "retirement_plans",
  // Slice 6 migration before-images (children of user_profiles by profile_id, ON DELETE CASCADE).
  "pension_rates_backfill",
  "student_loan_plan_backfill",
  "paye_salary_record_backfill",
  // System audit slice 9 column-drop before-image (child of user_profiles, ON DELETE CASCADE).
  "profile_column_drop_backfill",
  // Profile before-images of ClearTakeHomeSalaries and ClearResetPensionZeros (children of
  // user_profiles by profile_id, ON DELETE CASCADE).
  "take_home_salary_backfill",
  "reset_pension_zeros_backfill",
  "user_profiles",
  // BE-04 deletion proofs: cleared too, so a persona id erased during staging testing can be seeded
  // again (a tombstone would otherwise refuse every request for that id).
  "account_deletion_tombstones",
  // E34 C3 households (switched off): members first (household_members.household_id references
  // households, ON DELETE CASCADE). Cleared so a reseed starts with no household and no open link.
  "household_members",
  "household_invitations",
  "households",
  // Split costs groups, children first. Cleared so a reseed starts with no group.
  "split_links",
  "split_activity",
  "split_payments",
  "split_cost_parts",
  "split_costs",
  "split_people",
  "split_groups",
  // BE-07 shared rate-limit counters (keys built from user ids and client IPs, short windows):
  // cleared so a reseed starts every persona with fresh limits.
  "rate_limit_buckets",
  // Codes sent from Flump's own sign-in page, good for ten minutes, with no user id: cleared too.
  "sign_in_codes",
  // Flump Plus entitlements and the user's Stripe customer link: cleared so a reseed starts every
  // persona on the free plan. Deleting a billing_customers row queues its Stripe customer in
  // stripe_customer_deletions (an operational table, kept below) through the delete trigger.
  // Who pays for whose Plus, and open links to a plan for two, go with them.
  "entitlement_grants",
  "plus_members",
  "plus_invitations",
  // Who a persona lets look at their figures, with the address typed for them.
  "view_accesses",
  "billing_customers",
  // Legal change emails already sent (user_id, document, version): cleared so a reseeded persona
  // counts as not yet told about the newest terms or privacy notice.
  "legal_notices",
  // Check-in reminder consent and the months already emailed: cleared so a reseeded persona starts
  // with reminders off and nothing sent.
  "check_in_reminder_consents",
  "check_in_reminder_sends",
  // News and offers by email. Its delete trigger queues each person's Resend contact for deletion.
  "news_subscriptions",
  // The advert that brought somebody to their account.
  "sign_up_adverts",
  "plus_emails",
] as const;

/**
 * Public tables that hold no user data and are kept as they are on a reseed: TypeORM's migration
 * history, the retention purge's one-row last-run record (times and counts only, D5 revised), and
 * the receipt object deletion queue (random object keys, no user id). The queue must be kept: the
 * reseed's DELETE of tax_records queues each receipt's object there, and the clean-up job then
 * removes those files from the bucket. Clearing it would leave them behind. The rollout flag states
 * (area keys and off, testers or on, no user id) are kept too: a reseed must not switch areas on or
 * off. So are the rollout review records (area, step, a typed name, no user id), which the owner
 * keeps by hand. The Stripe webhook idempotency log (event ids and types, no user id) and the Stripe
 * customer deletion queue (Stripe customer ids, no user id) are kept for the same reason as the
 * receipt queue: clearing the queue would leave the deleted customers behind in Stripe. The RevenueCat
 * customer deletion queue is kept for that reason too; it holds only the ids of erased accounts, until
 * RevenueCat has deleted them. So is the Resend contact deletion queue (Resend ids, no user id).
 * The exchange rates kept for each day (a date and public rates, no user id) are
 * kept because a reseed changes nothing about them.
 */
const OPERATIONAL_TABLES: ReadonlySet<string> = new Set([
  "migrations",
  "retention_runs",
  "receipt_object_deletions",
  "feature_states",
  "feature_reviews",
  "billing_events",
  "stripe_customer_deletions",
  "revenuecat_customer_deletions",
  "exchange_rate_days",
  "resend_contact_deletions",
  "mcp_sign_in_people",
]);

export type PersonaAssignment = Partial<Record<PersonaKey, string>>;
export type SeedCounts = Record<(typeof USER_DATA_TABLES)[number], number>;

export interface SeedClient extends MarkerQueryable {
  query(sql: string, params?: Array<unknown>): Promise<{ rows: Array<Record<string, unknown>> }>;
}

const WORKOS_USER_ID = /^user_[A-Za-z0-9]{6,40}$/;

export function validateAssignment(assignment: PersonaAssignment): Array<[PersonaKey, string]> {
  const entries = Object.entries(assignment) as Array<[PersonaKey, string]>;
  if (entries.length === 0) {
    throw new Error("Give at least one --persona P1=<WorkOS user id>.");
  }
  const seen = new Set<string>();
  for (const [key, id] of entries) {
    if (!PERSONA_KEYS.includes(key)) {
      throw new Error(`Unknown persona '${key}' (use ${PERSONA_KEYS.join(", ")}).`);
    }
    if (!WORKOS_USER_ID.test(id)) {
      throw new Error(`The id for ${key} is not a WorkOS user id (user_...); no placeholders.`);
    }
    if (seen.has(id)) {
      throw new Error("Each persona needs its own WorkOS user id.");
    }
    seen.add(id);
  }
  return entries.sort(([a], [b]) => a.localeCompare(b));
}

/** How names are stored: as typed, or encrypted under their row id (E36 H4). */
export interface SeedNames {
  account: (id: string, name: string) => string;
  /** A first or last name on the profile row `id`. */
  profile: (id: string, column: ProfileNameColumn, name: string) => string;
}

type ProfileNameColumn = "first_name" | "last_name";

function profileTarget(column: ProfileNameColumn) {
  const target = NAME_TARGETS.find((t) => t.table === "user_profiles" && t.column === column);
  if (!target) {
    throw new Error(`user_profiles.${column} is not an encrypted name.`);
  }
  return target;
}

/**
 * Plaintext while NAME_ENCRYPTION_MODE is unset; with write or strict, encrypted with the name
 * keyring the backend uses, resolved before anything is written (a missing key refuses the run).
 */
export function seedNames(env: Record<string, string | undefined>): SeedNames {
  if (frozenNameMode(env) === "off") {
    return { account: (_id, name) => name, profile: (_id, _column, name) => name };
  }
  const ring = resolveFrozenNameKeyring(env);
  const accounts = NAME_TARGETS[0];
  return {
    account: (id, name) => frozenEncryptName(accounts, id, name, ring),
    profile: (id, column, name) => frozenEncryptName(profileTarget(column), id, name, ring),
  };
}

async function insertPersona(
  db: SeedClient,
  persona: SyntheticPersona,
  userId: string,
  names: SeedNames,
) {
  const p = persona.profile;
  // E36 H4: the id is made here so the names can be encrypted under it, as the app stores them.
  const profileId = randomUUID();
  await db.query(
    `INSERT INTO user_profiles
       (user_id, first_name, last_name, employment_type, annual_salary,
        monthly_take_home, has_mortgage, pension_percent, pension_employer_percent,
        is_salary_sacrifice, has_rental_income, rental_income_monthly, enabled_pages,
        dashboard_widgets, dashboard_widget_order, onboarding_completed, id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$13,$13,true,$14)`,
    [
      userId,
      names.profile(profileId, "first_name", p.firstName),
      names.profile(profileId, "last_name", p.lastName),
      p.employmentType,
      p.annualSalary,
      p.monthlyTakeHome,
      p.hasMortgage ?? false,
      p.pensionPercent ?? 5,
      p.pensionEmployerPercent ?? 3,
      p.isSalarySacrifice ?? true,
      p.hasRentalIncome ?? false,
      p.rentalIncomeMonthly ?? null,
      p.enabledPages.join(","), // TypeORM simple-array storage
      profileId,
    ],
  );

  for (const a of persona.accounts) {
    // E36 H4: the id is made here so the name can be encrypted under it, as the app stores it.
    const newId = randomUUID();
    const { rows } = await db.query(
      `INSERT INTO accounts
         (id, user_id, name, type, balance, interest_rate, monthly_contribution, term_months,
          fixed_rate_end_date, is_current, currency)
       VALUES ($10,$1,$2,$3,$4,$5,$6,$7,$8,$9,'GBP') RETURNING id::text AS id`,
      [
        userId,
        names.account(newId, a.name),
        a.type,
        a.balance,
        a.interestRate ?? null,
        a.monthlyContribution ?? null,
        a.termMonths ?? null,
        a.fixedRateEndDate ?? null,
        a.isCurrent ?? true,
        newId,
      ],
    );
    const accountId = rows[0]?.id as string;
    for (const h of a.history ?? []) {
      await db.query(
        `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
         VALUES ($1,$2,$3,$4,$5, make_date($3::int, $4::int, 1), 'backfill')`,
        [accountId, userId, h.year, h.month, h.value],
      );
    }
  }

  for (const b of persona.budget) {
    await db.query(
      `INSERT INTO budget_entries
         (user_id, category, name, amount, frequency, is_income, is_primary_income, is_essential,
          is_default)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,false)`,
      [
        userId,
        b.category,
        b.name,
        b.amount,
        b.frequency ?? "monthly",
        b.isIncome ?? false,
        b.isPrimaryIncome ?? false,
        b.isEssential ?? true,
      ],
    );
  }

  for (const t of persona.tax) {
    await db.query(
      `INSERT INTO tax_records (user_id, type, source, category, name, amount, frequency, date)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [userId, t.type, t.source, t.category, t.name, t.amount, t.frequency, t.date],
    );
  }
}

// The client must be a dedicated, connected connection: BEGIN/COMMIT are issued on it.
export async function seedSynthetic(
  db: SeedClient,
  assignment: PersonaAssignment,
  env: Record<string, string | undefined> = process.env,
): Promise<SeedCounts> {
  const entries = validateAssignment(assignment);
  const names = seedNames(env);
  await db.query("BEGIN");
  try {
    await db.query("SET LOCAL lock_timeout = '10s'"); // never wait forever on the backend
    await assertStagingMarker(db); // same connection and transaction as the writes
    // Block concurrent writers (the running backend) until we commit.
    await db.query(
      `LOCK TABLE ${USER_DATA_TABLES.map((t) => `"${t}"`).join(", ")} IN ACCESS EXCLUSIVE MODE`,
    );

    const { rows: tables } = await db.query(
      "SELECT table_name FROM information_schema.tables " +
        "WHERE table_schema = 'public' AND table_type = 'BASE TABLE'",
    );
    const unknown = tables
      .map((r) => String(r.table_name))
      .filter(
        (name) =>
          !OPERATIONAL_TABLES.has(name) &&
          !(USER_DATA_TABLES as ReadonlyArray<string>).includes(name),
      );
    if (unknown.length > 0) {
      throw new Error(
        `Refusing: public tables this script does not know (${unknown.join(", ")}); ` +
          "add them to USER_DATA_TABLES in seed-synthetic.ts first.",
      );
    }

    // SEC-F: audit_events refuses a DELETE unless the transaction declares why (apps/backend
    // src/audit/audit-delete-guard.ts). A reseed erases every user in this staging database, so it
    // declares `erasure`. Transaction-local: it ends at COMMIT or ROLLBACK below.
    await db.query("SELECT set_config('flump.audit_delete', 'erasure', true)");
    for (const table of USER_DATA_TABLES) {
      await db.query(`DELETE FROM "${table}"`);
    }
    for (const [key, userId] of entries) {
      await insertPersona(db, SYNTHETIC_PERSONAS[key], userId, names);
    }

    const counts = {} as SeedCounts;
    for (const table of USER_DATA_TABLES) {
      const { rows } = await db.query(`SELECT count(*)::int AS n FROM "${table}"`);
      counts[table] = Number(rows[0]?.n);
    }
    await db.query("COMMIT");
    return counts;
  } catch (error) {
    // A failed ROLLBACK (for example a dead connection) must not hide the original error.
    await db.query("ROLLBACK").catch(() => undefined);
    throw error;
  }
}

export function parseArgs(argv: Array<string>): PersonaAssignment {
  const assignment: PersonaAssignment = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] !== "--persona") {
      throw new Error(`Unknown argument '${argv[i]}'.`);
    }
    const value = argv[++i] ?? "";
    const eq = value.indexOf("=");
    if (eq < 1) {
      throw new Error("--persona needs the form P1=<WorkOS user id>.");
    }
    const key = value.slice(0, eq) as PersonaKey;
    if (key in assignment) {
      throw new Error(`--persona ${key} given twice.`);
    }
    assignment[key] = value.slice(eq + 1);
  }
  return assignment;
}

async function main(): Promise<void> {
  const env: Record<string, string | undefined> = process.env; // not turbo task inputs
  const stagingUrl = env.STAGING_PGURL ?? "";
  const productionUrl = env.PGURL ?? "";
  if (!stagingUrl) {
    throw new Error("STAGING_PGURL is required.");
  }
  connectionTarget(stagingUrl); // plain single-host URL, no override parameters
  if (productionUrl) {
    assertDistinctTargets(productionUrl, stagingUrl);
  }
  const assignment = parseArgs(process.argv.slice(2));
  validateAssignment(assignment);

  const { Client } = (await import("../../apps/backend/node_modules/pg")) as {
    Client: new (config: {
      connectionString: string;
    }) => SeedClient & { connect(): Promise<void>; end(): Promise<void> };
  };
  const client = new Client({ connectionString: stagingUrl });
  await client.connect();
  try {
    const counts = await seedSynthetic(client, assignment);
    console.log(`seeded personas: ${Object.keys(assignment).sort().join(", ")}`);
    for (const [table, n] of Object.entries(counts)) {
      console.log(`${table}|${n}`);
    }
    console.log("== OK: synthetic seed complete");
  } finally {
    await client.end();
  }
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(`ERROR: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(2);
  });
}
