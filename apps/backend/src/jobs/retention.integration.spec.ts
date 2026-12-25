import { Logger } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { DataSourceOptions, QueryRunner } from "typeorm";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { resetToMigrated } from "../../test/support/migratedDatabase";
import { AUDIT_DELETE_SETTING, allowAuditDelete } from "../audit/audit-delete-guard";
import { recordAuditEvent } from "../audit/audit-events";
import { grantConsent, withdrawConsent } from "../audit/consents";
import { typeOrmOptionsFromEnv } from "../config/typeorm.options";
import { FLUMP_RETENTION_POLICIES } from "../product/retention-policies";
import { assertSafeTestDatabase } from "../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../testing/dbTestMode";
import { emptyTables } from "../testing/emptyTables";
import { must } from "../testing/must";
import { discardConnection, RETENTION_LOCK_KEY, runRetentionPurge } from "./retention";
import type { RetentionPolicy } from "./retention-policy";
import { RetentionScheduler } from "./retention.scheduler";

// BE-06 (H12, M-PRIV2; rulings D4, D5) on real Postgres: the retention job deletes exactly the rows
// past each cutoff, keeps the rest, is safe to run twice and skips while another run holds the
// lock. Also checks the audit_events append-only trigger and consent withdrawal. Drops the public
// schema, so a throwaway database only:
//   docker run --rm -d --name flump-pg-test --label flump.purpose=test-db --label flump.worktree="$(git rev-parse --show-toplevel)" -e POSTGRES_PASSWORD=postgres \
//     -e POSTGRES_DB=flump_retention_test -p 55432:5432 postgres:18-alpine
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:55432/flump_retention_test \
//     bunx vitest run src/jobs/retention.integration.spec.ts

const NOW = new Date("2026-11-14T03:15:00Z");
const OWNER_ID = ["user", "retention", "a"].join("_");
const ago = (interval: string) => `'2026-11-14T03:15:00Z'::timestamptz - interval '${interval}'`;

