import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { DataSourceOptions } from "typeorm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { resetToMigrated } from "../../test/support/migratedDatabase";
import { typeOrmOptionsFromEnv } from "../config/typeorm.options";
import { AUDIT_ACTIONS } from "../entities/audit-event.entity";
import type { ImportPayload } from "../entities/import-batch.entity";
import {
  DROPPED_PROFILE_COLUMNS,
  PROFILE_COLUMN_DROP_TABLE,
} from "../integrity/profile-column-drop";
import { assertSafeTestDatabase } from "../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../testing/dbTestMode";
import { discoverMigrations } from "../testing/discoverMigrations";
import type { MigrationClass } from "../testing/discoverMigrations";
import { at, must } from "../testing/must";
import {
  AccountDetailsOwnerKey1795510000000,
  OWNER_KEY,
} from "./AccountDetailsOwnerKey1795510000000";
import { AccountDetailsUserMonthIndex1794357300000 } from "./AccountDetailsUserMonthIndex1794357300000";
import {
  ACCOUNT_TYPE_CHECK,
  ACCOUNT_TYPE_SKIPPED,
  ACCOUNT_TYPES_AT_1795510100000,
  AccountTypeCheck1795510100000,
} from "./AccountTypeCheck1795510100000";
import { AddAccountChildMoney1798110000000 } from "./AddAccountChildMoney1798110000000";
import {
  AddAccountClosedOn1798477000000,
  CLOSED_ACCOUNTS_DOWN_REFUSAL,
} from "./AddAccountClosedOn1798477000000";
import { AddAccountDeletionTombstones1794622492000 } from "./AddAccountDeletionTombstones1794622492000";
import { AddAccountHeldBefore1798710000000 } from "./AddAccountHeldBefore1798710000000";
import { AddAccountLinkAndRepaymentType1795470000000 } from "./AddAccountLinkAndRepaymentType1795470000000";
import { AddAccountStudentLoanPlanAndCurrencyDefault1794355800000 } from "./AddAccountStudentLoanPlanAndCurrencyDefault1794355800000";
import {
  AddAccountSubtypeCreditLimitAndPromo1795300000000,
  DOWN_REFUSAL as SUBTYPE_DOWN_REFUSAL,
} from "./AddAccountSubtypeCreditLimitAndPromo1795300000000";
import {
  AddAiDataAccess1797930000000,
  AI_DATA_ACCESS_DOWN_REFUSAL,
} from "./AddAiDataAccess1797930000000";
import { AddBreathingRoomChoices1797960000000 } from "./AddBreathingRoomChoices1797960000000";
import { AddBreathingRoomTarget1798472000000 } from "./AddBreathingRoomTarget1798472000000";
import { AddBudgetEntryBills1798615000000 } from "./AddBudgetEntryBills1798615000000";
import { AddBudgetEntryDates1798100000000 } from "./AddBudgetEntryDates1798100000000";
import {
  AddBudgetEntryJointShare1795350000000,
  BUDGET_JOINT_DOWN_REFUSAL,
} from "./AddBudgetEntryJointShare1795350000000";
import {
  AddBudgetEntryLinkKind1795440000000,
  LINK_KIND_DOWN_REFUSAL,
} from "./AddBudgetEntryLinkKind1795440000000";
import { AddBudgetEntryPaymentDay1799030000000 } from "./AddBudgetEntryPaymentDay1799030000000";
import { AddChildBenefitChildren1798400000000 } from "./AddChildBenefitChildren1798400000000";
import { AddHouseholdAccountMatches1798616000000 } from "./AddHouseholdAccountMatches1798616000000";
import { AddHouseholdIncomeComparison1797990000000 } from "./AddHouseholdIncomeComparison1797990000000";
import { AddHouseholdRetirementKept1798612000000 } from "./AddHouseholdRetirementKept1798612000000";
import { AddHouseholdSharedAccountPast1798595000000 } from "./AddHouseholdSharedAccountPast1798595000000";
import { AddHouseholdSharedBudget1798481000000 } from "./AddHouseholdSharedBudget1798481000000";
import { AddLandlordAndInvoicingSwitches1797500100000 } from "./AddLandlordAndInvoicingSwitches1797500100000";
import { AddLivingWithFamilyHousingStatus1794700000000 } from "./AddLivingWithFamilyHousingStatus1794700000000";
import { AddMcpAuthorizationEndedAt1798563100000 } from "./AddMcpAuthorizationEndedAt1798563100000";
import {
  AddMcpOAuthConnections1797940000000,
  MCP_OAUTH_CONNECTIONS_DOWN_REFUSAL,
} from "./AddMcpOAuthConnections1797940000000";
import { AddMcpSignInApprovals1799500000000 } from "./AddMcpSignInApprovals1799500000000";
import { AddMortgageRatePeriods1797983000000 } from "./AddMortgageRatePeriods1797983000000";
import { AddMortgageTermColumns1794355600000 } from "./AddMortgageTermColumns1794355600000";
import { AddNetWorthChoices1794800000000 } from "./AddNetWorthChoices1794800000000";
import { AddNetWorthCountsPension1797700100000 } from "./AddNetWorthCountsPension1797700100000";
import { AddPayDayAmount1798410000000 } from "./AddPayDayAmount1798410000000";
import {
  AddPlusForTwo1798475400000,
  PLUS_FOR_TWO_DOWN_REFUSAL,
} from "./AddPlusForTwo1798475400000";
import { AddProfileFacts1794355723000 } from "./AddProfileFacts1794355723000";
import { AddProfileGoalOrder1798720000000 } from "./AddProfileGoalOrder1798720000000";
import { AddProfileYearStartMonth1798620000000 } from "./AddProfileYearStartMonth1798620000000";
import { AddRateLimitBuckets1794632012000 } from "./AddRateLimitBuckets1794632012000";
import {
  AddReceiptReads1798431000000,
  RECEIPT_READS_DOWN_REFUSAL,
} from "./AddReceiptReads1798431000000";
import { AddRetirementFinalSalary1798560000000 } from "./AddRetirementFinalSalary1798560000000";
import { AddRetirementSpendingSteps1798500000000 } from "./AddRetirementSpendingSteps1798500000000";
import {
  AddRevenueCatCustomerDeletions1798000000000,
  REVENUECAT_QUEUE_DOWN_REFUSAL,
} from "./AddRevenueCatCustomerDeletions1798000000000";
import { AddTaxPotAccount1798474000000 } from "./AddTaxPotAccount1798474000000";
import { AddTaxPotPaymentsOnAccount1798780000000 } from "./AddTaxPotPaymentsOnAccount1798780000000";
import { AddUserIdIndexes1794358100000, USER_ID_INDEXES } from "./AddUserIdIndexes1794358100000";
import { AddViewAccess1798910000000, VIEW_ACCESS_DOWN_REFUSAL } from "./AddViewAccess1798910000000";
import { AddWellbeingAnswers1795740000000 } from "./AddWellbeingAnswers1795740000000";
import { AllowBusinessForAi1799400000000 } from "./AllowBusinessForAi1799400000000";
import { AllowPayTwiceAMonth1798420000000 } from "./AllowPayTwiceAMonth1798420000000";
import { ApprovedMcpAppsPropose1798563200000 } from "./ApprovedMcpAppsPropose1798563200000";
import {
  ApproveMcpOAuthConnections1797950000000,
  MCP_OAUTH_APPROVAL_DOWN_REFUSAL,
} from "./ApproveMcpOAuthConnections1797950000000";
import { AuditActionChangeSet1795800000000 } from "./AuditActionChangeSet1795800000000";
import {
  AUDIT_ACTION_EMAIL_CHANGED_DOWN_REFUSAL,
  AuditActionEmailChanged1798510000000,
} from "./AuditActionEmailChanged1798510000000";
import {
  AUDIT_ACTION_HOUSEHOLD_DOWN_REFUSAL,
  AuditActionHousehold1798442000000,
} from "./AuditActionHousehold1798442000000";
import {
  AuditActionManualEntitlement1797500000000,
  MANUAL_ENTITLEMENT_DOWN_REFUSAL,
} from "./AuditActionManualEntitlement1797500000000";
import { AuditActionSessionSignedOut1795750000000 } from "./AuditActionSessionSignedOut1795750000000";
import { AuditActionUserExported1795000000000 } from "./AuditActionUserExported1795000000000";
import { AuditEventsDeleteAndTruncateGuards1795100000000 } from "./AuditEventsDeleteAndTruncateGuards1795100000000";
import { BackfillAnnualTaxRecordEndDate1794355900000 } from "./BackfillAnnualTaxRecordEndDate1794355900000";
import { BackfillFirstHistoryRow1795470300000 } from "./BackfillFirstHistoryRow1795470300000";
import { BackfillMortgageRepaymentType1795530000000 } from "./BackfillMortgageRepaymentType1795530000000";
import { BackfillPropertyKindAndMortgageLink1795470100000 } from "./BackfillPropertyKindAndMortgageLink1795470100000";
import { Baseline1794355200000 } from "./Baseline1794355200000";
import {
  BUDGET_ENTRY_SHARE_BACKFILL_TABLE,
  BudgetEntryShareOneHome1795570000000,
} from "./BudgetEntryShareOneHome1795570000000";
import { ClearBankTokens1794355300000 } from "./ClearBankTokens1794355300000";
import {
  ClearDefaultPensionRates1795480100000,
  PENSION_DEFAULTS_CLEAR_BEFORE,
} from "./ClearDefaultPensionRates1795480100000";
import { ClearResetPensionZeros1795530200000 } from "./ClearResetPensionZeros1795530200000";
import {
  ClearTakeHomeSalaries1795530100000,
  TAKE_HOME_SALARY_CLEAR_BEFORE,
} from "./ClearTakeHomeSalaries1795530100000";
import { ClearUnchosenSectionOrder1795500000000 } from "./ClearUnchosenSectionOrder1795500000000";
import { DeleteSyncedTransactions1794355500000 } from "./DeleteSyncedTransactions1794355500000";
import { DropBankConnectionInstitutionName1795790000000 } from "./DropBankConnectionInstitutionName1795790000000";
import { DropWellbeingAnswers1795760000000 } from "./DropWellbeingAnswers1795760000000";
import {
  INVOICE_TAX_RECORD_KEY,
  INVOICE_TAX_RECORD_OWNER_KEY,
  INVOICES_OWNER_INDEX,
  InvoiceOwnerKeys1795635000000,
  TAX_RECORDS_OWNER_INDEX,
  WORK_LOG_INVOICE_KEY,
  WORK_LOG_INVOICE_OWNER_KEY,
} from "./InvoiceOwnerKeys1795635000000";
import {
  INVOICE_TAX_RECORD_CATEGORY_BACKFILL_TABLE,
  InvoiceTaxRecordCategory1795640000000,
} from "./InvoiceTaxRecordCategory1795640000000";
import { KeepVoidedInvoiceLines1798551724000 } from "./KeepVoidedInvoiceLines1798551724000";
import { LinkBudgetLinesToAccounts1795490000000 } from "./LinkBudgetLinesToAccounts1795490000000";
import { MoveBuyToLetProfileIntoAccounts1795470200000 } from "./MoveBuyToLetProfileIntoAccounts1795470200000";
import {
  ACCOUNT_TYPES_AT_1796930000000,
  LIABILITY_TYPES_AT_1796930000000,
  OverdraftToCurrent1796930000000,
} from "./OverdraftToCurrent1796930000000";
import { PensionAnswersNullable1795480000000 } from "./PensionAnswersNullable1795480000000";
import { RemovePayeSalaryRecords1795480300000 } from "./RemovePayeSalaryRecords1795480300000";
import {
  RemoveSeededExampleData1794355400000,
  SEEDED_ACCOUNTS,
  SEEDED_BUDGET_ENTRIES,
  TAX_FINGERPRINT_SQL,
} from "./RemoveSeededExampleData1794355400000";
import {
  RENTAL_SHARE_BACKFILL_TABLE,
  RentalShareOntoPropertyAccounts1795550100000,
} from "./RentalShareOntoPropertyAccounts1795550100000";
import { RentLinesWholeRent1795490100000 } from "./RentLinesWholeRent1795490100000";
import { RetentionRuns1795660000000 } from "./RetentionRuns1795660000000";
import { SavingsRowsNotEssential1795450000000 } from "./SavingsRowsNotEssential1795450000000";
import { SetupChecklistDismissed1795500100000 } from "./SetupChecklistDismissed1795500100000";
import { StudentLoanPlanToProfile1795480200000 } from "./StudentLoanPlanToProfile1795480200000";
import {
  TAX_RECORD_ACCOUNT_FOREIGN_KEY,
  TAX_RECORD_ACCOUNT_OWNER_INDEX,
  TaxRecordAccountLink1795550000000,
} from "./TaxRecordAccountLink1795550000000";
import { UniqueAccountDetailMonth1794356000000 } from "./UniqueAccountDetailMonth1794356000000";
import { WidenPensionPercentPrecision1795460000000 } from "./WidenPensionPercentPrecision1795460000000";

// These tests DROP the public schema. Run them against a throwaway database only:
//   docker run --rm -d --name flump-e3-pg --label flump.purpose=test-db --label flump.worktree="$(git rev-parse --show-toplevel)" -e POSTGRES_PASSWORD=postgres \
//     -e POSTGRES_DB=flump_e3_test -p 55432:5432 postgres:18-alpine
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:55432/flump_e3_test \
//     bunx vitest run src/migrations
// Skipped when TEST_DATABASE_URL is unset, unless REQUIRE_DB_TESTS=1 (CI), in which
// case collection fails instead. Throws if the URL points at anything unsafe.
// CI runs this suite against the Postgres 18 service container in the vitest job
// (.github/workflows/ci-pipeline.yml); turbo.json passes the variables through.
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

// Discovered from src/migrations (shared with the contract test) so a new migration is never skipped.
let MIGRATIONS: Array<MigrationClass> = [];

// Operational tables a migration creates that no entity maps (left out of the entity
// comparisons): the BE-05 liability sign before-image (LiabilitySignRule1794358050000) and the
// BE-07 shared rate-limit counters (AddRateLimitBuckets1794632012000), the three slice 6
// before-images (ClearDefaultPensionRates, StudentLoanPlanToProfile, RemovePayeSalaryRecords) and
// the slice 4 before-image (account_home_backfill, BackfillPropertyKindAndMortgageLink1795470100000)
// and its later repeat for repayment types (mortgage_repayment_type_backfill,
// BackfillMortgageRepaymentType1795530000000), the slice 9 column-drop before-image
// (profile_column_drop_backfill, profile-column-drop.ts), and the profile before-images of
// ClearTakeHomeSalaries1795530100000 and ClearResetPensionZeros1795530200000, and the slice 7
// before-image (rental_share_onto_property_backfill, RentalShareOntoPropertyAccounts1795550100000),
// and the invoice tax record category before-image (invoice_tax_record_category_backfill,
// InvoiceTaxRecordCategory1795640000000), and the retention purge's last-run record
// (retention_runs, RetentionRuns1795660000000) and the emailed sign-in codes
// (sign_in_codes, AddSignInCodes1798530000000).
const MIGRATION_ONLY_TABLES =
  "'migrations', 'liability_sign_backfill', 'rate_limit_buckets', 'pension_rates_backfill', 'student_loan_plan_backfill', 'paye_salary_record_backfill', 'account_home_backfill', 'rent_share_backfill', 'mortgage_repayment_type_backfill', 'profile_column_drop_backfill', 'take_home_salary_backfill', 'reset_pension_zeros_backfill', 'rental_share_onto_property_backfill', 'budget_entry_share_backfill', 'invoice_tax_record_category_backfill', 'retention_runs', 'sign_in_codes'";

/**
 * For the three slowest tests here (measured times on each). Like every test for an old migration,
 * they reach its legacy schema by undoing the whole chain back to it, well over 100 migrations, and
 * they replay part of it again, so they take about twice as long as the rest. One
 * test of this file took 18 s in a full run on a loaded machine, past the 15 s default; the log did
 * not name it, and these are the ones that measure longest. A shorter route (migrating up only to
 * the one before) would stop running the later migrations' down() steps, which these tests exercise.
 */
const CHAIN_REPLAY_TIMEOUT_MS = 45_000;

/** The migration with its clock set, so each side of the cutoff is tested without mocking time. */
const withClock = (now: string): ClearDefaultPensionRates1795480100000 => {
  const migration = new ClearDefaultPensionRates1795480100000();
  migration.now = new Date(now);
  return migration;
};

const m = () => new AddAccountStudentLoanPlanAndCurrencyDefault1794355800000();

const addVoidedEntry = async (
  ds: DataSource,
  hours: number,
  updatedAt: string,
): Promise<string> => {
  const [row]: Array<{ id: string }> = await ds.query(
    `INSERT INTO "work_log_entries" ("user_id", "date", "description", "hours_worked", "hourly_rate", "amount", "updated_at")
     VALUES ('user_void', '2026-11-02', $1, $2, 60, $3, $4) RETURNING "id"`,
    [`Work of ${hours} hours`, hours, hours * 60, updatedAt],
  );
  return must(row, "entry").id;
};

const clearVoided = async (ds: DataSource) => {
  await ds.query(`DELETE FROM "work_log_entries" WHERE "user_id" = 'user_void'`);
  await ds.query(`DELETE FROM "invoices" WHERE "user_id" = 'user_void'`);
};

const voidedLine = (hours: number, amount: number) => ({
  date: "2026-11-02",
  description: `Work of ${hours} hours`,
  hoursWorked: hours,
  hourlyRate: 60,
  amount,
  notes: null,
});

const voidedLinesColumn = (ds: DataSource) =>
  ds.query(
    `SELECT 1 FROM information_schema.columns
     WHERE table_name = 'invoices' AND column_name = 'voided_lines'`,
  );

/** A row of `view_accesses` as the insert sends it: text, dates and lists of text. */
type ViewAccessColumns = Readonly<Record<string, string | ReadonlyArray<string> | null>>;

describe.skipIf(resolveDbTestMode(process.env) === "skip")("migrations (real Postgres)", () => {
  let ds: DataSource;

  beforeAll(async () => {
    MIGRATIONS = await discoverMigrations();
  });

  beforeEach(async () => {
    // Before any connection or schema drop.
    assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);

    const options = typeOrmOptionsFromEnv({
      NODE_ENV: "test",
      DATABASE_URL: TEST_DATABASE_URL,
    }) as DataSourceOptions;
    // Migration classes are passed directly: TypeORM's glob loader uses native import,
    // which cannot parse .ts under vitest (the glob is exercised by the compiled dist).
    ds = new DataSource({
      ...options,
      migrations: MIGRATIONS,
      synchronize: false,
      migrationsRun: false,
    });
    await ds.initialize();
    await resetSchema();
  });

  afterEach(async () => {
    if (ds?.isInitialized) {
      await ds.destroy();
    }
  });

  // Dropping the schema removes the extension TypeORM installs on connect.
  const resetSchema = async (): Promise<void> => {
    await ds.query("DROP SCHEMA public CASCADE");
    await ds.query("CREATE SCHEMA public");
    await ds.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
  };

  const addHeldAccount = (name: string) =>
    ds.query(
      `INSERT INTO "accounts" ("user_id", "name", "type", "balance", "currency")
       VALUES ('user_held', $1, 'Saving', 100, 'GBP')`,
      [name],
    );
  const heldAnswers = () =>
    ds.query(
      `SELECT "name", "held_before" FROM "accounts" WHERE "user_id" = 'user_held' ORDER BY "name"`,
    );

  /**
   * The tables the entities declare (ENTITIES in config/typeorm.options.ts), so a new entity needs
   * no edit here: the migrations must create exactly these. Both sides are sorted in JS, so the
   * comparison never depends on a Postgres collation.
   */
  const entityTables = (): Array<string> =>
    ds.entityMetadatas
      .filter((m) => m.tableType === "regular")
      .map((m) => m.tableName)
      .sort();
  const sortedTables = async (): Promise<Array<string>> => (await tables()).sort();

  const tables = async (): Promise<Array<string>> => {
    const rows: Array<{ table_name: string }> = await ds.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name NOT IN (${MIGRATION_ONLY_TABLES}) ORDER BY table_name`,
    );
    return rows.map((r) => r.table_name);
  };

  const columns = (): Promise<Array<unknown>> =>
    ds.query(
      `SELECT table_name, column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = 'public' AND table_name NOT IN (${MIGRATION_ONLY_TABLES}) ORDER BY table_name, column_name`,
    );

  // Names, types and nullability per column, plus PRIMARY KEY / UNIQUE column sets.
  const shape = async (): Promise<unknown> => ({
    columns: await ds.query(
      `SELECT table_name, column_name, data_type, character_maximum_length, numeric_precision, numeric_scale, is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND table_name NOT IN (${MIGRATION_ONLY_TABLES}) ORDER BY table_name, column_name`,
    ),
    constraints: await ds.query(
      `SELECT tc.table_name, tc.constraint_type, array_agg(kcu.column_name::text ORDER BY kcu.column_name) AS cols
       FROM information_schema.table_constraints tc
       JOIN information_schema.key_column_usage kcu
         ON kcu.constraint_name = tc.constraint_name AND kcu.table_schema = tc.table_schema
       WHERE tc.table_schema = 'public' AND tc.table_name NOT IN (${MIGRATION_ONLY_TABLES})
         AND tc.constraint_type IN ('PRIMARY KEY', 'UNIQUE')
       GROUP BY tc.table_name, tc.constraint_name, tc.constraint_type
       ORDER BY tc.table_name, tc.constraint_type, cols`,
    ),
  });

  const applied = async (): Promise<Array<string>> => {
    const rows: Array<{ name: string }> = await ds.query("SELECT name FROM migrations ORDER BY id");
    return rows.map((r) => r.name);
  };

  // One person's AI data access choice (AddAiDataAccess1797930000000).
  const insertAiDataAccess = (dataSets: Array<string>, userId = "user_ai_1") =>
    ds.query(`INSERT INTO "ai_data_access" ("user_id", "data_sets") VALUES ($1, $2::text[])`, [
      userId,
      dataSets,
    ]);

  // A household with no members (AddHouseholds1795730000000).
  const newHousehold = async (): Promise<string> => {
    const rows: Array<{ id: string }> = await ds.query(
      `INSERT INTO "households" DEFAULT VALUES RETURNING "id"`,
    );
    return must(rows[0], "household").id;
  };

  const jointAccount = async (userId: string): Promise<string> => {
    const rows: Array<{ id: string }> = await ds.query(
      `INSERT INTO "accounts" ("user_id", "name", "type", "balance", "ownership")
       VALUES ($1, 'Joint', 'Current', 10, 'joint') RETURNING "id"`,
      [userId],
    );
    return must(rows[0], "account").id;
  };

  /** user_am_1's account matched to the one user_am_2 shares. */
  const matchedAccounts = async (): Promise<{
    household: string;
    mine: string;
    theirs: string;
  }> => {
    const household = await newHousehold();
    await ds.query(
      `INSERT INTO "household_members" ("household_id", "user_id", "slot")
       VALUES ($1, 'user_am_1', 1), ($1, 'user_am_2', 2)`,
      [household],
    );
    const mine = await jointAccount("user_am_1");
    const theirs = await jointAccount("user_am_2");
    await ds.query(
      `WITH s AS (
         INSERT INTO "household_shared_accounts" ("household_id", "account_id", "user_id")
         VALUES ($1, $2, 'user_am_2') RETURNING "share_ref"
       )
       INSERT INTO "household_account_matches" ("account_id", "user_id", "share_ref")
       SELECT $3, 'user_am_1', "share_ref" FROM s`,
      [household, theirs, mine],
    );
    return { household, mine, theirs };
  };

  const matchCount = async (): Promise<number> => {
    const rows: Array<object> = await ds.query(`SELECT 1 FROM "household_account_matches"`);
    return rows.length;
  };

  const clearMatchedAccounts = async (): Promise<void> => {
    await ds.query(`DELETE FROM "households"`);
    await ds.query(`DELETE FROM "accounts" WHERE "user_id" IN ('user_am_1', 'user_am_2')`);
  };

  const sharedBudgetMember = async (sharesHousing: boolean): Promise<string> => {
    const household = await newHousehold();
    await ds.query(
      `INSERT INTO "household_members" ("household_id", "user_id", "slot", "shares_housing_line")
       VALUES ($1, 'user_sb_1', 1, $2)`,
      [household, sharesHousing],
    );
    return household;
  };

  const shareBudgetLine = async (household: string): Promise<string> => {
    const rows: Array<{ id: string }> = await ds.query(
      `INSERT INTO "budget_entries" ("user_id", "category", "name", "amount")
       VALUES ('user_sb_1', 'bills', 'Water', 30) RETURNING "id"`,
    );
    const { id } = must(rows[0], "budget line");
    await ds.query(
      `INSERT INTO "household_shared_budget_entries" ("household_id", "budget_entry_id", "user_id")
       VALUES ($1, $2, 'user_sb_1')`,
      [household, id],
    );
    return id;
  };

  const sharedLineCount = async (): Promise<number> => {
    const rows: Array<object> = await ds.query(`SELECT 1 FROM "household_shared_budget_entries"`);
    return rows.length;
  };

  const clearSharedBudget = async (): Promise<void> => {
    await ds.query(`DELETE FROM "households"`);
    await ds.query(`DELETE FROM "budget_entries" WHERE "user_id" = 'user_sb_1'`);
  };

  // The columns AddHouseholdIncomeComparison1797990000000 adds.
  const addedColumns = async (): Promise<Array<unknown>> => {
    const rows: Array<unknown> = await ds.query(
      `SELECT table_name, column_name, data_type, is_nullable FROM information_schema.columns
       WHERE table_schema = 'public' AND column_name IN
         ('shares_income_comparison', 'income_comparison_higher_slot', 'income_comparison_worked_out_at')
       ORDER BY table_name, column_name`,
    );
    return rows;
  };

  // The columns AddHouseholdRetirementKept1798612000000 adds.
  const keptRetirementColumns = async (): Promise<Array<unknown>> => {
    const rows: Array<unknown> = await ds.query(
      `SELECT column_name, data_type, is_nullable FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'household_members'
         AND column_name IN ('retirement_estimate', 'retirement_estimate_at')
       ORDER BY column_name`,
    );
    return rows;
  };

  // Undoes migrations newest first until `name` itself has been undone.
  const shareOneAccount = async () => {
    const household = await newHousehold();
    const [account] = await ds.query<Array<{ id: string }>>(
      `INSERT INTO "accounts" ("user_id", "name", "type", "balance")
       VALUES ('user_past_1', 'Saver', 'Saving', 1) RETURNING "id"`,
    );
    await ds.query(
      `INSERT INTO "household_shared_accounts" ("household_id", "account_id", "user_id")
       VALUES ($1, $2, 'user_past_1')`,
      [household, account?.id],
    );
  };
  const clearSharedAccount = async () => {
    await ds.query(`DELETE FROM "accounts" WHERE "user_id" = 'user_past_1'`);
    await ds.query(`DELETE FROM "households"`);
  };
  const sharedAccountPast = () =>
    ds.query(
      `SELECT "includes_past",
              "shares_from" = date_trunc('month', now() AT TIME ZONE 'Europe/London')::date AS "this_month"
       FROM "household_shared_accounts"`,
    );

  const undoThrough = async (name: string): Promise<void> => {
    while ((await applied()).includes(name)) {
      await ds.undoLastMigration();
    }
  };

  // institution_name exists only before DropBankConnectionInstitutionName1795790000000.
  const hasInstitutionName = async (): Promise<boolean> =>
    (
      await ds.query(
        "SELECT 1 FROM information_schema.columns WHERE table_name = 'bank_connections' AND column_name = 'institution_name'",
      )
    ).length > 0;

  const insertConnections = async (
    rows: Array<[string, string, string | null]>,
  ): Promise<unknown> => {
    const [nameColumn, nameValue] = (await hasInstitutionName())
      ? [", institution_name", ", 'i'"]
      : ["", ""];
    return ds.query(
      `INSERT INTO bank_connections (user_id, institution_id${nameColumn}, access_token, refresh_token, status)
       VALUES ${rows.map((_, i) => `($${i * 3 + 1}, 'i'${nameValue}, $${i * 3 + 2}, $${i * 3 + 2}, $${i * 3 + 3})`).join(", ")}`,
      rows.flat(),
    );
  };

  // DropBankConnectionInstitutionName1795790000000 (E36 D2): rows and the column before the drop.
  const insertNamed = (user: string, id: string, name: string, authType = "oauth") =>
    ds.query(
      "INSERT INTO bank_connections (user_id, institution_id, institution_name, auth_type) VALUES ($1, $2, $3, $4)",
      [user, id, name, authType],
    );
  const nameColumn = (): Promise<Array<unknown>> =>
    ds.query(
      "SELECT is_nullable, data_type FROM information_schema.columns WHERE table_name = 'bank_connections' AND column_name = 'institution_name'",
    );
  const names = (): Promise<Array<unknown>> =>
    ds.query(
      "SELECT user_id, institution_id, institution_name FROM bank_connections ORDER BY user_id",
    );

  // Runs a migration body the way TypeORM does: inside its own transaction.
  const runUpInTransaction = async (migration: {
    up: (qr: import("typeorm").QueryRunner) => Promise<void>;
  }): Promise<void> => {
    const runner = ds.createQueryRunner();
    try {
      await runner.startTransaction();
      await migration.up(runner);
      await runner.commitTransaction();
    } finally {
      await runner.release();
    }
  };

  const runMigrationDown = async (migration: {
    down: (qr: import("typeorm").QueryRunner) => Promise<void>;
  }): Promise<void> => {
    const runner = ds.createQueryRunner();
    try {
      await runner.startTransaction();
      await migration.down(runner);
      await runner.commitTransaction();
    } finally {
      await runner.release();
    }
  };

  it("creates all twelve tables on an empty database", async () => {
    await ds.runMigrations();
    expect(await sortedTables()).toEqual(entityTables());
  });

  it("is idempotent: a second run changes nothing and records each migration once", async () => {
    await ds.runMigrations();
    const before = await columns();
    const second = await ds.runMigrations();
    expect(second).toEqual([]);
    expect(await columns()).toEqual(before);
    expect(await applied()).toEqual(MIGRATIONS.map((m) => m.name));
  });

  it("leaves a synchronize-built database unchanged and records the baseline as applied", async () => {
    await ds.synchronize();
    await ds.query("INSERT INTO user_profiles (user_id, first_name) VALUES ('user-1', 'Keep me')");
    const before = await columns();

    await ds.runMigrations();

    expect(await columns()).toEqual(before);
    expect(await ds.query("SELECT first_name FROM user_profiles")).toEqual([
      { first_name: "Keep me" },
    ]);
    expect(await applied()).toContain("Baseline1794355200000");
  });

  it("builds the same schema as synchronize (no DDL drift against the entities)", async () => {
    await ds.runMigrations();
    const fromBaseline = await shape();

    await resetSchema();
    await ds.synchronize();
    const fromSynchronize = await shape();

    expect(fromBaseline).toEqual(fromSynchronize);
  });

  it("refuses to half-create the schema when only some tables exist", async () => {
    await ds.query('CREATE TABLE "user_profiles" ("id" uuid PRIMARY KEY)');
    await expect(ds.runMigrations()).rejects.toThrow(/partial/i);
    expect(await tables()).toEqual(["user_profiles"]);
  });

  it("clears tokens on every connection and keeps disconnected ones disconnected", async () => {
    await resetToMigrated(ds);
    // Re-open the window: forget the clear migration so it runs against seeded rows.
    await ds.query("DELETE FROM migrations WHERE name = 'ClearBankTokens1794355300000'");
    await insertConnections([
      ["u1", "tok-a", "connected"],
      ["u2", "tok-b", "error"],
      ["u3", "tok-c", "disconnected"],
    ]);

    await ds.runMigrations();

    const rows = await ds.query(
      "SELECT user_id, access_token, refresh_token, status FROM bank_connections ORDER BY user_id",
    );
    expect(rows).toEqual([
      { user_id: "u1", access_token: null, refresh_token: null, status: "error" },
      { user_id: "u2", access_token: null, refresh_token: null, status: "error" },
      { user_id: "u3", access_token: null, refresh_token: null, status: "disconnected" },
    ]);
  });

  it("succeeds with zero bank connections", async () => {
    await expect(ds.runMigrations()).resolves.toHaveLength(MIGRATIONS.length);
    expect(await ds.query("SELECT count(*)::int AS n FROM bank_connections")).toEqual([{ n: 0 }]);
  });

  it("runs the token clear once: a second instance does not wipe a reconnected token", async () => {
    await resetToMigrated(ds);
    expect(await applied()).toContain("ClearBankTokens1794355300000");

    // A user reconnects after the first instance cleared tokens.
    await insertConnections([["u1", "fresh-token", "connected"]]);

    // The second instance still had the migration in its pending list and now runs the body.
    await runUpInTransaction(new ClearBankTokens1794355300000());

    expect(await ds.query("SELECT access_token, status FROM bank_connections")).toEqual([
      { access_token: "fresh-token", status: "connected" },
    ]);
  });

  it("clears tokens when the migration is not yet recorded (migrations table absent)", async () => {
    await runUpInTransaction(new Baseline1794355200000());
    await insertConnections([["u1", "tok", "connected"]]);

    await runUpInTransaction(new ClearBankTokens1794355300000());

    expect(await ds.query("SELECT access_token, status FROM bank_connections")).toEqual([
      { access_token: null, status: "error" },
    ]);
  });
  const ids = async (table: string): Promise<Array<string>> => {
    const rows: Array<{ id: string }> = await ds.query(`SELECT id::text AS id FROM ${table}`);
    return rows.map((r) => r.id).sort();
  };

  const insertBudget = async (
    userId: string,
    seed: (typeof SEEDED_BUDGET_ENTRIES)[number],
    isDefault = true,
  ): Promise<string> => {
    const rows: Array<{ id: string }> = await ds.query(
      `INSERT INTO budget_entries (user_id, category, name, amount, frequency, is_income, is_primary_income, is_essential, is_default)
         VALUES ($1, $2, $3, $4, 'monthly', $5, $6, $7, $8) RETURNING id`,
      [
        userId,
        seed.category,
        seed.name,
        seed.amount,
        seed.isIncome,
        seed.isPrimaryIncome,
        seed.isEssential,
        isDefault,
      ],
    );
    return at(rows, 0).id;
  };

  const insertAccount = async (
    userId: string,
    seed: (typeof SEEDED_ACCOUNTS)[number],
    overrides: { balance?: number; connectionId?: string } = {},
  ): Promise<string> => {
    const rows: Array<{ id: string }> = await ds.query(
      `INSERT INTO accounts (user_id, name, type, balance, interest_rate, monthly_contribution, is_current, currency, connection_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'GBP', $8) RETURNING id`,
      [
        userId,
        seed.name,
        seed.type,
        overrides.balance ?? seed.balance,
        seed.interestRate,
        seed.monthlyContribution,
        seed.isCurrent,
        overrides.connectionId ?? null,
      ],
    );
    return at(rows, 0).id;
  };

  const fingerprintOf = async (id: string): Promise<string> => {
    const rows: Array<{ fp: string }> = await ds.query(
      `SELECT ${TAX_FINGERPRINT_SQL} AS fp FROM tax_records WHERE id = $1`,
      [id],
    );
    return at(rows, 0).fp;
  };

  const insertTax = async (
    userId: string,
    name: string,
    amount: string,
    endDate: string | null = "2021-03-31",
  ): Promise<string> => {
    const rows: Array<{ id: string }> = await ds.query(
      `INSERT INTO tax_records (user_id, type, source, category, name, amount, frequency, date, end_date)
         VALUES ($1, 'income', 'rental', 'rental_income', $2, $3, 'monthly', '2020-12-01', $4)
         RETURNING id`,
      [userId, name, amount, endDate],
    );
    return at(rows, 0).id;
  };

  const insertSeedAccounts = (userId: string): Promise<Array<string>> =>
    Promise.all(SEEDED_ACCOUNTS.map((a) => insertAccount(userId, a)));

  describe("RemoveSeededExampleData1794355400000", () => {
    const MIGRATION = "RemoveSeededExampleData1794355400000";

    // Brings the database to the state just before this migration ran in production.
    const prepare = async (): Promise<void> => {
      await resetToMigrated(ds);
      await ds.query("DELETE FROM migrations WHERE name = $1", [MIGRATION]);
    };

    it("deletes rows whose fingerprint is listed and keeps edited ones", async () => {
      await prepare();
      const seeded = await insertTax("u1", "Generic Rent", "1000.00");
      const seededNoEnd = await insertTax("u2", "Generic Rent", "1000.00", null);
      const editedAmount = await insertTax("u1", "Generic Rent", "1000.00");
      const editedEnd = await insertTax("u1", "Generic Rent", "1000.00");
      const fingerprints = [await fingerprintOf(seeded), await fingerprintOf(seededNoEnd)];
      await ds.query("UPDATE tax_records SET amount = 1000.01 WHERE id = $1", [editedAmount]);
      await ds.query("UPDATE tax_records SET end_date = '2021-02-28' WHERE id = $1", [editedEnd]);

      await runUpInTransaction(new RemoveSeededExampleData1794355400000(fingerprints));

      expect(await ids("tax_records")).toEqual([editedAmount, editedEnd].sort());
    });

    it("matches the fingerprint format against rows with fractional amounts and no end date", async () => {
      await prepare();
      const id = await insertTax("u1", "Generic Fee", "46.22", null);
      const expected: Array<{ fp: string }> = await ds.query(
        `SELECT md5('Generic Fee|46.22|2020-12-01|monthly|rental_income|rental|') AS fp`,
      );
      expect(await fingerprintOf(id)).toBe(at(expected, 0).fp);
    });

    it("deletes untouched seed accounts and keeps edited, connected and populated ones", async () => {
      await prepare();
      const [checking, , , pension] = await insertSeedAccounts("u1");
      const changedBalance = await insertAccount("u2", at(SEEDED_ACCOUNTS, 0), {
        balance: 2450.76,
      });
      const connections: Array<{ id: string }> = await ds.query(
        `INSERT INTO bank_connections (user_id, institution_id) VALUES ('u3', 'i') RETURNING id`,
      );
      const connected = await insertAccount("u3", at(SEEDED_ACCOUNTS, 0), {
        connectionId: at(connections, 0).id,
      });
      const withDetails = await insertAccount("u4", at(SEEDED_ACCOUNTS, 1));
      await ds.query(
        "INSERT INTO account_details (account_id, user_id, month, year, value, as_of_date) VALUES ($1, 'u4', 1, 2024, 5, '2024-01-31')",
        [withDetails],
      );
      const withTransactions = await insertAccount("u5", at(SEEDED_ACCOUNTS, 2));
      await ds.query(
        `INSERT INTO transactions (account_id, user_id, amount, description, category) VALUES ($1, 'u5', 1, 'x', 'y')`,
        [withTransactions],
      );

      await runUpInTransaction(new RemoveSeededExampleData1794355400000([]));

      const remaining = await ids("accounts");
      expect(remaining).toEqual([changedBalance, connected, withDetails, withTransactions].sort());
      expect(remaining).not.toContain(checking);
      expect(remaining).not.toContain(pension);
    });

    it("deletes both copies of a race-duplicated seed set", async () => {
      await prepare();
      await insertSeedAccounts("u1");
      await insertSeedAccounts("u1");
      for (const entry of SEEDED_BUDGET_ENTRIES) {
        await insertBudget("u1", entry);
        await insertBudget("u1", entry);
      }

      await runUpInTransaction(new RemoveSeededExampleData1794355400000([]));

      expect(await ids("accounts")).toEqual([]);
      expect(await ids("budget_entries")).toEqual([]);
    });

    it("deletes untouched budget template rows and keeps edited or user-created ones", async () => {
      await prepare();
      const [rent, insurance, electricity, gas] = [
        await insertBudget("u1", at(SEEDED_BUDGET_ENTRIES, 0)),
        await insertBudget("u1", at(SEEDED_BUDGET_ENTRIES, 1)),
        await insertBudget("u1", at(SEEDED_BUDGET_ENTRIES, 2)),
        await insertBudget("u1", at(SEEDED_BUDGET_ENTRIES, 3)),
      ];
      const salary = await insertBudget("u1", at(SEEDED_BUDGET_ENTRIES, 14));
      const notDefault = await insertBudget("u1", at(SEEDED_BUDGET_ENTRIES, 4), false);
      await ds.query(
        "UPDATE budget_entries SET amount = 1300, updated_at = now() + interval '1 second' WHERE id = $1",
        [rent],
      );
      await ds.query(
        "UPDATE budget_entries SET updated_at = created_at + interval '1 second' WHERE id = $1",
        [insurance],
      );
      await ds.query("UPDATE budget_entries SET notes = 'mine' WHERE id = $1", [electricity]);

      await runUpInTransaction(new RemoveSeededExampleData1794355400000([]));

      expect(await ids("budget_entries")).toEqual(
        [rent, insurance, electricity, notDefault].sort(),
      );
      expect(await ids("budget_entries")).not.toContain(gas);
      expect(await ids("budget_entries")).not.toContain(salary);
    });

    it("deletes every row of the mock identities and leaves another user's rows", async () => {
      await prepare();
      const tokenInsert = (userId: string, hash: string): Promise<unknown> =>
        ds.query(
          "INSERT INTO mcp_tokens (user_id, name, token_hash, token_prefix) VALUES ($1, 'n', $2, 'p')",
          [userId, hash],
        );
      for (const user of ["user_mock", "dev_user_123", "real-user"]) {
        const account = await insertAccount(user, {
          ...at(SEEDED_ACCOUNTS, 0),
          name: `Custom ${user}`,
        });
        await ds.query(
          "INSERT INTO account_details (account_id, user_id, month, year, value, as_of_date) VALUES ($1, $2, 1, 2024, 5, '2024-01-31')",
          [account, user],
        );
        await ds.query(
          `INSERT INTO transactions (account_id, user_id, amount, description, category) VALUES ($1, $2, 1, 'x', 'y')`,
          [account, user],
        );
        await insertConnections([[user, "tok", "connected"]]);
        await insertBudget(user, at(SEEDED_BUDGET_ENTRIES, 0), false);
        await insertTax(user, "Custom", "5.00");
        await tokenInsert(user, `hash-${user}`);
        await ds.query("INSERT INTO user_profiles (user_id) VALUES ($1)", [user]);
      }

      await runUpInTransaction(new RemoveSeededExampleData1794355400000([]));

      for (const table of [
        "accounts",
        "bank_connections",
        "budget_entries",
        "mcp_tokens",
        "tax_records",
        "transactions",
        "user_profiles",
      ]) {
        expect(await ds.query(`SELECT user_id FROM ${table} ORDER BY user_id`), table).toEqual([
          { user_id: "real-user" },
        ]);
      }
      expect(await ds.query("SELECT count(*)::int AS n FROM account_details")).toEqual([{ n: 1 }]);
    });

    it("changes nothing on a second run", async () => {
      await prepare();
      const kept = await insertTax("u1", "Keep", "9.00");
      const gone = await insertTax("u1", "Gone", "9.00");
      const fingerprints = [await fingerprintOf(gone)];
      await insertSeedAccounts("u1");
      await runUpInTransaction(new RemoveSeededExampleData1794355400000(fingerprints));
      await ds.query("DELETE FROM migrations WHERE name = $1", [MIGRATION]);
      // Rows created after the first run, matching the seed shapes again.
      const lateAccount = await insertAccount("u2", at(SEEDED_ACCOUNTS, 0));
      await ds.query("INSERT INTO migrations (timestamp, name) VALUES (1794355400000, $1)", [
        MIGRATION,
      ]);

      await runUpInTransaction(new RemoveSeededExampleData1794355400000(fingerprints));

      expect(await ids("tax_records")).toEqual([kept]);
      expect(await ids("accounts")).toEqual([lateAccount]);
    });

    it("succeeds with zero rows in every table", async () => {
      await expect(ds.runMigrations()).resolves.toHaveLength(MIGRATIONS.length);
      expect(await applied()).toContain(MIGRATION);
    });

    it("runs against the real fingerprint list without touching unrelated rows", async () => {
      await prepare();
      const kept = await insertTax("u1", "Unrelated expense", "12.34");

      await runUpInTransaction(new RemoveSeededExampleData1794355400000());

      expect(await ids("tax_records")).toEqual([kept]);
    });
  });

  const legacyRow = (account: string, year: number, month: number, value: number) =>
    ds.query(
      "INSERT INTO account_details (account_id, month, year, value) VALUES ($1, $2, $3, $4)",
      [account, month, year, value],
    );

  describe("EvolveAccountDetailsForSnapshots1794356100000 (E30)", () => {
    const MIGRATION = "EvolveAccountDetailsForSnapshots1794356100000";

    // Brings the schema to the state before this migration (full up, then the downs back to and
    // including its own), so the legacy shape can be seeded and the real up() run on top of it.
    const legacy = async (): Promise<{ a: string; b: string }> => {
      await resetToMigrated(ds);
      await undoThrough(MIGRATION);
      // Back to before E23's unique index too, so legacy duplicate rows can be seeded.
      await ds.query('DROP INDEX IF EXISTS "UQ_account_details_account_year_month"');
      await ds.query("DELETE FROM migrations WHERE name = 'UniqueAccountDetailMonth1794356000000'");
      const acc = async (user: string): Promise<string> => {
        const rows: Array<{ id: string }> = await ds.query(
          `INSERT INTO accounts (user_id, name, type, balance, currency)
           VALUES ($1, 'Acc', 'Current', 10, 'GBP') RETURNING id`,
          [user],
        );
        return at(rows, 0).id;
      };
      return { a: await acc("user-a"), b: await acc("user-b") };
    };

    // Measured 1.2 s alone, 3.4 s with the db project in parallel (25 Nov 2026).
    it(
      "down() removes the new columns, constraints and table",
      {
        timeout: CHAIN_REPLAY_TIMEOUT_MS,
      },
      async () => {
        await resetToMigrated(ds);
        await undoThrough(MIGRATION);
        expect(await tables()).not.toContain("snapshot_checkins");
        const cols: Array<{ column_name: string }> = await ds.query(
          "SELECT column_name FROM information_schema.columns WHERE table_name = 'account_details'",
        );
        expect(cols.map((c) => c.column_name).sort()).toEqual([
          "account_id",
          "id",
          "month",
          "value",
          "year",
        ]);
      },
    );

    // Measured 1.4 s alone, 6.2 s with the db project in parallel (25 Nov 2026).
    it(
      "keeps the latest write per account and month, drops orphans, backfills owner and date",
      {
        timeout: CHAIN_REPLAY_TIMEOUT_MS,
      },
      async () => {
        const { a, b } = await legacy();
        await legacyRow(a, 2026, 1, 100); // older duplicate
        await legacyRow(a, 2026, 1, 150); // latest write wins
        await legacyRow(a, 2026, 2, 200);
        await legacyRow(b, 2026, 2, 300);
        await legacyRow("00000000-0000-0000-0000-000000000000", 2026, 2, 999); // orphan
        await legacyRow(a, 2026, 14, 1); // impossible month
        await legacyRow(a, 2999, 1, 1); // future month

        await ds.runMigrations();

        // Rows E30 kept. The later slice 4 migration 4 adds a current-month row to accounts created
        // after their newest record (as these seeded ones are); those rows are its own, tested there.
        const rows = await ds.query(
          `SELECT account_id, user_id, year, month, value::float AS value, as_of_date::text AS as_of_date, source
         FROM account_details
         WHERE id NOT IN (SELECT detail_id FROM account_home_backfill WHERE detail_id IS NOT NULL)
         ORDER BY user_id, year, month`,
        );
        expect(rows).toEqual([
          {
            account_id: a,
            user_id: "user-a",
            year: 2026,
            month: 1,
            value: 150,
            as_of_date: "2026-01-31",
            source: "backfill",
          },
          {
            account_id: a,
            user_id: "user-a",
            year: 2026,
            month: 2,
            value: 200,
            as_of_date: "2026-02-28",
            source: "backfill",
          },
          {
            account_id: b,
            user_id: "user-b",
            year: 2026,
            month: 2,
            value: 300,
            as_of_date: "2026-02-28",
            source: "backfill",
          },
        ]);
        expect(await applied()).toContain(MIGRATION);
      },
    );

    it("enforces the unique key, the month key against as_of_date, and the source list", async () => {
      await resetToMigrated(ds);
      const rows: Array<{ id: string }> = await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance, currency)
         VALUES ('user-a', 'Acc', 'Current', 10, 'GBP') RETURNING id`,
      );
      const id = at(rows, 0).id;
      const insert = (year: number, month: number, date: string, source = "manual") =>
        ds.query(
          `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
           VALUES ($1, 'user-a', $2, $3, 1, $4, $5)`,
          [id, year, month, date, source],
        );
      await insert(2026, 3, "2026-03-31");
      await expect(insert(2026, 3, "2026-03-15")).rejects.toThrow(
        /UQ_account_details_account_year_month/,
      );
      await expect(insert(2026, 4, "2026-05-01")).rejects.toThrow(
        /CHK_account_details_as_of_month/,
      );
      await expect(insert(2026, 5, "2026-05-01", "guess")).rejects.toThrow(
        /CHK_account_details_source/,
      );
      await expect(
        ds.query(`INSERT INTO snapshot_checkins (user_id, month) VALUES ('user-a', '2026-13')`),
      ).rejects.toThrow(/CHK_snapshot_checkins_month/);
    });
  });

  const insertAccountWithTx = async (
    name: string,
    connectionId: string | null,
  ): Promise<string> => {
    const rows: Array<{ id: string }> = await ds.query(
      `INSERT INTO accounts (user_id, name, type, balance, currency, connection_id)
         VALUES ('u1', $1, 'Current', 10, 'GBP', $2) RETURNING id`,
      [name, connectionId],
    );
    await ds.query(
      `INSERT INTO transactions (account_id, user_id, amount, description, category)
         VALUES ($1, 'u1', -5, $2, 'Food')`,
      [at(rows, 0).id, `tx on ${name}`],
    );
    return at(rows, 0).id;
  };

  describe("DeleteSyncedTransactions1794355500000", () => {
    const MIGRATION = "DeleteSyncedTransactions1794355500000";

    const prepare = async (): Promise<string> => {
      await resetToMigrated(ds);
      await ds.query(`DELETE FROM migrations WHERE name = '${MIGRATION}'`);
      const conn: Array<{ id: string }> = await ds.query(
        `INSERT INTO bank_connections (user_id, institution_id, status)
         VALUES ('u1', 'monzo', 'connected') RETURNING id`,
      );
      return at(conn, 0).id;
    };

    it("deletes transactions on bank-synced accounts and keeps manual ones", async () => {
      const connectionId = await prepare();
      await insertAccountWithTx("Synced", connectionId);
      await insertAccountWithTx("Manual", null);

      await ds.runMigrations();

      expect(await ds.query("SELECT description FROM transactions")).toEqual([
        { description: "tx on Manual" },
      ]);
      expect(await ds.query("SELECT count(*)::int AS n FROM accounts")).toEqual([{ n: 2 }]);
      expect(await applied()).toContain(MIGRATION);
    });

    it("runs once: a second instance does not delete rows added after the first run", async () => {
      const connectionId = await prepare();
      await ds.runMigrations();
      await insertAccountWithTx("Synced", connectionId);

      await runUpInTransaction(new DeleteSyncedTransactions1794355500000());

      expect(await ds.query("SELECT count(*)::int AS n FROM transactions")).toEqual([{ n: 1 }]);
    });

    it("succeeds on an empty database and its down migration is a safe no-op", async () => {
      await expect(ds.runMigrations()).resolves.toHaveLength(MIGRATIONS.length);
      await expect(new DeleteSyncedTransactions1794355500000().down()).resolves.toBeUndefined();
    });
  });

  const termColumns = (): Promise<Array<unknown>> =>
    ds.query(
      `SELECT column_name, data_type, is_nullable FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'accounts'
           AND column_name IN ('term_months', 'fixed_rate_end_date')
         ORDER BY column_name`,
    );

  describe("AddMortgageTermColumns1794355600000", () => {
    const MIGRATION = "AddMortgageTermColumns1794355600000";

    it("adds nullable integer and date columns and leaves existing rows NULL", async () => {
      await resetToMigrated(ds);
      await ds.query(`DELETE FROM migrations WHERE name = '${MIGRATION}'`);
      await ds.query('ALTER TABLE "accounts" DROP COLUMN "term_months"');
      await ds.query('ALTER TABLE "accounts" DROP COLUMN "fixed_rate_end_date"');
      await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance, currency)
         VALUES ('u1', 'Home', 'Mortgage', -200000, 'GBP')`,
      );

      await ds.runMigrations();

      expect(await termColumns()).toEqual([
        { column_name: "fixed_rate_end_date", data_type: "date", is_nullable: "YES" },
        { column_name: "term_months", data_type: "integer", is_nullable: "YES" },
      ]);
      expect(await ds.query("SELECT term_months, fixed_rate_end_date FROM accounts")).toEqual([
        { term_months: null, fixed_rate_end_date: null },
      ]);
      expect(await applied()).toContain(MIGRATION);
    });

    it("is idempotent when the columns already exist (synchronize-built database)", async () => {
      await ds.synchronize();
      await expect(runUpInTransaction(new AddMortgageTermColumns1794355600000())).resolves.toBe(
        undefined,
      );
      expect(await termColumns()).toHaveLength(2);
    });

    it("down drops both columns", async () => {
      await resetToMigrated(ds);
      const runner = ds.createQueryRunner();
      try {
        await runner.startTransaction();
        await new AddMortgageTermColumns1794355600000().down(runner);
        await runner.commitTransaction();
      } finally {
        await runner.release();
      }
      expect(await termColumns()).toEqual([]);
    });
  });

  describe("AddProfileFacts1794355723000", () => {
    const MIGRATION = "AddProfileFacts1794355723000";
    const FACT_COLUMNS = [
      "birth_year",
      "housing_status",
      "monthly_housing_cost",
      "monthly_other_outgoings",
      "student_loan_plans",
      "tax_region",
    ];

    const factColumns = (): Promise<Array<unknown>> =>
      ds.query(
        `SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'user_profiles'
           AND column_name = ANY($1)
         ORDER BY column_name`,
        [FACT_COLUMNS],
      );

    const rerunWithoutColumns = async (): Promise<void> => {
      await ds.query(`DELETE FROM migrations WHERE name = '${MIGRATION}'`);
      for (const column of FACT_COLUMNS) {
        await ds.query(`ALTER TABLE "user_profiles" DROP COLUMN "${column}"`);
      }
    };

    it("adds nullable columns with no default and leaves existing profiles not set", async () => {
      await resetToMigrated(ds);
      await rerunWithoutColumns();
      await ds.query("INSERT INTO user_profiles (user_id) VALUES ('u1')");

      await ds.runMigrations();

      expect(await factColumns()).toEqual([
        {
          column_name: "birth_year",
          data_type: "smallint",
          is_nullable: "YES",
          column_default: null,
        },
        {
          column_name: "housing_status",
          data_type: "character varying",
          is_nullable: "YES",
          column_default: null,
        },
        {
          column_name: "monthly_housing_cost",
          data_type: "numeric",
          is_nullable: "YES",
          column_default: null,
        },
        {
          column_name: "monthly_other_outgoings",
          data_type: "numeric",
          is_nullable: "YES",
          column_default: null,
        },
        {
          column_name: "student_loan_plans",
          data_type: "text",
          is_nullable: "YES",
          column_default: null,
        },
        {
          column_name: "tax_region",
          data_type: "character varying",
          is_nullable: "YES",
          column_default: null,
        },
      ]);
      expect(
        await ds.query("SELECT tax_region, birth_year, student_loan_plans FROM user_profiles"),
      ).toEqual([{ tax_region: null, birth_year: null, student_loan_plans: null }]);
      expect(await applied()).toContain(MIGRATION);
    });

    it("rejects a region or housing status outside the allowed values", async () => {
      await resetToMigrated(ds);
      await expect(
        ds.query("INSERT INTO user_profiles (user_id, tax_region) VALUES ('u1', 'MARS')"),
      ).rejects.toThrow(/CHK_user_profiles_tax_region/);
      await expect(
        ds.query("INSERT INTO user_profiles (user_id, housing_status) VALUES ('u2', 'castle')"),
      ).rejects.toThrow(/CHK_user_profiles_housing_status/);
      await ds.query("INSERT INTO user_profiles (user_id, tax_region) VALUES ('u3', 'SCOTLAND')");
    });

    it("is idempotent when the columns already exist (synchronize-built database)", async () => {
      await ds.synchronize();
      await expect(runUpInTransaction(new AddProfileFacts1794355723000())).resolves.toBe(undefined);
      await expect(runUpInTransaction(new AddProfileFacts1794355723000())).resolves.toBe(undefined);
      expect(await factColumns()).toHaveLength(FACT_COLUMNS.length);
    });

    it("down drops every column and constraint", async () => {
      await resetToMigrated(ds);
      const runner = ds.createQueryRunner();
      try {
        await runner.startTransaction();
        await new AddProfileFacts1794355723000().down(runner);
        await runner.commitTransaction();
      } finally {
        await runner.release();
      }
      expect(await factColumns()).toEqual([]);
    });
  });

  const currencyDefault = async (): Promise<string | null> =>
    (
      await ds.query(
        `SELECT column_default FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = 'accounts' AND column_name = 'currency'`,
      )
    )[0].column_default;

  const planColumn = (): Promise<Array<unknown>> =>
    ds.query(
      `SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'accounts' AND column_name = 'student_loan_plan'`,
    );

  describe("AddAccountStudentLoanPlanAndCurrencyDefault1794355800000", () => {
    const MIGRATION = "AddAccountStudentLoanPlanAndCurrencyDefault1794355800000";

    it("adds a nullable plan column, defaults currency to GBP and keeps existing rows", async () => {
      await resetToMigrated(ds);
      await ds.query(`DELETE FROM migrations WHERE name = '${MIGRATION}'`);
      await ds.query(`ALTER TABLE "accounts" DROP CONSTRAINT "CHK_accounts_student_loan_plan"`);
      await ds.query(`ALTER TABLE "accounts" DROP COLUMN "student_loan_plan"`);
      await ds.query(`ALTER TABLE "accounts" ALTER COLUMN "currency" DROP DEFAULT`);
      await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance, currency) VALUES ('u1', 'Cash', 'Current', 10, 'GBP')`,
      );

      await ds.runMigrations();

      expect(await planColumn()).toEqual([
        {
          column_name: "student_loan_plan",
          data_type: "character varying",
          is_nullable: "YES",
          column_default: null,
        },
      ]);
      expect(await currencyDefault()).toContain("GBP");
      expect(await ds.query("SELECT student_loan_plan FROM accounts")).toEqual([
        { student_loan_plan: null },
      ]);
      expect(await applied()).toContain(MIGRATION);
    });

    it("rejects a plan outside the allowed values", async () => {
      await resetToMigrated(ds);
      await expect(
        ds.query(
          `INSERT INTO accounts (user_id, name, type, balance, student_loan_plan) VALUES ('u1', 'SL', 'Student Loan', -1, 'PLAN_9')`,
        ),
      ).rejects.toThrow(/CHK_accounts_student_loan_plan/);
      await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance, student_loan_plan) VALUES ('u2', 'SL', 'Student Loan', -1, 'PLAN_2')`,
      );
    });

    it("is idempotent when already applied (synchronize-built database)", async () => {
      await ds.synchronize();
      await expect(runUpInTransaction(m())).resolves.toBe(undefined);
      await expect(runUpInTransaction(m())).resolves.toBe(undefined);
      expect(await planColumn()).toHaveLength(1);
    });

    it("down removes the column, constraint and currency default", async () => {
      await resetToMigrated(ds);
      const runner = ds.createQueryRunner();
      try {
        await runner.startTransaction();
        await new AddAccountStudentLoanPlanAndCurrencyDefault1794355800000().down(runner);
        await runner.commitTransaction();
      } finally {
        await runner.release();
      }
      expect(await planColumn()).toEqual([]);
      expect(await currencyDefault()).toBeNull();
    });
  });

  const endDateOf = async (id: string): Promise<string | null> =>
    (
      await ds.query(`SELECT to_char(end_date, 'YYYY-MM-DD') AS e FROM tax_records WHERE id = $1`, [
        id,
      ])
    )[0].e;

  const insert = async (frequency: string, date: string, endDate: string | null) =>
    (
      await ds.query(
        `INSERT INTO tax_records (user_id, type, source, category, name, amount, frequency, date, end_date)
           VALUES ('u1', 'income', 'paye', 'paye_salary', 'Pay', 1000, $1, $2, $3) RETURNING id`,
        [frequency, date, endDate],
      )
    )[0].id as string;

  describe("BackfillAnnualTaxRecordEndDate1794355900000", () => {
    const MIGRATION = "BackfillAnnualTaxRecordEndDate1794355900000";
    const rerun = async () => {
      await ds.query(`DELETE FROM migrations WHERE name = '${MIGRATION}'`);
      await ds.runMigrations();
    };

    it("backfills only annual rows with NULL end_date, by the record rule", async () => {
      await resetToMigrated(ds);
      const aug = await insert("annual", "2024-08-15", null);
      const mar = await insert("annual", "2025-03-31", null);
      const apr1 = await insert("annual", "2024-04-01", null);
      const apr5 = await insert("annual", "2024-04-05", null);
      const apr6 = await insert("annual", "2024-04-06", null);
      const explicit = await insert("annual", "2024-08-15", "2030-04-05");
      const monthly = await insert("monthly", "2024-08-15", null);
      const oneOff = await insert("one-off", "2024-08-15", null);

      await rerun();

      expect(await endDateOf(aug)).toBe("2025-04-05");
      expect(await endDateOf(mar)).toBe("2025-04-05");
      expect(await endDateOf(apr1)).toBe("2025-04-05");
      expect(await endDateOf(apr5)).toBe("2025-04-05");
      expect(await endDateOf(apr6)).toBe("2025-04-05");
      expect(await endDateOf(explicit)).toBe("2030-04-05");
      expect(await endDateOf(monthly)).toBeNull();
      expect(await endDateOf(oneOff)).toBeNull();
      expect(await applied()).toContain(MIGRATION);
    });

    it("is idempotent", async () => {
      await resetToMigrated(ds);
      const id = await insert("annual", "2023-06-01", null);
      await rerun();
      await ds.query(`UPDATE tax_records SET end_date = '2031-04-05' WHERE id = $1`, [id]);
      await expect(
        runUpInTransaction(new BackfillAnnualTaxRecordEndDate1794355900000()),
      ).resolves.toBe(undefined);
      expect(await endDateOf(id)).toBe("2031-04-05");
    });

    it("is safe on an empty database and down is a no-op", async () => {
      await resetToMigrated(ds);
      await rerun();
      expect(await ds.query("SELECT count(*)::int AS n FROM tax_records")).toEqual([{ n: 0 }]);
      const id = await insert("annual", "2023-06-01", null);
      await rerun();
      const runner = ds.createQueryRunner();
      try {
        await runner.startTransaction();
        await new BackfillAnnualTaxRecordEndDate1794355900000().down(runner);
        await runner.commitTransaction();
      } finally {
        await runner.release();
      }
      expect(await endDateOf(id)).toBe("2024-04-05");
    });
  });

  const indexNames = async (): Promise<Array<string>> => {
    const rows: Array<{ indexname: string }> = await ds.query(
      `SELECT indexname FROM pg_indexes
         WHERE schemaname = 'public' AND tablename = 'account_details' ORDER BY indexname`,
    );
    return rows.map((r) => r.indexname);
  };

  describe("AccountDetailsUserMonthIndex1794357300000", () => {
    it("replaces the user_id index with (user_id, account_id, year, month); down() restores it", async () => {
      await resetToMigrated(ds);
      const defs: Array<{ indexdef: string }> = await ds.query(
        `SELECT indexdef FROM pg_indexes
         WHERE schemaname = 'public' AND indexname = 'IDX_account_details_user_account_year_month'`,
      );
      expect(defs[0]?.indexdef).toMatch(/\(user_id, account_id, year, month\)/);
      expect(await indexNames()).not.toContain("IDX_account_details_user");

      await runMigrationDown(new AccountDetailsUserMonthIndex1794357300000());
      const after = await indexNames();
      expect(after).toContain("IDX_account_details_user");
      expect(after).not.toContain("IDX_account_details_user_account_year_month");
    });
  });

  describe("AddUserIdIndexes1794358100000", () => {
    const NAMES = USER_ID_INDEXES.map((i) => i.name).sort();

    const userIdIndexes = async (): Promise<Array<{ name: string; def: string; valid: boolean }>> =>
      ds.query(
        `SELECT c.relname AS name, pg_get_indexdef(i.indexrelid) AS def, i.indisvalid AS valid
         FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
         WHERE c.relname = ANY($1) ORDER BY c.relname`,
        [NAMES],
      );

    it("builds every index, valid and with the planned columns; down() drops them all", async () => {
      await resetToMigrated(ds);
      const built = await userIdIndexes();
      expect(built.map((b) => b.name)).toEqual(NAMES);
      for (const index of USER_ID_INDEXES) {
        const row = built.find((b) => b.name === index.name);
        expect(row?.valid).toBe(true);
        expect(row?.def.replaceAll('"', "")).toContain(
          `ON public.${index.table} USING btree (${index.columns.join(", ")})`,
        );
      }

      await undoThrough("AddUserIdIndexes1794358100000");
      expect(await userIdIndexes()).toEqual([]);
    });

    it("runs outside a transaction, as CREATE INDEX CONCURRENTLY requires", () => {
      expect(new AddUserIdIndexes1794358100000().transaction).toBe(false);
    });

    it("rebuilds an index a crashed concurrent build left INVALID", async () => {
      await resetToMigrated(ds);
      await ds.query(
        "UPDATE pg_index SET indisvalid = false WHERE indexrelid = '\"IDX_transactions_account\"'::regclass",
      );
      expect(
        (await userIdIndexes()).find((b) => b.name === "IDX_transactions_account")?.valid,
      ).toBe(false);

      // A crash mid-build never records the migration, so the next boot runs up() again.
      await ds.query("DELETE FROM migrations WHERE name = 'AddUserIdIndexes1794358100000'");

      const runner = ds.createQueryRunner();
      try {
        await new AddUserIdIndexes1794358100000().up(runner);
        // The pool's limits are back on the connection afterwards.
        expect(await runner.query("SHOW statement_timeout")).toEqual([
          { statement_timeout: "10s" },
        ]);
        expect(await runner.query("SHOW lock_timeout")).toEqual([{ lock_timeout: "5s" }]);
      } finally {
        await runner.release();
      }
      expect((await userIdIndexes()).every((b) => b.valid)).toBe(true);
    });
  });

  // The catalog twin of src/entities/table-laws.spec.ts: what the migrations really built.
  describe("table laws on the migrated schema", () => {
    it("every user_id column leads an index (unique and primary keys count)", async () => {
      await resetToMigrated(ds);
      const missing: Array<{ table_name: string }> = await ds.query(
        `SELECT c.table_name FROM information_schema.columns c
         WHERE c.table_schema = 'public' AND c.column_name = 'user_id'
           AND NOT EXISTS (
             SELECT 1 FROM pg_index i
             JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0]
             WHERE i.indrelid = format('public.%I', c.table_name)::regclass AND a.attname = 'user_id'
           )
         ORDER BY c.table_name`,
      );
      expect(missing).toEqual([]);
    });

    it("every foreign key's first column leads an index", async () => {
      await resetToMigrated(ds);
      const missing: Array<{ constraint: string }> = await ds.query(
        `SELECT con.conname AS constraint FROM pg_constraint con
         WHERE con.contype = 'f' AND con.connamespace = 'public'::regnamespace
           AND NOT EXISTS (
             SELECT 1 FROM pg_index i WHERE i.indrelid = con.conrelid AND i.indkey[0] = con.conkey[1]
           )`,
      );
      expect(missing).toEqual([]);
    });
  });

  const insertDetail = (account: string, year: number, month: number, value: number) =>
    ds.query(
      "INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date) VALUES ($1, 'u', $2, $3, $4, make_date($2, $3, 1))",
      [account, year, month, value],
    );

  describe("UniqueAccountDetailMonth1794356000000", () => {
    const MIGRATION = "UniqueAccountDetailMonth1794356000000";
    const INDEX = "UQ_account_details_account_year_month";

    const uniqueIndex = (): Promise<Array<{ indexdef: string }>> =>
      ds.query(
        `SELECT indexdef FROM pg_indexes
         WHERE schemaname = 'public' AND tablename = 'account_details' AND indexname = $1`,
        [INDEX],
      );

    // account_id is a uuid keyed to accounts (AccountIdForeignKeys1794358200000).
    const A1 = "00000000-0000-4000-8000-0000000000a1";
    const A2 = "00000000-0000-4000-8000-0000000000a2";
    const insertAccounts = () =>
      ds.query(
        `INSERT INTO accounts (id, user_id, name, type, balance, currency)
         VALUES ($1, 'u', 'A1', 'Current', 0, 'GBP'), ($2, 'u', 'A2', 'Current', 0, 'GBP')`,
        [A1, A2],
      );

    // Back to the state before this migration: no index, migration forgotten.
    const rerun = async (): Promise<void> => {
      await ds.query(`DROP INDEX "${INDEX}"`);
      await ds.query(`DELETE FROM migrations WHERE name = '${MIGRATION}'`);
    };

    it("deletes duplicates keeping the max id per account and month, then creates the index", async () => {
      await resetToMigrated(ds);
      await rerun();
      await insertAccounts();
      await insertDetail(A1, 2026, 1, 100); // dup, oldest
      await insertDetail(A1, 2026, 1, 150); // dup, middle (highest value, not kept)
      await insertDetail(A1, 2026, 1, 120); // dup, max id: kept
      await insertDetail(A1, 2026, 2, 130); // different month
      await insertDetail(A2, 2026, 1, 900); // different account
      const keep: Array<{ id: number }> = await ds.query(
        "SELECT max(id) AS id FROM account_details WHERE account_id = $1 AND month = 1",
        [A1],
      );

      await ds.runMigrations();

      const rows = await ds.query(
        "SELECT id, account_id, year, month, value::float AS value FROM account_details ORDER BY account_id, month",
      );
      expect(rows).toEqual([
        { id: keep[0]?.id, account_id: A1, year: 2026, month: 1, value: 120 },
        { id: expect.any(Number), account_id: A1, year: 2026, month: 2, value: 130 },
        { id: expect.any(Number), account_id: A2, year: 2026, month: 1, value: 900 },
      ]);
      expect(await uniqueIndex()).toHaveLength(1);
      expect((await uniqueIndex())[0]?.indexdef).toMatch(
        /UNIQUE INDEX .* \(account_id, year, month\)/,
      );
      await expect(insertDetail(A1, 2026, 2, 1)).rejects.toThrow(/UQ_account_details/);
      expect(await applied()).toContain(MIGRATION);
    });

    it("is idempotent when the index already exists (synchronize-built database)", async () => {
      await ds.synchronize();
      expect(await uniqueIndex()).toHaveLength(1);
      await insertDetail(A1, 2026, 1, 5);
      await expect(runUpInTransaction(new UniqueAccountDetailMonth1794356000000())).resolves.toBe(
        undefined,
      );
      await expect(runUpInTransaction(new UniqueAccountDetailMonth1794356000000())).resolves.toBe(
        undefined,
      );
      expect(await uniqueIndex()).toHaveLength(1);
      expect(await ds.query("SELECT count(*)::int AS n FROM account_details")).toEqual([{ n: 1 }]);
    });

    it("is safe on an empty table", async () => {
      await resetToMigrated(ds);
      await rerun();
      await expect(runUpInTransaction(new UniqueAccountDetailMonth1794356000000())).resolves.toBe(
        undefined,
      );
      expect(await uniqueIndex()).toHaveLength(1);
    });

    it("down drops the index and allows duplicates again", async () => {
      await resetToMigrated(ds);
      const runner = ds.createQueryRunner();
      try {
        await runner.startTransaction();
        await new UniqueAccountDetailMonth1794356000000().down(runner);
        await runner.commitTransaction();
      } finally {
        await runner.release();
      }
      expect(await uniqueIndex()).toEqual([]);
      await insertAccounts();
      await insertDetail(A1, 2026, 1, 1);
      await insertDetail(A1, 2026, 1, 2);
    });
  });

  const batch = async (key = "k-1"): Promise<string> => {
    const rows: Array<{ id: string }> = await ds.query(
      `INSERT INTO import_batches (user_id, idempotency_key, payload, counts, validation_errors, expires_at)
         VALUES ('user-a', $1, '{}', '{}', '{}', now() + interval '7 days') RETURNING id`,
      [key],
    );
    return at(rows, 0).id;
  };

  const account = async (): Promise<string> => {
    const rows: Array<{ id: string }> = await ds.query(
      `INSERT INTO accounts (user_id, name, type, balance, currency)
         VALUES ('user-a', 'Acc', 'Current', 10, 'GBP') RETURNING id`,
    );
    return at(rows, 0).id;
  };

  describe("AddImportBatchesAndAgentAudit1794356200000 (E17 PR C)", () => {
    const MIGRATION = "AddImportBatchesAndAgentAudit1794356200000";

    it("allows source agent with a batch id, nulls it when the batch goes, and keys are unique per user", async () => {
      await resetToMigrated(ds);
      const id = await account();
      const b = await batch();
      await ds.query(
        `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source, import_batch_id)
         VALUES ($1, 'user-a', 2026, 1, 5, '2026-01-31', 'agent', $2)`,
        [id, b],
      );
      await expect(batch()).rejects.toThrow(/UQ_import_batches_user_idempotency_key/);
      await expect(
        ds.query(`UPDATE import_batches SET status = 'pending' WHERE id = $1`, [b]),
      ).rejects.toThrow(/CHK_import_batches_status/);
      await ds.query("DELETE FROM import_batches WHERE id = $1", [b]);
      expect(await ds.query("SELECT source, import_batch_id FROM account_details")).toEqual([
        { source: "agent", import_batch_id: null },
      ]);
      await expect(
        ds.query(
          `INSERT INTO agent_audit_events (user_id, tool_name, outcome, latency_ms, response_bytes)
           VALUES ('user-a', 't', 'maybe', 1, 1)`,
        ),
      ).rejects.toThrow(/CHK_agent_audit_events_outcome/);
    });

    // Measured 1.6 s alone, 5.1 s with the db project in parallel (25 Nov 2026).
    it(
      "down() drops the tables and column, relabels agent rows manual and restores the old CHECK",
      {
        timeout: CHAIN_REPLAY_TIMEOUT_MS,
      },
      async () => {
        await resetToMigrated(ds);
        const id = await account();
        await ds.query(
          `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
         VALUES ($1, 'user-a', 2026, 1, 5, '2026-01-31', 'agent')`,
          [id],
        );
        await undoThrough(MIGRATION);
        expect(await tables()).not.toContain("import_batches");
        expect(await tables()).not.toContain("agent_audit_events");
        const cols: Array<{ column_name: string }> = await ds.query(
          "SELECT column_name FROM information_schema.columns WHERE table_name = 'account_details'",
        );
        expect(cols.map((c) => c.column_name)).not.toContain("import_batch_id");
        expect(await ds.query("SELECT source, value FROM account_details")).toEqual([
          { source: "manual", value: "5.00" },
        ]);
        await expect(
          ds.query(
            `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
           VALUES ($1, 'user-a', 2026, 2, 5, '2026-02-28', 'agent')`,
            [id],
          ),
        ).rejects.toThrow(/CHK_account_details_source/);
        // And up again on top of the reverted schema.
        await ds.runMigrations();
        expect(await sortedTables()).toEqual(entityTables());
      },
    );
  });

  describe("AllowCheckInSources1794900000000 (R2-5 check-in)", () => {
    const MIGRATION = "AllowCheckInSources1794900000000";
    const account = async (): Promise<string> => {
      const rows: Array<{ id: string }> = await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance, currency)
         VALUES ('user-a', 'Acc', 'Mortgage', -1000, 'GBP') RETURNING id`,
      );
      return at(rows, 0).id;
    };
    const insert = (id: string, month: number, source: string) =>
      ds.query(
        `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
         VALUES ($1, 'user-a', 2026, $2, -1000, make_date(2026, $2, 1), $3)`,
        [id, month, source],
      );

    it("allows confirmed and calculated; down() relabels them manual; up again works", async () => {
      await resetToMigrated(ds);
      const id = await account();
      await insert(id, 1, "confirmed");
      await insert(id, 2, "calculated");
      await expect(insert(id, 3, "guess")).rejects.toThrow(/CHK_account_details_source/);

      await undoThrough(MIGRATION);
      expect(await ds.query("SELECT month, source FROM account_details ORDER BY month")).toEqual([
        { month: 1, source: "manual" },
        { month: 2, source: "manual" },
      ]);
      await expect(insert(id, 4, "confirmed")).rejects.toThrow(/CHK_account_details_source/);

      await ds.runMigrations();
      await insert(id, 5, "calculated");
      expect(await sortedTables()).toEqual(entityTables());
    });
  });

  const flag = async (userId: string): Promise<boolean> =>
    (
      await ds.query("SELECT is_salary_sacrifice FROM user_profiles WHERE user_id = $1", [userId])
    )[0].is_salary_sacrifice;

  describe("SalarySacrificeDefaultFalse1794357400000", () => {
    const MIGRATION = "SalarySacrificeDefaultFalse1794357400000";

    it("leaves existing rows untouched; down() restores true", async () => {
      await resetToMigrated(ds);
      await undoThrough(MIGRATION);
      // A chosen 6% keeps the row out of ClearDefaultPensionRates, whose run depends on the date.
      await ds.query("INSERT INTO user_profiles (user_id, pension_percent) VALUES ('before', 6)");
      expect(await flag("before")).toBe(true);

      await ds.runMigrations();
      await ds.query("INSERT INTO user_profiles (user_id) VALUES ('after')");
      expect(await flag("before")).toBe(true);
      // PensionAnswersNullable1795480000000 has since dropped the default: not answered is null.
      expect(await flag("after")).toBeNull();

      await undoThrough(MIGRATION);
      await ds.query("INSERT INTO user_profiles (user_id) VALUES ('reverted')");
      expect(await flag("reverted")).toBe(true);
    });
  });

  describe("AddAccountDeletionTombstones1794622492000 (BE-04)", () => {
    it("creates the tombstone table with a unique subject hash; down() drops it and up() runs again", async () => {
      await resetToMigrated(ds);
      await ds.query(
        `INSERT INTO account_deletion_tombstones (subject_hash, deleted_at, expires_at)
         VALUES ('abc', now(), now() + interval '24 months')`,
      );
      await expect(
        ds.query(
          `INSERT INTO account_deletion_tombstones (subject_hash, deleted_at, expires_at)
           VALUES ('abc', now(), now())`,
        ),
      ).rejects.toThrow(/UQ_account_deletion_tombstones_subject_hash/);
      const cols: Array<{ column_name: string }> = await ds.query(
        "SELECT column_name FROM information_schema.columns WHERE table_name = 'account_deletion_tombstones' ORDER BY column_name",
      );
      // No user id column: the table holds a keyed hash only.
      expect(cols.map((c) => c.column_name)).toEqual([
        "deleted_at",
        "expires_at",
        "id",
        "identity_deleted_at",
        "subject_hash",
      ]);

      await runMigrationDown(new AddAccountDeletionTombstones1794622492000());
      expect(await tables()).not.toContain("account_deletion_tombstones");
      await ds.query(
        `DELETE FROM migrations WHERE name = 'AddAccountDeletionTombstones1794622492000'`,
      );
      await ds.runMigrations();
      expect(await sortedTables()).toEqual(entityTables());
    });
  });

  describe("AddRevenueCatCustomerDeletions1798000000000", () => {
    it("creates the queue; down() refuses while a customer waits, then drops it, and up() runs again", async () => {
      const migration = new AddRevenueCatCustomerDeletions1798000000000();
      await ds.runMigrations();
      await ds.query(
        `INSERT INTO revenuecat_customer_deletions (app_user_id, due_at) VALUES ('user_erased', now())`,
      );
      const rows: Array<unknown> = await ds.query(
        `SELECT app_user_id, attempts FROM revenuecat_customer_deletions`,
      );
      expect(rows).toEqual([{ app_user_id: "user_erased", attempts: 0 }]);
      await expect(runMigrationDown(migration)).rejects.toThrow(REVENUECAT_QUEUE_DOWN_REFUSAL);
      expect(await tables()).toContain("revenuecat_customer_deletions");

      await ds.query(`DELETE FROM revenuecat_customer_deletions`);
      await runMigrationDown(migration);
      expect(await tables()).not.toContain("revenuecat_customer_deletions");
      // With the table already gone, down() has nothing to do.
      await runMigrationDown(migration);
      await ds.query(`DELETE FROM migrations WHERE name = $1`, [migration.name]);
      await ds.runMigrations();
      expect(await sortedTables()).toEqual(entityTables());
    });
  });

  const bucketTable = async (): Promise<Array<string>> =>
    (
      await ds.query(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'rate_limit_buckets'",
      )
    ).map((r: { table_name: string }) => r.table_name);

  const insertGrant = (plan: string, ref: string, status = "active") =>
    ds.query(
      `INSERT INTO "entitlement_grants" ("user_id", "source", "plan", "provider_ref", "status", "ended_reason")
       VALUES ('user-a', 'stripe', $1, $2, $3, $4)`,
      [plan, ref, status, status === "ended" ? "refunded" : null],
    );
  const grantRows = () =>
    ds.query(
      `SELECT "provider_ref", "source", "plan", "status", "ended_reason", "current_period_end" FROM "entitlement_grants" ORDER BY "provider_ref"`,
    );

  describe("RemoveLifetimeEntitlementPlan1798013468149 (owner, 22 December 2026)", () => {
    const NAME = "RemoveLifetimeEntitlementPlan1798013468149";

    it("turns lifetime rows into manual ones, keeping their state, then refuses lifetime; down allows it again", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await insertGrant("lifetime", "pi_1");
      await insertGrant("lifetime", "pi_2", "ended");

      await ds.runMigrations();
      expect(await applied()).toContain(NAME);
      const kept = { source: "stripe", plan: "manual", current_period_end: null };
      const expected = [
        { ...kept, provider_ref: "pi_1", status: "active", ended_reason: null },
        { ...kept, provider_ref: "pi_2", status: "ended", ended_reason: "refunded" },
      ];
      expect(await grantRows()).toEqual(expected);
      await expect(insertGrant("lifetime", "pi_3")).rejects.toThrow(/CHK_entitlement_grants_enums/);
      await expect(insertGrant("annual", "pi_3")).rejects.toThrow(
        /CHK_entitlement_grants_period_end/,
      );

      await undoThrough(NAME);
      expect(await grantRows()).toEqual(expected);
      await insertGrant("lifetime", "pi_3");
      await ds.runMigrations();
    });
  });

  describe("AddRateLimitBuckets1794632012000 (BE-07)", () => {
    it("creates the bucket table with a key primary key and an expiry index; down() drops it and up() runs again", async () => {
      await resetToMigrated(ds);
      expect(await bucketTable()).toEqual(["rate_limit_buckets"]);
      const cols: Array<{ column_name: string; data_type: string; is_nullable: string }> =
        await ds.query(
          "SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_name = 'rate_limit_buckets' ORDER BY column_name",
        );
      expect(cols).toEqual([
        { column_name: "count", data_type: "integer", is_nullable: "NO" },
        { column_name: "expires_at", data_type: "timestamp with time zone", is_nullable: "NO" },
        { column_name: "key", data_type: "text", is_nullable: "NO" },
        { column_name: "window_start", data_type: "timestamp with time zone", is_nullable: "NO" },
      ]);
      const indexes: Array<{ indexname: string }> = await ds.query(
        "SELECT indexname FROM pg_indexes WHERE tablename = 'rate_limit_buckets' ORDER BY indexname",
      );
      expect(indexes.map((i) => i.indexname)).toEqual([
        "IDX_rate_limit_buckets_expires_at",
        "PK_rate_limit_buckets",
      ]);
      await ds.query(
        "INSERT INTO rate_limit_buckets (key, window_start, count, expires_at) VALUES ('k', now(), 1, now())",
      );
      await expect(
        ds.query(
          "INSERT INTO rate_limit_buckets (key, window_start, count, expires_at) VALUES ('k', now(), 1, now())",
        ),
      ).rejects.toThrow(/PK_rate_limit_buckets/);

      await runMigrationDown(new AddRateLimitBuckets1794632012000());
      expect(await bucketTable()).toEqual([]);
      expect(await sortedTables()).toEqual(entityTables());
      await ds.query("DELETE FROM migrations WHERE name = 'AddRateLimitBuckets1794632012000'");
      await ds.runMigrations();
      expect(await bucketTable()).toEqual(["rate_limit_buckets"]);
    });
  });

  const runsTable = async (): Promise<Array<string>> =>
    (
      await ds.query(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'retention_runs'",
      )
    ).map((r: { table_name: string }) => r.table_name);

  describe("RetentionRuns1795660000000 (D5 revised)", () => {
    it("creates a one-row record that refuses a second row or an unknown outcome; down() drops it", async () => {
      await resetToMigrated(ds);
      expect(await runsTable()).toEqual(["retention_runs"]);
      await ds.query(
        "INSERT INTO retention_runs (last_attempt_at, last_outcome, last_trigger) VALUES (now(), 'ok', 'schedule')",
      );
      await expect(
        ds.query(
          "INSERT INTO retention_runs (id, last_attempt_at, last_outcome, last_trigger) VALUES (2, now(), 'ok', 'schedule')",
        ),
      ).rejects.toThrow(/CHK_retention_runs_one_row/);
      await expect(ds.query("UPDATE retention_runs SET last_outcome = 'maybe'")).rejects.toThrow(
        /CHK_retention_runs_outcome/,
      );
      await expect(ds.query("UPDATE retention_runs SET last_trigger = 'manual'")).rejects.toThrow(
        /CHK_retention_runs_trigger/,
      );

      await runMigrationDown(new RetentionRuns1795660000000());
      expect(await runsTable()).toEqual([]);
      expect(await sortedTables()).toEqual(entityTables());
      await ds.query("DELETE FROM migrations WHERE name = 'RetentionRuns1795660000000'");
      await ds.runMigrations();
      expect(await runsTable()).toEqual(["retention_runs"]);
    });
  });

  const accountColumns = async (): Promise<Array<string>> =>
    (
      await ds.query(
        "SELECT column_name FROM information_schema.columns WHERE table_name = 'accounts' ORDER BY column_name",
      )
    ).map((r: { column_name: string }) => r.column_name);

  describe("AddIdempotencyKeysAndAccountVersion1794632100000", () => {
    const MIGRATION = "AddIdempotencyKeysAndAccountVersion1794632100000";

    it("gives existing accounts a version, enforces one key per user and route; down() drops both", async () => {
      await resetToMigrated(ds);
      await undoThrough(MIGRATION);
      expect(await tables()).not.toContain("idempotency_keys");
      expect(await accountColumns()).not.toContain("updated_at");
      await ds.query(
        "INSERT INTO accounts (user_id, name, type, balance) VALUES ('u1', 'Before', 'Current', 10)",
      );

      await ds.runMigrations();
      const [row] = await ds.query("SELECT updated_at FROM accounts WHERE name = 'Before'");
      expect(row.updated_at).toBeInstanceOf(Date);
      const insertKey = (userId: string, routeId: string) =>
        ds.query(
          `INSERT INTO idempotency_keys (user_id, route_id, key, request_hash) VALUES ($1, $2, 'k1', $3)`,
          [userId, routeId, "a".repeat(64)],
        );
      await insertKey("u1", "accounts.create");
      await insertKey("u2", "accounts.create");
      await insertKey("u1", "budget.create");
      await expect(insertKey("u1", "accounts.create")).rejects.toThrow(
        /UQ_idempotency_keys_user_route_key/,
      );

      await undoThrough(MIGRATION);
      expect(await tables()).not.toContain("idempotency_keys");
      expect(await accountColumns()).not.toContain("updated_at");
      expect(await ds.query("SELECT name FROM accounts")).toEqual([{ name: "Before" }]);
    });
  });

  const housing = async (): Promise<Array<unknown>> =>
    ds.query(
      "SELECT user_id, housing_status, monthly_housing_cost::float AS cost FROM user_profiles ORDER BY user_id",
    );

  describe("AddLivingWithFamilyHousingStatus1794700000000 (E16 PR 9)", () => {
    it("allows living with family and still rejects values outside the list", async () => {
      await resetToMigrated(ds);
      await ds.query(
        "INSERT INTO user_profiles (user_id, housing_status) VALUES ('u1', 'living_with_family')",
      );
      await expect(
        ds.query("INSERT INTO user_profiles (user_id, housing_status) VALUES ('u2', 'castle')"),
      ).rejects.toThrow(/CHK_user_profiles_housing_status/);
    });

    it("down sets living with family to not answered, keeps the amount and restores the old check", async () => {
      await resetToMigrated(ds);
      await ds.query(
        `INSERT INTO user_profiles (user_id, housing_status, monthly_housing_cost)
         VALUES ('a', 'living_with_family', 150), ('b', 'renting', 900), ('c', NULL, NULL)`,
      );

      await runMigrationDown(new AddLivingWithFamilyHousingStatus1794700000000());

      expect(await housing()).toEqual([
        { user_id: "a", housing_status: null, cost: 150 },
        { user_id: "b", housing_status: "renting", cost: 900 },
        { user_id: "c", housing_status: null, cost: null },
      ]);
      await expect(
        ds.query(
          "INSERT INTO user_profiles (user_id, housing_status) VALUES ('d', 'living_with_family')",
        ),
      ).rejects.toThrow(/CHK_user_profiles_housing_status/);
      await ds.query(
        "INSERT INTO user_profiles (user_id, housing_status) VALUES ('e', 'mortgage')",
      );
    });

    it("is idempotent: up runs twice, and again after down", async () => {
      await resetToMigrated(ds);
      await expect(
        runUpInTransaction(new AddLivingWithFamilyHousingStatus1794700000000()),
      ).resolves.toBe(undefined);
      await runMigrationDown(new AddLivingWithFamilyHousingStatus1794700000000());
      await expect(
        runUpInTransaction(new AddLivingWithFamilyHousingStatus1794700000000()),
      ).resolves.toBe(undefined);
      await ds.query(
        "INSERT INTO user_profiles (user_id, housing_status) VALUES ('u1', 'living_with_family')",
      );
    });
  });

  const hasColumns = async (): Promise<number> => {
    const rows: Array<{ n: string }> = await ds.query(
      `SELECT count(*) AS n FROM information_schema.columns
          WHERE table_name = 'user_profiles'
            AND column_name IN ('net_worth_counts_property', 'net_worth_counts_student_loan')`,
    );
    return Number(at(rows, 0)?.n);
  };

  const choices = async (): Promise<Array<unknown>> =>
    ds.query(
      `SELECT user_id, net_worth_counts_property AS property,
                net_worth_counts_student_loan AS student_loan
           FROM user_profiles ORDER BY user_id`,
    );

  describe("AddNetWorthChoices1794800000000 (net worth choices)", () => {
    it("gives existing and new profiles today's defaults: property counts, student loans do not", async () => {
      // A profile saved before the columns existed, then the migration adds them.
      await resetToMigrated(ds);
      await runMigrationDown(new AddNetWorthChoices1794800000000());
      await ds.query("INSERT INTO user_profiles (user_id) VALUES ('existing')");
      await runUpInTransaction(new AddNetWorthChoices1794800000000());
      await ds.query("INSERT INTO user_profiles (user_id) VALUES ('new')");
      expect(await choices()).toEqual([
        { user_id: "existing", property: true, student_loan: false },
        { user_id: "new", property: true, student_loan: false },
      ]);
      await expect(
        ds.query(
          "INSERT INTO user_profiles (user_id, net_worth_counts_property) VALUES ('n', NULL)",
        ),
      ).rejects.toThrow(/null value/);
    });

    it("down drops both columns, and up is idempotent before and after", async () => {
      await resetToMigrated(ds);
      await expect(runUpInTransaction(new AddNetWorthChoices1794800000000())).resolves.toBe(
        undefined,
      );
      expect(await hasColumns()).toBe(2);
      await runMigrationDown(new AddNetWorthChoices1794800000000());
      expect(await hasColumns()).toBe(0);
      await runUpInTransaction(new AddNetWorthChoices1794800000000());
      expect(await hasColumns()).toBe(2);
    });
  });

  const pensionChoices = async (): Promise<Array<unknown>> =>
    ds.query(
      `SELECT user_id, net_worth_counts_pension AS pension FROM user_profiles ORDER BY user_id`,
    );

  const hasPensionColumn = async (): Promise<number> => {
    const rows: Array<{ n: string }> = await ds.query(
      `SELECT count(*) AS n FROM information_schema.columns
          WHERE table_name = 'user_profiles' AND column_name = 'net_worth_counts_pension'`,
    );
    return Number(at(rows, 0)?.n);
  };

  const saveChildren = async (userId: string, children: number | null): Promise<void> => {
    await ds.query("INSERT INTO user_profiles (user_id, child_benefit_children) VALUES ($1, $2)", [
      userId,
      children,
    ]);
  };

  const hasChildrenColumn = async (): Promise<number> => {
    const rows: Array<{ n: string }> = await ds.query(
      `SELECT count(*) AS n FROM information_schema.columns
          WHERE table_name = 'user_profiles' AND column_name = 'child_benefit_children'`,
    );
    return Number(at(rows, 0)?.n);
  };

  const addPotAccount = async (userId: string): Promise<string> => {
    const rows: Array<{ id: string }> = await ds.query(
      "INSERT INTO accounts (user_id, name, type, balance) VALUES ($1, 'Pot', 'Saving', 1) RETURNING id",
      [userId],
    );
    return String(at(rows, 0)?.id);
  };
  const taxPots = async (): Promise<Array<{ user_id: string; pot: string | null }>> =>
    ds.query("SELECT user_id, tax_pot_account_id AS pot FROM user_profiles ORDER BY user_id");
  const chooseTaxPot = async (userId: string, id: string): Promise<void> => {
    await ds.query("UPDATE user_profiles SET tax_pot_account_id = $2 WHERE user_id = $1", [
      userId,
      id,
    ]);
  };
  const taxPotColumns = async (): Promise<Array<{ column_name: string }>> =>
    ds.query(
      `SELECT column_name FROM information_schema.columns
         WHERE table_name = 'user_profiles' AND column_name = 'tax_pot_account_id'`,
    );

  const taxPotCovers = async (): Promise<Array<{ covers: boolean }>> =>
    ds.query("SELECT tax_pot_payments_on_account AS covers FROM user_profiles");

  describe("AddTaxPotAccount1798474000000 (Self Assessment tax pot)", () => {
    it("leaves every existing profile with none, takes only the person's own account, and clears it with the account", async () => {
      await resetToMigrated(ds);
      await runMigrationDown(new AddTaxPotAccount1798474000000());
      await ds.query("INSERT INTO user_profiles (user_id) VALUES ('a'), ('b')");
      await runUpInTransaction(new AddTaxPotAccount1798474000000());
      expect(await taxPots()).toEqual([
        { user_id: "a", pot: null },
        { user_id: "b", pot: null },
      ]);
      const own = await addPotAccount("a");
      await chooseTaxPot("a", own);
      await expect(chooseTaxPot("b", own)).rejects.toThrow(/FK_user_profiles_tax_pot_account/);
      await ds.query("DELETE FROM accounts WHERE id = $1", [own]);
      expect(await taxPots()).toEqual([
        { user_id: "a", pot: null },
        { user_id: "b", pot: null },
      ]);
    });

    it("down drops the column, and up is idempotent before and after", async () => {
      await resetToMigrated(ds);
      await runUpInTransaction(new AddTaxPotAccount1798474000000());
      expect(await taxPotColumns()).toHaveLength(1);
      await runMigrationDown(new AddTaxPotAccount1798474000000());
      expect(await taxPotColumns()).toHaveLength(0);
      await runUpInTransaction(new AddTaxPotAccount1798474000000());
      expect(await taxPotColumns()).toHaveLength(1);
    });
  });

  describe("AddTaxPotPaymentsOnAccount1798780000000 (tax pot payments on account)", () => {
    it("is off for every existing profile, keeps a choice when run again, and down drops it", async () => {
      await resetToMigrated(ds);
      await runMigrationDown(new AddTaxPotPaymentsOnAccount1798780000000());
      await ds.query("INSERT INTO user_profiles (user_id) VALUES ('existing')");
      await runUpInTransaction(new AddTaxPotPaymentsOnAccount1798780000000());
      expect(await taxPotCovers()).toEqual([{ covers: false }]);
      await ds.query("UPDATE user_profiles SET tax_pot_payments_on_account = true");
      await runUpInTransaction(new AddTaxPotPaymentsOnAccount1798780000000());
      expect(await taxPotCovers()).toEqual([{ covers: true }]);
      await runMigrationDown(new AddTaxPotPaymentsOnAccount1798780000000());
      await expect(taxPotCovers()).rejects.toThrow(/tax_pot_payments_on_account/);
    });
  });

  describe("AddChildBenefitChildren1798400000000 (Child Benefit on Income)", () => {
    it("leaves every existing profile with none saved, and takes 1 to 12 or null only", async () => {
      await resetToMigrated(ds);
      await runMigrationDown(new AddChildBenefitChildren1798400000000());
      await ds.query("INSERT INTO user_profiles (user_id) VALUES ('existing')");
      await runUpInTransaction(new AddChildBenefitChildren1798400000000());
      await saveChildren("one", 1);
      await saveChildren("twelve", 12);
      await saveChildren("none", null);
      expect(
        await ds.query(
          "SELECT user_id, child_benefit_children AS children FROM user_profiles ORDER BY user_id",
        ),
      ).toEqual([
        { user_id: "existing", children: null },
        { user_id: "none", children: null },
        { user_id: "one", children: 1 },
        { user_id: "twelve", children: 12 },
      ]);
      await expect(saveChildren("zero", 0)).rejects.toThrow(
        /CHK_user_profiles_child_benefit_children/,
      );
      await expect(saveChildren("many", 13)).rejects.toThrow(
        /CHK_user_profiles_child_benefit_children/,
      );
    });

    it("down drops the column, and up is idempotent before and after", async () => {
      await resetToMigrated(ds);
      await runUpInTransaction(new AddChildBenefitChildren1798400000000());
      expect(await hasChildrenColumn()).toBe(1);
      await runMigrationDown(new AddChildBenefitChildren1798400000000());
      expect(await hasChildrenColumn()).toBe(0);
      await runUpInTransaction(new AddChildBenefitChildren1798400000000());
      expect(await hasChildrenColumn()).toBe(1);
    });
  });

  const targetColumn = async (): Promise<Array<unknown>> =>
    ds.query(
      `SELECT is_nullable FROM information_schema.columns
        WHERE table_name = 'user_profiles' AND column_name = 'breathing_room_target_months'`,
    );

  const saveTarget = async (userId: string, months: number | null): Promise<void> => {
    await ds.query(
      "INSERT INTO user_profiles (user_id, breathing_room_target_months) VALUES ($1, $2)",
      [userId, months],
    );
  };

  describe("AddBreathingRoomTarget1798472000000 (the person's own target)", () => {
    it("leaves existing profiles with none, and keeps 1 to 120 only", async () => {
      await resetToMigrated(ds);
      await runMigrationDown(new AddBreathingRoomTarget1798472000000());
      await ds.query("INSERT INTO user_profiles (user_id) VALUES ('existing')");
      await runUpInTransaction(new AddBreathingRoomTarget1798472000000());
      await saveTarget("least", 1);
      await saveTarget("most", 120);
      expect(
        await ds.query(
          "SELECT user_id, breathing_room_target_months AS months FROM user_profiles ORDER BY user_id",
        ),
      ).toEqual([
        { user_id: "existing", months: null },
        { user_id: "least", months: 1 },
        { user_id: "most", months: 120 },
      ]);
      await expect(saveTarget("zero", 0)).rejects.toThrow(
        /CHK_user_profiles_breathing_room_target_months/,
      );
      await expect(saveTarget("over", 121)).rejects.toThrow(
        /CHK_user_profiles_breathing_room_target_months/,
      );
    });

    it("down drops the column, and up is idempotent before and after", async () => {
      await resetToMigrated(ds);
      await runUpInTransaction(new AddBreathingRoomTarget1798472000000());
      expect(await targetColumn()).toEqual([{ is_nullable: "YES" }]);
      await runMigrationDown(new AddBreathingRoomTarget1798472000000());
      expect(await targetColumn()).toEqual([]);
      await runUpInTransaction(new AddBreathingRoomTarget1798472000000());
      expect(await targetColumn()).toEqual([{ is_nullable: "YES" }]);
    });
  });

  describe("AddProfileGoalOrder1798720000000 (the person's order of goals and debts)", () => {
    it("leaves existing profiles with none, keeps an order, and runs twice", async () => {
      await ds.runMigrations();
      await runMigrationDown(new AddProfileGoalOrder1798720000000());
      await expect(ds.query("SELECT goal_order FROM user_profiles")).rejects.toThrow(/goal_order/);
      await ds.query("INSERT INTO user_profiles (user_id) VALUES ('existing')");
      await runUpInTransaction(new AddProfileGoalOrder1798720000000());
      const order = [{ kind: "goal", id: "g1" }];
      await ds.query("INSERT INTO user_profiles (user_id, goal_order) VALUES ('new', $1)", [
        JSON.stringify(order),
      ]);
      await runUpInTransaction(new AddProfileGoalOrder1798720000000());
      expect(
        await ds.query("SELECT user_id, goal_order FROM user_profiles ORDER BY user_id"),
      ).toEqual([
        { user_id: "existing", goal_order: null },
        { user_id: "new", goal_order: order },
      ]);
    });
  });

  const yearStartColumn = async (): Promise<Array<unknown>> =>
    ds.query(
      `SELECT is_nullable FROM information_schema.columns
        WHERE table_name = 'user_profiles' AND column_name = 'year_start_month'`,
    );

  const saveYearStart = async (userId: string, month: number): Promise<void> => {
    await ds.query("INSERT INTO user_profiles (user_id, year_start_month) VALUES ($1, $2)", [
      userId,
      month,
    ]);
  };

  describe("AddProfileYearStartMonth1798620000000 (the month the person's year starts)", () => {
    it("leaves existing profiles with none, and keeps the twelve months only", async () => {
      await ds.runMigrations();
      await runMigrationDown(new AddProfileYearStartMonth1798620000000());
      await ds.query("INSERT INTO user_profiles (user_id) VALUES ('existing')");
      await runUpInTransaction(new AddProfileYearStartMonth1798620000000());
      await saveYearStart("january", 1);
      await saveYearStart("december", 12);
      expect(
        await ds.query(
          "SELECT user_id, year_start_month AS month FROM user_profiles ORDER BY user_id",
        ),
      ).toEqual([
        { user_id: "december", month: 12 },
        { user_id: "existing", month: null },
        { user_id: "january", month: 1 },
      ]);
      await expect(saveYearStart("zero", 0)).rejects.toThrow(/CHK_user_profiles_year_start_month/);
      await expect(saveYearStart("over", 13)).rejects.toThrow(/CHK_user_profiles_year_start_month/);
    });

    it("down drops the column, and up is idempotent before and after", async () => {
      await ds.runMigrations();
      await runUpInTransaction(new AddProfileYearStartMonth1798620000000());
      expect(await yearStartColumn()).toEqual([{ is_nullable: "YES" }]);
      await runMigrationDown(new AddProfileYearStartMonth1798620000000());
      expect(await yearStartColumn()).toEqual([]);
      await runUpInTransaction(new AddProfileYearStartMonth1798620000000());
      expect(await yearStartColumn()).toEqual([{ is_nullable: "YES" }]);
    });
  });

  describe("AddNetWorthCountsPension1797700100000 (the pension choice)", () => {
    it("leaves pensions out for existing and new profiles, and refuses null", async () => {
      await resetToMigrated(ds);
      await runMigrationDown(new AddNetWorthCountsPension1797700100000());
      await ds.query("INSERT INTO user_profiles (user_id) VALUES ('existing')");
      await runUpInTransaction(new AddNetWorthCountsPension1797700100000());
      await ds.query("INSERT INTO user_profiles (user_id) VALUES ('new')");
      expect(await pensionChoices()).toEqual([
        { user_id: "existing", pension: false },
        { user_id: "new", pension: false },
      ]);
      await expect(
        ds.query(
          "INSERT INTO user_profiles (user_id, net_worth_counts_pension) VALUES ('n', NULL)",
        ),
      ).rejects.toThrow(/null value/);
    });

    it("down drops the column, and up is idempotent before and after", async () => {
      await resetToMigrated(ds);
      await expect(runUpInTransaction(new AddNetWorthCountsPension1797700100000())).resolves.toBe(
        undefined,
      );
      expect(await hasPensionColumn()).toBe(1);
      await runMigrationDown(new AddNetWorthCountsPension1797700100000());
      expect(await hasPensionColumn()).toBe(0);
      await runUpInTransaction(new AddNetWorthCountsPension1797700100000());
      expect(await hasPensionColumn()).toBe(1);
    });
  });

  const choiceColumns = async (): Promise<Array<string>> => {
    const rows: Array<{ column_name: string }> = await ds.query(
      `SELECT column_name FROM information_schema.columns
        WHERE table_name = 'user_profiles' AND column_name LIKE 'breathing_room_%_ids'
        ORDER BY column_name`,
    );
    return rows.map((r) => r.column_name);
  };

  describe("AddBreathingRoomChoices1797960000000 (Breathing room's choices)", () => {
    it("leaves every profile, existing and new, on the default (null)", async () => {
      await resetToMigrated(ds);
      await runMigrationDown(new AddBreathingRoomChoices1797960000000());
      await ds.query("INSERT INTO user_profiles (user_id) VALUES ('existing')");
      await runUpInTransaction(new AddBreathingRoomChoices1797960000000());
      await ds.query("INSERT INTO user_profiles (user_id) VALUES ('new')");
      expect(
        await ds.query(
          `SELECT user_id, breathing_room_excluded_account_ids AS excluded,
                  breathing_room_kept_income_ids AS kept
             FROM user_profiles ORDER BY user_id`,
        ),
      ).toEqual([
        { user_id: "existing", excluded: null, kept: null },
        { user_id: "new", excluded: null, kept: null },
      ]);
    });

    it("down drops both columns, and up is idempotent before and after", async () => {
      await resetToMigrated(ds);
      await expect(runUpInTransaction(new AddBreathingRoomChoices1797960000000())).resolves.toBe(
        undefined,
      );
      expect(await choiceColumns()).toEqual([
        "breathing_room_excluded_account_ids",
        "breathing_room_kept_income_ids",
      ]);
      await runMigrationDown(new AddBreathingRoomChoices1797960000000());
      expect(await choiceColumns()).toEqual([]);
      await runUpInTransaction(new AddBreathingRoomChoices1797960000000());
      expect(await choiceColumns()).toHaveLength(2);
    });
  });

  const ratePeriodsColumn = async (): Promise<Array<string>> => {
    const rows: Array<{ column_name: string }> = await ds.query(
      `SELECT column_name FROM information_schema.columns
        WHERE table_name = 'accounts' AND column_name = 'rate_periods'`,
    );
    return rows.map((r) => r.column_name);
  };

  const insertMortgage = (id: string, ratePeriods: string | null) =>
    ds.query(
      `INSERT INTO accounts (id, user_id, name, type, balance, rate_periods)
       VALUES ($1, 'u1', 'Mortgage', 'Mortgage', -100, $2::jsonb)`,
      [id, ratePeriods],
    );

  describe("AddMortgageRatePeriods1797983000000 (mortgage rate start and end dates)", () => {
    it("leaves every account, existing and new, with no periods (null)", async () => {
      await resetToMigrated(ds);
      await runMigrationDown(new AddMortgageRatePeriods1797983000000());
      await ds.query(
        `INSERT INTO accounts (id, user_id, name, type, balance)
         VALUES ('00000000-0000-4000-8000-000000000001', 'u1', 'Old', 'Mortgage', -100)`,
      );
      await runUpInTransaction(new AddMortgageRatePeriods1797983000000());
      await insertMortgage("00000000-0000-4000-8000-000000000002", null);
      expect(await ds.query(`SELECT rate_periods FROM accounts ORDER BY id`)).toEqual([
        { rate_periods: null },
        { rate_periods: null },
      ]);
    });

    it("keeps a set value a JSON array", async () => {
      await resetToMigrated(ds);
      const periods = [{ startDate: "2026-04-06", endDate: "2026-09-30", ratePct: 2 }];
      await insertMortgage("00000000-0000-4000-8000-000000000003", JSON.stringify(periods));
      expect(
        await ds.query(`SELECT rate_periods FROM accounts WHERE id = $1`, [
          "00000000-0000-4000-8000-000000000003",
        ]),
      ).toEqual([{ rate_periods: periods }]);
      await expect(
        insertMortgage("00000000-0000-4000-8000-000000000004", JSON.stringify({ ratePct: 2 })),
      ).rejects.toThrow(/CHK_accounts_rate_periods_array/);
    });

    it("down drops the column, and up is idempotent before and after", async () => {
      await resetToMigrated(ds);
      await expect(runUpInTransaction(new AddMortgageRatePeriods1797983000000())).resolves.toBe(
        undefined,
      );
      expect(await ratePeriodsColumn()).toEqual(["rate_periods"]);
      await runMigrationDown(new AddMortgageRatePeriods1797983000000());
      expect(await ratePeriodsColumn()).toEqual([]);
      await runUpInTransaction(new AddMortgageRatePeriods1797983000000());
      expect(await ratePeriodsColumn()).toEqual(["rate_periods"]);
    });
  });

  const insertBudgetLine = (columns: string, values: string) =>
    ds.query(
      `INSERT INTO budget_entries (user_id, category, name, amount${columns})
       VALUES ('u1', 'housing', 'Rent', 900${values})`,
    );
  const budgetLineDates = () =>
    ds.query(`SELECT start_month, end_month, amount_changes FROM budget_entries ORDER BY name`);

  describe("AddBudgetEntryDates1798100000000 (budget lines that start, end or change)", () => {
    it("gives every line, existing and new, no dates, and up runs again", async () => {
      await resetToMigrated(ds);
      await runMigrationDown(new AddBudgetEntryDates1798100000000());
      await insertBudgetLine("", "");
      await runUpInTransaction(new AddBudgetEntryDates1798100000000());
      await runUpInTransaction(new AddBudgetEntryDates1798100000000());
      await insertBudgetLine("", "");
      const none = { start_month: null, end_month: null, amount_changes: [] };
      expect(await budgetLineDates()).toEqual([none, none]);
    });

    it("keeps months real and in order, changes a list, and none on a linked line", async () => {
      await resetToMigrated(ds);
      // One month only is allowed: it starts and ends in it.
      await insertBudgetLine(", start_month, end_month", ", '2027-01', '2027-01'");
      await insertBudgetLine(", link_kind, end_month", ", 'housing', '2027-01'");
      await insertBudgetLine(", amount_changes", `, '[{"month":"2027-02","amount":1}]'`);
      const months = /CHK_budget_entries_months/;
      await expect(insertBudgetLine(", start_month", ", '2027-13'")).rejects.toThrow(months);
      await expect(insertBudgetLine(", end_month", ", '2027-1'")).rejects.toThrow(months);
      await expect(
        insertBudgetLine(", start_month, end_month", ", '2027-02', '2027-01'"),
      ).rejects.toThrow(months);
      await expect(insertBudgetLine(", amount_changes", ", '{}'")).rejects.toThrow(
        /CHK_budget_entries_amount_changes_array/,
      );
      await ds.query(`DELETE FROM budget_entries`);
      await expect(
        insertBudgetLine(
          ", link_kind, amount_changes",
          `, 'housing', '[{"month":"2027-02","amount":1}]'`,
        ),
      ).rejects.toThrow(/CHK_budget_entries_linked_no_amount_changes/);
    });

    it("down drops the columns", async () => {
      await resetToMigrated(ds);
      await runMigrationDown(new AddBudgetEntryDates1798100000000());
      expect(
        await ds.query(
          `SELECT column_name FROM information_schema.columns
            WHERE table_name = 'budget_entries'
              AND column_name IN ('start_month', 'end_month', 'amount_changes')`,
        ),
      ).toEqual([]);
    });
  });

  describe("AddBudgetEntryBills1798615000000 (yearly and one-off bills)", () => {
    const bills = `SELECT due_months, one_off FROM budget_entries ORDER BY name`;

    it("gives every line, existing and new, no months and no one-off mark, and up runs again", async () => {
      await resetToMigrated(ds);
      await runMigrationDown(new AddBudgetEntryBills1798615000000());
      await insertBudgetLine("", "");
      await runUpInTransaction(new AddBudgetEntryBills1798615000000());
      await runUpInTransaction(new AddBudgetEntryBills1798615000000());
      await insertBudgetLine("", "");
      const none = { due_months: [], one_off: false };
      expect(await ds.query(bills)).toEqual([none, none]);
    });

    it("keeps real months on yearly lines only, and a one-off whole", async () => {
      await resetToMigrated(ds);
      const year = ", frequency, due_months";
      const once = ", frequency, one_off, start_month, end_month";
      await insertBudgetLine(year, ", 'annual', '[3, 9]'");
      await insertBudgetLine(once, ", 'annual', true, '2027-01', '2027-08'");
      const months = /CHK_budget_entries_due_months"/;
      await expect(insertBudgetLine(year, ", 'annual', '[13]'")).rejects.toThrow(months);
      await expect(insertBudgetLine(year, ", 'annual', '{}'")).rejects.toThrow(months);
      const yearly = /CHK_budget_entries_due_months_yearly/;
      await expect(insertBudgetLine(year, ", 'monthly', '[3]'")).rejects.toThrow(yearly);
      await expect(
        insertBudgetLine(`${year}, link_kind`, ", 'annual', '[3]', 'housing'"),
      ).rejects.toThrow(yearly);
      const oneOff = /CHK_budget_entries_one_off/;
      for (const [columns, values] of [
        [once, ", 'monthly', true, '2027-01', '2027-08'"],
        [once, ", 'annual', true, NULL, '2027-08'"],
        [once, ", 'annual', true, '2027-01', NULL"],
        [`${once}, link_kind`, ", 'annual', true, '2027-01', '2027-08', 'housing'"],
        [
          `${once}, amount_changes`,
          `, 'annual', true, '2027-01', '2027-08', '[{"month":"2027-02","amount":1}]'`,
        ],
      ] as const) {
        await expect(insertBudgetLine(columns, values), values).rejects.toThrow(oneOff);
      }
    });

    it("down drops the columns", async () => {
      await resetToMigrated(ds);
      await runMigrationDown(new AddBudgetEntryBills1798615000000());
      await expect(ds.query(bills)).rejects.toThrow(/due_months/);
    });
  });

  describe("AddBudgetEntryPaymentDay1799030000000 (the day a cost is paid)", () => {
    const days = `SELECT payment_day FROM budget_entries ORDER BY name`;

    it("gives existing lines no day, runs again, and drops the column on the way down", async () => {
      await resetToMigrated(ds);
      await runMigrationDown(new AddBudgetEntryPaymentDay1799030000000());
      await expect(ds.query(days)).rejects.toThrow(/payment_day/);
      await insertBudgetLine("", "");
      await runUpInTransaction(new AddBudgetEntryPaymentDay1799030000000());
      await runUpInTransaction(new AddBudgetEntryPaymentDay1799030000000());
      expect(await ds.query(days)).toEqual([{ payment_day: null }]);
    });

    it("keeps 1 to 31 only", async () => {
      await resetToMigrated(ds);
      const day = ", frequency, payment_day";
      await insertBudgetLine(day, ", 'monthly', 1");
      await insertBudgetLine(day, ", 'annual', 31");
      for (const values of [", 'monthly', 0", ", 'monthly', 32"]) {
        await expect(insertBudgetLine(day, values), values).rejects.toThrow(
          /CHK_budget_entries_payment_day/,
        );
      }
    });
  });

  describe("AddPayDayAmount1798410000000 (pay typed as an amount per pay day)", () => {
    it("gives existing profiles no amount, runs again, and refuses one below zero", async () => {
      await resetToMigrated(ds);
      await runMigrationDown(new AddPayDayAmount1798410000000());
      await ds.query(`INSERT INTO user_profiles (user_id) VALUES ('u1')`);
      await runUpInTransaction(new AddPayDayAmount1798410000000());
      await runUpInTransaction(new AddPayDayAmount1798410000000());
      expect(await ds.query(`SELECT pay_day_amount FROM user_profiles`)).toEqual([
        { pay_day_amount: null },
      ]);
      // The most the API takes fits the column.
      await ds.query(`UPDATE user_profiles SET pay_day_amount = 100000000`);
      expect(await ds.query(`SELECT pay_day_amount FROM user_profiles`)).toEqual([
        { pay_day_amount: "100000000.00" },
      ]);
      await expect(ds.query(`UPDATE user_profiles SET pay_day_amount = -0.01`)).rejects.toThrow(
        /CHK_user_profiles_pay_day_amount/,
      );
    });

    it("down drops the amount and keeps the salary it set", async () => {
      await resetToMigrated(ds);
      await ds.query(
        `INSERT INTO user_profiles (user_id, annual_salary, pay_day_amount) VALUES ('u1', 27040, 520)`,
      );
      await runMigrationDown(new AddPayDayAmount1798410000000());
      expect(await ds.query(`SELECT annual_salary FROM user_profiles`)).toEqual([
        { annual_salary: "27040.00" },
      ]);
      await expect(ds.query(`SELECT pay_day_amount FROM user_profiles`)).rejects.toThrow(
        /pay_day_amount/,
      );
    });
  });

  describe("AddReceiptReads1798431000000", () => {
    const optIn = `INSERT INTO consents (user_id, kind, version) VALUES ('u1', 'ai_receipts', 'v')`;

    it("adds the log and the consent kind, and runs again", async () => {
      await resetToMigrated(ds);
      await runMigrationDown(new AddReceiptReads1798431000000());
      await expect(ds.query(optIn)).rejects.toThrow(/CHK_consents_kind/);
      await runUpInTransaction(new AddReceiptReads1798431000000());
      await runUpInTransaction(new AddReceiptReads1798431000000());
      await ds.query(optIn);
      await expect(
        ds.query(`INSERT INTO receipt_reads (user_id, outcome) VALUES ('u1', 'other')`),
      ).rejects.toThrow(/CHK_receipt_reads_outcome/);
    });

    it("down refuses while there is an opt-in or a logged read", async () => {
      await resetToMigrated(ds);
      for (const [insert, table] of [
        [optIn, "consents"],
        [`INSERT INTO receipt_reads (user_id, outcome) VALUES ('u1', 'read')`, "receipt_reads"],
      ] as const) {
        await ds.query(insert);
        await expect(runMigrationDown(new AddReceiptReads1798431000000())).rejects.toThrow(
          RECEIPT_READS_DOWN_REFUSAL,
        );
        await ds.query(`DELETE FROM "${table}"`);
      }
    });
  });

  describe("AddRetirementSpendingSteps1798500000000", () => {
    it("gives a saved plan no changes, and runs again", async () => {
      await resetToMigrated(ds);
      await runMigrationDown(new AddRetirementSpendingSteps1798500000000());
      await ds.query("INSERT INTO retirement_plans (user_id) VALUES ('u1')");
      await runUpInTransaction(new AddRetirementSpendingSteps1798500000000());
      await runUpInTransaction(new AddRetirementSpendingSteps1798500000000());
      expect(await ds.query("SELECT spending_steps FROM retirement_plans")).toEqual([
        { spending_steps: [] },
      ]);
    });

    it("down refuses while a plan holds a change", async () => {
      await resetToMigrated(ds);
      await ds.query(
        `INSERT INTO retirement_plans (user_id, spending_steps) VALUES ('u1', '[{"fromAge":75,"yearlyAmount":20000}]')`,
      );
      await expect(runMigrationDown(new AddRetirementSpendingSteps1798500000000())).rejects.toThrow(
        /holds saved spending changes/,
      );
      await ds.query("DELETE FROM retirement_plans");
    });
  });

  describe("AddRetirementFinalSalary1798560000000", () => {
    it("gives a saved plan none, and runs again", async () => {
      await resetToMigrated(ds);
      await runMigrationDown(new AddRetirementFinalSalary1798560000000());
      await ds.query("INSERT INTO retirement_plans (user_id) VALUES ('u1')");
      await runUpInTransaction(new AddRetirementFinalSalary1798560000000());
      await runUpInTransaction(new AddRetirementFinalSalary1798560000000());
      expect(await ds.query("SELECT final_salary_pensions FROM retirement_plans")).toEqual([
        { final_salary_pensions: [] },
      ]);
    });

    it("down refuses while a plan holds one", async () => {
      await resetToMigrated(ds);
      await ds.query(
        `INSERT INTO retirement_plans (user_id, final_salary_pensions) VALUES ('u1', '[{"fromAge":65,"yearlyAmount":10000,"risesWithPrices":true,"paidFromSalary":false}]')`,
      );
      await expect(runMigrationDown(new AddRetirementFinalSalary1798560000000())).rejects.toThrow(
        /holds saved final salary pensions/,
      );
      await ds.query("DELETE FROM retirement_plans");
    });
  });

  describe("AllowBusinessForAi1799400000000", () => {
    it("lets the business be shared, runs again, and still refuses an unknown set", async () => {
      await resetToMigrated(ds);
      await runMigrationDown(new AllowBusinessForAi1799400000000());
      await expect(insertAiDataAccess(["business"])).rejects.toThrow(
        /CHK_ai_data_access_data_sets/,
      );
      await runUpInTransaction(new AllowBusinessForAi1799400000000());
      await runUpInTransaction(new AllowBusinessForAi1799400000000());
      await insertAiDataAccess(["budget", "business"]);
      await expect(insertAiDataAccess(["receipts"], "user_ai_2")).rejects.toThrow(
        /CHK_ai_data_access_data_sets/,
      );
    });

    it("down stops sharing the business and keeps every other choice", async () => {
      await resetToMigrated(ds);
      await insertAiDataAccess(["budget", "business", "profile"], "user_ai_1");
      await insertAiDataAccess(["debt"], "user_ai_2");
      await runMigrationDown(new AllowBusinessForAi1799400000000());
      const shared = await ds.query(
        `SELECT "user_id", "data_sets", "version" FROM "ai_data_access" ORDER BY "user_id"`,
      );
      expect(shared).toEqual([
        { user_id: "user_ai_1", data_sets: ["budget", "profile"], version: 2 },
        { user_id: "user_ai_2", data_sets: ["debt"], version: 1 },
      ]);
    });
  });

  describe("AllowPayTwiceAMonth1798420000000", () => {
    it("takes pay twice a month, runs again, and still refuses an unknown frequency", async () => {
      await resetToMigrated(ds);
      await runMigrationDown(new AllowPayTwiceAMonth1798420000000());
      await ds.query(`INSERT INTO user_profiles (user_id, pay_frequency) VALUES ('u1', 'weekly')`);
      const toTwice = `UPDATE user_profiles SET pay_frequency = 'twice-monthly'`;
      await expect(ds.query(toTwice)).rejects.toThrow(/CHK_user_profiles_pay/);
      await runUpInTransaction(new AllowPayTwiceAMonth1798420000000());
      await runUpInTransaction(new AllowPayTwiceAMonth1798420000000());
      await ds.query(toTwice);
      await expect(ds.query(`UPDATE user_profiles SET pay_frequency = 'daily'`)).rejects.toThrow(
        /CHK_user_profiles_pay/,
      );
      await expect(ds.query(`UPDATE user_profiles SET hourly_rate = -1`)).rejects.toThrow(
        /CHK_user_profiles_pay/,
      );
    });

    it("down turns pay twice a month monthly, keeping the salary and no amount", async () => {
      await resetToMigrated(ds);
      await ds.query(
        `INSERT INTO user_profiles (user_id, pay_frequency, annual_salary, pay_day_amount)
         VALUES ('u1', 'twice-monthly', 24000, 1000), ('u2', 'weekly', 27040, 520)`,
      );
      await runMigrationDown(new AllowPayTwiceAMonth1798420000000());
      expect(
        await ds.query(
          `SELECT pay_frequency, annual_salary, pay_day_amount FROM user_profiles ORDER BY user_id`,
        ),
      ).toEqual([
        { pay_frequency: "monthly", annual_salary: "24000.00", pay_day_amount: null },
        { pay_frequency: "weekly", annual_salary: "27040.00", pay_day_amount: "520.00" },
      ]);
    });
  });

  const auditActions = async (): Promise<Array<string>> => {
    const rows: Array<{ action: string }> = await ds.query(
      "SELECT action FROM audit_events ORDER BY action",
    );
    return rows.map((r) => r.action);
  };

  const actionCheck = async (): Promise<string> => {
    const rows: Array<{ def: string }> = await ds.query(
      `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
          WHERE conname = 'CHK_audit_events_action'`,
    );
    return at(rows, 0)?.def ?? "";
  };

  const insertAction = (action: string): Promise<unknown> =>
    ds.query("INSERT INTO audit_events (user_id, action) VALUES ('u1', $1)", [action]);

  describe("AuditActionUserExported1795000000000 (BE-15, N3)", () => {
    const NAME = "AuditActionUserExported1795000000000";
    /** Undoes any migrations after this one, so this one is the last applied. */
    const undoLaterMigrations = async (): Promise<void> => {
      while ((await applied()).at(-1) !== NAME) {
        await ds.undoLastMigration();
      }
      expect(await applied()).not.toContain("AddRetirementPlan1795260000000");
      expect(await applied()).not.toContain("EncryptTaxReceipts1795200000000");
      expect(await applied()).not.toContain("AuditEventsDeleteAndTruncateGuards1795100000000");
      expect(await applied()).toContain(NAME);
    };

    it("up allows user.exported and still rejects actions outside the list", async () => {
      await resetToMigrated(ds);
      await insertAction("user.exported");
      await expect(insertAction("made.up")).rejects.toThrow(/CHK_audit_events_action/);
    });

    it("down with no user.exported rows restores the seven-value check", async () => {
      await resetToMigrated(ds);
      await insertAction("financial_data.reset");
      await undoLaterMigrations();
      await ds.undoLastMigration();
      expect(await applied()).not.toContain(NAME);
      expect(await actionCheck()).not.toContain("user.exported");
      await expect(insertAction("user.exported")).rejects.toThrow(/CHK_audit_events_action/);
      expect(await auditActions()).toEqual(["financial_data.reset"]);
    });

    it("down is refused while a user.exported row exists, and changes nothing", async () => {
      await resetToMigrated(ds);
      await insertAction("user.exported");
      await insertAction("account.deleted");
      await undoLaterMigrations();
      await expect(ds.undoLastMigration()).rejects.toThrow(
        "audit_events contains user.exported rows; export or archive them before reverting",
      );
      expect(await applied()).toContain(NAME);
      expect(await actionCheck()).toContain("user.exported");
      expect(await auditActions()).toEqual(["account.deleted", "user.exported"]);
      await insertAction("user.exported");
    });

    it("up runs again after down, and is idempotent", async () => {
      await resetToMigrated(ds);
      await undoLaterMigrations();
      await ds.undoLastMigration();
      await ds.runMigrations();
      expect(await applied()).toContain(NAME);
      await expect(runUpInTransaction(new AuditActionUserExported1795000000000())).resolves.toBe(
        undefined,
      );
      await insertAction("user.exported");
    });
  });

  const deleteWithReason = (reason: string): Promise<unknown> =>
    ds.transaction(async (manager) => {
      await manager.query("SELECT set_config('flump.audit_delete', $1, true)", [reason]);
      await manager.query("DELETE FROM audit_events");
    });

  const guardFunctions = async (): Promise<Array<string>> => {
    const rows: Array<{ proname: string }> = await ds.query(
      `SELECT proname FROM pg_proc
          WHERE proname IN ('audit_events_guard_delete', 'audit_events_refuse_truncate')
          ORDER BY proname`,
    );
    return rows.map((r) => r.proname);
  };

  const triggers = async (): Promise<Array<string>> => {
    const rows: Array<{ tgname: string }> = await ds.query(
      `SELECT tgname FROM pg_trigger
          WHERE tgrelid = 'audit_events'::regclass AND NOT tgisinternal ORDER BY tgname`,
    );
    return rows.map((r) => r.tgname);
  };

  const auditCount = async (): Promise<number> => {
    const rows: Array<{ n: number }> = await ds.query(
      "SELECT count(*)::int AS n FROM audit_events",
    );
    return Number(at(rows, 0)?.n);
  };

  describe("AuditEventsDeleteAndTruncateGuards1795100000000 (SEC-F, S10)", () => {
    const NAME = "AuditEventsDeleteAndTruncateGuards1795100000000";
    const insertAction = (action: string): Promise<unknown> =>
      ds.query("INSERT INTO audit_events (user_id, action) VALUES ('u1', $1)", [action]);

    it("up refuses TRUNCATE and an undeclared DELETE, and keeps the UPDATE refusal", async () => {
      await resetToMigrated(ds);
      expect(await triggers()).toEqual([
        "TRG_audit_events_append_only",
        "TRG_audit_events_guard_delete",
        "TRG_audit_events_no_truncate",
      ]);
      await insertAction("account.deleted");
      await expect(ds.query("TRUNCATE audit_events")).rejects.toThrow(/cannot be truncated/);
      await expect(ds.query("DELETE FROM audit_events")).rejects.toThrow(
        /deleted only by retention or erasure/,
      );
      await expect(deleteWithReason("anything else")).rejects.toThrow(
        /deleted only by retention or erasure/,
      );
      await expect(ds.query("UPDATE audit_events SET action = action")).rejects.toThrow(
        /append-only/,
      );
      expect(await auditCount()).toBe(1);
    });

    it("audit_events has no foreign key, so no delete elsewhere can cascade into it", async () => {
      await resetToMigrated(ds);
      const rows: Array<unknown> = await ds.query(
        `SELECT conname FROM pg_constraint
          WHERE contype = 'f' AND 'audit_events'::regclass IN (conrelid, confrelid)`,
      );
      expect(rows).toEqual([]);
    });

    it.each(["retention", "erasure"])(
      "a transaction that declares %s may delete",
      async (reason) => {
        await resetToMigrated(ds);
        await insertAction("account.deleted");
        await deleteWithReason(reason);
        expect(await auditCount()).toBe(0);
      },
    );

    it("down removes only the two guards and keeps every audit row; up is repeatable", async () => {
      await resetToMigrated(ds);
      await insertAction("account.deleted");
      await insertAction("user.exported");
      while ((await applied()).includes(NAME)) {
        await ds.undoLastMigration();
      }
      expect(await applied()).not.toContain(NAME);
      expect(await triggers()).toEqual(["TRG_audit_events_append_only"]);
      expect(await guardFunctions()).toEqual([]);
      expect(await auditCount()).toBe(2);
      await ds.runMigrations();
      expect(await applied()).toContain(NAME);
      await expect(
        runUpInTransaction(new AuditEventsDeleteAndTruncateGuards1795100000000()),
      ).resolves.toBe(undefined);
      expect(await triggers()).toHaveLength(3);
      expect(await guardFunctions()).toHaveLength(2);
      expect(await auditCount()).toBe(2);
    });
  });

  const newColumns = (): Promise<Array<unknown>> =>
    ds.query(
      `SELECT column_name, data_type, is_nullable FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'accounts'
            AND column_name IN ('account_subtype', 'credit_limit', 'promo_zero_percent_until')
          ORDER BY column_name`,
    );

  describe("AddAccountSubtypeCreditLimitAndPromo1795300000000 (UX Batch D)", () => {
    const NAME = "AddAccountSubtypeCreditLimitAndPromo1795300000000";
    const insertAccount = (): Promise<unknown> =>
      ds.query(
        `INSERT INTO accounts (user_id, name, type, balance, currency)
         VALUES ('u1', 'Card', 'Credit Card', -250, 'GBP')`,
      );

    it("adds three nullable columns and leaves existing rows unset", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await insertAccount();
      await ds.runMigrations();
      expect(await applied()).toContain(NAME);
      expect(await newColumns()).toEqual([
        { column_name: "account_subtype", data_type: "character varying", is_nullable: "YES" },
        { column_name: "credit_limit", data_type: "numeric", is_nullable: "YES" },
        { column_name: "promo_zero_percent_until", data_type: "date", is_nullable: "YES" },
      ]);
      expect(
        await ds.query(
          "SELECT account_subtype, credit_limit, promo_zero_percent_until FROM accounts",
        ),
      ).toEqual([{ account_subtype: null, credit_limit: null, promo_zero_percent_until: null }]);
    });

    it("is idempotent when the columns already exist", async () => {
      await resetToMigrated(ds);
      await expect(
        runUpInTransaction(new AddAccountSubtypeCreditLimitAndPromo1795300000000()),
      ).resolves.toBe(undefined);
      expect(await newColumns()).toHaveLength(3);
    });

    it("down drops the columns while no account holds a value, and up runs again", async () => {
      await resetToMigrated(ds);
      await insertAccount();
      await undoThrough(NAME);
      expect(await newColumns()).toEqual([]);
      expect(await ds.query("SELECT count(*)::int AS n FROM accounts")).toEqual([{ n: 1 }]);
      await ds.runMigrations();
      expect(await newColumns()).toHaveLength(3);
    });

    it("down is refused while a saved value exists, and changes nothing", async () => {
      await resetToMigrated(ds);
      await insertAccount();
      await ds.query("UPDATE accounts SET credit_limit = 3000");
      // Undo the newer migrations first, so undoing the last one is this one.
      while ((await applied()).at(-1) !== NAME) {
        await ds.undoLastMigration();
      }
      await expect(ds.undoLastMigration()).rejects.toThrow(SUBTYPE_DOWN_REFUSAL);
      expect(await applied()).toContain(NAME);
      expect(await newColumns()).toHaveLength(3);
      expect(await ds.query("SELECT credit_limit FROM accounts")).toEqual([
        { credit_limit: "3000.00" },
      ]);
    });
  });
  const insertEntry = (): Promise<unknown> =>
    ds.query(
      `INSERT INTO budget_entries (user_id, category, name, amount)
         VALUES ('u1', 'housing', 'Rent', 1200)`,
    );

  const jointColumns = (): Promise<Array<unknown>> =>
    ds.query(
      `SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'budget_entries'
            AND column_name IN ('ownership', 'share_percent')
          ORDER BY column_name`,
    );

  describe("AddBudgetEntryJointShare1795350000000 (E34 C1)", () => {
    const NAME = "AddBudgetEntryJointShare1795350000000";

    it("adds ownership (sole) and a nullable share, and existing rows stay sole", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await insertEntry();
      await ds.runMigrations();
      expect(await applied()).toContain(NAME);
      expect(await jointColumns()).toEqual([
        {
          column_name: "ownership",
          data_type: "character varying",
          is_nullable: "NO",
          column_default: "'sole'::character varying",
        },
        {
          column_name: "share_percent",
          data_type: "smallint",
          is_nullable: "YES",
          column_default: null,
        },
      ]);
      expect(await ds.query("SELECT ownership, share_percent, amount FROM budget_entries")).toEqual(
        [{ ownership: "sole", share_percent: null, amount: "1200.00" }],
      );
    });

    it("refuses an unknown ownership and a share outside 1 to 100", async () => {
      await resetToMigrated(ds);
      await insertEntry();
      await expect(ds.query("UPDATE budget_entries SET ownership = 'shared'")).rejects.toThrow(
        /CHK_budget_entries_ownership/,
      );
      await expect(ds.query("UPDATE budget_entries SET share_percent = 0")).rejects.toThrow(
        /CHK_budget_entries_share_percent/,
      );
      await expect(ds.query("UPDATE budget_entries SET share_percent = 101")).rejects.toThrow(
        /CHK_budget_entries_share_percent/,
      );
    });

    it("is idempotent when the columns already exist", async () => {
      await resetToMigrated(ds);
      await expect(runUpInTransaction(new AddBudgetEntryJointShare1795350000000())).resolves.toBe(
        undefined,
      );
      expect(await jointColumns()).toHaveLength(2);
    });

    it("down drops the columns while every entry is sole, and up runs again", async () => {
      await resetToMigrated(ds);
      await insertEntry();
      await undoThrough(NAME);
      expect(await jointColumns()).toEqual([]);
      await ds.runMigrations();
      expect(await jointColumns()).toHaveLength(2);
    });

    it("down is refused while an entry is joint, and changes nothing", async () => {
      await resetToMigrated(ds);
      await insertEntry();
      await ds.query("UPDATE budget_entries SET ownership = 'joint', share_percent = 50");
      while ((await applied()).at(-1) !== NAME) {
        await ds.undoLastMigration();
      }
      await expect(ds.undoLastMigration()).rejects.toThrow(BUDGET_JOINT_DOWN_REFUSAL);
      expect(await applied()).toContain(NAME);
      expect(await ds.query("SELECT ownership, share_percent FROM budget_entries")).toEqual([
        { ownership: "joint", share_percent: 50 },
      ]);
    });
  });
  const rows = (): Promise<Array<unknown>> =>
    ds.query(
      "SELECT user_id, dashboard_widget_order, dashboard_widgets FROM user_profiles ORDER BY user_id",
    );

  describe("ClearUnchosenSectionOrder1795500000000 (home section order)", () => {
    const NAME = "ClearUnchosenSectionOrder1795500000000";

    it("up clears every saved section order and nothing else", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await ds.query(
        `INSERT INTO user_profiles (user_id, dashboard_widget_order, dashboard_widgets) VALUES
           ('u1', 'accounts,budget,savings', 'accounts,budget'),
           ('u2', NULL, 'tax')`,
      );
      await ds.runMigrations();
      expect(await applied()).toContain(NAME);
      expect(await rows()).toEqual([
        { user_id: "u1", dashboard_widget_order: null, dashboard_widgets: "accounts,budget" },
        { user_id: "u2", dashboard_widget_order: null, dashboard_widgets: "tax" },
      ]);
    });

    it("a re-run once recorded (a second instance in a rolling deploy) keeps orders chosen since", async () => {
      await resetToMigrated(ds);
      expect(await applied()).toContain(NAME);
      await ds.query(
        `INSERT INTO user_profiles (user_id, dashboard_widget_order) VALUES ('u1', 'tax,debt')`,
      );
      await runUpInTransaction(new ClearUnchosenSectionOrder1795500000000());
      expect(await rows()).toEqual([
        { user_id: "u1", dashboard_widget_order: "tax,debt", dashboard_widgets: null },
      ]);
    });

    it("down restores nothing and keeps orders chosen since", async () => {
      await resetToMigrated(ds);
      await ds.query(
        `INSERT INTO user_profiles (user_id, dashboard_widget_order) VALUES ('u1', 'tax,debt')`,
      );
      await undoThrough(NAME);
      expect(await applied()).not.toContain(NAME);
      expect(await rows()).toEqual([
        { user_id: "u1", dashboard_widget_order: "tax,debt", dashboard_widgets: null },
      ]);
    });
  });

  /** Each profile's stored page list, by user. */
  const enabledPagesByUser = async (): Promise<Record<string, string | null>> => {
    const found: Array<{ user_id: string; enabled_pages: string | null }> = await ds.query(
      "SELECT user_id, enabled_pages FROM user_profiles ORDER BY user_id",
    );
    return Object.fromEntries(found.map((row) => [row.user_id, row.enabled_pages]));
  };
  const addAccountOfKind = (user: string, subtype: string) =>
    ds.query(
      `INSERT INTO accounts (user_id, name, type, balance, currency, account_subtype)
       VALUES ($1, 'Acc', 'Mortgage', -100, 'GBP', $2)`,
      [user, subtype],
    );

  describe("AddLandlordAndInvoicingSwitches1797500100000 (section switches, 16 Dec 2026)", () => {
    const NAME = "AddLandlordAndInvoicingSwitches1797500100000";

    it("turns each switch on for those who used it, writing default lists out first", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await ds.query(
        `INSERT INTO user_profiles (user_id, employment_type, has_rental_income, enabled_pages) VALUES
           ('a-self', 'self-employed', false, NULL),
           ('b-tax', 'employed', false, 'accounts,tax'),
           ('c-rent', 'employed', true, ''),
           ('d-btl', 'employed', false, 'accounts,mortgage'),
           ('e-let', 'employed', false, 'accounts'),
           ('f-none', 'employed', false, 'accounts,budget'),
           ('g-both', 'self-employed', true, 'accounts,invoicing'),
           ('h-home', 'employed', false, 'accounts'),
           ('i-retired', 'self-employed', false, 'forecast'),
           ('j-retired-mixed', 'self-employed', false, 'forecast,accounts')`,
      );
      await addAccountOfKind("d-btl", "btl_mortgage");
      await addAccountOfKind("e-let", "rental");
      await addAccountOfKind("h-home", "residential_mortgage");
      await ds.runMigrations();
      expect(await applied()).toContain(NAME);
      expect(await enabledPagesByUser()).toEqual({
        // NULL is the API's default list: written out, then the key.
        "a-self": "accounts,budget,savings,pension,mortgage,invoicing",
        "b-tax": "accounts,tax,invoicing",
        // An empty list is the apps' default list, with debt.
        "c-rent": "accounts,budget,debt,savings,pension,mortgage,landlord",
        "d-btl": "accounts,mortgage,landlord",
        "e-let": "accounts,landlord",
        "f-none": "accounts,budget",
        // Invoicing already there: only landlord is added.
        "g-both": "accounts,invoicing,landlord",
        // A home mortgage is not buy to let.
        "h-home": "accounts",
        // Only retired keys: the apps read it as the defaults (the API drops `forecast`), so the
        // defaults are written out, without the retired key, before the switch.
        "i-retired": "accounts,budget,debt,savings,pension,mortgage,invoicing",
        // A known page beside the retired key: the list is the person's own, kept as it was.
        "j-retired-mixed": "forecast,accounts,invoicing",
      });
    });

    it("marks as seen the intros of the sections each set-up profile already has on", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await ds.query(
        `INSERT INTO user_profiles
           (user_id, employment_type, has_rental_income, enabled_pages, onboarding_completed, intros_seen)
         VALUES
           ('a-defaults', 'employed', false, NULL, true, '{}'),
           ('b-empty', 'employed', false, '', true, '{tour}'),
           ('c-all', 'self-employed', true, 'accounts,tax,mortgage', true, '{tour,tax}'),
           ('d-none', 'employed', false, 'accounts,budget', true, '{}'),
           ('e-new', 'self-employed', true, NULL, false, '{tour}'),
           ('f-retired', 'employed', false, 'forecast', true, '{}')`,
      );
      await ds.runMigrations();
      const found: Array<{ user_id: string; intros_seen: Array<string> }> = await ds.query(
        "SELECT user_id, intros_seen FROM user_profiles ORDER BY user_id",
      );
      expect(Object.fromEntries(found.map((row) => [row.user_id, row.intros_seen]))).toEqual({
        // The default lists hold mortgage.
        "a-defaults": ["mortgage"],
        "b-empty": ["tour", "mortgage"],
        // Tax was on already; invoicing and landlord came from the carry-over. Each once.
        "c-all": ["tour", "tax", "mortgage", "landlord", "invoicing"],
        "d-none": [],
        // Set-up not finished: the intros are still theirs to see.
        "e-new": ["tour"],
        // Only a retired key reads as the defaults, mortgage included.
        "f-retired": ["mortgage"],
      });
    });

    it("a re-run once recorded keeps a switch turned off since", async () => {
      await resetToMigrated(ds);
      expect(await applied()).toContain(NAME);
      await ds.query(
        `INSERT INTO user_profiles (user_id, employment_type, enabled_pages)
         VALUES ('u1', 'self-employed', 'accounts')`,
      );
      await runUpInTransaction(new AddLandlordAndInvoicingSwitches1797500100000());
      expect(await enabledPagesByUser()).toEqual({ u1: "accounts" });
    });

    it("down removes nothing", async () => {
      await resetToMigrated(ds);
      await ds.query(
        `INSERT INTO user_profiles (user_id, enabled_pages) VALUES ('u1', 'accounts,invoicing,landlord')`,
      );
      await undoThrough(NAME);
      expect(await applied()).not.toContain(NAME);
      expect(await enabledPagesByUser()).toEqual({ u1: "accounts,invoicing,landlord" });
    });
  });

  describe("SavingsRowsNotEssential1795450000000 (owner item 28)", () => {
    const NAME = "SavingsRowsNotEssential1795450000000";
    const rows = (): Promise<Array<unknown>> =>
      ds.query("SELECT category, name, is_income, is_essential FROM budget_entries ORDER BY name");

    it("clears the flag on savings spending rows only, and a second run changes nothing", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await ds.query(
        `INSERT INTO budget_entries (user_id, category, name, amount, is_income, is_essential) VALUES
           ('u1', 'savings', 'Emergency fund', 200, false, true),
           ('u1', 'savings', 'Interest', 10, true, true),
           ('u1', 'housing', 'Rent', 1200, false, true),
           ('u1', 'expenses', 'Takeaways', 50, false, false)`,
      );
      await ds.runMigrations();
      expect(await applied()).toContain(NAME);
      const after = [
        { category: "savings", name: "Emergency fund", is_income: false, is_essential: false },
        { category: "savings", name: "Interest", is_income: true, is_essential: true },
        { category: "housing", name: "Rent", is_income: false, is_essential: true },
        { category: "expenses", name: "Takeaways", is_income: false, is_essential: false },
      ].sort((a, b) => a.name.localeCompare(b.name));
      expect(await rows()).toEqual(after);
      await runUpInTransaction(new SavingsRowsNotEssential1795450000000());
      expect(await rows()).toEqual(after);
    });
  });

  describe("AddBudgetEntryLinkKind1795440000000 (owner items 7 and 33b)", () => {
    const NAME = "AddBudgetEntryLinkKind1795440000000";
    const insert = (name: string, linkKind: string | null): Promise<unknown> =>
      ds.query(
        `INSERT INTO budget_entries (user_id, category, name, amount, is_income, is_essential, link_kind)
         VALUES ('u1', 'income', $1, 0, true, true, $2)`,
        [name, linkKind],
      );

    it("allows the two kinds once per user, and a second run changes nothing", async () => {
      await resetToMigrated(ds);
      expect(await applied()).toContain(NAME);
      await insert("Take-home pay", "take_home");
      await insert("Rent", "housing");
      await insert("Child benefit", null);
      await insert("Bonus", null);
      // One line per user per fact.
      await expect(insert("Second take-home", "take_home")).rejects.toThrow(/unique|duplicate/i);
      // Only the two kinds.
      await expect(insert("Other", "pension")).rejects.toThrow(/check constraint/i);
      await runUpInTransaction(new AddBudgetEntryLinkKind1795440000000());
      const rows: Array<{ n: string }> = await ds.query(
        "SELECT count(*)::text AS n FROM budget_entries WHERE link_kind IS NOT NULL",
      );
      expect(rows[0]?.n).toBe("2");
    });

    it("refuses to revert while a line is linked, and reverts once none is", async () => {
      await resetToMigrated(ds);
      await undoThrough("WidenPensionPercentPrecision1795460000000");
      await undoThrough("SavingsRowsNotEssential1795450000000");
      await insert("Take-home pay", "take_home");
      await expect(ds.undoLastMigration()).rejects.toThrow(LINK_KIND_DOWN_REFUSAL);
      expect(await applied()).toContain(NAME);
      await ds.query("UPDATE budget_entries SET link_kind = NULL");
      await ds.undoLastMigration();
      expect(await applied()).not.toContain(NAME);
      const cols: Array<unknown> = await ds.query(
        "SELECT 1 FROM information_schema.columns WHERE table_name = 'budget_entries' AND column_name = 'link_kind'",
      );
      expect(cols).toEqual([]);
    });
  });

  const rates = (): Promise<Array<unknown>> =>
    ds.query(
      "SELECT pension_percent::text AS own, pension_employer_percent::text AS employer FROM user_profiles",
    );

  describe("WidenPensionPercentPrecision1795460000000 (owner item B)", () => {
    const NAME = "WidenPensionPercentPrecision1795460000000";

    it("keeps four decimal places, and a second run changes nothing", async () => {
      await resetToMigrated(ds);
      expect(await applied()).toContain(NAME);
      // £100 a month on £37,260: 1,200 / 37,260 = 3.2206% to four places.
      await ds.query(
        "INSERT INTO user_profiles (user_id, pension_percent, pension_employer_percent) VALUES ('u1', 3.2206, 100)",
      );
      expect(await rates()).toEqual([{ own: "3.2206", employer: "100.0000" }]);
      await runUpInTransaction(new WidenPensionPercentPrecision1795460000000());
      expect(await rates()).toEqual([{ own: "3.2206", employer: "100.0000" }]);
    });

    it("rounds back to two places on revert", async () => {
      await resetToMigrated(ds);
      await ds.query(
        "INSERT INTO user_profiles (user_id, pension_percent, pension_employer_percent) VALUES ('u1', 3.2206, 4.005)",
      );
      await undoThrough(NAME);
      // round(3.2206, 2) = 3.22; round(4.005, 2) = 4.01 (half away from zero).
      expect(await rates()).toEqual([{ own: "3.22", employer: "4.01" }]);
    });
  });

  // DropWellbeingAnswers1795760000000 removes both again; these tests check the add on its own.
  const toBeforeDrop = () => undoThrough("DropWellbeingAnswers1795760000000");

  describe("AddWellbeingAnswers1795740000000 (E35 W5)", () => {
    const NAME = "AddWellbeingAnswers1795740000000";

    it("defaults the switch on, refuses an unknown feeling and a second row for a quarter", async () => {
      await resetToMigrated(ds);
      await toBeforeDrop();
      expect(await applied()).toContain(NAME);
      await ds.query("INSERT INTO user_profiles (user_id) VALUES ('u1')");
      expect(await ds.query("SELECT wellbeing_questions AS on FROM user_profiles")).toEqual([
        { on: true },
      ]);
      await ds.query(
        "INSERT INTO wellbeing_answers (user_id, quarter, feeling, worse_text) VALUES ('u1', '2026-10-01', NULL, NULL)",
      );
      await expect(
        ds.query(
          "INSERT INTO wellbeing_answers (user_id, quarter, feeling) VALUES ('u1', '2027-01-01', 'fine')",
        ),
      ).rejects.toThrow(/CHK_wellbeing_answers_feeling/);
      await expect(
        ds.query(
          "INSERT INTO wellbeing_answers (user_id, quarter, feeling) VALUES ('u1', '2026-10-01', 'more_worried')",
        ),
      ).rejects.toThrow(/duplicate key/);
    });

    it("refuses to revert while answers are stored or anyone switched off, then reverts", async () => {
      await resetToMigrated(ds);
      await toBeforeDrop();
      await ds.query(
        "INSERT INTO user_profiles (user_id, wellbeing_questions) VALUES ('u1', false)",
      );
      await ds.query(
        "INSERT INTO wellbeing_answers (user_id, quarter) VALUES ('u2', '2026-10-01')",
      );
      await expect(undoThrough(NAME)).rejects.toThrow(/wellbeing_answers has rows/);
      await ds.query("DELETE FROM wellbeing_answers");
      await expect(undoThrough(NAME)).rejects.toThrow(/switched off/);
      await ds.query("UPDATE user_profiles SET wellbeing_questions = true");
      await undoThrough(NAME);
      expect(await tables()).not.toContain("wellbeing_answers");
      expect(
        await ds.query(
          "SELECT column_name FROM information_schema.columns WHERE table_name = 'user_profiles' AND column_name = 'wellbeing_questions'",
        ),
      ).toEqual([]);
    });
  });

  // The table's columns and every constraint (with its definition), and the switch column with
  // its default: what AddWellbeingAnswers made and what this migration's down() must make again.
  const wellbeingShape = async (): Promise<unknown> => ({
    columns: await ds.query(
      `SELECT table_name, column_name, data_type, character_maximum_length, is_nullable, column_default
         FROM information_schema.columns
         WHERE table_schema = 'public'
           AND (table_name = 'wellbeing_answers' OR (table_name = 'user_profiles' AND column_name = 'wellbeing_questions'))
         ORDER BY table_name, column_name`,
    ),
    constraints: await ds.query(
      `SELECT conname, contype, pg_get_constraintdef(oid) AS def FROM pg_constraint
         WHERE conrelid = 'wellbeing_answers'::regclass ORDER BY conname`,
    ),
  });

  const switchColumn = (): Promise<Array<unknown>> =>
    ds.query(
      "SELECT column_name FROM information_schema.columns WHERE table_name = 'user_profiles' AND column_name = 'wellbeing_questions'",
    );

  describe("DropWellbeingAnswers1795760000000 (wellbeing questions removed, 28 Nov 2026)", () => {
    const NAME = "DropWellbeingAnswers1795760000000";

    it("drops the table with its stored answers and the switch column", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await ds.query(
        "INSERT INTO user_profiles (user_id, wellbeing_questions) VALUES ('u1', false)",
      );
      await ds.query(
        "INSERT INTO wellbeing_answers (user_id, quarter, feeling, worse_text) VALUES ('u1', '2026-10-01', 'more_worried', 'Sample answer')",
      );
      await ds.runMigrations();
      expect(await applied()).toContain(NAME);
      expect(await tables()).not.toContain("wellbeing_answers");
      expect(await switchColumn()).toEqual([]);
      // The profile itself stays.
      expect(await ds.query("SELECT user_id FROM user_profiles")).toEqual([{ user_id: "u1" }]);
    });

    it("down recreates the empty structure exactly as the add migration made it", async () => {
      await resetToMigrated(ds);
      // Back to before AddWellbeingAnswers (its down needs the table empty and the switch on),
      // then its up on its own: the shape the add migration makes.
      await undoThrough("AddWellbeingAnswers1795740000000");
      await runUpInTransaction(new AddWellbeingAnswers1795740000000());
      const madeByAdd = await wellbeingShape();
      expect(JSON.stringify(madeByAdd)).toContain("CHK_wellbeing_answers_feeling");
      await ds.query(
        "INSERT INTO wellbeing_answers (user_id, quarter) VALUES ('u1', '2026-10-01')",
      );
      await runUpInTransaction(new DropWellbeingAnswers1795760000000());
      expect(await tables()).not.toContain("wellbeing_answers");
      await runMigrationDown(new DropWellbeingAnswers1795760000000());
      expect(await wellbeingShape()).toEqual(madeByAdd);
      // Nothing comes back: the answers were deleted, not set aside.
      expect(await ds.query("SELECT count(*)::int AS n FROM wellbeing_answers")).toEqual([
        { n: 0 },
      ]);
      await expect(
        ds.query(
          "INSERT INTO wellbeing_answers (user_id, quarter, feeling) VALUES ('u1', '2027-01-01', 'fine')",
        ),
      ).rejects.toThrow(/CHK_wellbeing_answers_feeling/);
      await ds.query("INSERT INTO user_profiles (user_id) VALUES ('u2')");
      expect(await ds.query("SELECT wellbeing_questions AS on FROM user_profiles")).toEqual([
        { on: true },
      ]);
    });

    it("up and down are idempotent", async () => {
      await resetToMigrated(ds);
      await runUpInTransaction(new DropWellbeingAnswers1795760000000());
      expect(await tables()).not.toContain("wellbeing_answers");
      await undoThrough(NAME);
      await runMigrationDown(new DropWellbeingAnswers1795760000000());
      expect(await tables()).toContain("wellbeing_answers");
      expect(await switchColumn()).toEqual([{ column_name: "wellbeing_questions" }]);
    });
  });

  describe("DropBankConnectionInstitutionName1795790000000 (E36 decision D2)", () => {
    const NAME = "DropBankConnectionInstitutionName1795790000000";

    it("drops the column when every stored name is what the lookup gives back", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      // Each is what the API now derives: the known name of the lowercase id, else the id itself.
      await insertNamed("u1", "monzo", "Monzo Bank");
      await insertNamed("u2", "Starling", "Starling Bank", "token");
      await insertNamed("u4", "acme", "acme");
      await ds.runMigrations();
      expect(await applied()).toContain(NAME);
      expect(await nameColumn()).toEqual([]);
      expect(await ds.query("SELECT count(*)::int AS n FROM bank_connections")).toEqual([{ n: 3 }]);
    });

    // Staging, 10 Dec 2026: three rows demo mode wrote before 10 Nov made up() refuse at boot.
    it("drops the column over names demo mode wrote, matched by the exact id", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await insertNamed("u1", "monzo", "Monzo Bank (Demo)");
      await insertNamed("u2", "starling", "Starling Bank (Demo)");
      await insertNamed("u3", "revolut", "Revolut (Demo)");
      await insertNamed("u4", "barclays", "Barclays Bank");
      // Demo mode's fallback for an id not in its list.
      await insertNamed("u5", "acme", "External Bank (Demo)");
      await ds.runMigrations();
      expect(await applied()).toContain(NAME);
      expect(await nameColumn()).toEqual([]);
    });

    it("refuses a demo name stored against another id or another case of the id", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await insertNamed("u1", "monzo", "Revolut (Demo)");
      // Demo mode looked the id up as given, so "MONZO" got the fallback, never Monzo's name.
      await insertNamed("u2", "MONZO", "Monzo Bank (Demo)");
      await insertNamed("u3", "revolut", "Revolut (Demo)");
      const up = runUpInTransaction(new DropBankConnectionInstitutionName1795790000000());
      await expect(up).rejects.toThrow("refused: 2 of 3 bank_connections rows");
      expect(await nameColumn()).toEqual([{ is_nullable: "NO", data_type: "character varying" }]);
    });

    it("refuses, with counts and no names, when a stored name differs, and changes nothing", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await insertNamed("u1", "monzo", "Monzo Bank");
      await insertNamed("u2", "starling", "My joint account");
      // Connect once wrote "External Bank" for an unknown id by token; the API would show the id.
      await insertNamed("u3", "acme", "External Bank", "token");
      const up = runUpInTransaction(new DropBankConnectionInstitutionName1795790000000());
      await expect(up).rejects.toThrow("refused: 2 of 3 bank_connections rows");
      await expect(up).rejects.not.toThrow("My joint account");
      expect(await nameColumn()).toEqual([{ is_nullable: "NO", data_type: "character varying" }]);
      expect(await names()).toEqual([
        { user_id: "u1", institution_id: "monzo", institution_name: "Monzo Bank" },
        { user_id: "u2", institution_id: "starling", institution_name: "My joint account" },
        { user_id: "u3", institution_id: "acme", institution_name: "External Bank" },
      ]);
    });

    it("down re-adds the column NOT NULL and fills it from the frozen lookup; both are idempotent", async () => {
      await resetToMigrated(ds);
      await ds.query(
        `INSERT INTO bank_connections (user_id, institution_id, auth_type) VALUES
         ('u1', 'MONZO', 'oauth'), ('u2', 'acme', 'token'), ('u3', 'acme', 'oauth')`,
      );
      await runUpInTransaction(new DropBankConnectionInstitutionName1795790000000());
      await undoThrough(NAME);
      await runMigrationDown(new DropBankConnectionInstitutionName1795790000000());
      expect(await nameColumn()).toEqual([{ is_nullable: "NO", data_type: "character varying" }]);
      expect(await names()).toEqual([
        { user_id: "u1", institution_id: "MONZO", institution_name: "Monzo Bank" },
        { user_id: "u2", institution_id: "acme", institution_name: "acme" },
        { user_id: "u3", institution_id: "acme", institution_name: "acme" },
      ]);
      // What down restored passes up's check, so the round trip loses nothing.
      await ds.runMigrations();
      expect(await nameColumn()).toEqual([]);
    });
  });

  describe("CheckInStartedRows1795650000000 (CH-3, Continue check-in)", () => {
    const NAME = "CheckInStartedRows1795650000000";
    const rows = (): Promise<Array<unknown>> =>
      ds.query(
        `SELECT month, completed_at IS NOT NULL AS done FROM snapshot_checkins ORDER BY month`,
      );

    it("lets a started row leave completed_at empty, and a finished row still gets one", async () => {
      await resetToMigrated(ds);
      expect(await applied()).toContain(NAME);
      await ds.query(
        `INSERT INTO snapshot_checkins (user_id, month, completed_at) VALUES ('u1', '2026-11', NULL)`,
      );
      await ds.query(`INSERT INTO snapshot_checkins (user_id, month) VALUES ('u1', '2026-10')`);
      expect(await rows()).toEqual([
        { month: "2026-10", done: true },
        { month: "2026-11", done: false },
      ]);
    });

    it("drops started rows on revert and makes completed_at required again", async () => {
      await resetToMigrated(ds);
      await ds.query(
        `INSERT INTO snapshot_checkins (user_id, month, completed_at) VALUES ('u1', '2026-11', NULL)`,
      );
      await ds.query(`INSERT INTO snapshot_checkins (user_id, month) VALUES ('u1', '2026-10')`);
      await undoThrough(NAME);
      expect(await rows()).toEqual([{ month: "2026-10", done: true }]);
      await expect(
        ds.query(
          `INSERT INTO snapshot_checkins (user_id, month, completed_at) VALUES ('u1', '2026-09', NULL)`,
        ),
      ).rejects.toThrow(/not-null|null value/);
    });
  });

  const answers = (): Promise<Array<unknown>> =>
    ds.query(
      `SELECT user_id, pension_percent::text AS own, pension_employer_percent::text AS employer,
                is_salary_sacrifice AS sacrifice
         FROM user_profiles ORDER BY user_id`,
    );

  describe("PensionAnswersNullable1795480000000 (slice 6, owner decision 3)", () => {
    const NAME = "PensionAnswersNullable1795480000000";

    it("stores a new profile's pension answers as null, and a second run changes nothing", async () => {
      await resetToMigrated(ds);
      expect(await applied()).toContain(NAME);
      await ds.query("INSERT INTO user_profiles (user_id) VALUES ('u1')");
      const unanswered = [{ user_id: "u1", own: null, employer: null, sacrifice: null }];
      expect(await answers()).toEqual(unanswered);
      await runUpInTransaction(new PensionAnswersNullable1795480000000());
      expect(await answers()).toEqual(unanswered);
    });

    it("on revert fills nulls with 5, 3 and false and restores the defaults and NOT NULL", async () => {
      await resetToMigrated(ds);
      await ds.query(
        "INSERT INTO user_profiles (user_id, pension_percent, pension_employer_percent, is_salary_sacrifice) VALUES ('u1', NULL, NULL, NULL), ('u2', 6, 4, true)",
      );
      await undoThrough(NAME);
      await ds.query("INSERT INTO user_profiles (user_id) VALUES ('u3')");
      expect(await answers()).toEqual([
        { user_id: "u1", own: "5.0000", employer: "3.0000", sacrifice: false },
        { user_id: "u2", own: "6.0000", employer: "4.0000", sacrifice: true },
        { user_id: "u3", own: "5.0000", employer: "3.0000", sacrifice: false },
      ]);
      await expect(
        ds.query("INSERT INTO user_profiles (user_id, pension_percent) VALUES ('u4', NULL)"),
      ).rejects.toThrow(/not-null|null value/i);
    });
  });

  const imageExists = async (): Promise<boolean> =>
    (await ds.query("SELECT to_regclass('public.pension_rates_backfill') IS NOT NULL AS t"))[0].t;

  const imageRows = async (): Promise<number> =>
    (await ds.query("SELECT count(*)::int AS n FROM pension_rates_backfill"))[0].n;

  describe("ClearDefaultPensionRates1795480100000 (slice 6, owner decision 3)", () => {
    const NAME = "ClearDefaultPensionRates1795480100000";
    const answers = (): Promise<Array<unknown>> =>
      ds.query(
        `SELECT user_id, pension_percent::text AS own, pension_employer_percent::text AS employer,
                is_salary_sacrifice AS sacrifice
         FROM user_profiles ORDER BY user_id`,
      );
    const BEFORE_CUTOFF = "2026-12-31T23:59:59Z";

    // Undone so its body can be run directly with a set clock (the chain's own run used the real date).
    const seed = async (): Promise<void> => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      expect(await imageExists()).toBe(false);
      await ds.query(
        `INSERT INTO user_profiles (user_id, pension_percent, pension_employer_percent, is_salary_sacrifice)
         VALUES ('a-default-off', 5, 3, false), ('b-default-on', 5, 3, true),
                ('c-six-three', 6, 3, true), ('d-five-four', 5, 4, false)`,
      );
    };
    const UNTOUCHED = [
      { user_id: "a-default-off", own: "5.0000", employer: "3.0000", sacrifice: false },
      { user_id: "b-default-on", own: "5.0000", employer: "3.0000", sacrifice: true },
      { user_id: "c-six-three", own: "6.0000", employer: "3.0000", sacrifice: true },
      { user_id: "d-five-four", own: "5.0000", employer: "4.0000", sacrifice: false },
    ];

    it("before the cutoff clears every 5/3 pair and its flag, and keeps any other pair", async () => {
      await seed();
      await runUpInTransaction(withClock(BEFORE_CUTOFF));
      expect(await answers()).toEqual([
        { user_id: "a-default-off", own: null, employer: null, sacrifice: null },
        { user_id: "b-default-on", own: null, employer: null, sacrifice: null },
        UNTOUCHED[2],
        UNTOUCHED[3],
      ]);
      expect(await imageRows()).toBe(2);
    });

    it("on or after the cutoff changes nothing, and still marks itself as run", async () => {
      await seed();
      await runUpInTransaction(withClock(PENSION_DEFAULTS_CLEAR_BEFORE));
      expect(await answers()).toEqual(UNTOUCHED);
      expect(await imageExists()).toBe(true);
      expect(await imageRows()).toBe(0);
      // A later run, even with a clock before the cutoff, has run once and changes nothing.
      await runUpInTransaction(withClock(BEFORE_CUTOFF));
      expect(await answers()).toEqual(UNTOUCHED);
    });

    it("runs once: a second run keeps a 5/3 answer saved since", async () => {
      await seed();
      await runUpInTransaction(withClock(BEFORE_CUTOFF));
      await ds.query(
        "INSERT INTO user_profiles (user_id, pension_percent, pension_employer_percent, is_salary_sacrifice) VALUES ('e-chosen-later', 5, 3, false)",
      );
      await runUpInTransaction(withClock(BEFORE_CUTOFF));
      expect(await answers()).toContainEqual({
        user_id: "e-chosen-later",
        own: "5.0000",
        employer: "3.0000",
        sacrifice: false,
      });
      expect(await imageRows()).toBe(2);
    });

    it("down restores the old values where all three are still null, keeps a newer answer, and drops the image", async () => {
      await seed();
      await runUpInTransaction(withClock(BEFORE_CUTOFF));
      // b answers 7% after the clear: that answer is the person's and stays.
      await ds.query("UPDATE user_profiles SET pension_percent = 7 WHERE user_id = 'b-default-on'");
      await runMigrationDown(new ClearDefaultPensionRates1795480100000());
      expect(await answers()).toEqual([
        UNTOUCHED[0],
        { user_id: "b-default-on", own: "7.0000", employer: null, sacrifice: null },
        UNTOUCHED[2],
        UNTOUCHED[3],
      ]);
      expect(await imageExists()).toBe(false);
      // Down after a skipped run (no image) also works.
      await runMigrationDown(new ClearDefaultPensionRates1795480100000());
    });

    it("its image rows go with the profile", async () => {
      await seed();
      await runUpInTransaction(withClock(BEFORE_CUTOFF));
      await ds.query("DELETE FROM user_profiles WHERE user_id = 'a-default-off'");
      expect(await imageRows()).toBe(1);
    });
  });

  const loan = (userId: string, type: string, plan: string | null): Promise<unknown> =>
    ds.query(
      `INSERT INTO accounts (user_id, name, type, balance, student_loan_plan) VALUES ($1, 'Loan', $2, -1000, $3)`,
      [userId, type, plan],
    );

  const plans = (): Promise<Array<unknown>> =>
    ds.query("SELECT user_id, student_loan_plans FROM user_profiles ORDER BY user_id");

  describe("StudentLoanPlanToProfile1795480200000 (slice 6)", () => {
    const NAME = "StudentLoanPlanToProfile1795480200000";

    it("copies account plans into unanswered profiles only, in plan order, and a second run changes nothing", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await ds.query(
        `INSERT INTO user_profiles (user_id, student_loan_plans)
         VALUES ('a-null', NULL), ('b-no-loan', ''), ('c-plan-1', 'PLAN_1'), ('d-two', NULL), ('e-none', NULL)`,
      );
      await loan("a-null", "Student Loan", "PLAN_2");
      await loan("b-no-loan", "Student Loan", "PLAN_2");
      await loan("c-plan-1", "Student Loan", "PLAN_2");
      await loan("d-two", "Student Loan", "POSTGRAD");
      await loan("d-two", "Student Loan", "PLAN_1");
      await loan("d-two", "Student Loan", "PLAN_1");
      // Not a Student Loan account, and a Student Loan with no plan: neither counts.
      await loan("e-none", "Loan", "PLAN_4");
      await loan("e-none", "Student Loan", null);

      await ds.runMigrations();
      const after = [
        { user_id: "a-null", student_loan_plans: "PLAN_2" },
        { user_id: "b-no-loan", student_loan_plans: "" },
        { user_id: "c-plan-1", student_loan_plans: "PLAN_1" },
        // Distinct, in the order PLAN_1, PLAN_2, PLAN_4, PLAN_5, POSTGRAD.
        { user_id: "d-two", student_loan_plans: "PLAN_1,POSTGRAD" },
        { user_id: "e-none", student_loan_plans: null },
      ];
      expect(await plans()).toEqual(after);
      await runUpInTransaction(new StudentLoanPlanToProfile1795480200000());
      expect(await plans()).toEqual(after);
      expect(
        (await ds.query("SELECT count(*)::int AS n FROM student_loan_plan_backfill"))[0].n,
      ).toBe(2);
      // The account's own plan is untouched.
      expect(
        await ds.query("SELECT student_loan_plan FROM accounts WHERE user_id = 'a-null'"),
      ).toEqual([{ student_loan_plan: "PLAN_2" }]);
    });

    it("down puts back null where the copied value still stands, and drops the image", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await ds.query(
        "INSERT INTO user_profiles (user_id, student_loan_plans) VALUES ('a-null', NULL), ('d-changed', NULL)",
      );
      await loan("a-null", "Student Loan", "PLAN_2");
      await loan("d-changed", "Student Loan", "PLAN_1");
      await ds.runMigrations();
      // d answers again after the copy: kept on revert.
      await ds.query(
        "UPDATE user_profiles SET student_loan_plans = 'PLAN_5' WHERE user_id = 'd-changed'",
      );
      await undoThrough(NAME);
      expect(await plans()).toEqual([
        { user_id: "a-null", student_loan_plans: null },
        { user_id: "d-changed", student_loan_plans: "PLAN_5" },
      ]);
      expect(
        (await ds.query("SELECT to_regclass('public.student_loan_plan_backfill') AS t"))[0].t,
      ).toBeNull();
    });
  });

  const record = (
    userId: string,
    category: string,
    name: string,
    amount: number,
    frequency: string,
    date: string,
    receipt: string | null = null,
  ): Promise<unknown> =>
    ds.query(
      `INSERT INTO tax_records (user_id, type, source, category, name, amount, frequency, date, notes,
                                  receipt_filename, receipt_mime_type, receipt_data, created_at)
         VALUES ($1, 'income', 'paye', $2, $3, $4, $5, $6::text::date, 'note', $7, $8, $9, $6::text::timestamptz)`,
      [
        userId,
        category,
        name,
        amount,
        frequency,
        date,
        receipt ? "p60.pdf" : null,
        receipt ? "application/pdf" : null,
        receipt,
      ],
    );

  const records = (): Promise<Array<unknown>> =>
    ds.query(
      `SELECT id, user_id, type, source, category, name, amount::text AS amount, frequency,
                date::text AS date, end_date::text AS end_date, notes,
                created_at::text AS created_at, updated_at::text AS updated_at,
                receipt_filename, receipt_mime_type, receipt_data
         FROM tax_records ORDER BY user_id, name`,
    );

  const salaries = (): Promise<Array<unknown>> =>
    ds.query("SELECT user_id, annual_salary::text AS salary FROM user_profiles ORDER BY user_id");

  describe("RemovePayeSalaryRecords1795480300000 (slice 6)", () => {
    const NAME = "RemovePayeSalaryRecords1795480300000";

    const seed = async (): Promise<void> => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await ds.query(
        `INSERT INTO user_profiles (user_id, annual_salary) VALUES
           ('e1-empty', NULL), ('e2-saved', 58000), ('e3-monthly', NULL),
           ('e4-receipt', NULL), ('e5-one-off', NULL), ('e6-zero', 0)`,
      );
      // e1: the latest yearly record (2026-04-06, £40,000) is copied; both go.
      await record("e1-empty", "paye_salary", "Pay 2025", 35_000, "annual", "2025-04-06");
      await record("e1-empty", "paye_salary", "Pay 2026", 40_000, "annual", "2026-04-06");
      // Another PAYE category is not a salary record and stays.
      await record("e1-empty", "paye_tax", "Tax paid", 6486, "annual", "2026-04-06");
      // e2: a saved salary wins; the record still goes.
      await record("e2-saved", "paye_salary", "Pay", 60_000, "annual", "2026-04-06");
      // e3: monthly £3,000 x 12 = £36,000.
      await record("e3-monthly", "paye_salary", "Pay", 3000, "monthly", "2026-04-06");
      // e4: carries a receipt, so it is neither copied nor deleted.
      await record("e4-receipt", "paye_salary", "Pay", 50_000, "annual", "2026-04-06", "cipher");
      // e5: a one-off payslip is not a year's salary; it goes, nothing is copied.
      await record("e5-one-off", "paye_salary", "Payslip", 2500, "one-off", "2026-04-30");
      // e6: a salary saved as 0 counts as empty, as the engine reads it: £40,000 is copied.
      await record("e6-zero", "paye_salary", "Pay", 40_000, "annual", "2026-04-06");
      // A user with no profile: left alone.
      await record("ghost", "paye_salary", "Pay", 30_000, "annual", "2026-04-06");
    };

    it("copies the latest yearly or monthly record into an empty salary and removes the records", async () => {
      await seed();
      await ds.runMigrations();
      expect(await applied()).toContain(NAME);
      const afterSalaries = [
        { user_id: "e1-empty", salary: "40000.00" },
        { user_id: "e2-saved", salary: "58000.00" },
        { user_id: "e3-monthly", salary: "36000.00" },
        { user_id: "e4-receipt", salary: null },
        { user_id: "e5-one-off", salary: null },
        { user_id: "e6-zero", salary: "40000.00" },
      ];
      expect(await salaries()).toEqual(afterSalaries);
      const left = (await records()) as Array<{ user_id: string; category: string }>;
      expect(left.map((r) => [r.user_id, r.category])).toEqual([
        ["e1-empty", "paye_tax"],
        ["e4-receipt", "paye_salary"],
        ["ghost", "paye_salary"],
      ]);
      const image: Array<{ record: object; salary_copied: string | null }> = await ds.query(
        "SELECT record, salary_copied::text AS salary_copied FROM paye_salary_record_backfill",
      );
      expect(image).toHaveLength(6);
      expect(
        image
          .map((r) => r.salary_copied)
          .filter(Boolean)
          .sort(),
      ).toEqual(["36000.00", "40000.00", "40000.00"]);
      // Never a receipt column in the image.
      for (const row of image) {
        expect(Object.keys(row.record).some((k) => k.startsWith("receipt"))).toBe(false);
      }

      await runUpInTransaction(new RemovePayeSalaryRecords1795480300000());
      expect(await salaries()).toEqual(afterSalaries);
      expect(await records()).toHaveLength(3);
    });

    it("down brings the records back exactly and empties only a salary still equal to the copy", async () => {
      await seed();
      const before = await records();
      await ds.runMigrations();
      // e3 changes the copied salary afterwards: kept on revert.
      await ds.query("UPDATE user_profiles SET annual_salary = 37000 WHERE user_id = 'e3-monthly'");
      await undoThrough(NAME);
      expect(await records()).toEqual(before);
      expect(await salaries()).toEqual([
        { user_id: "e1-empty", salary: null },
        { user_id: "e2-saved", salary: "58000.00" },
        { user_id: "e3-monthly", salary: "37000.00" },
        { user_id: "e4-receipt", salary: null },
        { user_id: "e5-one-off", salary: null },
        // The exact old value comes back: 0, not null.
        { user_id: "e6-zero", salary: "0.00" },
      ]);
      expect(
        (await ds.query("SELECT to_regclass('public.paye_salary_record_backfill') AS t"))[0].t,
      ).toBeNull();
    });
  });

  const accountRow = async (id: string): Promise<Record<string, unknown>> =>
    at(
      await ds.query<Array<Record<string, unknown>>>(
        `SELECT name, type, account_subtype, linked_account_id, repayment_type, balance::float AS balance,
                  ownership, share_percent FROM accounts WHERE id = $1`,
        [id],
      ),
      0,
    );

  const addAccount = async (
    user: string,
    name: string,
    type: string,
    balance: number,
    createdAt = "2026-11-10T12:00:00Z",
  ): Promise<string> => {
    const rows: Array<{ id: string }> = await ds.query(
      `INSERT INTO accounts (user_id, name, type, balance, created_at) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [user, name, type, balance, createdAt],
    );
    return at(rows, 0).id;
  };

  describe("system audit slice 4: accounts as the home for homes and loans", () => {
    const FIRST = "AddAccountLinkAndRepaymentType1795470000000";
    const LAST = "BackfillFirstHistoryRow1795470300000";
    /** All migrations, then slice 4's undone, so a test seeds the schema slice 4 meets. */
    const beforeSlice4 = async (): Promise<void> => {
      await resetToMigrated(ds);
      await undoThrough(FIRST);
    };

    it("migration 1 adds the link with ON DELETE SET NULL and the repayment type CHECK; down drops both", async () => {
      await resetToMigrated(ds);
      const home = await addAccount("u1", "Home", "Property", 300_000);
      const mortgage = await addAccount("u1", "Mortgage", "Mortgage", -200_000);
      await ds.query("UPDATE accounts SET linked_account_id = $1 WHERE id = $2", [home, mortgage]);
      await expect(
        ds.query("UPDATE accounts SET repayment_type = 'part-and-part' WHERE id = $1", [mortgage]),
      ).rejects.toThrow(/check constraint/i);
      await expect(
        ds.query("UPDATE accounts SET linked_account_id = id WHERE id = $1", [mortgage]),
      ).rejects.toThrow(/check constraint/i);
      await ds.query("DELETE FROM accounts WHERE id = $1", [home]);
      expect((await accountRow(mortgage)).linked_account_id).toBeNull();
      await runUpInTransaction(new AddAccountLinkAndRepaymentType1795470000000());
      await undoThrough(FIRST);
      const cols: Array<unknown> = await ds.query(
        "SELECT 1 FROM information_schema.columns WHERE table_name = 'accounts' AND column_name IN ('linked_account_id', 'repayment_type')",
      );
      expect(cols).toEqual([]);
    });

    it("migration 2 saves kinds, links one-of-each pairs and copies the repayment type; down restores", async () => {
      await beforeSlice4();
      await ds.query(
        "INSERT INTO user_profiles (user_id, mortgage_type, housing_status) VALUES ('u1', 'interest-only', 'mortgage'), ('u2', 'repayment', 'mortgage')",
      );
      const home = await addAccount("u1", "Home", "Property", 310_000);
      const flat = await addAccount("u1", "Flat 2 BTL", "Property", 200_000);
      const mortgage = await addAccount("u1", "Mortgage", "Mortgage", -186_000);
      const btlLoan = await addAccount("u1", "Buy-to-let mortgage", "Mortgage", -150_000);
      // u2 has two properties neither named buy to let: no way to tell the home, so no kind.
      const a = await addAccount("u2", "Home", "Property", 250_000);
      const b = await addAccount("u2", "Cottage", "Property", 150_000);
      const u2Mortgage = await addAccount("u2", "Mortgage", "Mortgage", -100_000);
      // u3 has no profile row: no repayment type to copy.
      const u3Mortgage = await addAccount("u3", "Mortgage", "Mortgage", -90_000);

      await ds.runMigrations();
      expect(await accountRow(home)).toMatchObject({ account_subtype: "home" });
      expect(await accountRow(flat)).toMatchObject({ account_subtype: "rental" });
      expect(await accountRow(mortgage)).toMatchObject({
        account_subtype: "residential_mortgage",
        linked_account_id: home,
        repayment_type: "interest-only",
      });
      // The buy-to-let tab was never used (no balance or rate saved), so its default is not copied.
      expect(await accountRow(btlLoan)).toMatchObject({
        account_subtype: "btl_mortgage",
        linked_account_id: flat,
        repayment_type: null,
      });
      expect((await accountRow(a)).account_subtype).toBeNull();
      expect((await accountRow(b)).account_subtype).toBeNull();
      expect(await accountRow(u2Mortgage)).toMatchObject({
        account_subtype: "residential_mortgage",
        linked_account_id: null,
        repayment_type: "repayment",
      });
      expect(await accountRow(u3Mortgage)).toMatchObject({ repayment_type: null });

      // A second run changes nothing.
      const before = await ds.query("SELECT count(*)::int AS n FROM account_home_backfill");
      await runUpInTransaction(new BackfillPropertyKindAndMortgageLink1795470100000());
      expect(await ds.query("SELECT count(*)::int AS n FROM account_home_backfill")).toEqual(
        before,
      );

      await undoThrough("BackfillPropertyKindAndMortgageLink1795470100000");
      for (const id of [home, flat, mortgage, btlLoan, u2Mortgage]) {
        expect(await accountRow(id)).toMatchObject({
          account_subtype: null,
          linked_account_id: null,
          repayment_type: null,
        });
      }
      const table: Array<{ t: string | null }> = await ds.query(
        "SELECT to_regclass('public.account_home_backfill') AS t",
      );
      expect(table[0]?.t).toBeNull();
    });

    it("migrations 2 and 3 run cleanly once slice 9 has dropped the buy-to-let columns, taking no figure from them", async () => {
      // The columns-present path is every other test in this block (beforeSlice4 restores them).
      await resetToMigrated(ds);
      const gone: Array<unknown> = await ds.query(
        "SELECT 1 FROM information_schema.columns WHERE table_name = 'user_profiles' AND column_name LIKE 'buy_to_let%'",
      );
      expect(gone).toEqual([]);
      await ds.query(
        "INSERT INTO user_profiles (user_id, mortgage_type, housing_status) VALUES ('u7', 'interest-only', 'mortgage')",
      );
      const flat = await addAccount("u7", "BTL flat", "Property", 200_000);
      const btlLoan = await addAccount("u7", "BTL mortgage", "Mortgage", -120_000);
      await ds.query("UPDATE accounts SET account_subtype = 'btl_mortgage' WHERE id = $1", [
        btlLoan,
      ]);
      const before: Array<unknown> = await ds.query("SELECT count(*)::int AS n FROM accounts");

      await runUpInTransaction(new BackfillPropertyKindAndMortgageLink1795470100000());
      await runUpInTransaction(new MoveBuyToLetProfileIntoAccounts1795470200000());

      // The name test still applies; the repayment type is never taken from a dropped column.
      expect((await accountRow(flat)).account_subtype).toBe("rental");
      expect((await accountRow(btlLoan)).repayment_type).toBeNull();
      expect(await ds.query("SELECT count(*)::int AS n FROM accounts")).toEqual(before);
    });

    it("migration 3 moves buy-to-let profile figures into linked accounts; down deletes exactly those", async () => {
      await beforeSlice4();
      await ds.query(
        `INSERT INTO user_profiles (user_id, buy_to_let_property_value, buy_to_let_mortgage_balance,
           buy_to_let_mortgage_rate, buy_to_let_mortgage_type, property_ownership_share)
         VALUES ('u4', 235000, 150000, 4.5, 'interest-only', 50),
                ('u5', 180000, NULL, NULL, 'interest-only', 100)`,
      );
      // u5 already has a rental (by name), so nothing new is added for them.
      const existing = await addAccount("u5", "BTL flat", "Property", 180_000);
      await ds.runMigrations();

      const u4: Array<Record<string, unknown>> = await ds.query(
        `SELECT id, name, type, account_subtype, linked_account_id, repayment_type, balance::float AS balance,
                interest_rate::float AS rate, ownership, share_percent
           FROM accounts WHERE user_id = 'u4' ORDER BY type DESC`,
      );
      const property = at(u4, 0);
      expect(property).toMatchObject({
        name: "Buy-to-let property",
        type: "Property",
        account_subtype: "rental",
        balance: 235_000,
        ownership: "joint",
        share_percent: 50,
      });
      expect(at(u4, 1)).toMatchObject({
        name: "Buy-to-let mortgage",
        type: "Mortgage",
        account_subtype: "btl_mortgage",
        balance: -150_000,
        rate: 4.5,
        repayment_type: "interest-only",
        linked_account_id: property.id,
        ownership: "joint",
        share_percent: 50,
      });
      const u5: Array<unknown> = await ds.query("SELECT id FROM accounts WHERE user_id = 'u5'");
      expect(u5).toEqual([{ id: existing }]);

      // Idempotent: a second run adds nothing.
      await runUpInTransaction(new MoveBuyToLetProfileIntoAccounts1795470200000());
      expect(
        await ds.query("SELECT count(*)::int AS n FROM accounts WHERE user_id = 'u4'"),
      ).toEqual([{ n: 2 }]);

      await undoThrough("MoveBuyToLetProfileIntoAccounts1795470200000");
      expect(await ds.query("SELECT id FROM accounts WHERE user_id = 'u4'")).toEqual([]);
      expect(await ds.query("SELECT id FROM accounts WHERE user_id = 'u5'")).toEqual([
        { id: existing },
      ]);
    });

    it("migration 3 skips a user whose rental may already exist, and an unlinked mortgage keeps the profile share", async () => {
      await beforeSlice4();
      await ds.query(
        `INSERT INTO user_profiles (user_id, buy_to_let_property_value, buy_to_let_mortgage_balance,
           buy_to_let_mortgage_rate, buy_to_let_mortgage_type, property_ownership_share)
         VALUES ('u7', 200000, 120000, 4, 'interest-only', 100),
                ('u8', NULL, 90000, 3.5, 'repayment', 50)`,
      );
      // u7: two properties neither named buy to let, so migration 2 leaves both without a kind;
      // "Leeds flat" may be the rental, so no copy is added.
      await addAccount("u7", "Home", "Property", 300_000);
      await addAccount("u7", "Leeds flat", "Property", 200_000);
      await ds.runMigrations();
      expect(
        await ds.query("SELECT name FROM accounts WHERE user_id = 'u7' ORDER BY name"),
      ).toEqual([{ name: "Home" }, { name: "Leeds flat" }]);
      // u8: no property value, so the mortgage cannot be linked; it takes the profile's 50%.
      expect(
        await ds.query(
          "SELECT linked_account_id, ownership, share_percent FROM accounts WHERE user_id = 'u8'",
        ),
      ).toEqual([{ linked_account_id: null, ownership: "joint", share_percent: 50 }]);
    });

    it("migration 2 takes a renter's only property, with buy-to-let figures, as the rental; migration 3 adds no copy", async () => {
      await beforeSlice4();
      // Renter: one property "Leeds flat" at 200,000 and the same 200,000 on the old buy-to-let
      // tab. Net worth must count it once: 200,000, not 400,000.
      await ds.query(
        `INSERT INTO user_profiles (user_id, housing_status, buy_to_let_property_value)
         VALUES ('r1', 'renting', 200000), ('r2', 'renting', NULL)`,
      );
      const flat = await addAccount("r1", "Leeds flat", "Property", 200_000);
      // r2: one property and neither signal, so it stays without a kind.
      const other = await addAccount("r2", "Cottage", "Property", 150_000);
      await ds.runMigrations();
      expect((await accountRow(flat)).account_subtype).toBe("rental");
      expect((await accountRow(other)).account_subtype).toBeNull();
      const total: Array<{ total: number }> = await ds.query(
        "SELECT sum(balance)::float AS total FROM accounts WHERE user_id = 'r1' AND type = 'Property'",
      );
      expect(total).toEqual([{ total: 200_000 }]);
    });

    it("migration 2 takes a renter's only unnamed mortgage, with buy-to-let figures, as the buy-to-let one; migration 3 adds no copy", async () => {
      await beforeSlice4();
      await ds.query(
        `INSERT INTO user_profiles (user_id, housing_status, buy_to_let_mortgage_balance, buy_to_let_mortgage_rate)
         VALUES ('r3', 'renting', 120000, 4)`,
      );
      const loan = await addAccount("r3", "Mortgage", "Mortgage", -120_000);
      await ds.runMigrations();
      expect((await accountRow(loan)).account_subtype).toBe("btl_mortgage");
      expect(
        await ds.query("SELECT count(*)::int AS n FROM accounts WHERE user_id = 'r3'"),
      ).toEqual([{ n: 1 }]);
    });

    it("an owner with a home and buy-to-let figures keeps the home and gains the rental and its mortgage", async () => {
      await beforeSlice4();
      await ds.query(
        `INSERT INTO user_profiles (user_id, housing_status, mortgage_type, buy_to_let_property_value,
           buy_to_let_mortgage_balance, buy_to_let_mortgage_rate, buy_to_let_mortgage_type)
         VALUES ('o1', 'mortgage', 'repayment', 235000, 150000, 5, 'interest-only')`,
      );
      const home = await addAccount("o1", "Home", "Property", 310_000);
      const homeLoan = await addAccount("o1", "Mortgage", "Mortgage", -186_000);
      await ds.runMigrations();
      expect(await accountRow(home)).toMatchObject({ account_subtype: "home" });
      expect(await accountRow(homeLoan)).toMatchObject({
        account_subtype: "residential_mortgage",
        linked_account_id: home,
        repayment_type: "repayment",
      });
      const added: Array<Record<string, unknown>> = await ds.query(
        `SELECT name, account_subtype, balance::float AS balance FROM accounts
          WHERE user_id = 'o1' AND id NOT IN ($1, $2) ORDER BY name`,
        [home, homeLoan],
      );
      expect(added).toEqual([
        { name: "Buy-to-let mortgage", account_subtype: "btl_mortgage", balance: -150_000 },
        { name: "Buy-to-let property", account_subtype: "rental", balance: 235_000 },
      ]);
    });

    it("migration 2 sets no repayment type when a user has more than one residential mortgage", async () => {
      await beforeSlice4();
      await ds.query(
        "INSERT INTO user_profiles (user_id, housing_status, mortgage_type) VALUES ('o2', 'mortgage', 'interest-only')",
      );
      const first = await addAccount("o2", "Main", "Mortgage", -100_000);
      const second = await addAccount("o2", "Further advance", "Mortgage", -20_000);
      await ds.runMigrations();
      expect((await accountRow(first)).repayment_type).toBeNull();
      expect((await accountRow(second)).repayment_type).toBeNull();
    });

    it("migration 4 records an account created after its newest month, so the balance sync keeps today's figure", async () => {
      await beforeSlice4();
      // Added in August at 1,000 with no row; July was back-dated later at 900.
      const saver = await addAccount("u9", "Saver", "Saving", 1000, "2026-08-10T12:00:00Z");
      await ds.query(
        `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
         VALUES ($1, 'u9', 2026, 7, 900, '2026-07-31', 'manual')`,
        [saver],
      );
      await ds.runMigrations();
      const rows: Array<{ month: number; value: number; source: string }> = await ds.query(
        "SELECT month, value::float AS value, source FROM account_details WHERE account_id = $1 ORDER BY month",
        [saver],
      );
      expect(rows).toEqual([
        { month: 7, value: 900, source: "manual" },
        { month: 8, value: 1000, source: "backfill" },
      ]);
      await runUpInTransaction(new BackfillFirstHistoryRow1795470300000());
      expect(
        await ds.query("SELECT count(*)::int AS n FROM account_details WHERE account_id = $1", [
          saver,
        ]),
      ).toEqual([{ n: 2 }]);
    });

    it("migration 4 gives each account without history a row in the London month it was added; down removes them", async () => {
      await beforeSlice4();
      // 30 Sep 2026 23:30 UTC is 1 Oct 00:30 in London (BST), so the row is October's.
      const added = await addAccount("u6", "Saver", "Saving", 5000, "2026-09-30T23:30:00Z");
      const card = await addAccount("u6", "Card", "Credit Card", -300, "2026-11-02T09:00:00Z");
      const recorded = await addAccount("u6", "Current", "Current", 900, "2026-08-01T09:00:00Z");
      await ds.query(
        `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
         VALUES ($1, 'u6', 2026, 8, 900, '2026-08-31', 'manual')`,
        [recorded],
      );
      await ds.runMigrations();
      const rows: Array<Record<string, unknown>> = await ds.query(
        `SELECT account_id, year, month, value::float AS value, to_char(as_of_date, 'YYYY-MM-DD') AS as_of, source
           FROM account_details ORDER BY account_id, year, month`,
      );
      const byAccount = (id: string) => rows.filter((r) => r.account_id === id);
      expect(byAccount(added)).toEqual([
        {
          account_id: added,
          year: 2026,
          month: 10,
          value: 5000,
          as_of: "2026-10-01",
          source: "backfill",
        },
      ]);
      expect(byAccount(card)).toEqual([
        {
          account_id: card,
          year: 2026,
          month: 11,
          value: -300,
          as_of: "2026-11-02",
          source: "backfill",
        },
      ]);
      expect(byAccount(recorded)).toHaveLength(1);

      await runUpInTransaction(new BackfillFirstHistoryRow1795470300000());
      expect(await ds.query("SELECT count(*)::int AS n FROM account_details")).toEqual([{ n: 3 }]);

      // A back-filled row the user corrected since is theirs, and stays on revert.
      await ds.query(
        "UPDATE account_details SET value = 5100, source = 'manual' WHERE account_id = $1",
        [added],
      );
      await undoThrough(LAST);
      const left: Array<{ account_id: string }> = await ds.query(
        "SELECT account_id FROM account_details ORDER BY account_id",
      );
      expect(left.map((r) => r.account_id).sort()).toEqual([added, recorded].sort());
    });
  });
  const lineRow = async (id: string): Promise<Record<string, unknown>> =>
    at(
      await ds.query(
        "SELECT amount::text AS amount, frequency, ownership, link_kind FROM budget_entries WHERE id = $1",
        [id],
      ),
      0,
    );

  const line = async (
    userId: string,
    kind: string | null,
    accountId: string | null,
    category = kind === "debt" ? "debt" : "savings",
  ): Promise<string> => {
    const rows: Array<{ id: string }> = await ds.query(
      `INSERT INTO budget_entries (user_id, category, name, amount, is_income, is_essential, link_kind, link_account_id)
         VALUES ($1, $2, 'Line', 0, false, false, $3, $4) RETURNING id`,
      [userId, category, kind, accountId],
    );
    return at(rows, 0).id;
  };

  describe("LinkBudgetLinesToAccounts1795490000000 (audit slice 5)", () => {
    const NAME = "LinkBudgetLinesToAccounts1795490000000";
    const account = async (
      userId: string,
      type: string,
      monthly: number | null,
      share: { ownership: string; sharePercent: number | null } = {
        ownership: "sole",
        sharePercent: null,
      },
    ): Promise<string> => {
      const rows: Array<{ id: string }> = await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance, monthly_contribution, currency, ownership, share_percent)
         VALUES ($1, 'Account', $2, $3, $4, 'GBP', $5, $6) RETURNING id`,
        // Liabilities are stored as negative balances (LiabilitySignRule).
        [
          userId,
          type,
          type === "Saving" ? 1000 : -1000,
          monthly,
          share.ownership,
          share.sharePercent,
        ],
      );
      return at(rows, 0).id;
    };

    it("links a line to the same user's account only, one line per account, and a second run changes nothing", async () => {
      await resetToMigrated(ds);
      expect(await applied()).toContain(NAME);
      const saver = await account("u1", "Saving", 500);
      const loan = await account("u1", "Loan", 180);
      const theirs = await account("u2", "Saving", 300);
      await line("u1", "savings", saver);
      await line("u1", "debt", loan);
      await ds.query(
        `INSERT INTO budget_entries (user_id, category, name, amount, is_income, is_essential, link_kind)
         VALUES ('u1', 'income', 'Take-home pay', 0, true, true, 'take_home')`,
      );
      // Another user's account: the composite foreign key refuses it whatever the service does,
      // even when that user has linked it, so the refusal never reads as "already in use".
      await line("u2", "savings", theirs);
      await expect(line("u1", "savings", theirs)).rejects.toThrow(/foreign key/i);
      // One line per account.
      await expect(line("u1", "savings", saver)).rejects.toThrow(/unique|duplicate/i);
      // Only a savings or debt line names an account.
      const spare = await account("u1", "Saving", 20);
      await expect(line("u1", "take_home", spare, "income")).rejects.toThrow(/check constraint/i);
      await expect(line("u1", null, spare)).rejects.toThrow(/check constraint/i);
      await runUpInTransaction(new LinkBudgetLinesToAccounts1795490000000());
      const rows: Array<{ n: string }> = await ds.query(
        "SELECT count(*)::text AS n FROM budget_entries WHERE link_kind IS NOT NULL",
      );
      expect(rows[0]?.n).toBe("4");
    });

    it("keeps the line, linked and with no account, when its account is deleted", async () => {
      await resetToMigrated(ds);
      const saver = await account("u1", "Saving", 500);
      const id = await line("u1", "savings", saver);
      await ds.query("DELETE FROM accounts WHERE id = $1", [saver]);
      const rows: Array<{ link_kind: string; link_account_id: string | null; user_id: string }> =
        await ds.query(
          "SELECT link_kind, link_account_id, user_id FROM budget_entries WHERE id = $1",
          [id],
        );
      // Only link_account_id is cleared: the engine then reads the line as Not set.
      expect(rows).toEqual([{ link_kind: "savings", link_account_id: null, user_id: "u1" }]);
    });

    it("writes each resolvable line's figure into amount before dropping the column", async () => {
      await resetToMigrated(ds);
      const sole = await line("u1", "savings", await account("u1", "Saving", 500));
      const joint = await line(
        "u1",
        "savings",
        await account("u1", "Saving", 500, { ownership: "joint", sharePercent: 40 }),
      );
      const jointNoShare = await line(
        "u1",
        "debt",
        await account("u1", "Credit Card", 300, { ownership: "joint", sharePercent: null }),
      );
      const noAmount = await line("u1", "debt", await account("u1", "Loan", null));
      const changedType = await line("u1", "savings", await account("u1", "Saving", 75));
      await ds.query("UPDATE accounts SET type = 'Current' WHERE monthly_contribution = 75");
      const deleted = await line("u1", "savings", await account("u1", "Saving", 60));
      await ds.query("DELETE FROM accounts WHERE monthly_contribution = 60");

      await undoThrough(NAME);

      // 500 sole = 500. 500 x 40% = 200. A joint account with no share counts at 50%: 300 x 50% = 150.
      expect(await lineRow(sole)).toEqual({
        amount: "500.00",
        frequency: "monthly",
        ownership: "sole",
        link_kind: null,
      });
      expect(await lineRow(joint)).toMatchObject({
        amount: "200.00",
        ownership: "sole",
        link_kind: null,
      });
      expect(await lineRow(jointNoShare)).toMatchObject({ amount: "150.00", link_kind: null });
      // Not set before (no saved amount, type changed, account deleted): nothing to write.
      for (const id of [noAmount, changedType, deleted]) {
        expect(await lineRow(id)).toMatchObject({ amount: "0.00", link_kind: null });
      }
      const cols: Array<unknown> = await ds.query(
        "SELECT 1 FROM information_schema.columns WHERE table_name = 'budget_entries' AND column_name = 'link_account_id'",
      );
      expect(cols).toEqual([]);
      // The earlier check is back: only the two profile kinds.
      await expect(
        ds.query(
          `INSERT INTO budget_entries (user_id, category, name, amount, link_kind) VALUES ('u1', 'savings', 'Line', 0, 'savings')`,
        ),
      ).rejects.toThrow(/check constraint/i);
    });
  });
  const share = async (id: string) =>
    at(
      await ds.query("SELECT ownership, share_percent FROM budget_entries WHERE id = $1", [id]),
      0,
    );

  const profile = (userId: string, status: string) =>
    ds.query("INSERT INTO user_profiles (user_id, housing_status) VALUES ($1, $2)", [
      userId,
      status,
    ]);

  describe("RentLinesWholeRent1795490100000 (audit slice 5, the housing line)", () => {
    const NAME = "RentLinesWholeRent1795490100000";
    const line = async (
      userId: string,
      linkKind: string | null,
      ownership: string,
      share: number | null,
    ) => {
      const rows: Array<{ id: string }> = await ds.query(
        `INSERT INTO budget_entries (user_id, category, name, amount, link_kind, ownership, share_percent)
         VALUES ($1, 'housing', 'Rent', 0, $2, $3, $4) RETURNING id`,
        [userId, linkKind, ownership, share],
      );
      return at(rows, 0).id;
    };

    it("sets a renter's joint linked rent line to sole, keeps the rest, and a second run changes nothing", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await profile("renter", "renting");
      await profile("owner", "mortgage");
      // Before this change the saved rent was the person's own share and the line's share was
      // ignored, so £600 saved on a joint 50% line counted £600. Now the line's share applies, so
      // the line is made sole to keep £600.
      const renterLinked = await line("renter", "housing", "joint", 50);
      const renterTyped = await line("renter", null, "joint", 50);
      const ownerLinked = await line("owner", "housing", "joint", 50);
      const logged = vi.spyOn(Logger.prototype, "log");
      await ds.runMigrations();
      // Counts only: one line changed, and no id in the message.
      expect(logged).toHaveBeenCalledWith("Renters' joint linked rent lines set to sole: 1");
      logged.mockRestore();
      expect(await applied()).toContain(NAME);
      expect(await share(renterLinked)).toEqual({ ownership: "sole", share_percent: null });
      // A typed row's share always counted, and a mortgage line's share is never read: unchanged.
      expect(await share(renterTyped)).toEqual({ ownership: "joint", share_percent: 50 });
      expect(await share(ownerLinked)).toEqual({ ownership: "joint", share_percent: 50 });
      // A share set after the migration is the person's choice: a second run leaves it.
      await ds.query(
        "UPDATE budget_entries SET ownership = 'joint', share_percent = 40 WHERE id = $1",
        [renterLinked],
      );
      await runUpInTransaction(new RentLinesWholeRent1795490100000());
      expect(await share(renterLinked)).toEqual({ ownership: "joint", share_percent: 40 });
    });

    it("puts each changed line's share back on revert", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await profile("renter", "renting");
      const renterLinked = await line("renter", "housing", "joint", 30);
      await ds.runMigrations();
      expect(await share(renterLinked)).toEqual({ ownership: "sole", share_percent: null });
      await undoThrough(NAME);
      expect(await share(renterLinked)).toEqual({ ownership: "joint", share_percent: 30 });
      const tables: Array<unknown> = await ds.query(
        "SELECT 1 FROM information_schema.tables WHERE table_name = 'rent_share_backfill'",
      );
      expect(tables).toEqual([]);
    });
  });

  const ownerKey = async (): Promise<Array<{ convalidated: boolean }>> =>
    ds.query(
      `SELECT convalidated FROM pg_constraint WHERE conname = '${OWNER_KEY}' AND conrelid = 'account_details'::regclass`,
    );

  const history = (accountId: string, userId: string, month = 1) =>
    ds.query(
      `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
         VALUES ($1, $2, 2026, $3, 100, make_date(2026, $3, 1), 'manual')`,
      [accountId, userId, month],
    );

  describe("AccountDetailsOwnerKey1795510000000 (audit slice 9, DB-14)", () => {
    const NAME = "AccountDetailsOwnerKey1795510000000";
    const account = async (userId: string): Promise<string> => {
      const rows: Array<{ id: string }> = await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance, currency) VALUES ($1, 'Account', 'Saving', 100, 'GBP') RETURNING id`,
        [userId],
      );
      return at(rows, 0).id;
    };

    it("refuses a history row naming another user, cascades a delete, and a second run changes nothing", async () => {
      const logged = vi.spyOn(Logger.prototype, "log");
      await ds.runMigrations();
      expect(await applied()).toContain(NAME);
      // Counts only, no id.
      expect(logged).toHaveBeenCalledWith(
        "History rows whose user differs from their account's: 0",
      );
      logged.mockRestore();
      expect(await ownerKey()).toEqual([{ convalidated: true }]);
      const mine = await account("u1");
      await history(mine, "u1");
      await expect(history(mine, "u2", 2)).rejects.toThrow(/foreign key/i);
      await runUpInTransaction(new AccountDetailsOwnerKey1795510000000());
      expect(await ownerKey()).toEqual([{ convalidated: true }]);
      await ds.query("DELETE FROM accounts WHERE id = $1", [mine]);
      expect(await ds.query("SELECT 1 FROM account_details")).toEqual([]);
    });

    it("with a mismatched row already stored, changes no row and checks new and changed rows only", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      const mine = await account("u1");
      await history(mine, "u2");
      const logged = vi.spyOn(Logger.prototype, "log");
      const warned = vi.spyOn(Logger.prototype, "warn");
      await ds.runMigrations();
      expect(logged).toHaveBeenCalledWith(
        "History rows whose user differs from their account's: 1",
      );
      expect(warned).toHaveBeenCalledWith(
        `${OWNER_KEY} left NOT VALID: new and changed rows are checked, existing rows are unchanged`,
      );
      logged.mockRestore();
      warned.mockRestore();
      expect(await applied()).toContain(NAME);
      expect(await ownerKey()).toEqual([{ convalidated: false }]);
      // The stored row is untouched, and a change to its value alone still saves.
      await ds.query("UPDATE account_details SET value = 150 WHERE account_id = $1", [mine]);
      expect(await ds.query("SELECT user_id, value::text AS value FROM account_details")).toEqual([
        { user_id: "u2", value: "150.00" },
      ]);
      // A new row, or moving a row to another user, is refused.
      await expect(history(mine, "u3", 2)).rejects.toThrow(/foreign key/i);
      await expect(
        ds.query("UPDATE account_details SET user_id = 'u3' WHERE account_id = $1", [mine]),
      ).rejects.toThrow(/foreign key/i);
    });

    it("down removes the key and nothing else", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      expect(await ownerKey()).toEqual([]);
      const index: Array<unknown> = await ds.query(
        "SELECT 1 FROM pg_indexes WHERE indexname = 'UQ_accounts_id_user_id'",
      );
      expect(index).toHaveLength(1);
      const mine = await account("u1");
      await history(mine, "u2");
    });
  });

  const check = (): Promise<Array<unknown>> =>
    ds.query(
      `SELECT 1 FROM pg_constraint WHERE conname = '${ACCOUNT_TYPE_CHECK}' AND conrelid = 'accounts'::regclass`,
    );

  describe("AccountTypeCheck1795510100000 (audit slice 9, DB-6)", () => {
    const NAME = "AccountTypeCheck1795510100000";
    const account = async (type: string): Promise<string> => {
      const rows: Array<{ id: string }> = await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance, currency) VALUES ('u1', 'Account', $1, 0, 'GBP') RETURNING id`,
        [type],
      );
      return at(rows, 0).id;
    };

    it("accepts each of the eleven types, refuses any other spelling, and a second run changes nothing", async () => {
      await resetToMigrated(ds);
      // The eleven held until OverdraftToCurrent1796930000000 took Overdraft out.
      await undoThrough("OverdraftToCurrent1796930000000");
      expect(await applied()).toContain(NAME);
      expect(await check()).toHaveLength(1);
      for (const type of ACCOUNT_TYPES_AT_1795510100000) {
        await account(type);
      }
      for (const type of ["savings", "Savings", "ISA", " Current", ""]) {
        await expect(account(type), type).rejects.toThrow(/check constraint/i);
      }
      await runUpInTransaction(new AccountTypeCheck1795510100000());
      expect(await check()).toHaveLength(1);
      const count: Array<{ n: string }> = await ds.query(
        "SELECT count(*)::text AS n FROM accounts",
      );
      expect(count[0]?.n).toBe("11");
    });

    it("with an off-list type stored, adds nothing, changes no row, returns cleanly, and a re-run after the fix adds the check", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      const odd = await account("savings");
      await account("Current Account");
      await account("savings");
      const logged = vi.spyOn(Logger.prototype, "log");
      const warned = vi.spyOn(Logger.prototype, "warn");
      // The deploy and every migration behind this one go on.
      await ds.runMigrations();
      expect(await applied()).toContain(NAME);
      expect(logged).toHaveBeenCalledWith("Accounts with a type outside the eleven: 3");
      // Distinct type names only, no id.
      expect(warned).toHaveBeenCalledWith(
        `${ACCOUNT_TYPE_SKIPPED} Off-list types: "Current Account", "savings"`,
      );
      logged.mockRestore();
      warned.mockRestore();
      expect(await check()).toEqual([]);
      expect(await ds.query("SELECT type FROM accounts WHERE id = $1", [odd])).toEqual([
        { type: "savings" },
      ]);
      // The row still saves, since no check was added.
      await ds.query("UPDATE accounts SET balance = 5 WHERE id = $1", [odd]);
      // A second run with the rows still off-list skips again.
      await runUpInTransaction(new AccountTypeCheck1795510100000());
      expect(await check()).toEqual([]);
      // Once the rows are dealt with, running it again adds the check.
      await ds.query("UPDATE accounts SET type = 'Saving' WHERE type = 'savings'");
      await ds.query("UPDATE accounts SET type = 'Current' WHERE type = 'Current Account'");
      await runUpInTransaction(new AccountTypeCheck1795510100000());
      expect(await check()).toHaveLength(1);
    });

    it("logs at most ten off-list type names", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      for (let i = 0; i < 12; i++) {
        await account(`odd ${String(i).padStart(2, "0")}`);
      }
      const warned = vi.spyOn(Logger.prototype, "warn");
      await runUpInTransaction(new AccountTypeCheck1795510100000());
      const line = String(warned.mock.calls.at(-1)?.[0] ?? "");
      warned.mockRestore();
      expect(line.match(/"odd \d\d"/g)).toHaveLength(10);
    });

    it("down removes the check", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      expect(await check()).toEqual([]);
      await account("savings");
    });
  });

  // OverdraftToCurrent1796930000000's helpers: an account with the fields an Overdraft carried.
  type OverdraftExtras = {
    credit_limit?: number;
    interest_rate?: number;
    monthly_contribution?: number;
    promo_zero_percent_until?: string;
    ownership?: string;
    share_percent?: number;
  };
  interface OverdraftRow {
    type: string;
    balance: string;
    credit_limit: string | null;
    interest_rate: string | null;
    monthly_contribution: string | null;
    promo: string | null;
    ownership: string;
    share_percent: number | null;
    name: string;
    touched: boolean;
  }
  const odInsert = async (
    type: string,
    balance: number,
    extra: OverdraftExtras = {},
    user = "u1",
  ): Promise<string> => {
    const entries = Object.entries<string | number | undefined>(extra);
    const cols = ["user_id", "name", "type", "balance", "currency", ...entries.map(([k]) => k)];
    const values = [user, `${type} account`, type, balance, "GBP", ...entries.map(([, v]) => v)];
    const rows: Array<{ id: string }> = await ds.query(
      `INSERT INTO accounts (${cols.map((c) => `"${c}"`).join(", ")})
       VALUES (${values.map((_, i) => `$${i + 1}`).join(", ")}) RETURNING id`,
      values,
    );
    return at(rows, 0).id;
  };
  const odHistory = async (
    accountId: string,
    month: number,
    value: number,
    user = "u1",
  ): Promise<void> => {
    await ds.query(
      `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
       VALUES ($1, $2, 2026, $3, $4, $5, 'manual')`,
      [accountId, user, month, value, `2026-${String(month).padStart(2, "0")}-28`],
    );
  };
  const odRow = async (id: string): Promise<OverdraftRow> => {
    const rows: Array<OverdraftRow> = await ds.query(
      `SELECT type, balance::text AS balance, credit_limit::text AS credit_limit,
         interest_rate::text AS interest_rate, monthly_contribution::text AS monthly_contribution,
         promo_zero_percent_until::text AS promo, ownership, share_percent, name,
         updated_at > created_at AS touched
       FROM accounts WHERE id = $1`,
      [id],
    );
    return at(rows, 0);
  };
  const odValues = async (id: string): Promise<Array<string>> => {
    const rows: Array<{ value: string }> = await ds.query(
      "SELECT value::text AS value FROM account_details WHERE account_id = $1 ORDER BY month",
      [id],
    );
    return rows.map((r) => r.value);
  };
  let odBatchCount = 0;
  const odStageBatch = async (payload: ImportPayload, status = "staged"): Promise<string> => {
    odBatchCount += 1;
    const rows: Array<{ id: string }> = await ds.query(
      `INSERT INTO import_batches (user_id, idempotency_key, status, payload, counts, validation_errors, expires_at)
       VALUES ('u1', $1, $2, $3, '{}'::jsonb, '[]'::jsonb, now() + interval '7 days') RETURNING id`,
      [`od-batch-${odBatchCount}`, status, JSON.stringify(payload)],
    );
    return at(rows, 0).id;
  };
  const odPayload = async (id: string): Promise<ImportPayload> => {
    const rows: Array<{ payload: ImportPayload }> = await ds.query(
      "SELECT payload FROM import_batches WHERE id = $1",
      [id],
    );
    return at(rows, 0).payload;
  };

  describe("OverdraftToCurrent1796930000000 (owner, 10 December 2026: convert to current accounts)", () => {
    const NAME = "OverdraftToCurrent1796930000000";
    const insert = odInsert;
    const history = odHistory;
    const row = odRow;
    const values = odValues;
    const stageBatch = odStageBatch;
    const payloadOf = odPayload;

    it("makes each Overdraft a Current account and keeps everything else on it", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      // A joint overdraft (60% share) owing 412.50 on a 1,000 limit at 39.9%, a 0% date and a
      // minimum of 25, with two months of history; and a sole one owing nothing.
      const joint = await insert("Overdraft", -412.5, {
        credit_limit: 1000,
        interest_rate: 39.9,
        monthly_contribution: 25,
        promo_zero_percent_until: "2027-03-31",
        ownership: "joint",
        share_percent: 60,
      });
      await history(joint, 9, -380);
      await history(joint, 10, -412.5);
      const sole = await insert("Overdraft", 0);
      const card = await insert("Credit Card", -200, { credit_limit: 3000 });
      await ds.query("UPDATE accounts SET updated_at = created_at");

      await ds.runMigrations();
      expect(await applied()).toContain(NAME);
      expect(await row(joint)).toEqual({
        type: "Current",
        balance: "-412.50",
        credit_limit: "1000.00",
        interest_rate: "39.90",
        monthly_contribution: "25.00",
        promo: "2027-03-31",
        ownership: "joint",
        share_percent: 60,
        name: "Overdraft account",
        touched: true,
      });
      expect(await values(joint)).toEqual(["-380.00", "-412.50"]);
      expect(await row(sole)).toMatchObject({
        type: "Current",
        balance: "0.00",
        ownership: "sole",
        share_percent: null,
      });
      // Any other account is untouched, its ETag too.
      expect(await row(card)).toMatchObject({
        type: "Credit Card",
        balance: "-200.00",
        credit_limit: "3000.00",
        touched: false,
      });
      const left: Array<unknown> = await ds.query(
        "SELECT 1 FROM accounts WHERE type = 'Overdraft'",
      );
      expect(left).toEqual([]);
    });

    it("refuses Overdraft from then on, lets a Current go below zero and keeps the rule for the rest", async () => {
      await resetToMigrated(ds);
      await expect(insert("Overdraft", -10)).rejects.toThrow(/CHK_accounts_type/);
      const current = await insert("Current", -250);
      await history(current, 10, -250);
      await ds.query("UPDATE accounts SET balance = -900 WHERE id = $1", [current]);
      for (const type of ACCOUNT_TYPES_AT_1796930000000) {
        await insert(type, 0);
      }
      for (const type of LIABILITY_TYPES_AT_1796930000000) {
        await expect(insert(type, 1), type).rejects.toThrow(
          /CHK_accounts_liability_balance_non_positive/,
        );
        const id = await insert(type, -1);
        await expect(history(id, 3, 5), type).rejects.toThrow(/liability history/);
      }
      // A type change to a liability with positive history is still refused.
      const saving = await insert("Saving", 50);
      await history(saving, 4, 50);
      await expect(
        ds.query("UPDATE accounts SET type = 'Loan', balance = -50 WHERE id = $1", [saving]),
      ).rejects.toThrow(/liability history/);
      // A Current account may hold positive history and a positive balance.
      await history(current, 11, 75);
      expect(await values(current)).toEqual(["-250.00", "75.00"]);
      await ds.query("UPDATE accounts SET balance = 75 WHERE id = $1", [current]);
      expect(await row(current)).toMatchObject({ balance: "75.00" });
    });

    it("restages a staged import's Overdraft as the alias does, and leaves other batches alone", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      const staged = {
        accounts: [
          { ref: "od", name: "Bank overdraft", type: "Overdraft", details: { interestRate: 39.9 } },
          { ref: "cur", name: "Everyday", type: "Current" },
        ],
        balances: [
          // 300 overdrawn as sent, and -120.5 sent below zero: both stored -300 and -120.5.
          { accountRef: "od", month: "2026-09", value: 300 },
          { accountRef: "od", month: "2026-10", value: -120.5 },
          { accountRef: "od", month: "2026-11", value: 0 },
          { accountRef: "cur", month: "2026-10", value: 450 },
        ],
        chunkKeys: [],
      };
      const open = await stageBatch(staged);
      const committed = await stageBatch(staged, "committed");
      const plain = await stageBatch({
        accounts: [{ ref: "cur", name: "Everyday", type: "Current" }],
        balances: [{ accountRef: "cur", month: "2026-10", value: 450 }],
        chunkKeys: [],
      });
      const before = await payloadOf(plain);

      const logged = vi.spyOn(Logger.prototype, "log");
      await ds.runMigrations();
      expect(logged).toHaveBeenCalledWith(
        "Overdraft accounts made current accounts: 0; staged import batches restaged: 1",
      );
      logged.mockRestore();
      expect(await payloadOf(open)).toEqual({
        accounts: [
          {
            ref: "od",
            name: "Bank overdraft",
            type: "Current",
            importedAs: "Overdraft",
            details: { interestRate: 39.9 },
          },
          { ref: "cur", name: "Everyday", type: "Current" },
        ],
        balances: [
          { accountRef: "od", month: "2026-09", value: -300 },
          { accountRef: "od", month: "2026-10", value: -120.5 },
          { accountRef: "od", month: "2026-11", value: 0 },
          { accountRef: "cur", month: "2026-10", value: 450 },
        ],
        chunkKeys: [],
      });
      expect(await payloadOf(committed)).toEqual(staged);
      expect(await payloadOf(plain)).toEqual(before);
    });

    it("negates only refs whose own entries are all Overdraft, never a ref listed twice", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      // A pre-deploy batch listing "dup" once as Overdraft and once as Saving: its balances cannot
      // be told apart, so none is negated (its commit refuses the duplicate ref anyway).
      const open = await stageBatch({
        accounts: [
          { ref: "dup", name: "Bank overdraft", type: "Overdraft" },
          { ref: "dup", name: "Rainy day", type: "Saving" },
          { ref: "od", name: "Other overdraft", type: "Overdraft" },
        ],
        balances: [
          { accountRef: "dup", month: "2026-10", value: 800 },
          { accountRef: "od", month: "2026-10", value: 50 },
        ],
        chunkKeys: [],
      });

      await ds.runMigrations();
      expect(await payloadOf(open)).toEqual({
        accounts: [
          { ref: "dup", name: "Bank overdraft", type: "Current", importedAs: "Overdraft" },
          { ref: "dup", name: "Rainy day", type: "Saving" },
          { ref: "od", name: "Other overdraft", type: "Current", importedAs: "Overdraft" },
        ],
        balances: [
          { accountRef: "dup", month: "2026-10", value: 800 },
          { accountRef: "od", month: "2026-10", value: -50 },
        ],
        chunkKeys: [],
      });
    });

    it("logs counts only, and a second run changes nothing", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await insert("Overdraft", -10);
      await insert("Overdraft", -20, {}, "u2");
      const logged = vi.spyOn(Logger.prototype, "log");
      await ds.runMigrations();
      expect(logged).toHaveBeenCalledWith(
        "Overdraft accounts made current accounts: 2; staged import batches restaged: 0",
      );
      logged.mockClear();
      await runUpInTransaction(new OverdraftToCurrent1796930000000());
      expect(logged).toHaveBeenCalledWith(
        "Overdraft accounts made current accounts: 0; staged import batches restaged: 0",
      );
      logged.mockRestore();
      expect(await check()).toHaveLength(1);
    });

    it("with an off-list type stored, converts, keeps the liability rule and adds no type check", async () => {
      await resetToMigrated(ds);
      await undoThrough("AccountTypeCheck1795510100000");
      const od = await insert("Overdraft", -10);
      await insert("savings", 5);
      await ds.runMigrations();
      expect(await applied()).toContain(NAME);
      expect(await check()).toEqual([]);
      expect(await row(od)).toMatchObject({ type: "Current", balance: "-10.00" });
      await expect(insert("Loan", 1)).rejects.toThrow(
        /CHK_accounts_liability_balance_non_positive/,
      );
    });

    it("down restores the old checks and leaves converted accounts as Current", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      const od = await insert("Overdraft", -60);
      await ds.runMigrations();
      await undoThrough(NAME);
      expect(await row(od)).toMatchObject({ type: "Current", balance: "-60.00" });
      expect(await check()).toHaveLength(1);
      // The old rule again: Overdraft is a type, and a liability.
      const back = await insert("Overdraft", -5);
      await expect(
        ds.query("UPDATE accounts SET balance = 5 WHERE id = $1", [back]),
      ).rejects.toThrow(/CHK_accounts_liability_balance_non_positive/);
      await expect(history(back, 2, 5)).rejects.toThrow(/liability history/);
      // Up again on top of it converts the new one.
      await ds.runMigrations();
      expect(await row(back)).toMatchObject({ type: "Current", balance: "-5.00" });
    });
  });

  const imageTable = (): Promise<Array<unknown>> =>
    ds.query(
      "SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = $1",
      [PROFILE_COLUMN_DROP_TABLE],
    );

  describe("slice 9 profile column drops (audit slice 9, decision 12)", () => {
    const FIRST = at(DROPPED_PROFILE_COLUMNS, 0).migration;
    // A value other than the column's default for each dropped column, as Postgres prints it.
    const SET: Record<string, string> = {
      has_buy_to_let: "true",
      buy_to_let_count: "2",
      buy_to_let_property_value: "165000.50",
      buy_to_let_monthly_rental: "875.00",
      buy_to_let_mortgage_balance: "92000.00",
      buy_to_let_mortgage_rate: "5.10",
      buy_to_let_mortgage_type: "repayment",
      monthly_savings_target: "300.00",
      savings_allocation_mode: "total",
      savings_default_interest_rate: "4.25",
      dashboard_widget_sizes: '{"accounts":"wide"}',
      dashboard_widget_config: "{}",
      display_name: "Grace Hopper",
      has_second_income: "true",
    };
    const NAMES = DROPPED_PROFILE_COLUMNS.map((c) => c.column);
    const definitions = (): Promise<Array<unknown>> =>
      ds.query(
        `SELECT column_name, data_type, numeric_precision, numeric_scale, is_nullable, column_default
         FROM information_schema.columns
         WHERE table_schema = current_schema() AND table_name = 'user_profiles' AND column_name = ANY($1) ORDER BY column_name`,
        [NAMES],
      );
    const values = async (userId: string): Promise<Record<string, string | null>> => {
      const rows: Array<Record<string, string | null>> = await ds.query(
        `SELECT ${NAMES.map((n) => `"${n}"::text AS "${n}"`).join(", ")} FROM user_profiles WHERE user_id = $1`,
        [userId],
      );
      return at(rows, 0);
    };
    const imageRows = async (): Promise<
      Array<{ user_id: string; column_name: string; old_value: string }>
    > =>
      ds.query(
        `SELECT p.user_id, b.column_name, b.old_value FROM "${PROFILE_COLUMN_DROP_TABLE}" b
         JOIN user_profiles p ON p.id = b.profile_id ORDER BY p.user_id, b.column_name`,
      );
    // Undoes every drop, then stores one profile with every column set and one left at defaults.
    const seedBeforeDrops = async (): Promise<void> => {
      await resetToMigrated(ds);
      await undoThrough(FIRST);
      await ds.query(
        `INSERT INTO user_profiles (user_id, ${NAMES.map((n) => `"${n}"`).join(", ")})
         VALUES ('set', ${NAMES.map((_, i) => `$${i + 1}`).join(", ")})`,
        NAMES.map((n) => SET[n]),
      );
      await ds.query("INSERT INTO user_profiles (user_id) VALUES ('defaults')");
    };

    // Each retired column, named once in SET above.
    const COUNT = Object.keys(SET).length;

    it("lists each retired column once, each in its own migration", () => {
      expect(new Set(NAMES).size).toBe(COUNT);
      expect([...NAMES].sort()).toEqual(Object.keys(SET).sort());
      expect(new Set(DROPPED_PROFILE_COLUMNS.map((c) => c.migration)).size).toBe(COUNT);
      for (const { migration } of DROPPED_PROFILE_COLUMNS) {
        expect(MIGRATIONS.map((m) => m.name)).toContain(migration);
      }
    });

    it("drops each column after copying every value that differs from its default; a second run changes nothing", async () => {
      await seedBeforeDrops();
      const logged = vi.spyOn(Logger.prototype, "log");
      await ds.runMigrations();
      for (const { column, migration } of DROPPED_PROFILE_COLUMNS) {
        expect(await applied()).toContain(migration);
        // Counts only: no id and no value.
        expect(logged).toHaveBeenCalledWith(
          `user_profiles.${column} dropped; values kept in the before-image: 1`,
        );
      }
      logged.mockRestore();
      expect(await definitions()).toEqual([]);
      // The profile at defaults has nothing to keep: re-adding the column restores its default.
      expect(await imageRows()).toEqual(
        [...NAMES].sort().map((n) => ({ user_id: "set", column_name: n, old_value: SET[n] })),
      );

      const drops = MIGRATIONS.filter((m) =>
        DROPPED_PROFILE_COLUMNS.some((c) => c.migration === m.name),
      );
      expect(drops).toHaveLength(COUNT);
      for (const migration of drops) {
        await runUpInTransaction(
          new migration() as { up: (qr: import("typeorm").QueryRunner) => Promise<void> },
        );
      }
      expect(await definitions()).toEqual([]);
      expect(await imageRows()).toHaveLength(COUNT);
    });

    it("down re-adds each column as it was and puts every value back; the before-image goes with the last down", async () => {
      await seedBeforeDrops();
      const shapeBefore = await definitions();
      expect(shapeBefore).toHaveLength(COUNT);
      const defaultsBefore = await values("defaults");
      expect(await values("set")).toEqual(SET);

      await ds.runMigrations();
      // A profile created after the drop gets each column's default when it comes back.
      await ds.query("INSERT INTO user_profiles (user_id) VALUES ('after')");
      await undoThrough(FIRST);

      expect(await definitions()).toEqual(shapeBefore);
      expect(await values("set")).toEqual(SET);
      expect(await values("defaults")).toEqual(defaultsBefore);
      expect(await values("after")).toEqual(defaultsBefore);
      expect(await imageTable()).toEqual([]);

      // And up runs again from there.
      await ds.runMigrations();
      expect(await definitions()).toEqual([]);
      expect(await imageRows()).toHaveLength(COUNT);
      expect(await sortedTables()).toEqual(entityTables());
    });

    it("undoing one drop restores only that column and keeps the other copies", async () => {
      await seedBeforeDrops();
      await ds.runMigrations();
      const last = at(DROPPED_PROFILE_COLUMNS, DROPPED_PROFILE_COLUMNS.length - 1);
      await undoThrough(last.migration);
      const restored: Array<{ v: string }> = await ds.query(
        `SELECT "${last.column}"::text AS v FROM user_profiles WHERE user_id = 'set'`,
      );
      expect(restored).toEqual([{ v: SET[last.column] }]);
      const left = await imageRows();
      expect(left).toHaveLength(COUNT - 1);
      expect(left.map((r) => r.column_name)).not.toContain(last.column);
    });

    it("a deleted profile takes its before-image rows with it", async () => {
      await seedBeforeDrops();
      await ds.runMigrations();
      await ds.query("DELETE FROM user_profiles WHERE user_id = 'set'");
      expect(await imageRows()).toEqual([]);
    });
  });

  const dismissed = async (userId: string): Promise<boolean> => {
    const rows: Array<{ setup_checklist_dismissed: boolean }> = await ds.query(
      "SELECT setup_checklist_dismissed FROM user_profiles WHERE user_id = $1",
      [userId],
    );
    return at(rows, 0).setup_checklist_dismissed;
  };

  const dismissedColumn = async (): Promise<Array<unknown>> =>
    ds.query(
      `SELECT data_type, is_nullable, column_default FROM information_schema.columns
         WHERE table_name = 'user_profiles' AND column_name = 'setup_checklist_dismissed'`,
    );

  describe("SetupChecklistDismissed1795500100000 (audit slice 8, decision 13)", () => {
    const NAME = "SetupChecklistDismissed1795500100000";

    it("adds a not-null flag that reads false for every existing profile; a second run changes nothing", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      expect(await dismissedColumn()).toEqual([]);
      await ds.query("INSERT INTO user_profiles (user_id) VALUES ('before')");

      await ds.runMigrations();
      expect(await applied()).toContain(NAME);
      expect(await dismissedColumn()).toEqual([
        { data_type: "boolean", is_nullable: "NO", column_default: "false" },
      ]);
      // The browser held the dismissal before, so no profile starts dismissed.
      expect(await dismissed("before")).toBe(false);

      await ds.query(
        "UPDATE user_profiles SET setup_checklist_dismissed = true WHERE user_id = 'before'",
      );
      await runUpInTransaction(new SetupChecklistDismissed1795500100000());
      expect(await dismissed("before")).toBe(true);
    });

    it("drops the flag on revert, and up runs again", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      expect(await dismissedColumn()).toEqual([]);
      await ds.runMigrations();
      expect(await dismissedColumn()).toHaveLength(1);
      expect(await sortedTables()).toEqual(entityTables());
    });
  });

  const imageCount = async (): Promise<number> =>
    (await ds.query("SELECT count(*)::int AS n FROM mortgage_repayment_type_backfill"))[0].n;

  const types = (): Promise<Array<unknown>> =>
    ds.query(
      `SELECT user_id, account_subtype, repayment_type FROM accounts
         WHERE type = 'Mortgage' ORDER BY user_id, account_subtype NULLS FIRST, name`,
    );

  const mortgage = async (
    user: string,
    subtype: string | null,
    repaymentType: string | null = null,
    name = "Mortgage",
  ): Promise<string> => {
    const rows: Array<{ id: string }> = await ds.query(
      `INSERT INTO accounts (user_id, name, type, balance, account_subtype, repayment_type)
         VALUES ($1, $2, 'Mortgage', -100000, $3, $4) RETURNING id`,
      [user, name, subtype, repaymentType],
    );
    return at(rows, 0).id;
  };

  describe("BackfillMortgageRepaymentType1795530000000 (slice 4 rule 4 again, residential)", () => {
    const NAME = "BackfillMortgageRepaymentType1795530000000";
    const profile = (user: string, mortgageType: string): Promise<unknown> =>
      ds.query("INSERT INTO user_profiles (user_id, mortgage_type) VALUES ($1, $2)", [
        user,
        mortgageType,
      ]);

    it("fills only a user's sole residential mortgage from the profile; a second run changes nothing", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      // Filled: the only residential mortgage, by kind or (no kind, not named buy to let) as the
      // engine reads it, and one beside a buy-to-let mortgage, which does not count.
      await profile("a-sole", "interest-only");
      await mortgage("a-sole", "residential_mortgage");
      await profile("b-no-kind", "interest-only");
      await mortgage("b-no-kind", null, null, "Nationwide");
      await profile("c-with-btl", "repayment");
      await mortgage("c-with-btl", "residential_mortgage");
      await mortgage("c-with-btl", "btl_mortgage");
      // Left alone: two residential mortgages (no way to tell which the profile described), a
      // buy-to-let mortgage by kind or by name, and a mortgage that already has a type.
      await profile("d-two", "interest-only");
      await mortgage("d-two", "residential_mortgage", null, "First");
      await mortgage("d-two", null, null, "Second");
      await profile("e-btl", "interest-only");
      await mortgage("e-btl", "btl_mortgage");
      await profile("f-btl-name", "interest-only");
      await mortgage("f-btl-name", null, null, "BTL flat");
      await profile("g-typed", "interest-only");
      await mortgage("g-typed", "residential_mortgage", "repayment");
      // No profile: nothing to copy.
      await mortgage("h-no-profile", "residential_mortgage");

      await ds.runMigrations();
      const after = [
        {
          user_id: "a-sole",
          account_subtype: "residential_mortgage",
          repayment_type: "interest-only",
        },
        { user_id: "b-no-kind", account_subtype: null, repayment_type: "interest-only" },
        { user_id: "c-with-btl", account_subtype: "btl_mortgage", repayment_type: null },
        {
          user_id: "c-with-btl",
          account_subtype: "residential_mortgage",
          repayment_type: "repayment",
        },
        { user_id: "d-two", account_subtype: null, repayment_type: null },
        { user_id: "d-two", account_subtype: "residential_mortgage", repayment_type: null },
        { user_id: "e-btl", account_subtype: "btl_mortgage", repayment_type: null },
        { user_id: "f-btl-name", account_subtype: null, repayment_type: null },
        {
          user_id: "g-typed",
          account_subtype: "residential_mortgage",
          repayment_type: "repayment",
        },
        { user_id: "h-no-profile", account_subtype: "residential_mortgage", repayment_type: null },
      ];
      expect(await types()).toEqual(after);
      expect(await imageCount()).toBe(3);

      await runUpInTransaction(new BackfillMortgageRepaymentType1795530000000());
      expect(await types()).toEqual(after);
      expect(await imageCount()).toBe(3);
    });

    it("down puts back null where the copied value still stands, keeps a later answer, and drops the image", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await profile("a-copied", "interest-only");
      const copied = await mortgage("a-copied", "residential_mortgage");
      await profile("b-changed", "interest-only");
      const changed = await mortgage("b-changed", "residential_mortgage");
      await ds.runMigrations();
      // b answers on the Mortgage page after the copy: kept on revert.
      await ds.query("UPDATE accounts SET repayment_type = 'repayment' WHERE id = $1", [changed]);

      await undoThrough(NAME);
      const typeOf = async (id: string): Promise<unknown> =>
        at(
          await ds.query<Array<{ repayment_type: string | null }>>(
            "SELECT repayment_type FROM accounts WHERE id = $1",
            [id],
          ),
          0,
        ).repayment_type;
      expect(await typeOf(copied)).toBeNull();
      expect(await typeOf(changed)).toBe("repayment");
      expect(
        (await ds.query("SELECT to_regclass('public.mortgage_repayment_type_backfill') AS t"))[0].t,
      ).toBeNull();
      // And up runs again on the reverted schema.
      await ds.runMigrations();
      expect(await typeOf(copied)).toBe("interest-only");
      expect(await sortedTables()).toEqual(entityTables());
    });
  });

  const links = async (): Promise<Array<unknown>> =>
    ds.query(
      `SELECT 'invoice' AS kind, user_id, tax_record_id AS link FROM invoices
         UNION ALL SELECT 'entry', user_id, invoice_id FROM work_log_entries
         ORDER BY kind, user_id, link`,
    );

  const ownerIndexes = async (): Promise<Array<string>> =>
    (
      await ds.query<Array<{ indexname: string }>>(
        `SELECT indexname FROM pg_indexes WHERE indexname IN ($1, $2) ORDER BY indexname`,
        [INVOICES_OWNER_INDEX, TAX_RECORDS_OWNER_INDEX],
      )
    ).map((r) => r.indexname);

  const keys = async (): Promise<Array<{ conname: string; convalidated: boolean }>> =>
    ds.query(
      `SELECT conname, convalidated FROM pg_constraint
          WHERE conrelid IN ('invoices'::regclass, 'work_log_entries'::regclass) AND contype = 'f'
          ORDER BY conname`,
    );

  const entry = async (userId: string, invoiceId: string | null): Promise<string> =>
    at<{ id: string }>(
      await ds.query(
        `INSERT INTO work_log_entries (user_id, date, description, hours_worked, hourly_rate, amount, invoice_id)
           VALUES ($1, '2026-05-01', 'Work', 2, 50, 100, $2) RETURNING id`,
        [userId, invoiceId],
      ),
      0,
    ).id;

  const taxRecord = async (userId: string): Promise<string> =>
    at<{ id: string }>(
      await ds.query(
        `INSERT INTO tax_records (user_id, type, source, category, name, amount, date)
           VALUES ($1, 'income', 'self-employed', 'Freelance / Invoice', 'Invoice', 100, '2026-05-01') RETURNING id`,
        [userId],
      ),
      0,
    ).id;

  describe("InvoiceOwnerKeys1795635000000 (audit follow-up, 22 November 2026)", () => {
    const NAME = "InvoiceOwnerKeys1795635000000";
    let invoiceSeq = 0;
    const invoice = async (userId: string, taxRecordId: string | null): Promise<string> =>
      at<{ id: string }>(
        await ds.query(
          `INSERT INTO invoices (user_id, invoice_number, client_name, issue_date, due_date, tax_record_id)
           VALUES ($1, $2, 'Client', '2026-05-01', '2026-05-31', $3) RETURNING id`,
          [userId, `INV-${String(++invoiceSeq).padStart(4, "0")}`, taxRecordId],
        ),
        0,
      ).id;

    it("on tables with rows: keeps every link, refuses another user's row, nulls only the link on delete, and a second run changes nothing", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      // Rows stored before the migration runs, as on a live database.
      const record = await taxRecord("u1");
      const inv = await invoice("u1", record);
      const work = await entry("u1", inv);
      await entry("u1", null);
      const before = await links();

      const logged = vi.spyOn(Logger.prototype, "log");
      await ds.runMigrations();
      expect(await applied()).toContain(NAME);
      // Counts only, no id.
      expect(logged).toHaveBeenCalledWith("Invoices whose tax record is another user's: 0");
      expect(logged).toHaveBeenCalledWith("Work log entries whose invoice is another user's: 0");
      logged.mockRestore();
      expect(await links()).toEqual(before);
      expect(await keys()).toEqual([
        { conname: INVOICE_TAX_RECORD_OWNER_KEY, convalidated: true },
        { conname: WORK_LOG_INVOICE_OWNER_KEY, convalidated: true },
      ]);
      expect(await ownerIndexes()).toEqual([INVOICES_OWNER_INDEX, TAX_RECORDS_OWNER_INDEX]);

      // Another user's tax record or invoice is refused; the caller's own is accepted.
      const theirRecord = await taxRecord("u2");
      const theirInvoice = await invoice("u2", null);
      await expect(invoice("u1", theirRecord)).rejects.toThrow(/foreign key/i);
      await expect(entry("u1", theirInvoice)).rejects.toThrow(/foreign key/i);
      await expect(
        ds.query("UPDATE work_log_entries SET invoice_id = $1 WHERE id = $2", [theirInvoice, work]),
      ).rejects.toThrow(/foreign key/i);

      await runUpInTransaction(new InvoiceOwnerKeys1795635000000());
      expect((await keys()).map((k) => k.conname)).toEqual([
        INVOICE_TAX_RECORD_OWNER_KEY,
        WORK_LOG_INVOICE_OWNER_KEY,
      ]);

      // Deleting the tax record, then the invoice, nulls only the link: the rows and owners stay.
      await ds.query("DELETE FROM tax_records WHERE id = $1", [record]);
      await ds.query("DELETE FROM invoices WHERE id = $1", [inv]);
      expect(
        await ds.query("SELECT user_id, invoice_id FROM work_log_entries WHERE id = $1", [work]),
      ).toEqual([{ user_id: "u1", invoice_id: null }]);
      await ds.query("DELETE FROM tax_records WHERE id = $1", [theirRecord]);
      expect(await ds.query("SELECT count(*)::int AS n FROM invoices")).toEqual([{ n: 1 }]);
    });

    it("with another user's link already stored, changes no row, keeps the id-only key and checks new rows", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      const theirRecord = await taxRecord("u2");
      const mine = await invoice("u1", theirRecord);
      await entry("u1", mine);
      const before = await links();

      const logged = vi.spyOn(Logger.prototype, "log");
      const warned = vi.spyOn(Logger.prototype, "warn");
      await ds.runMigrations();
      expect(logged).toHaveBeenCalledWith("Invoices whose tax record is another user's: 1");
      expect(logged).toHaveBeenCalledWith("Work log entries whose invoice is another user's: 0");
      expect(warned).toHaveBeenCalledWith(
        `${INVOICE_TAX_RECORD_OWNER_KEY} left NOT VALID and ${INVOICE_TAX_RECORD_KEY} kept: new and changed rows are checked, existing rows are unchanged`,
      );
      logged.mockRestore();
      warned.mockRestore();
      expect(await applied()).toContain(NAME);
      expect(await links()).toEqual(before);
      expect(await keys()).toEqual([
        { conname: INVOICE_TAX_RECORD_KEY, convalidated: true },
        { conname: INVOICE_TAX_RECORD_OWNER_KEY, convalidated: false },
        { conname: WORK_LOG_INVOICE_OWNER_KEY, convalidated: true },
      ]);
      // The stored invoice still saves a change that leaves its link alone; a new one is refused.
      await ds.query("UPDATE invoices SET notes = 'kept' WHERE id = $1", [mine]);
      await expect(invoice("u1", theirRecord)).rejects.toThrow(/foreign key/i);
    });

    it("down puts back the id-only keys, drops the owner keys and indexes, and keeps every row", async () => {
      await resetToMigrated(ds);
      const record = await taxRecord("u1");
      const inv = await invoice("u1", record);
      await entry("u1", inv);
      const before = await links();

      await undoThrough(NAME);
      expect(await keys()).toEqual([
        { conname: INVOICE_TAX_RECORD_KEY, convalidated: true },
        { conname: WORK_LOG_INVOICE_KEY, convalidated: true },
      ]);
      expect(await ownerIndexes()).toEqual([]);
      expect(await links()).toEqual(before);
      // The id-only keys are back in force.
      await expect(invoice("u1", "00000000-0000-4000-8000-000000000000")).rejects.toThrow(
        /foreign key/i,
      );
      // Down after an up that kept the old key (a mismatched row) leaves one copy of it.
      await ds.query("UPDATE invoices SET tax_record_id = $1 WHERE id = $2", [
        await taxRecord("u2"),
        inv,
      ]);
      await ds.runMigrations();
      await undoThrough(NAME);
      expect((await keys()).map((k) => k.conname)).toEqual([
        INVOICE_TAX_RECORD_KEY,
        WORK_LOG_INVOICE_KEY,
      ]);
    });
  });

  const categoryOf = async (id: string): Promise<unknown> =>
    at(
      await ds.query<Array<{ category: string }>>(
        "SELECT category FROM tax_records WHERE id = $1",
        [id],
      ),
      0,
    ).category;

  describe("InvoiceTaxRecordCategory1795640000000 (synced invoices counted in the estimate)", () => {
    const NAME = "InvoiceTaxRecordCategory1795640000000";
    const record = async (userId: string, category: string, name = "Invoice"): Promise<string> =>
      at<{ id: string }>(
        await ds.query(
          `INSERT INTO tax_records (user_id, type, source, category, name, amount, date)
           VALUES ($1, 'income', 'self-employed', $2, $3, 100, '2026-05-01') RETURNING id`,
          [userId, category, name],
        ),
        0,
      ).id;
    let invoiceSeq = 0;
    const invoiceFor = async (userId: string, taxRecordId: string): Promise<void> => {
      await ds.query(
        `INSERT INTO invoices (user_id, invoice_number, client_name, issue_date, due_date, status, tax_record_id)
         VALUES ($1, $2, 'Client', '2026-05-01', '2026-05-31', 'paid', $3)`,
        [userId, `INV-${String(++invoiceSeq).padStart(4, "0")}`, taxRecordId],
      );
    };
    const imageTable = async (): Promise<unknown> =>
      at(
        await ds.query<Array<{ t: string | null }>>("SELECT to_regclass($1) AS t", [
          `public.${INVOICE_TAX_RECORD_CATEGORY_BACKFILL_TABLE}`,
        ]),
        0,
      ).t;

    it("moves only invoice-linked 'Freelance / Invoice' records, leaves a hand-typed one, logs a count, and runs once", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      // Stored before the migration, as on a live database.
      const synced = await record("u1", "Freelance / Invoice");
      await invoiceFor("u1", synced);
      const handTyped = await record("u1", "Freelance / Invoice", "Invoice INV-0009 - Typed");
      const alreadyCounted = await record("u1", "self_employed_income");
      await invoiceFor("u1", alreadyCounted);

      const logged = vi.spyOn(Logger.prototype, "log");
      await ds.runMigrations();
      expect(logged).toHaveBeenCalledWith("Invoice tax records moved to self-employed income: 1");
      logged.mockRestore();
      expect(await applied()).toContain(NAME);
      expect(await categoryOf(synced)).toBe("self_employed_income");
      expect(await categoryOf(handTyped)).toBe("Freelance / Invoice");
      expect(await categoryOf(alreadyCounted)).toBe("self_employed_income");
      expect(
        await ds.query(`SELECT tax_record_id FROM ${INVOICE_TAX_RECORD_CATEGORY_BACKFILL_TABLE}`),
      ).toEqual([{ tax_record_id: synced }]);

      // A second run (another instance in a rolling deploy) finds the image and changes nothing.
      const later = await record("u1", "Freelance / Invoice");
      await invoiceFor("u1", later);
      await runUpInTransaction(new InvoiceTaxRecordCategory1795640000000());
      expect(await categoryOf(later)).toBe("Freelance / Invoice");
    });

    it("down restores exactly the records up changed, never a hand-typed or later-synced one, and drops the image", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      const synced = await record("u1", "Freelance / Invoice");
      await invoiceFor("u1", synced);
      const handTyped = await record("u1", "Freelance / Invoice", "Invoice INV-0009 - Typed");
      const alreadyCounted = await record("u1", "self_employed_income");
      await invoiceFor("u1", alreadyCounted);
      await ds.runMigrations();
      // Synced by the fixed writer after up(): linked and already self_employed_income.
      const syncedAfter = await record("u1", "self_employed_income");
      await invoiceFor("u1", syncedAfter);

      await undoThrough(NAME);
      expect(await categoryOf(synced)).toBe("Freelance / Invoice");
      expect(await categoryOf(handTyped)).toBe("Freelance / Invoice");
      expect(await categoryOf(alreadyCounted)).toBe("self_employed_income");
      expect(await categoryOf(syncedAfter)).toBe("self_employed_income");
      expect(await imageTable()).toBeNull();
      // And up runs again on the reverted data.
      await ds.runMigrations();
      expect(await categoryOf(synced)).toBe("self_employed_income");
      expect(await categoryOf(handTyped)).toBe("Freelance / Invoice");
      expect(await sortedTables()).toEqual(entityTables());
    });

    it("a deleted tax record takes its image row with it", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      const synced = await record("u1", "Freelance / Invoice");
      await invoiceFor("u1", synced);
      await ds.runMigrations();
      await ds.query("DELETE FROM tax_records WHERE id = $1", [synced]);
      expect(
        await ds.query(
          `SELECT count(*)::int AS n FROM ${INVOICE_TAX_RECORD_CATEGORY_BACKFILL_TABLE}`,
        ),
      ).toEqual([{ n: 0 }]);
    });
  });

  const linkOf = async (id: string) =>
    at<{ account_id: string | null }>(
      await ds.query("SELECT account_id FROM tax_records WHERE id = $1", [id]),
      0,
    ).account_id;

  const indexes = async (): Promise<Array<string>> =>
    (
      await ds.query<Array<{ indexname: string }>>(
        `SELECT indexname FROM pg_indexes WHERE tablename = 'tax_records' AND indexname = $1`,
        [TAX_RECORD_ACCOUNT_OWNER_INDEX],
      )
    ).map((r) => r.indexname);

  const key = (): Promise<Array<unknown>> =>
    ds.query(`SELECT 1 FROM pg_constraint WHERE conname = '${TAX_RECORD_ACCOUNT_FOREIGN_KEY}'`);

  const column = (): Promise<Array<unknown>> =>
    ds.query(
      "SELECT 1 FROM information_schema.columns WHERE table_name = 'tax_records' AND column_name = 'account_id'",
    );

  describe("TaxRecordAccountLink1795550000000 (audit slice 7)", () => {
    const NAME = "TaxRecordAccountLink1795550000000";
    const account = async (userId: string): Promise<string> =>
      at<{ id: string }>(
        await ds.query(
          `INSERT INTO accounts (user_id, name, type, account_subtype, balance, currency)
           VALUES ($1, 'Let flat', 'Property', 'rental', 0, 'GBP') RETURNING id`,
          [userId],
        ),
        0,
      ).id;
    const record = async (userId: string, accountId: string | null): Promise<string> =>
      at<{ id: string }>(
        await ds.query(
          `INSERT INTO tax_records (user_id, type, source, category, name, amount, date, account_id)
           VALUES ($1, 'income', 'rental', 'rental_income', 'Rent', 100, '2026-05-01', $2) RETURNING id`,
          [userId, accountId],
        ),
        0,
      ).id;

    it("adds the column, the owner key and its index, and a second run changes nothing", async () => {
      await resetToMigrated(ds);
      expect(await applied()).toContain(NAME);
      expect(await column()).toHaveLength(1);
      expect(await key()).toHaveLength(1);
      expect(await indexes()).toEqual([TAX_RECORD_ACCOUNT_OWNER_INDEX]);
      const mine = await account("u1");
      const linked = await record("u1", mine);
      const before = await columns();
      await runUpInTransaction(new TaxRecordAccountLink1795550000000());
      expect(await columns()).toEqual(before);
      expect(await key()).toHaveLength(1);
      expect(await linkOf(linked)).toBe(mine);
    });

    it("refuses another user's account and unlinks a record when its account is deleted", async () => {
      await resetToMigrated(ds);
      const theirs = await account("u2");
      await expect(record("u1", theirs)).rejects.toThrow(/foreign key/i);
      const mine = await account("u1");
      const linked = await record("u1", mine);
      await ds.query("DELETE FROM accounts WHERE id = $1", [mine]);
      // The record stays, keeps its user, and is no longer linked.
      expect(
        at(
          await ds.query("SELECT user_id, account_id FROM tax_records WHERE id = $1", [linked]),
          0,
        ),
      ).toEqual({ user_id: "u1", account_id: null });
    });

    it("drops the indexes, the key and the column on revert, keeping the records", async () => {
      await resetToMigrated(ds);
      const linked = await record("u1", await account("u1"));
      await undoThrough(NAME);
      expect(await column()).toEqual([]);
      expect(await key()).toEqual([]);
      expect(await indexes()).toEqual([]);
      expect(await ds.query("SELECT id FROM tax_records")).toEqual([{ id: linked }]);
      // Up again after down: back to the full shape.
      await ds.runMigrations();
      expect(await column()).toHaveLength(1);
      expect(await key()).toHaveLength(1);
    });
  });

  const beforeImage = async (): Promise<Array<unknown>> =>
    ds.query(
      `SELECT account_id, old_sole_or_joint, old_share_percent, new_share_percent FROM "${RENTAL_SHARE_BACKFILL_TABLE}" ORDER BY account_id`,
    );

  const property = async (
    userId: string,
    subtype: string,
    ownership: string,
    share: number | null,
  ): Promise<string> =>
    at<{ id: string }>(
      await ds.query(
        `INSERT INTO accounts (user_id, name, type, account_subtype, balance, currency, ownership, share_percent)
           VALUES ($1, 'Property', 'Property', $2, 0, 'GBP', $3, $4) RETURNING id`,
        [userId, subtype, ownership, share],
      ),
      0,
    ).id;

  describe("RentalShareOntoPropertyAccounts1795550100000 (audit slice 7, decision 6)", () => {
    const NAME = "RentalShareOntoPropertyAccounts1795550100000";
    const profile = (userId: string, share: number) =>
      ds.query("INSERT INTO user_profiles (user_id, property_ownership_share) VALUES ($1, $2)", [
        userId,
        share,
      ]);
    const share = async (id: string) =>
      at(await ds.query("SELECT ownership, share_percent FROM accounts WHERE id = $1", [id]), 0);

    it("gives a sole rental the profile's share, leaves the rest, and a second run changes nothing", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await profile("half", 50);
      await profile("whole", 100);
      // "none" has no profile row at all.
      await profile("thirds", 33.4);
      // 99.6 rounds to 100, which is held solely: the account stays sole.
      await profile("nearly", 99.6);
      const soleRental = await property("half", "rental", "sole", null);
      const home = await property("half", "home", "sole", null);
      const jointRental = await property("half", "rental", "joint", 40);
      const wholeRental = await property("whole", "rental", "sole", null);
      const noShareRental = await property("none", "rental", "sole", null);
      // 33.4 rounds to 33, as MoveBuyToLetProfileIntoAccounts rounds it.
      const roundedRental = await property("thirds", "rental", "sole", null);
      const nearlyWholeRental = await property("nearly", "rental", "sole", null);
      const logged = vi.spyOn(Logger.prototype, "log");
      await ds.runMigrations();
      // Counts only: two accounts changed, and no id in the message.
      expect(logged).toHaveBeenCalledWith(
        "Sole rental property accounts given the profile's share: 2",
      );
      logged.mockRestore();
      expect(await applied()).toContain(NAME);
      expect(await share(soleRental)).toEqual({ ownership: "joint", share_percent: 50 });
      expect(await share(roundedRental)).toEqual({ ownership: "joint", share_percent: 33 });
      expect(await share(home)).toEqual({ ownership: "sole", share_percent: null });
      expect(await share(jointRental)).toEqual({ ownership: "joint", share_percent: 40 });
      expect(await share(wholeRental)).toEqual({ ownership: "sole", share_percent: null });
      expect(await share(noShareRental)).toEqual({ ownership: "sole", share_percent: null });
      expect(await share(nearlyWholeRental)).toEqual({ ownership: "sole", share_percent: null });
      const image = await beforeImage();
      expect(image).toHaveLength(2);
      expect(image).toEqual(
        expect.arrayContaining([
          {
            account_id: soleRental,
            old_sole_or_joint: "sole",
            old_share_percent: null,
            new_share_percent: 50,
          },
          {
            account_id: roundedRental,
            old_sole_or_joint: "sole",
            old_share_percent: null,
            new_share_percent: 33,
          },
        ]),
      );
      // A share set after the migration is the person's choice: a second run leaves it.
      await ds.query("UPDATE accounts SET ownership = 'sole', share_percent = NULL WHERE id = $1", [
        soleRental,
      ]);
      await runUpInTransaction(new RentalShareOntoPropertyAccounts1795550100000());
      expect(await share(soleRental)).toEqual({ ownership: "sole", share_percent: null });
      expect(await beforeImage()).toHaveLength(2);
    });

    it("puts each changed account's ownership back on revert and drops the before-image", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await profile("half", 50);
      const soleRental = await property("half", "rental", "sole", null);
      await ds.runMigrations();
      expect(await share(soleRental)).toEqual({ ownership: "joint", share_percent: 50 });
      await undoThrough(NAME);
      expect(await share(soleRental)).toEqual({ ownership: "sole", share_percent: null });
      const tables: Array<unknown> = await ds.query(
        `SELECT 1 FROM information_schema.tables WHERE table_name = '${RENTAL_SHARE_BACKFILL_TABLE}'`,
      );
      expect(tables).toEqual([]);
    });

    it("keeps a share the person set after the migration when it is reverted", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await profile("half", 50);
      await profile("other", 50);
      const changedSince = await property("half", "rental", "sole", null);
      const untouched = await property("other", "rental", "sole", null);
      await ds.runMigrations();
      // The person sets their own share on one account after the migration.
      await ds.query("UPDATE accounts SET share_percent = 40 WHERE id = $1", [changedSince]);
      await undoThrough(NAME);
      expect(await share(changedSince)).toEqual({ ownership: "joint", share_percent: 40 });
      expect(await share(untouched)).toEqual({ ownership: "sole", share_percent: null });
    });

    it("drops the before-image row with its account", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await profile("half", 50);
      const soleRental = await property("half", "rental", "sole", null);
      await ds.runMigrations();
      expect(await beforeImage()).toHaveLength(1);
      await ds.query("DELETE FROM accounts WHERE id = $1", [soleRental]);
      expect(await beforeImage()).toEqual([]);
    });
  });

  describe("BudgetEntryShareOneHome1795570000000 (E34 C1, one home per value)", () => {
    const NAME = "BudgetEntryShareOneHome1795570000000";
    const line = async (
      userId: string,
      linkKind: string | null,
      ownership: string,
      share: number | null,
      category = "bills",
    ): Promise<string> =>
      at<{ id: string }>(
        await ds.query(
          `INSERT INTO budget_entries (user_id, category, name, amount, is_income, link_kind, ownership, share_percent)
           VALUES ($1, $2, 'Line', 0, $3, $4, $5, $6) RETURNING id`,
          [userId, category, linkKind === "take_home", linkKind, ownership, share],
        ),
        0,
      ).id;
    const share = async (id: string) =>
      at(
        await ds.query("SELECT ownership, share_percent FROM budget_entries WHERE id = $1", [id]),
        0,
      );
    const beforeImage = async (): Promise<Array<unknown>> =>
      ds.query(
        `SELECT budget_entry_id, old_sole_or_joint, old_share_percent FROM "${BUDGET_ENTRY_SHARE_BACKFILL_TABLE}" ORDER BY budget_entry_id`,
      );
    const imageExists = async (): Promise<boolean> =>
      (
        await ds.query(
          `SELECT 1 FROM information_schema.tables WHERE table_name = '${BUDGET_ENTRY_SHARE_BACKFILL_TABLE}'`,
        )
      ).length > 0;

    /** One line of each kind the migration changes, and three it leaves. */
    const seedLines = async () => ({
      jointSavings: await line("u1", "savings", "joint", 40, "savings"),
      soleTakeHomeWithShare: await line("u1", "take_home", "sole", 30, "income"),
      jointWhole: await line("u1", null, "joint", 100),
      soleWithShare: await line("u1", null, "sole", 25),
      jointDebt: await line("u2", "debt", "joint", 50, "debt"),
      soleDebt: await line("u1", "debt", "sole", null, "debt"),
      jointHousing: await line("u1", "housing", "joint", 50, "housing"),
      jointUnlinked: await line("u1", null, "joint", 60),
    });

    it("sets each line that breaks the rules to sole with no share, keeps the rest, and a second run changes nothing", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      const lines = await seedLines();
      const logged = vi.spyOn(Logger.prototype, "log");
      await ds.runMigrations();
      // Counts only: five lines changed, and no id in the message.
      expect(logged).toHaveBeenCalledWith("Budget lines set to sole with no share: 5");
      logged.mockRestore();
      expect(await applied()).toContain(NAME);
      const sole = { ownership: "sole", share_percent: null };
      for (const id of [
        lines.jointSavings,
        lines.soleTakeHomeWithShare,
        lines.jointWhole,
        lines.soleWithShare,
        lines.jointDebt,
        lines.soleDebt,
      ]) {
        expect(await share(id)).toEqual(sole);
      }
      // A housing line is the home of a shared rent's share (JO-8); an unlinked line keeps its own.
      expect(await share(lines.jointHousing)).toEqual({ ownership: "joint", share_percent: 50 });
      expect(await share(lines.jointUnlinked)).toEqual({ ownership: "joint", share_percent: 60 });
      const image = await beforeImage();
      expect(image).toHaveLength(5);
      expect(image).toEqual(
        expect.arrayContaining([
          {
            budget_entry_id: lines.jointSavings,
            old_sole_or_joint: "joint",
            old_share_percent: 40,
          },
          {
            budget_entry_id: lines.soleTakeHomeWithShare,
            old_sole_or_joint: "sole",
            old_share_percent: 30,
          },
          { budget_entry_id: lines.jointWhole, old_sole_or_joint: "joint", old_share_percent: 100 },
          {
            budget_entry_id: lines.soleWithShare,
            old_sole_or_joint: "sole",
            old_share_percent: 25,
          },
          { budget_entry_id: lines.jointDebt, old_sole_or_joint: "joint", old_share_percent: 50 },
        ]),
      );
      // A share set after the migration is the person's choice: a second run leaves it.
      await ds.query(
        "UPDATE budget_entries SET ownership = 'joint', share_percent = 70 WHERE id = $1",
        [lines.jointWhole],
      );
      await runUpInTransaction(new BudgetEntryShareOneHome1795570000000());
      expect(await share(lines.jointWhole)).toEqual({ ownership: "joint", share_percent: 70 });
      expect(await beforeImage()).toHaveLength(5);
    });

    it("refuses a joint share of 0 or 100, a share on a sole line, and a share on a take-home, savings or debt line", async () => {
      await resetToMigrated(ds);
      const refused: Array<[string | null, string, number | null, string]> = [
        [null, "joint", 100, "CHK_budget_entries_share_percent"],
        [null, "joint", 0, "CHK_budget_entries_share_percent"],
        [null, "sole", 10, "CHK_budget_entries_sole_no_share"],
        ["savings", "joint", 50, "CHK_budget_entries_linked_no_share"],
        ["debt", "joint", 50, "CHK_budget_entries_linked_no_share"],
        ["take_home", "joint", 50, "CHK_budget_entries_linked_no_share"],
      ];
      for (const [linkKind, ownership, value, constraint] of refused) {
        const category =
          linkKind === "take_home" ? "income" : linkKind === null ? "bills" : linkKind;
        await expect(line("u-check", linkKind, ownership, value, category)).rejects.toThrow(
          constraint,
        );
      }
      // Still allowed: a joint housing line, a joint line at 1 or 99, and a sole linked line.
      await line("u-check", "housing", "joint", 50, "housing");
      await line("u-check", null, "joint", 1);
      await line("u-check", null, "joint", 99);
      await line("u-check", "savings", "sole", null, "savings");
    });

    it("puts the old ownership and share back on revert, keeps a share set since, restores the 1 to 100 check and drops the before-image", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      const lines = await seedLines();
      await ds.runMigrations();
      // The person sets their own share on one line after the migration.
      await ds.query(
        "UPDATE budget_entries SET ownership = 'joint', share_percent = 70 WHERE id = $1",
        [lines.jointWhole],
      );
      await undoThrough(NAME);
      expect(await share(lines.jointSavings)).toEqual({ ownership: "joint", share_percent: 40 });
      expect(await share(lines.soleTakeHomeWithShare)).toEqual({
        ownership: "sole",
        share_percent: 30,
      });
      expect(await share(lines.soleWithShare)).toEqual({ ownership: "sole", share_percent: 25 });
      expect(await share(lines.jointDebt)).toEqual({ ownership: "joint", share_percent: 50 });
      expect(await share(lines.jointWhole)).toEqual({ ownership: "joint", share_percent: 70 });
      expect(await share(lines.soleDebt)).toEqual({ ownership: "sole", share_percent: null });
      expect(await share(lines.jointHousing)).toEqual({ ownership: "joint", share_percent: 50 });
      expect(await imageExists()).toBe(false);
      // The old checks only: 100 on a joint line and a share on a sole line are accepted again.
      await line("u-down", null, "joint", 100);
      await line("u-down", null, "sole", 10);
      await ds.runMigrations();
    });

    it("drops the before-image row with its budget line", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      const id = await line("u1", null, "joint", 100);
      await ds.runMigrations();
      expect(await beforeImage()).toHaveLength(1);
      await ds.query("DELETE FROM budget_entries WHERE id = $1", [id]);
      expect(await beforeImage()).toEqual([]);
    });
  });

  const pay = (): Promise<Array<unknown>> =>
    ds.query(
      `SELECT user_id, annual_salary::text AS salary, monthly_take_home::text AS take_home
         FROM user_profiles ORDER BY user_id`,
    );

  describe("ClearTakeHomeSalaries1795530100000 (old onboarding wrote take-home x 12 as salary)", () => {
    const NAME = "ClearTakeHomeSalaries1795530100000";
    const BEFORE_CUTOFF = "2026-12-31T23:59:59Z";
    const imageRows = async (): Promise<number> =>
      (await ds.query("SELECT count(*)::int AS n FROM take_home_salary_backfill"))[0].n;
    const imageExists = async (): Promise<boolean> =>
      (await ds.query("SELECT to_regclass('public.take_home_salary_backfill') IS NOT NULL AS t"))[0]
        .t;
    const withClock = (now: string): ClearTakeHomeSalaries1795530100000 => {
      const migration = new ClearTakeHomeSalaries1795530100000();
      migration.now = new Date(now);
      return migration;
    };
    // Worked by hand: 2,500 x 12 = 30,000 (> 12,570, cleared); 1,000 x 12 = 12,000 and
    // 1,047.50 x 12 = 12,570 (at or below the personal allowance, ambiguous, kept); 30,000 with
    // take-home 1,993.00 is a gross salary (1,993 x 12 = 23,916, not 30,000), kept.
    const seed = async (): Promise<void> => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      expect(await imageExists()).toBe(false);
      await ds.query(
        `INSERT INTO user_profiles (user_id, annual_salary, monthly_take_home)
         VALUES ('a-take-home', 30000, 2500), ('b-low', 12000, 1000), ('c-allowance', 12570, 1047.50),
                ('d-gross', 30000, 1993.00), ('e-no-take-home', 30000, NULL)`,
      );
    };
    const UNTOUCHED = [
      { user_id: "a-take-home", salary: "30000.00", take_home: "2500.00" },
      { user_id: "b-low", salary: "12000.00", take_home: "1000.00" },
      { user_id: "c-allowance", salary: "12570.00", take_home: "1047.50" },
      { user_id: "d-gross", salary: "30000.00", take_home: "1993.00" },
      { user_id: "e-no-take-home", salary: "30000.00", take_home: null },
    ];
    const CLEARED = [
      { user_id: "a-take-home", salary: null, take_home: "2500.00" },
      ...UNTOUCHED.slice(1),
    ];

    it("clears a salary that is take-home x 12 above 12,570 and keeps the take-home", async () => {
      await seed();
      await runUpInTransaction(withClock(BEFORE_CUTOFF));
      expect(await pay()).toEqual(CLEARED);
      expect(await imageRows()).toBe(1);
    });

    it("clears a pair a penny above the threshold: 1,047.51 x 12 = 12,570.12 > 12,570", async () => {
      await seed();
      await ds.query(
        "INSERT INTO user_profiles (user_id, annual_salary, monthly_take_home) VALUES ('f-just-above', 12570.12, 1047.51)",
      );
      await runUpInTransaction(withClock(BEFORE_CUTOFF));
      const [row] = await ds.query(
        "SELECT annual_salary AS salary, monthly_take_home AS take_home FROM user_profiles WHERE user_id = 'f-just-above'",
      );
      expect(row).toEqual({ salary: null, take_home: "1047.51" });
      expect(await imageRows()).toBe(2);
    });

    it("on or after the cutoff changes nothing, and still marks itself as run", async () => {
      await seed();
      await runUpInTransaction(withClock(TAKE_HOME_SALARY_CLEAR_BEFORE));
      expect(await pay()).toEqual(UNTOUCHED);
      expect(await imageExists()).toBe(true);
      expect(await imageRows()).toBe(0);
    });

    it("runs once: a second run changes nothing", async () => {
      await seed();
      await runUpInTransaction(withClock(BEFORE_CUTOFF));
      await ds.query(
        "INSERT INTO user_profiles (user_id, annual_salary, monthly_take_home) VALUES ('f-later', 36000, 3000)",
      );
      await runUpInTransaction(withClock(BEFORE_CUTOFF));
      expect(await pay()).toEqual([
        ...CLEARED,
        { user_id: "f-later", salary: "36000.00", take_home: "3000.00" },
      ]);
      expect(await imageRows()).toBe(1);
    });

    it("down restores the salary where it is still null with the same take-home, keeps one saved since, and drops the image", async () => {
      await seed();
      await ds.query(
        `INSERT INTO user_profiles (user_id, annual_salary, monthly_take_home)
         VALUES ('g-resaved', 24000, 2000), ('h-new-take-home', 18000, 1500)`,
      );
      await runUpInTransaction(withClock(BEFORE_CUTOFF));
      expect(await imageRows()).toBe(3);
      // g saves a gross salary after the clear; h changes take-home: both answers are kept.
      await ds.query("UPDATE user_profiles SET annual_salary = 40000 WHERE user_id = 'g-resaved'");
      await ds.query(
        "UPDATE user_profiles SET monthly_take_home = 1600 WHERE user_id = 'h-new-take-home'",
      );
      await runMigrationDown(new ClearTakeHomeSalaries1795530100000());
      expect(await pay()).toEqual([
        ...UNTOUCHED.slice(0, 5),
        { user_id: "g-resaved", salary: "40000.00", take_home: "2000.00" },
        { user_id: "h-new-take-home", salary: null, take_home: "1600.00" },
      ]);
      expect(await imageExists()).toBe(false);
      // Down after a skipped run (no image) also works.
      await runMigrationDown(new ClearTakeHomeSalaries1795530100000());
    });

    it("its image rows go with the profile", async () => {
      await seed();
      await runUpInTransaction(withClock(BEFORE_CUTOFF));
      await ds.query("DELETE FROM user_profiles WHERE user_id = 'a-take-home'");
      expect(await imageRows()).toBe(0);
    });
  });

  describe("ClearResetPensionZeros1795530200000 (old financial data reset wrote 0/0/false)", () => {
    const NAME = "ClearResetPensionZeros1795530200000";
    const BEFORE_CUTOFF = "2026-12-31T23:59:59Z";
    const answers = (): Promise<Array<unknown>> =>
      ds.query(
        `SELECT user_id, pension_percent::text AS own, pension_employer_percent::text AS employer,
                is_salary_sacrifice AS sacrifice
         FROM user_profiles ORDER BY user_id`,
      );
    const imageRows = async (): Promise<number> =>
      (await ds.query("SELECT count(*)::int AS n FROM reset_pension_zeros_backfill"))[0].n;
    const imageExists = async (): Promise<boolean> =>
      (
        await ds.query("SELECT to_regclass('public.reset_pension_zeros_backfill') IS NOT NULL AS t")
      )[0].t;
    const withClock = (now: string): ClearResetPensionZeros1795530200000 => {
      const migration = new ClearResetPensionZeros1795530200000();
      migration.now = new Date(now);
      return migration;
    };
    const seed = async (): Promise<void> => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      expect(await imageExists()).toBe(false);
      await ds.query(
        `INSERT INTO user_profiles (user_id, has_reset_financial_data, pension_percent, pension_employer_percent, is_salary_sacrifice)
         VALUES ('a-reset', true, 0, 0, false), ('b-no-flag', false, 0, 0, false),
                ('c-five', true, 5, 0, false)`,
      );
    };
    const UNTOUCHED = [
      { user_id: "a-reset", own: "0.0000", employer: "0.0000", sacrifice: false },
      { user_id: "b-no-flag", own: "0.0000", employer: "0.0000", sacrifice: false },
      { user_id: "c-five", own: "5.0000", employer: "0.0000", sacrifice: false },
    ];
    const CLEARED = [
      { user_id: "a-reset", own: null, employer: null, sacrifice: null },
      ...UNTOUCHED.slice(1),
    ];

    it("clears 0/0/false on a profile flagged as reset, and keeps the rest", async () => {
      await seed();
      await runUpInTransaction(withClock(BEFORE_CUTOFF));
      expect(await answers()).toEqual(CLEARED);
      expect(await imageRows()).toBe(1);
    });

    it("on or after the cutoff changes nothing, and still marks itself as run", async () => {
      await seed();
      await runUpInTransaction(withClock(PENSION_DEFAULTS_CLEAR_BEFORE));
      expect(await answers()).toEqual(UNTOUCHED);
      expect(await imageExists()).toBe(true);
      expect(await imageRows()).toBe(0);
    });

    it("runs once: a second run keeps a 0/0/false answer saved since", async () => {
      await seed();
      await runUpInTransaction(withClock(BEFORE_CUTOFF));
      await ds.query(
        "UPDATE user_profiles SET pension_percent = 0, pension_employer_percent = 0, is_salary_sacrifice = false WHERE user_id = 'a-reset'",
      );
      await runUpInTransaction(withClock(BEFORE_CUTOFF));
      expect(await answers()).toEqual(UNTOUCHED);
      expect(await imageRows()).toBe(1);
    });

    it("down restores where all three are still null, keeps an answer saved since, and drops the image", async () => {
      await seed();
      await ds.query(
        `INSERT INTO user_profiles (user_id, has_reset_financial_data, pension_percent, pension_employer_percent, is_salary_sacrifice)
         VALUES ('d-answered', true, 0, 0, false)`,
      );
      await runUpInTransaction(withClock(BEFORE_CUTOFF));
      expect(await imageRows()).toBe(2);
      await ds.query("UPDATE user_profiles SET pension_percent = 4 WHERE user_id = 'd-answered'");
      await runMigrationDown(new ClearResetPensionZeros1795530200000());
      expect(await answers()).toEqual([
        ...UNTOUCHED,
        { user_id: "d-answered", own: "4.0000", employer: null, sacrifice: null },
      ]);
      expect(await imageExists()).toBe(false);
      await runMigrationDown(new ClearResetPensionZeros1795530200000());
    });

    it("its image rows go with the profile", async () => {
      await seed();
      await runUpInTransaction(withClock(BEFORE_CUTOFF));
      await ds.query("DELETE FROM user_profiles WHERE user_id = 'a-reset'");
      expect(await imageRows()).toBe(0);
    });
  });
  describe("AuditActionSessionSignedOut1795750000000 (E12 S2b)", () => {
    const NAME = "AuditActionSessionSignedOut1795750000000";
    const insertAction = (action: string): Promise<unknown> =>
      ds.query("INSERT INTO audit_events (user_id, action) VALUES ('u1', $1)", [action]);
    const actionCheck = async (): Promise<string> => {
      const rows: Array<{ def: string }> = await ds.query(
        `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
          WHERE conname = 'CHK_audit_events_action'`,
      );
      return at(rows, 0)?.def ?? "";
    };
    /** Undoes any migrations after this one, so this one is the last applied. */
    const undoLaterMigrations = async (): Promise<void> => {
      while ((await applied()).at(-1) !== NAME) {
        await ds.undoLastMigration();
      }
    };

    it("up allows session.signed_out, keeps user.exported, and still rejects actions outside the list", async () => {
      await resetToMigrated(ds);
      expect(await applied()).toContain(NAME);
      await insertAction("session.signed_out");
      await insertAction("user.exported");
      await expect(insertAction("made.up")).rejects.toThrow(/CHK_audit_events_action/);
    });

    it("down with no session.signed_out rows restores the previous check", async () => {
      await resetToMigrated(ds);
      await undoLaterMigrations();
      await ds.undoLastMigration();
      expect(await applied()).not.toContain(NAME);
      expect(await actionCheck()).not.toContain("session.signed_out");
      expect(await actionCheck()).toContain("user.exported");
      await expect(insertAction("session.signed_out")).rejects.toThrow(/CHK_audit_events_action/);
      await ds.runMigrations();
    });

    it("down is refused while a session.signed_out row exists, and changes nothing", async () => {
      await resetToMigrated(ds);
      await insertAction("session.signed_out");
      await undoLaterMigrations();
      await expect(ds.undoLastMigration()).rejects.toThrow(
        "audit_events contains session.signed_out rows; export or archive them before reverting",
      );
      expect(await applied()).toContain(NAME);
      expect(await actionCheck()).toContain("session.signed_out");
    });

    it("up is idempotent", async () => {
      await resetToMigrated(ds);
      await expect(
        runUpInTransaction(new AuditActionSessionSignedOut1795750000000()),
      ).resolves.toBe(undefined);
      await insertAction("session.signed_out");
    });
  });

  describe("AuditActionChangeSet1795800000000 (agent change sets PR A)", () => {
    const NAME = "AuditActionChangeSet1795800000000";
    /** Undoes any migrations after this one, so this one is the last applied. */
    const undoLaterMigrations = async (): Promise<void> => {
      while ((await applied()).at(-1) !== NAME) {
        await ds.undoLastMigration();
      }
    };

    it("up allows both change_set actions, keeps session.signed_out, and still rejects others", async () => {
      await resetToMigrated(ds);
      expect(await applied()).toContain(NAME);
      await insertAction("change_set.committed");
      await insertAction("change_set.reverted");
      await insertAction("session.signed_out");
      await expect(insertAction("change_set.made_up")).rejects.toThrow(/CHK_audit_events_action/);
    });

    it("down with no change_set rows restores the previous check", async () => {
      await resetToMigrated(ds);
      await undoLaterMigrations();
      await ds.undoLastMigration();
      expect(await applied()).not.toContain(NAME);
      expect(await actionCheck()).not.toContain("change_set");
      expect(await actionCheck()).toContain("session.signed_out");
      await expect(insertAction("change_set.committed")).rejects.toThrow(/CHK_audit_events_action/);
      await ds.runMigrations();
    });

    it("down is refused while a change_set row exists, and changes nothing", async () => {
      await resetToMigrated(ds);
      await insertAction("change_set.reverted");
      await undoLaterMigrations();
      await expect(ds.undoLastMigration()).rejects.toThrow(
        "audit_events contains change_set rows; export or archive them before reverting",
      );
      expect(await applied()).toContain(NAME);
      expect(await actionCheck()).toContain("change_set.reverted");
    });

    it("up is idempotent", async () => {
      await resetToMigrated(ds);
      await expect(runUpInTransaction(new AuditActionChangeSet1795800000000())).resolves.toBe(
        undefined,
      );
      await insertAction("change_set.committed");
    });
  });

  describe("AuditActionManualEntitlement1797500000000 (admin manual Plus switch)", () => {
    const NAME = "AuditActionManualEntitlement1797500000000";
    /** Undoes any migrations after this one, so this one is the last applied. */
    const undoLaterMigrations = async (): Promise<void> => {
      while ((await applied()).at(-1) !== NAME) {
        await ds.undoLastMigration();
      }
    };

    it("up allows both manual entitlement actions, keeps billing.dispute_created, and rejects others", async () => {
      await resetToMigrated(ds);
      expect(await applied()).toContain(NAME);
      await insertAction("entitlement.manual_granted");
      await insertAction("entitlement.manual_removed");
      await insertAction("billing.dispute_created");
      await expect(insertAction("entitlement.made_up")).rejects.toThrow(/CHK_audit_events_action/);
    });

    it("down with no manual entitlement rows restores the previous check", async () => {
      await resetToMigrated(ds);
      await undoLaterMigrations();
      await ds.undoLastMigration();
      expect(await applied()).not.toContain(NAME);
      expect(await actionCheck()).not.toContain("entitlement.manual_");
      expect(await actionCheck()).toContain("billing.dispute_created");
      await expect(insertAction("entitlement.manual_granted")).rejects.toThrow(
        /CHK_audit_events_action/,
      );
      await ds.runMigrations();
    });

    it("down is refused while a manual entitlement row exists, and changes nothing", async () => {
      await resetToMigrated(ds);
      await insertAction("entitlement.manual_removed");
      await undoLaterMigrations();
      await expect(ds.undoLastMigration()).rejects.toThrow(MANUAL_ENTITLEMENT_DOWN_REFUSAL);
      expect(await applied()).toContain(NAME);
      expect(await actionCheck()).toContain("entitlement.manual_removed");
    });

    it("up is idempotent", async () => {
      await resetToMigrated(ds);
      await expect(
        runUpInTransaction(new AuditActionManualEntitlement1797500000000()),
      ).resolves.toBe(undefined);
      await insertAction("entitlement.manual_granted");
    });
  });

  describe("AddAiDataAccess1797930000000 (AI data access, 20 Dec 2026)", () => {
    const NAME = "AddAiDataAccess1797930000000";
    const undoLaterMigrations = async (): Promise<void> => {
      while ((await applied()).at(-1) !== NAME) {
        await ds.undoLastMigration();
      }
    };

    it("up builds the table with nothing shared by default, one row per person and known keys only", async () => {
      await resetToMigrated(ds);
      expect(await applied()).toContain(NAME);
      await ds.query(`INSERT INTO "ai_data_access" ("user_id") VALUES ('user_ai_default')`);
      const [row] = await ds.query(
        `SELECT "data_sets", "show_personal_details", "version" FROM "ai_data_access" WHERE "user_id" = 'user_ai_default'`,
      );
      expect(row).toEqual({ data_sets: [], show_personal_details: false, version: 1 });
      await insertAiDataAccess(["accounts", "profile"]);
      await expect(insertAiDataAccess(["budget"])).rejects.toThrow(/UQ_ai_data_access_user_id/);
      await expect(insertAiDataAccess(["calculators"], "user_ai_2")).rejects.toThrow(
        /CHK_ai_data_access_data_sets/,
      );
      await insertAction("ai_data_access.changed");
      await ds.query(`DELETE FROM "ai_data_access"`);
    });

    it("down with no rows drops the table and restores the previous check", async () => {
      await resetToMigrated(ds);
      await undoLaterMigrations();
      await ds.undoLastMigration();
      expect(await applied()).not.toContain(NAME);
      const [table] = await ds.query(`SELECT to_regclass('"ai_data_access"') AS "t"`);
      expect(table.t).toBeNull();
      expect(await actionCheck()).not.toContain("ai_data_access.changed");
      expect(await actionCheck()).toContain("entitlement.manual_removed");
      await ds.runMigrations();
    });

    it("down is refused while a person's choice exists, and changes nothing", async () => {
      await resetToMigrated(ds);
      await insertAiDataAccess(["budget"], "user_ai_keep");
      await undoLaterMigrations();
      await expect(ds.undoLastMigration()).rejects.toThrow(AI_DATA_ACCESS_DOWN_REFUSAL);
      expect(await applied()).toContain(NAME);
      await ds.query(`DELETE FROM "ai_data_access"`);
    });

    it("up is idempotent", async () => {
      await resetToMigrated(ds);
      await expect(runUpInTransaction(new AddAiDataAccess1797930000000())).resolves.toBe(undefined);
      await insertAction("ai_data_access.changed");
    });
  });

  // agent_audit_events.connection_id exists only from AddMcpOAuthConnections1797940000000.
  const hasConnectionColumn = async (): Promise<boolean> =>
    (
      await ds.query(
        "SELECT 1 FROM information_schema.columns WHERE table_name = 'agent_audit_events' AND column_name = 'connection_id'",
      )
    ).length > 0;

  describe("AddMcpOAuthConnections1797940000000 (OAuth sign-in for AI apps, 20 Dec 2026)", () => {
    const NAME = "AddMcpOAuthConnections1797940000000";
    const KEY = "a".repeat(64);
    const insertConnection = (userId = "user_oauth_1", sessionKey = KEY) =>
      ds.query(
        `INSERT INTO "mcp_oauth_connections" ("user_id", "client_id", "session_key") VALUES ($1, 'https://client.example/meta.json', $2)`,
        [userId, sessionKey],
      );
    const undoLaterMigrations = async (): Promise<void> => {
      while ((await applied()).at(-1) !== NAME) {
        await ds.undoLastMigration();
      }
    };

    it("down with no rows drops the table and the column and restores the previous check", async () => {
      await resetToMigrated(ds);
      await undoLaterMigrations();
      await ds.undoLastMigration();
      expect(await applied()).not.toContain(NAME);
      const [table] = await ds.query(`SELECT to_regclass('"mcp_oauth_connections"') AS "t"`);
      expect(table.t).toBeNull();
      expect(await hasConnectionColumn()).toBe(false);
      expect(await actionCheck()).not.toContain("mcp_connection.connected");
      expect(await actionCheck()).toContain("ai_data_access.changed");
      await ds.runMigrations();
    });

    it("down is refused while a connection exists, and changes nothing", async () => {
      await resetToMigrated(ds);
      await insertConnection("user_oauth_keep");
      await undoLaterMigrations();
      await expect(ds.undoLastMigration()).rejects.toThrow(MCP_OAUTH_CONNECTIONS_DOWN_REFUSAL);
      expect(await applied()).toContain(NAME);
      expect(await hasConnectionColumn()).toBe(true);
      await ds.query(`DELETE FROM "mcp_oauth_connections"`);
    });

    it("up builds the table, one row per authorization, and the audit column and actions", async () => {
      await resetToMigrated(ds);
      expect(await applied()).toContain(NAME);
      await insertConnection();
      const [row] = await ds.query(
        `SELECT "client_name", "scopes", "total_tool_calls", "revoked_at", "last_used_at" FROM "mcp_oauth_connections" WHERE "user_id" = 'user_oauth_1'`,
      );
      expect(row).toEqual({
        client_name: null,
        scopes: "",
        total_tool_calls: 0,
        revoked_at: null,
        last_used_at: null,
      });
      await expect(insertConnection()).rejects.toThrow(/UQ_mcp_oauth_connections_authorization/);
      // Another authorization of the same client is its own connection.
      await insertConnection("user_oauth_1", "b".repeat(64));
      await expect(
        ds.query(`UPDATE "mcp_oauth_connections" SET "total_tool_calls" = -1`),
      ).rejects.toThrow(/CHK_mcp_oauth_connections_calls/);
      expect(await hasConnectionColumn()).toBe(true);
      await insertAction("mcp_connection.connected");
      await insertAction("mcp_connection.revoked");
      await ds.query(`DELETE FROM "mcp_oauth_connections"`);
    });

    it("down is refused while its audit rows exist, and changes nothing", async () => {
      await resetToMigrated(ds);
      await insertAction("mcp_connection.revoked");
      await undoLaterMigrations();
      await expect(ds.undoLastMigration()).rejects.toThrow(MCP_OAUTH_CONNECTIONS_DOWN_REFUSAL);
      expect(await applied()).toContain(NAME);
      expect(await actionCheck()).toContain("mcp_connection.revoked");
    });

    it("up is idempotent", async () => {
      await resetToMigrated(ds);
      await expect(runUpInTransaction(new AddMcpOAuthConnections1797940000000())).resolves.toBe(
        undefined,
      );
      await insertAction("mcp_connection.connected");
    });
  });

  describe("ApproveMcpOAuthConnections1797950000000 (approval in Flump, 21 Dec 2026)", () => {
    const NAME = "ApproveMcpOAuthConnections1797950000000";
    const OWNER_ID = "user_approve_1";
    const insertConnection = (sessionKey: string) =>
      ds.query(
        `INSERT INTO "mcp_oauth_connections" ("user_id", "client_id", "session_key") VALUES ($1, 'https://client.example/meta.json', $2)`,
        [OWNER_ID, sessionKey],
      );
    const undoLaterMigrations = async (): Promise<void> => {
      while ((await applied()).at(-1) !== NAME) {
        await ds.undoLastMigration();
      }
    };

    it("up leaves an existing connection waiting, proposals off, versioned from created_at", async () => {
      await resetToMigrated(ds);
      await undoLaterMigrations();
      await ds.undoLastMigration();
      await insertConnection("e".repeat(64));
      await ds.runMigrations();
      const [row] = await ds.query(
        `SELECT "approved_at", "allow_proposals", "updated_at" = "created_at" AS "versioned" FROM "mcp_oauth_connections" WHERE "user_id" = $1`,
        [OWNER_ID],
      );
      expect(row).toEqual({ approved_at: null, allow_proposals: false, versioned: true });
      await insertAction("mcp_connection.approved");
      await insertAction("mcp_connection.proposals_changed");
      await ds.query(`DELETE FROM "mcp_oauth_connections"`);
    });

    it("down with nothing approved drops the columns and restores the previous check", async () => {
      await resetToMigrated(ds);
      await insertConnection("f".repeat(64));
      await undoLaterMigrations();
      await ds.undoLastMigration();
      const columns = await ds.query(
        `SELECT column_name FROM information_schema.columns WHERE table_name = 'mcp_oauth_connections' AND column_name IN ('approved_at', 'allow_proposals', 'updated_at')`,
      );
      expect(columns).toEqual([]);
      expect(await actionCheck()).not.toContain("mcp_connection.approved");
      expect(await actionCheck()).toContain("mcp_connection.revoked");
      await ds.runMigrations();
      await ds.query(`DELETE FROM "mcp_oauth_connections"`);
    });

    it("down is refused while a connection is approved, and changes nothing", async () => {
      await resetToMigrated(ds);
      await insertConnection("0".repeat(64));
      await ds.query(`UPDATE "mcp_oauth_connections" SET "approved_at" = now()`);
      await undoLaterMigrations();
      await expect(ds.undoLastMigration()).rejects.toThrow(MCP_OAUTH_APPROVAL_DOWN_REFUSAL);
      expect(await applied()).toContain(NAME);
      await ds.query(`DELETE FROM "mcp_oauth_connections"`);
    });

    it("down is refused while its audit rows exist", async () => {
      await resetToMigrated(ds);
      await insertAction("mcp_connection.proposals_changed");
      await undoLaterMigrations();
      await expect(ds.undoLastMigration()).rejects.toThrow(MCP_OAUTH_APPROVAL_DOWN_REFUSAL);
      expect(await applied()).toContain(NAME);
    });

    it("up is idempotent", async () => {
      await resetToMigrated(ds);
      await expect(runUpInTransaction(new ApproveMcpOAuthConnections1797950000000())).resolves.toBe(
        undefined,
      );
    });
  });
  describe("AddMcpAuthorizationEndedAt1798563100000 (sign in again after a disconnect)", () => {
    const NAME = "AddMcpAuthorizationEndedAt1798563100000";
    const undoThis = async (): Promise<void> => {
      while ((await applied()).includes(NAME)) {
        await ds.undoLastMigration();
      }
    };

    it("up leaves a connection already disconnected still to be ended, and down drops only the column", async () => {
      await resetToMigrated(ds);
      await undoThis();
      await ds.query(
        `INSERT INTO "mcp_oauth_connections" ("user_id", "client_id", "session_key", "revoked_at") VALUES ('user_ended_1', 'https://client.example/meta.json', $1, now())`,
        ["9".repeat(64)],
      );
      await ds.runMigrations();
      await expect(runUpInTransaction(new AddMcpAuthorizationEndedAt1798563100000())).resolves.toBe(
        undefined,
      );
      const read = () =>
        ds.query(`SELECT * FROM "mcp_oauth_connections" WHERE "user_id" = 'user_ended_1'`);
      const [row] = await read();
      expect(row).toMatchObject({ authorization_ended_at: null, revoked_at: expect.any(Date) });
      await undoThis();
      const [before] = await read();
      expect(before).toHaveProperty("revoked_at");
      expect(before).not.toHaveProperty("authorization_ended_at");
      await ds.runMigrations();
      await ds.query(`DELETE FROM "mcp_oauth_connections"`);
    });
  });

  describe("ApprovedMcpAppsPropose1798563200000 (an approved AI app may propose changes)", () => {
    const NAME = "ApprovedMcpAppsPropose1798563200000";

    it("up turns proposals on for approved apps only, and down leaves them", async () => {
      await resetToMigrated(ds);
      while ((await applied()).includes(NAME)) {
        await ds.undoLastMigration();
      }
      const insert = (key: string, approved: boolean, revoked: boolean) =>
        ds.query(
          `INSERT INTO "mcp_oauth_connections" ("user_id", "client_id", "session_key", "approved_at", "revoked_at") VALUES ('user_propose_1', $1, $2, $3, $4)`,
          [key, key.repeat(64), approved ? new Date() : null, revoked ? new Date() : null],
        );
      await insert("a", true, false);
      await insert("b", false, false);
      await insert("c", true, true);
      const read = () =>
        ds.query(
          `SELECT "client_id", "allow_proposals" FROM "mcp_oauth_connections" WHERE "user_id" = 'user_propose_1' ORDER BY "client_id"`,
        );
      const after = [
        { client_id: "a", allow_proposals: true },
        { client_id: "b", allow_proposals: false },
        { client_id: "c", allow_proposals: false },
      ];
      await ds.runMigrations();
      expect(await read()).toEqual(after);
      const events = () =>
        ds.query(
          `SELECT "action", "actor_type", "metadata" FROM "audit_events" WHERE "user_id" = 'user_propose_1'`,
        );
      const recorded = [
        {
          action: "mcp_connection.proposals_changed",
          actor_type: "system",
          metadata: { allowStaging: true },
        },
      ];
      expect(await events()).toEqual(recorded);
      await expect(runUpInTransaction(new ApprovedMcpAppsPropose1798563200000())).resolves.toBe(
        undefined,
      );
      expect(await events()).toEqual(recorded);
      await ds.undoLastMigration();
      expect(await read()).toEqual(after);
      await ds.runMigrations();
      await ds.query(`DELETE FROM "mcp_oauth_connections"`);
    });
  });

  describe("AuditActionHousehold1798442000000 (E34, decision H6)", () => {
    const NAME = "AuditActionHousehold1798442000000";
    const undoLaterMigrations = async (): Promise<void> => {
      while ((await applied()).at(-1) !== NAME) {
        await ds.undoLastMigration();
      }
    };

    it("up allows joining and leaving, keeps the earlier actions, and still rejects others", async () => {
      await resetToMigrated(ds);
      expect(await applied()).toContain(NAME);
      await insertAction("household.joined");
      await insertAction("household.left");
      await insertAction("mcp_connection.proposals_changed");
      await expect(insertAction("household.shared")).rejects.toThrow(/CHK_audit_events_action/);
    });

    it("the check up writes lists every action the app may record", async () => {
      await resetToMigrated(ds);
      const check = await actionCheck();
      for (const action of AUDIT_ACTIONS) {
        expect(check).toContain(`'${action}'`);
      }
    });

    it("down restores the previous check", async () => {
      await resetToMigrated(ds);
      await undoLaterMigrations();
      await ds.undoLastMigration();
      expect(await actionCheck()).not.toContain("household.");
      expect(await actionCheck()).toContain("mcp_connection.proposals_changed");
    });

    it.each(["household.joined", "household.left"])(
      "down is refused while a %s row exists, and changes nothing",
      async (action) => {
        await resetToMigrated(ds);
        await insertAction(action);
        await undoLaterMigrations();
        await expect(ds.undoLastMigration()).rejects.toThrow(AUDIT_ACTION_HOUSEHOLD_DOWN_REFUSAL);
        expect(await applied()).toContain(NAME);
        expect(await actionCheck()).toContain(action);
      },
    );

    it("up is idempotent", async () => {
      await resetToMigrated(ds);
      await expect(runUpInTransaction(new AuditActionHousehold1798442000000())).resolves.toBe(
        undefined,
      );
    });
  });

  describe("AuditActionEmailChanged1798510000000 (changing the sign-in email)", () => {
    const NAME = "AuditActionEmailChanged1798510000000";
    const undoLaterMigrations = async (): Promise<void> => {
      while ((await applied()).at(-1) !== NAME) {
        await ds.undoLastMigration();
      }
    };

    it("up allows an email change, keeps the earlier actions, and still rejects others", async () => {
      await resetToMigrated(ds);
      expect(await applied()).toContain(NAME);
      await insertAction("user.email_changed");
      await insertAction("household.left");
      await expect(insertAction("user.renamed")).rejects.toThrow(/CHK_audit_events_action/);
    });

    it("the check up writes lists every action the app may record", async () => {
      await resetToMigrated(ds);
      const check = await actionCheck();
      for (const action of AUDIT_ACTIONS) {
        expect(check).toContain(`'${action}'`);
      }
    });

    it("down restores the previous check", async () => {
      await resetToMigrated(ds);
      await undoLaterMigrations();
      await ds.undoLastMigration();
      expect(await actionCheck()).not.toContain("user.email_changed");
      expect(await actionCheck()).toContain("household.left");
    });

    it("down is refused while a user.email_changed row exists, and changes nothing", async () => {
      await resetToMigrated(ds);
      await insertAction("user.email_changed");
      await undoLaterMigrations();
      await expect(ds.undoLastMigration()).rejects.toThrow(AUDIT_ACTION_EMAIL_CHANGED_DOWN_REFUSAL);
      expect(await applied()).toContain(NAME);
      expect(await actionCheck()).toContain("user.email_changed");
    });

    it("up is idempotent", async () => {
      await resetToMigrated(ds);
      await expect(runUpInTransaction(new AuditActionEmailChanged1798510000000())).resolves.toBe(
        undefined,
      );
    });
  });

  const addAccess = (row: ViewAccessColumns) => {
    const columns = Object.keys(row);
    return ds.query(
      `INSERT INTO "view_accesses" (${columns.map((c) => `"${c}"`).join(", ")})
       VALUES (${columns.map((_c, i) => `$${i + 1}`).join(", ")})`,
      Object.values(row),
    );
  };
  const emptyAccesses = () => ds.query(`DELETE FROM "view_accesses"`);

  describe("AddViewAccess1798910000000 (view-only access, 25 Dec 2026)", () => {
    const NAME = "AddViewAccess1798910000000";
    const WAITING: ViewAccessColumns = {
      giver_user_id: "user_giver",
      email: "priya@example.co.uk",
      kind: "accountant",
      parts: ["pay"],
      tax_years: ["2026/27"],
      ends_on: "2027-03-25",
      token_hash: "hash-1",
      link_expires_at: "2027-01-01T00:00:00Z",
    };
    const OPEN: ViewAccessColumns = {
      ...WAITING,
      link_expires_at: null,
      viewer_user_id: "user_viewer",
    };

    it.each([
      ["another kind of viewer", { ...WAITING, kind: "partner" }, "kind"],
      ["a part that does not exist", { ...WAITING, parts: ["business"] }, "parts"],
      ["nothing to see", { ...WAITING, parts: [], tax_years: [] }, "choice"],
      ["looking at your own figures", { ...OPEN, viewer_user_id: "user_giver" }, "two_people"],
      ["a waiting link with a viewer", { ...WAITING, viewer_user_id: "user_viewer" }, "waiting"],
      ["a waiting link with no address", { ...WAITING, email: null }, "waiting"],
      ["a waiting link that has ended", { ...WAITING, ended_on: "2026-12-26" }, "waiting"],
      ["neither waiting, opened nor ended", { ...WAITING, link_expires_at: null }, "opened"],
      ["a first look with no last", { ...OPEN, first_looked_on: "2026-12-26" }, "looked"],
      [
        "a last look before the first",
        { ...OPEN, first_looked_on: "2026-12-26", last_looked_on: "2026-12-25" },
        "looked",
      ],
    ])("refuses %s", async (_name, row, check) => {
      await resetToMigrated(ds);
      await expect(addAccess(row)).rejects.toThrow(`CHK_view_accesses_${check}`);
    });

    it("holds a waiting, an open and an ended access, one to a link", async () => {
      await resetToMigrated(ds);
      await addAccess(WAITING);
      await expect(addAccess(OPEN)).rejects.toThrow(/UQ_view_accesses_token_hash/);
      await addAccess({ ...OPEN, token_hash: "hash-2" });
      // Any number may have no link: the viewers of these deleted their accounts.
      const ended = { ...OPEN, viewer_user_id: null, email: null, token_hash: null };
      await addAccess({ ...ended, ended_on: "2026-12-26" });
      await addAccess({ ...ended, ended_on: "2026-12-27" });
      expect(await ds.query(`SELECT count(*)::int AS n FROM "view_accesses"`)).toEqual([{ n: 4 }]);
      await emptyAccesses();
    });

    it("records the five actions, and down is refused while an access or a record exists", async () => {
      await resetToMigrated(ds);
      for (const action of ["given", "changed", "stopped", "opened", "left"]) {
        await insertAction(`view_access.${action}`);
      }
      await expect(insertAction("view_access.looked")).rejects.toThrow(/CHK_audit_events_action/);
      await expect(undoThrough(NAME)).rejects.toThrow(VIEW_ACCESS_DOWN_REFUSAL);
      expect(await applied()).toContain(NAME);

      await resetToMigrated(ds);
      await addAccess(WAITING);
      await expect(undoThrough(NAME)).rejects.toThrow(VIEW_ACCESS_DOWN_REFUSAL);
      await emptyAccesses();
    });

    it("down with nothing given drops the table and the actions, and up runs twice", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      expect(await actionCheck()).not.toContain("view_access.given");
      expect(await actionCheck()).toContain("user.email_changed");
      expect(await ds.query(`SELECT to_regclass('public.view_accesses') AS t`)).toEqual([
        { t: null },
      ]);
      await ds.runMigrations();
      await expect(runUpInTransaction(new AddViewAccess1798910000000())).resolves.toBe(undefined);
    });
  });

  describe("AddHouseholdIncomeComparison1797990000000 (E34 C6, Child Benefit charge for two)", () => {
    const NAME = "AddHouseholdIncomeComparison1797990000000";

    it("up adds the switch, off, and an empty stored answer that names a slot only with a time", async () => {
      await resetToMigrated(ds);
      expect(await applied()).toContain(NAME);
      const household = await newHousehold();
      await ds.query(
        `INSERT INTO "household_members" ("household_id", "user_id", "slot") VALUES ($1, 'user_cb_1', 1)`,
        [household],
      );
      expect(
        await ds.query(
          `SELECT h."income_comparison_higher_slot", h."income_comparison_worked_out_at", m."shares_income_comparison"
           FROM "households" h JOIN "household_members" m ON m."household_id" = h."id"`,
        ),
      ).toEqual([
        {
          income_comparison_higher_slot: null,
          income_comparison_worked_out_at: null,
          shares_income_comparison: false,
        },
      ]);
      const store = (slot: number | null, at: string | null) =>
        ds.query(
          `UPDATE "households" SET "income_comparison_higher_slot" = $2, "income_comparison_worked_out_at" = $3 WHERE "id" = $1`,
          [household, slot, at],
        );
      await expect(store(3, "2026-12-21T10:00:00Z")).rejects.toThrow(
        /CHK_households_income_comparison/,
      );
      await expect(store(1, null)).rejects.toThrow(/CHK_households_income_comparison/);
      await store(2, "2026-12-21T10:00:00Z");
      await store(null, "2026-12-21T10:00:00Z");
      await ds.query(`DELETE FROM "households"`);
    });

    it("down is refused while anyone has the comparison on, and changes nothing", async () => {
      await resetToMigrated(ds);
      const household = await newHousehold();
      await ds.query(
        `INSERT INTO "household_members" ("household_id", "user_id", "slot", "shares_income_comparison")
         VALUES ($1, 'user_cb_1', 1, true)`,
        [household],
      );
      await expect(undoThrough(NAME)).rejects.toThrow(
        "household income comparison is switched on; reverting would remove it",
      );
      expect(await applied()).toContain(NAME);
      expect(await addedColumns()).toHaveLength(3);
      await ds.query(`DELETE FROM "households"`);
    });

    it("down with nobody sharing drops the switch and the stored answer with its check", async () => {
      await resetToMigrated(ds);
      const household = await newHousehold();
      await ds.query(
        `UPDATE "households" SET "income_comparison_higher_slot" = 1, "income_comparison_worked_out_at" = now() WHERE "id" = $1`,
        [household],
      );
      await undoThrough(NAME);
      expect(await applied()).not.toContain(NAME);
      expect(await addedColumns()).toEqual([]);
      const checks = await ds.query(
        `SELECT 1 FROM pg_constraint WHERE conname = 'CHK_households_income_comparison'`,
      );
      expect(checks).toEqual([]);
      await ds.query(`DELETE FROM "households"`);
      await ds.runMigrations();
    });

    it("up is idempotent", async () => {
      await resetToMigrated(ds);
      await expect(
        runUpInTransaction(new AddHouseholdIncomeComparison1797990000000()),
      ).resolves.toBe(undefined);
      expect(await addedColumns()).toEqual([
        {
          table_name: "household_members",
          column_name: "shares_income_comparison",
          data_type: "boolean",
          is_nullable: "NO",
        },
        {
          table_name: "households",
          column_name: "income_comparison_higher_slot",
          data_type: "smallint",
          is_nullable: "YES",
        },
        {
          table_name: "households",
          column_name: "income_comparison_worked_out_at",
          data_type: "timestamp with time zone",
          is_nullable: "YES",
        },
      ]);
    });
  });

  describe("AddHouseholdRetirementKept1798612000000 (E34 C6, DPIA 12F)", () => {
    const NAME = "AddHouseholdRetirementKept1798612000000";
    it("up keeps an estimate only with its time, and a time alone after a reset", async () => {
      await resetToMigrated(ds);
      const household = await newHousehold();
      await ds.query(
        `INSERT INTO "household_members" ("household_id", "user_id", "slot") VALUES ($1, 'user_rk_1', 1)`,
        [household],
      );
      const store = (estimate: string | null, at: string | null) =>
        ds.query(
          `UPDATE "household_members" SET "retirement_estimate" = $1, "retirement_estimate_at" = $2`,
          [estimate, at],
        );
      await expect(store("{}", null)).rejects.toThrow(/CHK_household_members_retirement_estimate/);
      await store("{}", "2026-12-24T10:00:00Z");
      await store(null, "2026-12-24T10:00:00Z");
      await ds.query(`DELETE FROM "households"`);
    });

    it("down drops both, and up runs again and twice", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      expect(await keptRetirementColumns()).toEqual([]);
      await ds.runMigrations();
      await expect(runUpInTransaction(new AddHouseholdRetirementKept1798612000000())).resolves.toBe(
        undefined,
      );
      expect(await keptRetirementColumns()).toEqual([
        { column_name: "retirement_estimate", data_type: "jsonb", is_nullable: "YES" },
        {
          column_name: "retirement_estimate_at",
          data_type: "timestamp with time zone",
          is_nullable: "YES",
        },
      ]);
    });
  });

  const addPlusGrant = (columns: string, values: string) =>
    ds.query(
      `INSERT INTO "entitlement_grants" ("user_id", "source", "provider_ref", "status"${columns})
       VALUES ('user_plus', 'stripe', 'sub_plus', 'active'${values})`,
    );
  const clearPlus = async () => {
    await ds.query(`DELETE FROM "entitlement_grants" WHERE "user_id" = 'user_plus'`);
    await ds.query(`DELETE FROM "plus_members"`);
  };

  describe("AddPlusForTwo1798475400000 (Flump Plus for two, 22 Dec 2026)", () => {
    const NAME = "AddPlusForTwo1798475400000";
    it("up makes every plan so far a plan for one, and lets only a paid one cover two", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await addPlusGrant(`, "plan", "current_period_end"`, `, 'annual', '2027-06-01T00:00:00Z'`);
      await ds.runMigrations();
      expect(await applied()).toContain(NAME);
      expect(
        await ds.query(`SELECT "people" FROM "entitlement_grants" WHERE "user_id" = 'user_plus'`),
      ).toEqual([{ people: 1 }]);
      const setPeople = (n: number) =>
        ds.query(`UPDATE "entitlement_grants" SET "people" = $1 WHERE "user_id" = 'user_plus'`, [
          n,
        ]);
      await expect(setPeople(3)).rejects.toThrow(/CHK_entitlement_grants_people/);
      await setPeople(2);
      await expect(
        ds.query(
          `UPDATE "entitlement_grants" SET "source" = 'manual', "plan" = 'manual' WHERE "user_id" = 'user_plus'`,
        ),
      ).rejects.toThrow(/CHK_entitlement_grants_people/);
      await clearPlus();
    });

    it("holds one payer to one second person, and nobody to paying for themselves", async () => {
      await resetToMigrated(ds);
      const join = (member: string, payer: string) =>
        ds.query(`INSERT INTO "plus_members" ("member_user_id", "payer_user_id") VALUES ($1, $2)`, [
          member,
          payer,
        ]);
      await join("user_second", "user_plus");
      await expect(join("user_third", "user_plus")).rejects.toThrow(/UQ_plus_members_payer/);
      await expect(join("user_second", "user_other")).rejects.toThrow(/PK_plus_members/);
      await expect(join("user_self", "user_self")).rejects.toThrow(/CHK_plus_members_two_people/);
      await clearPlus();
    });

    it("down is refused while a plan for two or a second person exists, else takes it all back", async () => {
      await resetToMigrated(ds);
      await addPlusGrant(
        `, "plan", "current_period_end", "people"`,
        `, 'monthly', '2027-01-01T00:00:00Z', 2`,
      );
      await expect(undoThrough(NAME)).rejects.toThrow(PLUS_FOR_TWO_DOWN_REFUSAL);
      expect(await applied()).toContain(NAME);
      await clearPlus();
      await undoThrough(NAME);
      expect(await applied()).not.toContain(NAME);
      expect(
        await ds.query(
          `SELECT 1 FROM information_schema.columns
           WHERE table_name LIKE 'plus\\_%'
              OR (table_name = 'entitlement_grants' AND column_name IN ('people', 'purchased_at'))`,
        ),
      ).toEqual([]);
      await ds.runMigrations();
      await expect(runUpInTransaction(new AddPlusForTwo1798475400000())).resolves.toBe(undefined);
    });
  });

  describe("OrderStoreEvents1798550000000 (store events in any order, 23 Dec 2026)", () => {
    it("adds two empty times to a grant, and down takes away only those", async () => {
      const NAME = "OrderStoreEvents1798550000000";
      const times = () =>
        ds.query(
          `SELECT column_name FROM information_schema.columns
           WHERE table_name = 'entitlement_grants'
             AND column_name IN ('refund_decided_at', 'attributed_at') ORDER BY 1`,
        );
      await ds.runMigrations();
      await undoThrough(NAME);
      expect(await times()).toEqual([]);
      await addPlusGrant(`, "plan", "current_period_end"`, `, 'annual', '2027-06-01T00:00:00Z'`);
      await ds.runMigrations();
      expect(await applied()).toContain(NAME);
      const grant = () =>
        ds.query(
          `SELECT "plan", "refund_decided_at", "attributed_at" FROM "entitlement_grants" WHERE "user_id" = 'user_plus'`,
        );
      expect(await grant()).toEqual([
        { plan: "annual", refund_decided_at: null, attributed_at: null },
      ]);
      await undoThrough(NAME);
      expect(await times()).toEqual([]);
      expect(
        await ds.query(`SELECT "plan" FROM "entitlement_grants" WHERE "user_id" = 'user_plus'`),
      ).toEqual([{ plan: "annual" }]);
      await clearPlus();
      await ds.runMigrations();
    });
  });

  describe("AddHouseholdSharedAccountPast1798595000000 (past balances stay private)", () => {
    const NAME = "AddHouseholdSharedAccountPast1798595000000";
    it("an account already shared keeps its past private, from this month", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await shareOneAccount();
      await ds.runMigrations();
      expect(await applied()).toContain(NAME);
      expect(await sharedAccountPast()).toEqual([{ includes_past: false, this_month: true }]);
      await clearSharedAccount();
    });

    it("down is refused while an account is shared, and changes nothing; with none it drops both", async () => {
      await resetToMigrated(ds);
      await shareOneAccount();
      await expect(undoThrough(NAME)).rejects.toThrow(
        "household_shared_accounts has rows; reverting would share balances their owners kept private",
      );
      expect(await sharedAccountPast()).toHaveLength(1);
      await clearSharedAccount();
      await undoThrough(NAME);
      expect(
        await ds.query(
          `SELECT "column_name" FROM information_schema.columns
           WHERE "table_name" = 'household_shared_accounts'
             AND "column_name" IN ('shares_from', 'includes_past')`,
        ),
      ).toEqual([]);
      await ds.runMigrations();
      await expect(
        runUpInTransaction(new AddHouseholdSharedAccountPast1798595000000()),
      ).resolves.toBe(undefined);
    });
  });

  describe("AddHouseholdAccountMatches1798616000000 (E34 C5, shared check-in)", () => {
    const NAME = "AddHouseholdAccountMatches1798616000000";

    it("a match goes with either account, the share, or the household", async () => {
      await resetToMigrated(ds);
      expect(await applied()).toContain(NAME);
      for (const end of ["mine", "theirs", "share", "household"] as const) {
        const { household, mine, theirs } = await matchedAccounts();
        expect(await matchCount(), end).toBe(1);
        if (end === "household") {
          await ds.query(`DELETE FROM "households" WHERE "id" = $1`, [household]);
        } else if (end === "share") {
          await ds.query(`DELETE FROM "household_shared_accounts" WHERE "account_id" = $1`, [
            theirs,
          ]);
        } else {
          await ds.query(`DELETE FROM "accounts" WHERE "id" = $1`, [
            end === "mine" ? mine : theirs,
          ]);
        }
        expect(await matchCount(), end).toBe(0);
        await clearMatchedAccounts();
      }
    });

    it("a member's account delete waits for the household row, so two members' deletes never deadlock", async () => {
      await resetToMigrated(ds);
      const { household, mine } = await matchedAccounts();
      const outsider = await jointAccount("user_am_outsider");
      const holder = ds.createQueryRunner();
      const deleter = ds.createQueryRunner();
      try {
        await holder.startTransaction();
        await holder.query(`SELECT 1 FROM "households" WHERE "id" = $1 FOR NO KEY UPDATE`, [
          household,
        ]);
        await deleter.query("SET lock_timeout = '200ms'");
        // Someone in no household waits for nobody.
        await deleter.query(`DELETE FROM "accounts" WHERE "id" = $1`, [outsider]);
        await expect(
          deleter.query(`DELETE FROM "accounts" WHERE "id" = $1`, [mine]),
        ).rejects.toMatchObject({ code: "55P03" });
        await holder.rollbackTransaction();
        await deleter.query(`DELETE FROM "accounts" WHERE "id" = $1`, [mine]);
        expect(await matchCount()).toBe(0);
      } finally {
        await deleter.query("RESET lock_timeout");
        await Promise.all([holder.release(), deleter.release()]);
        await clearMatchedAccounts();
      }
    });

    it("accounts already shared each get their own reference", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      const household = await newHousehold();
      for (const user of ["user_am_1", "user_am_2"]) {
        await ds.query(
          `INSERT INTO "household_shared_accounts" ("household_id", "account_id", "user_id")
           VALUES ($1, $2, $3)`,
          [household, await jointAccount(user), user],
        );
      }
      await ds.runMigrations();
      const refs: Array<{ share_ref: string }> = await ds.query(
        `SELECT DISTINCT "share_ref" FROM "household_shared_accounts" WHERE "household_id" = $1`,
        [household],
      );
      expect(refs).toHaveLength(2);
      await clearMatchedAccounts();
    });

    it("down is refused while an account is matched; with none it drops both, and up is idempotent", async () => {
      await resetToMigrated(ds);
      await matchedAccounts();
      await expect(undoThrough(NAME)).rejects.toThrow(
        "household accounts are matched; reverting would lose the matches",
      );
      expect(await matchCount()).toBe(1);
      await clearMatchedAccounts();
      await undoThrough(NAME);
      expect(
        await ds.query(
          `SELECT to_regclass('household_account_matches') AS "table",
                  EXISTS (SELECT 1 FROM information_schema.columns
                          WHERE table_name = 'household_shared_accounts'
                            AND column_name = 'share_ref') AS "column"`,
        ),
      ).toEqual([{ table: null, column: false }]);
      await ds.runMigrations();
      await expect(runUpInTransaction(new AddHouseholdAccountMatches1798616000000())).resolves.toBe(
        undefined,
      );
    });
  });

  describe("AddHouseholdSharedBudget1798481000000 (E34 C5, shared budget lines)", () => {
    const NAME = "AddHouseholdSharedBudget1798481000000";
    const REFUSAL = "household budget lines are shared; reverting would unshare them";

    it("nothing is shared to start with, and a share goes with its line or its household", async () => {
      await resetToMigrated(ds);
      expect(await applied()).toContain(NAME);
      const household = await newHousehold();
      await ds.query(
        `INSERT INTO "household_members" ("household_id", "user_id", "slot") VALUES ($1, 'user_sb_1', 1)`,
        [household],
      );
      expect(await ds.query(`SELECT "shares_housing_line" FROM "household_members"`)).toEqual([
        { shares_housing_line: false },
      ]);
      const line = await shareBudgetLine(household);
      await ds.query(`DELETE FROM "budget_entries" WHERE "id" = $1`, [line]);
      expect(await sharedLineCount()).toBe(0);
      await shareBudgetLine(household);
      await ds.query(`DELETE FROM "households"`);
      expect(await sharedLineCount()).toBe(0);
      await clearSharedBudget();
    });

    it("a line that becomes income or the saved rent loses its share; other edits keep it", async () => {
      await resetToMigrated(ds);
      const household = await newHousehold();
      for (const [change, left] of [
        [`"name" = 'Renamed', "amount" = 12`, 1],
        [`"is_income" = true`, 0],
        [`"link_kind" = 'housing', "category" = 'housing', "amount" = 0`, 0],
      ] as const) {
        const line = await shareBudgetLine(household);
        await ds.query(`UPDATE "budget_entries" SET ${change} WHERE "id" = $1`, [line]);
        expect(await sharedLineCount(), change).toBe(left);
        await ds.query(`DELETE FROM "budget_entries" WHERE "id" = $1`, [line]);
      }
      await clearSharedBudget();
    });

    it("down is refused while a line or a housing line is shared, and changes nothing", async () => {
      await resetToMigrated(ds);
      await shareBudgetLine(await sharedBudgetMember(false));
      await expect(undoThrough(NAME)).rejects.toThrow(REFUSAL);
      expect(await sharedLineCount()).toBe(1);
      await clearSharedBudget();
      await sharedBudgetMember(true);
      await expect(undoThrough(NAME)).rejects.toThrow(REFUSAL);
      expect(await applied()).toContain(NAME);
      await clearSharedBudget();
    });

    it("down with nothing shared drops both, and up is idempotent", async () => {
      await resetToMigrated(ds);
      await sharedBudgetMember(false);
      await undoThrough(NAME);
      expect(
        await ds.query(
          `SELECT to_regclass('household_shared_budget_entries') AS "table",
                  EXISTS (SELECT 1 FROM information_schema.columns
                          WHERE table_name = 'household_members'
                            AND column_name = 'shares_housing_line') AS "column"`,
        ),
      ).toEqual([{ table: null, column: false }]);
      await ds.runMigrations();
      await expect(runUpInTransaction(new AddHouseholdSharedBudget1798481000000())).resolves.toBe(
        undefined,
      );
      await clearSharedBudget();
    });
  });

  const addChildAccount = (type: string, subtype: string | null, childMoney: boolean) =>
    ds.query(
      `INSERT INTO "accounts" ("user_id", "name", "type", "account_subtype", "balance", "currency", "child_money")
       VALUES ('user_child', 'For Sam', $1, $2, 100, 'GBP', $3)`,
      [type, subtype, childMoney],
    );
  const clearChildAccounts = () =>
    ds.query(`DELETE FROM "accounts" WHERE "user_id" = 'user_child'`);

  describe("AddAccountChildMoney1798110000000 (children's savings, 22 Dec 2026)", () => {
    const NAME = "AddAccountChildMoney1798110000000";

    it("up leaves every account the person's own, and holds the mark to what can be a child's", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await ds.query(
        `INSERT INTO "accounts" ("user_id", "name", "type", "balance", "currency")
         VALUES ('user_child', 'Saver', 'Saving', 100, 'GBP')`,
      );
      await ds.runMigrations();
      expect(
        await ds.query(`SELECT "child_money" FROM "accounts" WHERE "user_id" = 'user_child'`),
      ).toEqual([{ child_money: false }]);
      await addChildAccount("Saving", null, true);
      await addChildAccount("Investment", "junior_isa", true);
      await expect(addChildAccount("Current", null, true)).rejects.toThrow(
        /CHK_accounts_child_money_type/,
      );
      await expect(addChildAccount("Saving", "junior_isa", false)).rejects.toThrow(
        /CHK_accounts_junior_isa_child_money/,
      );
      await clearChildAccounts();
    });

    it("down is refused while an account is marked, and changes nothing", async () => {
      await resetToMigrated(ds);
      await addChildAccount("Saving", null, true);
      await expect(undoThrough(NAME)).rejects.toThrow("marked as a child's money");
      expect(await applied()).toContain(NAME);
      await clearChildAccounts();
    });

    it("down with nothing marked drops the column, and up runs again and twice", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      const columns = () =>
        ds.query(
          `SELECT 1 FROM information_schema.columns
           WHERE table_name = 'accounts' AND column_name = 'child_money'`,
        );
      expect(await columns()).toEqual([]);
      await ds.runMigrations();
      await expect(runUpInTransaction(new AddAccountChildMoney1798110000000())).resolves.toBe(
        undefined,
      );
      expect(await columns()).toHaveLength(1);
    });
  });

  describe("AddAccountHeldBefore1798710000000 (new money or not, 24 Dec 2026)", () => {
    const NAME = "AddAccountHeldBefore1798710000000";

    it("leaves saved accounts as they are, and counts one added with no answer as held before", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await addHeldAccount("already saved");
      await ds.runMigrations();
      // A server from before the column names no answer.
      await addHeldAccount("no answer");
      const expected = [
        { name: "already saved", held_before: false },
        { name: "no answer", held_before: true },
      ];
      expect(await heldAnswers()).toEqual(expected);
      // Running it again changes no answer.
      await runUpInTransaction(new AddAccountHeldBefore1798710000000());
      expect(await heldAnswers()).toEqual(expected);
      await runMigrationDown(new AddAccountHeldBefore1798710000000());
      await expect(heldAnswers()).rejects.toThrow("held_before");
      await runUpInTransaction(new AddAccountHeldBefore1798710000000());
      expect(await heldAnswers()).toEqual([
        { name: "already saved", held_before: false },
        { name: "no answer", held_before: false },
      ]);
      await ds.query(`DELETE FROM "accounts" WHERE "user_id" = 'user_held'`);
    });
  });

  const addClosableAccount = (balance: number, closedOn: string | null) =>
    ds.query(
      `INSERT INTO "accounts" ("user_id", "name", "type", "balance", "currency", "closed_on")
       VALUES ('user_closed', 'Old saver', 'Saving', $1, 'GBP', $2)`,
      [balance, closedOn],
    );
  const clearClosableAccounts = () =>
    ds.query(`DELETE FROM "accounts" WHERE "user_id" = 'user_closed'`);

  describe("AddAccountClosedOn1798477000000 (closed accounts, 22 Dec 2026)", () => {
    const NAME = "AddAccountClosedOn1798477000000";
    it("up leaves every account open, and holds a closed one at £0", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      await ds.query(
        `INSERT INTO "accounts" ("user_id", "name", "type", "balance", "currency")
         VALUES ('user_closed', 'Saver', 'Saving', 100, 'GBP')`,
      );
      await ds.runMigrations();
      expect(
        await ds.query(
          `SELECT "closed_on", "balance" FROM "accounts" WHERE "user_id" = 'user_closed'`,
        ),
      ).toEqual([{ closed_on: null, balance: "100.00" }]);
      await addClosableAccount(0, "2026-12-22");
      await expect(addClosableAccount(0.01, "2026-12-22")).rejects.toThrow(
        /CHK_accounts_closed_zero/,
      );
      await clearClosableAccounts();
    });

    it("down is refused while an account is closed, and changes nothing", async () => {
      await resetToMigrated(ds);
      await addClosableAccount(0, "2026-12-22");
      await expect(undoThrough(NAME)).rejects.toThrow(CLOSED_ACCOUNTS_DOWN_REFUSAL);
      expect(await applied()).toContain(NAME);
      await clearClosableAccounts();
    });

    it("down with none closed drops the column, and up runs again and twice", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      const columns = () =>
        ds.query(
          `SELECT 1 FROM information_schema.columns
           WHERE table_name = 'accounts' AND column_name = 'closed_on'`,
        );
      expect(await columns()).toEqual([]);
      await ds.runMigrations();
      await expect(runUpInTransaction(new AddAccountClosedOn1798477000000())).resolves.toBe(
        undefined,
      );
      expect(await columns()).toHaveLength(1);
    });
  });

  describe("FinishSetUpForSavedImports1798551000000", () => {
    it("finishes set-up only where a saved import left something in the account", async () => {
      await resetToMigrated(ds);
      await undoThrough("FinishSetUpForSavedImports1798551000000");
      const people = [
        ["setup-imported", "committed", true],
        ["setup-undone", "reverted", true],
        ["setup-waiting", "staged", true],
        ["setup-emptied", "committed", false],
        ["setup-typed", null, true],
        ["setup-old-import", null, true],
        ["setup-budget", "committed", false],
        ["setup-tax", "committed", false],
        ["setup-work", "committed", false],
      ] as const;
      for (const [userId, status, hasAccount] of people) {
        await ds.query(`INSERT INTO "user_profiles" ("user_id") VALUES ($1)`, [userId]);
        if (hasAccount) {
          await ds.query(
            `INSERT INTO "accounts" ("user_id", "name", "type", "balance", "currency")
             VALUES ($1, 'Saver', 'Saving', 100, 'GBP')`,
            [userId],
          );
        }
        if (status) {
          await ds.query(
            `INSERT INTO "import_batches" ("user_id", "status", "idempotency_key", "payload", "counts", "validation_errors", "expires_at")
             VALUES ($1, $2, $1, '{}', '{}', '[]', now())`,
            [userId, status],
          );
        }
      }
      await ds.query(
        `INSERT INTO "account_details" ("account_id", "user_id", "year", "month", "value", "as_of_date", "source")
         SELECT "id", "user_id", 2026, 10, 100, '2026-10-31',
                CASE "user_id" WHEN 'setup-old-import' THEN 'agent' ELSE 'manual' END
         FROM "accounts" WHERE "user_id" IN ('setup-old-import', 'setup-typed')`,
      );
      await ds.query(
        `INSERT INTO "budget_entries" ("user_id", "category", "name", "amount")
         VALUES ('setup-budget', 'bills', 'Water', 30)`,
      );
      await ds.query(
        `INSERT INTO "tax_records" ("user_id", "type", "source", "category", "name", "amount", "frequency", "date")
         VALUES ('setup-tax', 'income', 'rental', 'rental_income', 'Rent', 100, 'monthly', '2026-10-01')`,
      );
      await ds.query(
        `INSERT INTO "work_log_entries" ("user_id", "date", "description", "hours_worked", "hourly_rate", "amount")
         VALUES ('setup-work', '2026-10-01', 'Visit', 1, 40, 40)`,
      );
      await ds.runMigrations();
      expect(
        await ds.query(
          `SELECT "user_id" FROM "user_profiles"
           WHERE "user_id" LIKE 'setup-%' AND "onboarding_completed" ORDER BY "user_id"`,
        ),
      ).toEqual(
        ["setup-budget", "setup-imported", "setup-old-import", "setup-tax", "setup-work"].map(
          (user_id) => ({ user_id }),
        ),
      );
      for (const table of [
        "import_batches",
        "account_details",
        "accounts",
        "budget_entries",
        "tax_records",
        "work_log_entries",
        "user_profiles",
      ]) {
        await ds.query(`DELETE FROM "${table}" WHERE "user_id" LIKE 'setup-%'`);
      }
    });
  });

  describe("KeepVoidedInvoiceLines1798551724000 (a void invoice's lines, 24 Dec 2026)", () => {
    const NAME = "KeepVoidedInvoiceLines1798551724000";
    const VOIDED_AT = "2026-12-01T10:00:00.123456Z";
    const EARLIER = "2026-11-30T10:00:00Z";
    const LATER = "2026-12-01T10:00:00.123457Z";

    const addInvoice = (
      number: string,
      entryIds: Array<string>,
      subtotal: number,
      status = "void",
    ) =>
      ds.query(
        `INSERT INTO "invoices" ("user_id", "invoice_number", "client_name", "issue_date", "due_date", "status", "subtotal", "total", "voided_entry_ids", "updated_at")
         VALUES ('user_void', $1, 'Client', '2026-11-03', '2026-12-03', $2, $3, $3, $4::uuid[], $5)`,
        [number, status, subtotal, entryIds, VOIDED_AT],
      );

    it("copies an old void's lines only where they are certain to be what it billed", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      const [sameTime, before] = [
        await addVoidedEntry(ds, 1.5, VOIDED_AT),
        await addVoidedEntry(ds, 2, EARLIER),
      ];
      const editedSince = await addVoidedEntry(ds, 3, LATER);
      const gone = "00000000-0000-4000-8000-000000000000";
      // By hand at £60 an hour: 1.5 h is £90 and 2 h is £120, so £210 together. 3 h is £180.
      await addInvoice("KEPT", [sameTime, before], 210);
      await addInvoice("OTHER-TOTAL", [before], 119.99);
      await addInvoice("EDITED-SINCE", [editedSince], 180);
      await addInvoice("ENTRY-GONE", [before, gone], 120);
      await addInvoice("NOTHING-KEPT", [], 0);
      await addInvoice("ISSUED", [before], 120, "issued");
      await ds.runMigrations();

      const rows: Array<{ invoice_number: string; voided_lines: unknown; same: boolean }> =
        await ds.query(
          `SELECT "invoice_number", "voided_lines", "updated_at" = $1::timestamptz AS "same"
             FROM "invoices" WHERE "user_id" = 'user_void'`,
          [VOIDED_AT],
        );
      const lines = new Map(rows.map((row) => [row.invoice_number, row.voided_lines]));
      expect(lines.get("KEPT")).toHaveLength(2);
      expect(lines.get("KEPT")).toEqual(
        expect.arrayContaining([voidedLine(1.5, 90), voidedLine(2, 120)]),
      );
      for (const number of [
        "OTHER-TOTAL",
        "EDITED-SINCE",
        "ENTRY-GONE",
        "NOTHING-KEPT",
        "ISSUED",
      ]) {
        expect(lines.get(number), number).toBeNull();
      }
      expect(rows.every((row) => row.same)).toBe(true);
      await clearVoided(ds);
    });

    it("down drops the column, and up runs again and twice", async () => {
      await resetToMigrated(ds);
      await undoThrough(NAME);
      expect(await voidedLinesColumn(ds)).toEqual([]);
      await ds.runMigrations();
      await expect(runUpInTransaction(new KeepVoidedInvoiceLines1798551724000())).resolves.toBe(
        undefined,
      );
      expect(await voidedLinesColumn(ds)).toHaveLength(1);
    });
  });

  const signInParts = async () => {
    const rows: Array<{ part: string }> = await ds.query(
      `SELECT table_name || '.' || column_name AS "part" FROM information_schema.columns
       WHERE table_name LIKE 'mcp_sign_in%' AND column_name = 'id' OR column_name = 'sign_in_id'
       ORDER BY 1`,
    );
    return rows.map((r) => r.part);
  };

  const connectSignIn = (sessionKey: string, signInId: string | null) =>
    ds.query(
      `INSERT INTO "mcp_oauth_connections" ("user_id", "client_id", "session_key", "scopes", "sign_in_id")
       VALUES ('user_sign_in', 'client_a', $1, '', $2)`,
      [sessionKey.repeat(64), signInId],
    );

  describe("AddMcpSignInApprovals1799500000000", () => {
    const NAME = "AddMcpSignInApprovals1799500000000";

    it("gives a sign-in one connection; down drops all of it, and up runs again and twice", async () => {
      const id = "3f0c7a52-8a4e-4a53-9f7e-0c4ff7a4d1b2";
      const parts = [
        "mcp_oauth_connections.sign_in_id",
        "mcp_sign_in_approvals.id",
        "mcp_sign_in_people.id",
      ];
      await resetToMigrated(ds);
      await connectSignIn("a", null);
      await connectSignIn("b", null);
      await connectSignIn("c", id);
      await expect(connectSignIn("d", id)).rejects.toThrow(/UQ_mcp_oauth_connections_sign_in/);
      await undoThrough(NAME);
      expect(await signInParts()).toEqual([]);
      await ds.runMigrations();
      await expect(runUpInTransaction(new AddMcpSignInApprovals1799500000000())).resolves.toBe(
        undefined,
      );
      expect(await signInParts()).toEqual(parts);
    });
  });
});