const at = (ms: number) => new Date(NOW.getTime() + ms);

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "retention purge (real Postgres)",
  () => {
    const savedNodeEnv = process.env.NODE_ENV;
    let ds: DataSource;
    let runner: QueryRunner;

    beforeAll(async () => {
      assertSafeTestDatabase(must(process.env.TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      process.env.NODE_ENV = "test";
      const options = typeOrmOptionsFromEnv({
        NODE_ENV: "test",
        DATABASE_URL: process.env.TEST_DATABASE_URL,
      });
      ds = new DataSource({
        ...(options as DataSourceOptions),
        migrations: [],
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await resetToMigrated(ds);
      runner = ds.createQueryRunner();
      await runner.connect();
    }, 60_000);

    afterAll(async () => {
      process.env.NODE_ENV = savedNodeEnv;
      await runner?.release();
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    beforeEach(async () => {
      await emptyTables(ds, [
        "audit_events",
        "agent_audit_events",
        "ask_usage",
        "receipt_reads",
        "import_batches",
        "mcp_tokens",
        "mcp_oauth_connections",
        "mcp_sign_in_approvals",
        "bank_oauth_states",
        "account_deletion_tombstones",
        "consents",
        "idempotency_keys",
        "user_profiles",
        "accounts",
        "household_invitations",
        "businesses",
        "plus_invitations",
        "plus_members",
        "view_accesses",
        "entitlement_grants",
        "feedback_reports",
        "rate_limit_buckets",
        "retention_runs",
        "sign_in_codes",
      ]);
    });

    const count = async (table: string): Promise<number> =>
      Number((await ds.query(`SELECT count(*)::int AS n FROM "${table}"`))[0].n);

    /** One row just past each cutoff and one just inside it, per policy. */
    async function seed(): Promise<void> {
      for (const age of ["13 months 1 day", "12 months 28 days"]) {
        await ds.query(
          `INSERT INTO audit_events (user_id, action, created_at) VALUES ($1, 'mcp_token.minted', ${ago(age)})`,
          [OWNER_ID],
        );
        await ds.query(
          `INSERT INTO agent_audit_events (user_id, tool_name, outcome, latency_ms, response_bytes, created_at)
         VALUES ($1, 'list_accounts', 'ok', 1, 1, ${ago(age)})`,
          [OWNER_ID],
        );
        await ds.query(
          `INSERT INTO ask_usage (user_id, question, month, outcome, created_at)
         VALUES ($1, 'budget-improve', '2025-11', 'shown', ${ago(age)})`,
          [OWNER_ID],
        );
        await ds.query(
          `INSERT INTO receipt_reads (user_id, outcome, created_at) VALUES ($1, 'read', ${ago(age)})`,
          [OWNER_ID],
        );
      }
      // An AI question that never finished (5 minutes is the stale window) and one still running.
      for (const age of ["5 minutes 1 second", "4 minutes 59 seconds"]) {
        await ds.query(
          `INSERT INTO ask_usage (user_id, question, month, outcome, cost_micro_usd, created_at)
         VALUES ($1, 'budget-keep-to', '2026-11', 'pending', 62972, ${ago(age)})`,
          [OWNER_ID],
        );
        await ds.query(
          `INSERT INTO receipt_reads (user_id, outcome, cost_micro_usd, created_at)
         VALUES ($1, 'pending', 4427, ${ago(age)})`,
          [OWNER_ID],
        );
      }
      for (const [i, age] of ["31 days", "29 days"].entries()) {
        await ds.query(
          `INSERT INTO import_batches (user_id, status, idempotency_key, payload, counts, validation_errors, expires_at, created_at, updated_at)
         VALUES ($1, 'expired', $2, '{"accounts":[],"balances":[],"chunkKeys":[]}', '{}', '{}', ${ago(age)}, ${ago(age)}, ${ago(age)})`,
          [OWNER_ID, `key-${i}`],
        );
      }
      const tokenAges: Array<[string, string]> = [
        ["revoked_at", "13 months 1 day"],
        ["revoked_at", "12 months"],
        ["expires_at", "13 months 1 day"],
        ["expires_at", "1 month"],
      ];
      for (const [i, cols] of tokenAges.entries()) {
        await ds.query(
          `INSERT INTO mcp_tokens (user_id, name, token_hash, token_prefix, scopes, ${cols[0]})
         VALUES ($1, 't', $2, 'p', 'mcp:simulate', ${ago(cols[1])})`,
          [OWNER_ID, `hash-${i}`],
        );
      }
      // An active token with no expiry and no revocation stays forever.
      await ds.query(
        `INSERT INTO mcp_tokens (user_id, name, token_hash, token_prefix, scopes)
       VALUES ($1, 'live', 'hash-live', 'p', 'mcp:simulate')`,
        [OWNER_ID],
      );
      // Disconnected 91 and 89 days ago, and one never disconnected, however old.
      for (const [i, revokedAt] of [ago("91 days"), ago("89 days"), "NULL"].entries()) {
        await ds.query(
          `INSERT INTO mcp_oauth_connections (user_id, client_id, client_name, session_key, created_at, revoked_at)
         VALUES ($1, 'client_app', $2, $3, ${ago("2 years")}, ${revokedAt})`,
          [OWNER_ID, `app-${i}`, `${i}`.repeat(64)],
        );
      }
      for (const [app, expiresAt] of [
        ["app-old", ago("1 minute")],
        ["app-new", "now() + interval '1 hour'"],
      ]) {
        await ds.query(
          `INSERT INTO mcp_sign_in_approvals (user_id, client_id, expires_at)
         VALUES ($1, $2, ${expiresAt})`,
          [OWNER_ID, app],
        );
      }
      for (const [i, age] of ["2 days", "1 hour"].entries()) {
        await ds.query(
          `INSERT INTO bank_oauth_states (user_id, institution_id, state_hash, code_verifier, redirect_uri, expires_at)
         VALUES ($1, 'monzo', $2, 'v', 'https://example.test/cb', ${ago(age)})`,
          [OWNER_ID, (i ? "b" : "a").repeat(64)],
        );
      }
      for (const [i, age] of ["25 hours", "1 hour"].entries()) {
        await ds.query(
          `INSERT INTO idempotency_keys (user_id, route_id, key, request_hash, status_code, created_at)
         VALUES ($1, 'accounts.create', $2, $3, 201, ${ago(age)})`,
          [OWNER_ID, `idem-${i}`, "e".repeat(64)],
        );
      }
      for (const [i, expiry] of [ago("1 day"), ago("-1 day")].entries()) {
        await ds.query(
          `INSERT INTO account_deletion_tombstones (subject_hash, deleted_at, expires_at)
         VALUES ($1, ${ago("24 months")}, ${expiry})`,
          [`${i}`.repeat(64)],
        );
      }
      const [account] = await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance) VALUES ($1, 'Loan', 'Loan', -100) RETURNING id`,
        [OWNER_ID],
      );
      for (const age of ["91 days", "89 days"]) {
        await ds.query(
          `INSERT INTO liability_sign_backfill (account_id, table_name, row_id, old_value, new_value, backfilled_at)
         VALUES ($1, 'accounts', $2, 100, -100, ${ago(age)})`,
          [account.id, account.id],
        );
      }
      for (const age of ["91 days", "89 days"]) {
        await ds.query(
          `INSERT INTO account_home_backfill (migration, account_id, backfilled_at) VALUES ('kind', $1, ${ago(age)})`,
          [account.id],
        );
      }
      for (const age of ["91 days", "89 days"]) {
        await ds.query(
          `INSERT INTO mortgage_repayment_type_backfill (account_id, new_repayment_type, backfilled_at)
           VALUES ($1, 'repayment', ${ago(age)})`,
          [account.id],
        );
      }
      // The slice 5 before-image: one row past 90 days and one inside it.
      const [rentLine]: Array<{ id: string }> = await ds.query(
        "INSERT INTO budget_entries (user_id, category, name, amount) VALUES ($1, 'housing', 'Rent', 0) RETURNING id",
        [OWNER_ID],
      );
      for (const age of ["91 days", "89 days"]) {
        await ds.query(
          `INSERT INTO rent_share_backfill (budget_entry_id, old_sole_or_joint, backfilled_at) VALUES ($1, 'joint', ${ago(age)})`,
          [rentLine?.id],
        );
      }
      // The E34 C1 one-home share before-image: one row past 90 days and one inside it.
      for (const age of ["91 days", "89 days"]) {
        await ds.query(
          `INSERT INTO budget_entry_share_backfill (budget_entry_id, old_sole_or_joint, old_share_percent, backfilled_at) VALUES ($1, 'joint', 100, ${ago(age)})`,
          [rentLine?.id],
        );
      }
      // The invoice tax record category before-image: one row past 90 days and one inside it.
      const [taxRecord]: Array<{ id: string }> = await ds.query(
        `INSERT INTO tax_records (user_id, type, source, category, name, amount, date)
         VALUES ($1, 'income', 'self-employed', 'self_employed_income', 'Invoice', 100, '2026-05-01') RETURNING id`,
        [OWNER_ID],
      );
      for (const age of ["91 days", "89 days"]) {
        await ds.query(
          `INSERT INTO invoice_tax_record_category_backfill (tax_record_id, backfilled_at) VALUES ($1, ${ago(age)})`,
          [taxRecord?.id],
        );
      }
      // The slice 7 before-image: one row past 90 days and one inside it.
      for (const age of ["91 days", "89 days"]) {
        await ds.query(
          `INSERT INTO rental_share_onto_property_backfill (account_id, old_sole_or_joint, new_share_percent, backfilled_at) VALUES ($1, 'sole', 50, ${ago(age)})`,
          [account.id],
        );
      }
      for (const [i, age] of ["24 months 1 day", "23 months"].entries()) {
        await ds.query(
          `INSERT INTO user_profiles (user_id, last_active_at) VALUES ($1, ${ago(age)})`,
          [`user_inactive_${i}`],
        );
      }
      // The slice 6 before-images: one row past 90 days and one inside it, each.
      const [profile] = await ds.query("SELECT id FROM user_profiles WHERE user_id = $1", [
        "user_inactive_1",
      ]);
      for (const age of ["91 days", "89 days"]) {
        await ds.query(
          `INSERT INTO pension_rates_backfill (profile_id, old_pension_percent, old_pension_employer_percent, old_is_salary_sacrifice, backfilled_at)
           VALUES ($1, 5, 3, true, ${ago(age)})`,
          [profile.id],
        );
        await ds.query(
          `INSERT INTO student_loan_plan_backfill (profile_id, old_student_loan_plans, new_student_loan_plans, backfilled_at)
           VALUES ($1, NULL, 'PLAN_2', ${ago(age)})`,
          [profile.id],
        );
        await ds.query(
          `INSERT INTO paye_salary_record_backfill (profile_id, tax_record_id, record, backfilled_at)
           VALUES ($1, $2, '{}'::jsonb, ${ago(age)})`,
          [profile.id, crypto.randomUUID()],
        );
        await ds.query(
          `INSERT INTO take_home_salary_backfill (profile_id, old_annual_salary, old_monthly_take_home, backfilled_at)
           VALUES ($1, 30000, 2500, ${ago(age)})`,
          [profile.id],
        );
        await ds.query(
          `INSERT INTO reset_pension_zeros_backfill (profile_id, old_pension_percent, old_pension_employer_percent, old_is_salary_sacrifice, backfilled_at)
           VALUES ($1, 0, 0, false, ${ago(age)})`,
          [profile.id],
        );
      }
      // Household invitation links (E34 C3): an expired one goes at once, one still open stays.
      for (const [n, expires] of [
        ["1", ago("1 second")],
        ["2", ago("-1 second")],
      ] as const) {
        await ds.query(
          `INSERT INTO household_invitations (token_hash, inviter_user_id, expires_at)
           VALUES ($1, $2, ${expires})`,
          [`household-hash-${n}`, `${OWNER_ID}_${n}`],
        );
      }
      await ds.query(
        `WITH b AS (INSERT INTO businesses (user_id, name) VALUES ($1, 'Acme Ltd') RETURNING id)
         INSERT INTO business_members (id, business_id, name, role, invite_token_hash, invite_expires_at)
         SELECT gen_random_uuid(), b.id, v.name, 'director', 'business-hash-' || v.name, v.expires
         FROM b, (VALUES ('Old', ${ago("1 second")}), ('Open', ${ago("-1 second")})) AS v (name, expires)`,
        [OWNER_ID],
      );
      // Links to a Flump Plus plan for two: an expired one goes at once, one still open stays.
      for (const [n, expires] of [
        ["1", ago("1 second")],
        ["2", ago("-1 second")],
      ] as const) {
        await ds.query(
          `INSERT INTO plus_invitations (payer_user_id, token_hash, expires_at)
           VALUES ($1, $2, ${expires})`,
          [`${OWNER_ID}_${n}`, `plus-hash-${n}`],
        );
      }
      // Second places. The payer's plan for two ended 31 days ago (goes) or 29 (stays, in case the
      // payment comes late); removed with the notice run out (goes) or running (stays); a payer
      // who now has the plan for one only (goes); and a plan a refund or lost dispute ended 31 days
      // ago (goes) or 29 (stays), though its paid period had longer to run.
      for (const [name, planEnds, people, placeEnds, stopped] of [
        ["lapsed_old", "31 days", 2, null],
        ["lapsed_recent", "29 days", 2, null],
        ["removed_done", "-20 days", 2, "1 second"],
        ["removed_soon", "-20 days", 2, "-1 second"],
        ["plan_for_one", "-20 days", 1, null],
        ["stopped_old", "-300 days", 2, null, "31 days"],
        ["stopped_recent", "-300 days", 2, null, "29 days"],
      ] as const) {
        await ds.query(
          `INSERT INTO entitlement_grants (user_id, source, plan, provider_ref, status, current_period_end, people, updated_at)
           VALUES ($1::varchar, 'stripe', 'monthly', $1::varchar, $3, ${ago(planEnds)}, $2, ${ago(stopped ?? "1 day")})`,
          [`payer_${name}`, people, stopped ? "ended" : "active"],
        );
        await ds.query(
          `INSERT INTO plus_members (member_user_id, payer_user_id, ends_at)
           VALUES ($1, $2, ${placeEnds ? ago(placeEnds) : "NULL"})`,
          [`second_${name}`, `payer_${name}`],
        );
      }
      // View-only access. The run is on 14 November 2026 in the UK, so 13 months back is 14 October
      // 2025: access that ended the day before goes, and one stopped on that day stays. The day it
      // ended is the earlier of the day it was stopped and its last day.
      for (const [giver, endsOn, endedOn, expires] of [
        ["ran_out", "2025-10-13", null, null],
        ["stopped", "2026-10-01", "2025-10-13", null],
        ["stopped_on_the_day", "2026-10-01", "2025-10-14", null],
        ["still_open", "2026-11-14", null, null],
        ["link_ran_out", "2027-01-01", null, "1 second"],
        ["still_waiting", "2027-01-01", null, "-1 second"],
      ] as const) {
        await ds.query(
          `INSERT INTO view_accesses (giver_user_id, viewer_user_id, email, kind, parts, tax_years, ends_on, ended_on, token_hash, link_expires_at)
           VALUES ($1::varchar, $2, 'viewer@example.co.uk', 'other', '{pay}', '{}', $3, $4, $1::varchar, ${expires ? ago(expires) : "NULL"})`,
          [giver, expires ? null : "viewer", endsOn, endedOn],
        );
      }
      // Feedback notes are kept 12 months after created_at. The run is at 2026-11-14T03:15:00Z, so
      // the cutoff is 2025-11-14T03:15:00Z: a note sent one second before it goes; one sent exactly
      // at it (not strictly older) and one sent on 1 Jan 2026 stay.
      for (const [n, sentAt] of [
        ["old", "2025-11-14T03:14:59Z"],
        ["edge", "2025-11-14T03:15:00Z"],
        ["recent", "2026-01-01T00:00:00Z"],
      ] as const) {
        await ds.query(
          `INSERT INTO feedback_reports (user_id, kind, message, source, app_version, platform, created_at)
           VALUES ($1, 'bug', $2, 'app.budget', '1.0.0', 'web', $3::timestamptz)`,
          [OWNER_ID, `note-${n}`, sentAt],
        );
      }
      // The slice 9 column-drop before-image is kept 30 days: one row past it and one inside it.
      const backfillAges: Array<[string, string]> = [
        ["31 days", "monthly_savings_target"],
        ["29 days", "savings_allocation_mode"],
      ];
      for (const [age, column] of backfillAges) {
        await ds.query(
          `INSERT INTO profile_column_drop_backfill (profile_id, column_name, old_value, backfilled_at)
           VALUES ($1, $2, 'x', ${ago(age)})`,
          [profile.id, column],
        );
      }
      // Unconfirmed imports (7 days, then cleared): one whose expiry is exactly now (cleared) and
      // one a second later (kept as staged). Both changed within 30 days, so neither is deleted.
      for (const [i, expiry] of [ago("0 seconds"), ago("-1 second")].entries()) {
        await ds.query(
          `INSERT INTO import_batches (user_id, status, idempotency_key, payload, counts, validation_errors, expires_at, created_at, updated_at)
           VALUES ($1, 'staged', $2, '{"accounts":[{"name":"Isa"}],"balances":[{"value":1}],"chunkKeys":["c1"]}', '{"accounts":1}', '{}', ${expiry}, ${ago("7 days")}, ${ago("7 days")})`,
          [OWNER_ID, `staged-${i}`],
        );
      }
      // Request counters: one expired a second ago (deleted), one expiring exactly now (kept: its
      // window has not passed) and one live for another hour (kept).
      for (const [key, expiry] of [
        ["counter-past", ago("1 second")],
        ["counter-edge", ago("0 seconds")],
        ["counter-live", ago("-1 hour")],
      ]) {
        await ds.query(
          `INSERT INTO rate_limit_buckets (key, window_start, count, expires_at)
           VALUES ($1, ${ago("1 day")}, 1, ${expiry})`,
          [key],
        );
        // Emailed sign-in codes go by the same rule.
        await ds.query(
          `INSERT INTO sign_in_codes (ticket_id, digest, expires_at) VALUES ($1, 'd', ${expiry})`,
          [key],
        );
      }
    }

    it("deletes every row past its cutoff and keeps the rest", async () => {
      await seed();
      const report = await runRetentionPurge(runner, NOW, FLUMP_RETENTION_POLICIES);
      expect(report).toEqual({
        skipped: false,
        deleted: {
          audit_events: 1,
          agent_audit_events: 1,
          ask_usage: 1,
          ask_usage_stale_pending: 1,
          receipt_reads: 1,
          receipt_reads_stale_pending: 1,
          import_batches: 1,
          import_batches_staged_expired: 1,
          mcp_tokens_closed: 2,
          mcp_oauth_connections_disconnected: 1,
          mcp_sign_in_approvals: 1,
          bank_oauth_states: 1,
          idempotency_keys: 1,
          household_invitations_expired: 1,
          business_invitations_expired: 1,
          plus_invitations_expired: 1,
          plus_members_ended: 4,
          view_accesses_links_expired: 1,
          view_accesses_ended: 2,
          feedback_reports: 1,
          account_deletion_tombstones: 1,
          liability_sign_backfill: 1,
          pension_rates_backfill: 1,
          student_loan_plan_backfill: 1,
          paye_salary_record_backfill: 1,
          account_home_backfill: 1,
          rent_share_backfill: 1,
          mortgage_repayment_type_backfill: 1,
          profile_column_drop_backfill: 1,
          take_home_salary_backfill: 1,
          reset_pension_zeros_backfill: 1,
          rental_share_onto_property_backfill: 1,
          budget_entry_share_backfill: 1,
          invoice_tax_record_category_backfill: 1,
          rate_limit_buckets_expired: 1,
          sign_in_codes_expired: 1,
        },
        inactiveAccountsDue: 1,
      });
      expect(
        await ds.query(`SELECT member_user_id FROM plus_members ORDER BY member_user_id`),
      ).toEqual([
        { member_user_id: "second_lapsed_recent" },
        { member_user_id: "second_removed_soon" },
        { member_user_id: "second_stopped_recent" },
      ]);
      expect(await count("plus_invitations")).toBe(1);
      expect(
        await ds.query(`SELECT giver_user_id FROM view_accesses ORDER BY giver_user_id`),
      ).toEqual([
        { giver_user_id: "still_open" },
        { giver_user_id: "still_waiting" },
        { giver_user_id: "stopped_on_the_day" },
      ]);
      expect(await count("audit_events")).toBe(1);
      expect(await count("agent_audit_events")).toBe(1);
      // The 12-month row and both questions: the stale one settled, keeping its hold as its cost.
      expect(await count("ask_usage")).toBe(3);
      expect(
        await ds.query(
          `SELECT outcome, reason, cost_micro_usd FROM ask_usage
           WHERE question = 'budget-keep-to' ORDER BY created_at`,
        ),
      ).toEqual([
        { outcome: "fallback", reason: "stale", cost_micro_usd: 62_972 },
        { outcome: "pending", reason: null, cost_micro_usd: 62_972 },
      ]);
      // The same for receipts read: the 12-month row, the stale one settled at its hold, and the
      // one still being read.
      expect(
        await ds.query(`SELECT outcome, cost_micro_usd FROM receipt_reads ORDER BY created_at`),
      ).toEqual([
        { outcome: "read", cost_micro_usd: 0 },
        { outcome: "failed", cost_micro_usd: 4427 },
        { outcome: "pending", cost_micro_usd: 4427 },
      ]);
      // The 29-day batch and both staged ones.
      expect(await count("import_batches")).toBe(3);
      const staged = await ds.query(
        `SELECT idempotency_key AS k, status, payload, counts, updated_at FROM import_batches
         WHERE idempotency_key LIKE 'staged-%' ORDER BY idempotency_key`,
      );
      // Cleared exactly as the imports service's lazy expiry does: names and values dropped,
      // chunk keys and counts kept, and the 30-day clock restarted at the run.
      expect(staged[0]).toMatchObject({
        k: "staged-0",
        status: "expired",
        payload: { accounts: [], balances: [], chunkKeys: ["c1"] },
        counts: { accounts: 1 },
      });
      expect(new Date(staged[0].updated_at).toISOString()).toBe(NOW.toISOString());
      expect(staged[1]).toMatchObject({
        k: "staged-1",
        status: "staged",
        payload: { accounts: [{ name: "Isa" }], balances: [{ value: 1 }], chunkKeys: ["c1"] },
      });
      expect(
        (await ds.query("SELECT key FROM rate_limit_buckets ORDER BY key")).map(
          (r: { key: string }) => r.key,
        ),
      ).toEqual(["counter-edge", "counter-live"]);
      expect(await count("mcp_tokens")).toBe(3);
      expect(
        await ds.query("SELECT client_name FROM mcp_oauth_connections ORDER BY client_name"),
      ).toEqual([{ client_name: "app-1" }, { client_name: "app-2" }]);
      expect(await ds.query("SELECT client_id FROM mcp_sign_in_approvals")).toEqual([
        { client_id: "app-new" },
      ]);
      expect(await count("bank_oauth_states")).toBe(1);
      expect(await count("idempotency_keys")).toBe(1);
      expect(await count("account_deletion_tombstones")).toBe(1);
      expect(await count("liability_sign_backfill")).toBe(1);
      expect(await count("pension_rates_backfill")).toBe(1);
      expect(await count("student_loan_plan_backfill")).toBe(1);
      expect(await count("paye_salary_record_backfill")).toBe(1);
      expect(await count("mortgage_repayment_type_backfill")).toBe(1);
      expect(await count("profile_column_drop_backfill")).toBe(1);
      expect(await count("take_home_salary_backfill")).toBe(1);
      expect(await count("reset_pension_zeros_backfill")).toBe(1);
      expect(await count("rental_share_onto_property_backfill")).toBe(1);
      expect(await count("invoice_tax_record_category_backfill")).toBe(1);
      expect(await count("household_invitations")).toBe(1);
      expect(
        await ds.query(`SELECT name, invite_token_hash FROM business_members ORDER BY name`),
      ).toEqual([
        { name: "Old", invite_token_hash: null },
        { name: "Open", invite_token_hash: "business-hash-Open" },
      ]);
      const notes: Array<{ message: string }> = await ds.query(
        "SELECT message FROM feedback_reports ORDER BY created_at",
      );
      expect(notes.map((r) => r.message)).toEqual(["note-edge", "note-recent"]);
      // Inactive accounts are reported, never erased by the purge.
      expect(await count("user_profiles")).toBe(2);
    });

    it("is safe to run twice: the second run deletes nothing", async () => {
      await seed();
      await runRetentionPurge(runner, NOW, FLUMP_RETENTION_POLICIES);
      const second = await runRetentionPurge(runner, NOW, FLUMP_RETENTION_POLICIES);
      expect(Object.values(second.deleted).every((n) => n === 0)).toBe(true);
    });

    it("covers every policy table in the report", async () => {
      const report = await runRetentionPurge(runner, NOW, FLUMP_RETENTION_POLICIES);
      expect(Object.keys(report.deleted)).toEqual(FLUMP_RETENTION_POLICIES.map((p) => p.name));
    });

    it("skips while another run holds the lock", async () => {
      await seed();
      const other = ds.createQueryRunner();
      await other.connect();
      try {
        await other.query("SELECT pg_advisory_lock($1)", [RETENTION_LOCK_KEY]);
        expect((await runRetentionPurge(runner, NOW, FLUMP_RETENTION_POLICIES)).skipped).toBe(true);
        expect(await count("audit_events")).toBe(2);
      } finally {
        await other.query("SELECT pg_advisory_unlock($1)", [RETENTION_LOCK_KEY]);
        await other.release();
      }
    });

    const lastRun = async () =>
      (
        await ds.query(
          `SELECT last_attempt_at, last_outcome, last_trigger, last_success_at, last_deleted, inactive_accounts_due
           FROM retention_runs`,
        )
      ).map((r: Record<string, unknown>) => ({
        ...r,
        last_attempt_at: (r.last_attempt_at as Date).toISOString(),
        last_success_at: r.last_success_at ? (r.last_success_at as Date).toISOString() : null,
      }));
    const DAY_MS = 24 * 60 * 60 * 1000;

    it("records each complete run: when, by what, and counts only", async () => {
      await seed();
      await runRetentionPurge(runner, NOW, FLUMP_RETENTION_POLICIES, { trigger: "schedule" });
      const [row] = await lastRun();
      expect(row).toMatchObject({
        last_attempt_at: NOW.toISOString(),
        last_success_at: NOW.toISOString(),
        last_outcome: "ok",
        last_trigger: "schedule",
        inactive_accounts_due: 1,
      });
      expect(row.last_deleted).toMatchObject({
        audit_events: 1,
        feedback_reports: 1,
        rate_limit_buckets_expired: 1,
      });
      // A later command run replaces the one row.
      await runRetentionPurge(runner, at(DAY_MS), FLUMP_RETENTION_POLICIES);
      expect(await lastRun()).toEqual([
        expect.objectContaining({
          last_success_at: at(DAY_MS).toISOString(),
          last_trigger: "command",
          last_deleted: expect.objectContaining({ audit_events: 0 }),
        }),
      ]);
    });

    it("skips a run within a day of the last success, and runs at a day", async () => {
      await runRetentionPurge(runner, NOW, FLUMP_RETENTION_POLICIES, { trigger: "schedule" });
      await seed();
      const opts = { trigger: "schedule" as const, skipIfSucceededWithinMs: DAY_MS };
      const early = await runRetentionPurge(
        runner,
        at(DAY_MS - 1000),
        FLUMP_RETENTION_POLICIES,
        opts,
      );
      expect(early).toMatchObject({ skipped: true, skipReason: "recent" });
      expect(await count("audit_events")).toBe(2);
      const due = await runRetentionPurge(runner, at(DAY_MS), FLUMP_RETENTION_POLICIES, opts);
      expect(due.skipped).toBe(false);
      expect((await lastRun())[0].last_success_at).toBe(at(DAY_MS).toISOString());
    });

    it("a failed run is recorded as failed and keeps the last success", async () => {
      await runRetentionPurge(runner, NOW, FLUMP_RETENTION_POLICIES);
      const broken: RetentionPolicy = {
        name: "broken",
        table: "audit_events",
        where: `"no_such_column" < $1::timestamptz`,
        reason: "a policy that fails, for this test",
      };
      await expect(runRetentionPurge(runner, at(DAY_MS), [broken])).rejects.toThrow();
      expect(await lastRun()).toEqual([
        expect.objectContaining({
          last_attempt_at: at(DAY_MS).toISOString(),
          last_outcome: "failed",
          last_success_at: NOW.toISOString(),
        }),
      ]);
      // The lock was released: the next run goes ahead.
      expect(
        (await runRetentionPurge(runner, at(2 * DAY_MS), FLUMP_RETENTION_POLICIES)).skipped,
      ).toBe(false);
    });

    it("never removes a live request counter when the app clock runs ahead of the database", async () => {
      await ds.query(
        `INSERT INTO rate_limit_buckets (key, window_start, count, expires_at) VALUES
           ('db-live', now(), 1, now() + interval '1 hour'),
           ('db-past', now() - interval '2 hours', 1, now() - interval '1 second')`,
      );
      // The app thinks it is a day later than the database does.
      const ahead = new Date(Date.now() + DAY_MS);
      const counters = FLUMP_RETENTION_POLICIES.filter((p) => p.table === "rate_limit_buckets");
      const report = await runRetentionPurge(runner, ahead, counters);
      expect(report.deleted).toEqual({ rate_limit_buckets_expired: 1 });
      expect(
        (await ds.query("SELECT key FROM rate_limit_buckets")).map((r: { key: string }) => r.key),
      ).toEqual(["db-live"]);
    });

    it("discarding a connection ends its session, so its lock is freed", async () => {
      const holder = ds.createQueryRunner();
      await holder.connect();
      await holder.query("SELECT pg_advisory_lock($1)", [RETENTION_LOCK_KEY]);
      await discardConnection(holder, new Error("lock not released"));
      // pg ends the discarded client's socket; the server frees the session lock shortly after.
      let locked = false;
      for (let i = 0; i < 50 && !locked; i++) {
        const [row] = await runner.query("SELECT pg_try_advisory_lock($1) AS locked", [
          RETENTION_LOCK_KEY,
        ]);
        locked = row.locked;
        if (!locked) {
          await new Promise((r) => {
            setTimeout(r, 20);
          });
        }
      }
      expect(locked).toBe(true);
      await runner.query("SELECT pg_advisory_unlock($1)", [RETENTION_LOCK_KEY]);
    });

    describe("the in-process schedule (D5 revised)", () => {
      const savedSwitch = process.env.RETENTION_SCHEDULE_ENABLED;
      afterEach(() => {
        vi.restoreAllMocks();
        if (savedSwitch === undefined) {
          delete process.env.RETENTION_SCHEDULE_ENABLED;
        } else {
          process.env.RETENTION_SCHEDULE_ENABLED = savedSwitch;
        }
      });

      it("two instances checking at once purge once, and log names and counts only", async () => {
        await seed();
        const lines: Array<string> = [];
        vi.spyOn(Logger.prototype, "log").mockImplementation((m: unknown) => {
          lines.push(String(m));
        });
        const errors = vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
        const a = new RetentionScheduler(ds, FLUMP_RETENTION_POLICIES);
        const b = new RetentionScheduler(ds, FLUMP_RETENTION_POLICIES);
        await Promise.all([a.check(NOW), b.check(NOW)]);
        expect(errors).not.toHaveBeenCalled();
        // One run's lines: one per policy plus the inactive count. The other instance skipped.
        expect(lines).toHaveLength(FLUMP_RETENTION_POLICIES.length + 1);
        for (const line of lines) {
          expect(line).toMatch(/^retention ([a-z_]+ deleted=\d+|inactive_accounts_due=\d+)$/);
        }
        expect(await count("audit_events")).toBe(1);
        expect((await lastRun())[0]).toMatchObject({
          last_trigger: "schedule",
          last_outcome: "ok",
        });
        await a.onModuleDestroy();
        await b.onModuleDestroy();
      });

      it("does nothing while RETENTION_SCHEDULE_ENABLED is false, read at each check", async () => {
        await seed();
        const scheduler = new RetentionScheduler(ds, FLUMP_RETENTION_POLICIES);
        process.env.RETENTION_SCHEDULE_ENABLED = "false";
        await scheduler.check(NOW);
        expect(await count("audit_events")).toBe(2);
        expect(await count("rate_limit_buckets")).toBe(3);
        expect(await lastRun()).toEqual([]);
        process.env.RETENTION_SCHEDULE_ENABLED = "true";
        await scheduler.check(NOW);
        expect(await count("audit_events")).toBe(1);
        await scheduler.onModuleDestroy();
      });

      it("sweeps expired request counters at every check, even between daily runs", async () => {
        await runRetentionPurge(runner, NOW, FLUMP_RETENTION_POLICIES);
        await seed();
        const scheduler = new RetentionScheduler(ds, FLUMP_RETENTION_POLICIES);
        // An hour later the daily purge is not due, but counters whose window has passed go. The
        // one expiring at exactly that hour is kept.
        await scheduler.check(at(60 * 60 * 1000));
        expect(await count("audit_events")).toBe(2);
        expect(
          (await ds.query("SELECT key FROM rate_limit_buckets ORDER BY key")).map(
            (r: { key: string }) => r.key,
          ),
        ).toEqual(["counter-live"]);
        await scheduler.onModuleDestroy();
      });
    });

    it("deletes in batches past the batch size", async () => {
      await ds.query(
        `INSERT INTO audit_events (user_id, action, created_at)
       SELECT $1, 'account.deleted', ${ago("14 months")} FROM generate_series(1, 5003)`,
        [OWNER_ID],
      );
      const report = await runRetentionPurge(runner, NOW, FLUMP_RETENTION_POLICIES);
      expect(report.deleted.audit_events).toBe(5003);
      expect(await count("audit_events")).toBe(0);
    });

    it("audit_events refuses UPDATE, TRUNCATE and an undeclared DELETE (SEC-F, S10)", async () => {
      await recordAuditEvent(ds.manager, { userId: OWNER_ID, action: "mcp_token.revoked" });
      await expect(ds.query(`UPDATE audit_events SET action = 'account.deleted'`)).rejects.toThrow(
        /append-only/,
      );
      await expect(ds.query("TRUNCATE audit_events")).rejects.toThrow(/cannot be truncated/);
      await expect(ds.query("TRUNCATE audit_events, consents CASCADE")).rejects.toThrow(
        /cannot be truncated/,
      );
      await expect(ds.query("DELETE FROM audit_events")).rejects.toThrow(
        /deleted only by retention or erasure/,
      );
      // A reason the guard does not know is refused too.
      await expect(
        ds.transaction(async (manager) => {
          await manager.query(`SELECT set_config('${AUDIT_DELETE_SETTING}', 'cleanup', true)`);
          await manager.query("DELETE FROM audit_events");
        }),
      ).rejects.toThrow(/deleted only by retention or erasure/);
      expect(await count("audit_events")).toBe(1);
    });

    it.each(["retention", "erasure"] as const)(
      "a transaction that declares %s may delete, and the reason ends with it",
      async (reason) => {
        await recordAuditEvent(ds.manager, { userId: OWNER_ID, action: "mcp_token.revoked" });
        await recordAuditEvent(ds.manager, { userId: OWNER_ID, action: "mcp_token.minted" });
        const scoped = ds.createQueryRunner();
        try {
          await scoped.connect();
          await scoped.startTransaction();
          await allowAuditDelete(scoped, reason);
          await scoped.query(`DELETE FROM audit_events WHERE action = 'mcp_token.revoked'`);
          await scoped.commitTransaction();
          // Same connection, after COMMIT: the reason has gone, so the next delete is refused.
          await expect(scoped.query("DELETE FROM audit_events")).rejects.toThrow(
            /deleted only by retention or erasure/,
          );
        } finally {
          await scoped.release();
        }
        expect(await count("audit_events")).toBe(1);
      },
    );

    it("the purge leaves no delete reason behind on its connection", async () => {
      await ds.query(
        `INSERT INTO audit_events (user_id, action, created_at) VALUES ($1, 'mcp_token.minted', ${ago("14 months")}), ($1, 'mcp_token.minted', ${ago("1 day")})`,
        [OWNER_ID],
      );
      const report = await runRetentionPurge(runner, NOW, FLUMP_RETENTION_POLICIES);
      expect(report.deleted.audit_events).toBe(1);
      await expect(runner.query("DELETE FROM audit_events")).rejects.toThrow(
        /deleted only by retention or erasure/,
      );
      expect(await count("audit_events")).toBe(1);
    });

    it("refuses an unknown audit action at the database", async () => {
      await expect(
        ds.query(`INSERT INTO audit_events (user_id, action) VALUES ($1, 'made.up')`, [OWNER_ID]),
      ).rejects.toThrow(/CHK_audit_events_action/);
    });

    it("withdraws a consent once and leaves others open", async () => {
      const target = "00000000-0000-4000-8000-000000000001";
      const other = "00000000-0000-4000-8000-000000000002";
      await grantConsent(ds.manager, {
        userId: OWNER_ID,
        kind: "ai_access",
        version: "mcp:simulate",
        targetId: target,
      });
      await grantConsent(ds.manager, {
        userId: OWNER_ID,
        kind: "ai_access",
        version: "mcp:simulate",
        targetId: other,
      });
      expect(
        await withdrawConsent(ds.manager, {
          userId: OWNER_ID,
          kind: "ai_access",
          targetId: target,
        }),
      ).toBe(1);
      expect(
        await withdrawConsent(ds.manager, {
          userId: OWNER_ID,
          kind: "ai_access",
          targetId: target,
        }),
      ).toBe(0);
      const open = await ds.query(`SELECT target_id FROM consents WHERE withdrawn_at IS NULL`);
      expect(open).toEqual([{ target_id: other }]);
    });
  },
);
