import { createHash, randomBytes } from "node:crypto";
import "reflect-metadata";
import { AccountExportDocument } from "@flump/api-contract";
import { encryptReceiptBytes } from "@flump/banking/server";
import { Logger } from "@nestjs/common";
import { DataSource, Repository } from "typeorm";
import type { DataSourceOptions } from "typeorm";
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
import { resetToMigrated } from "../../../test/support/migratedDatabase";
import { queueRevenueCatDeletion, RevenueCatCleanup } from "../../billing/revenuecat-cleanup";
import type { RevenueCatDeletion } from "../../billing/revenuecat.client";
import { DownloadDeadlineError } from "../../common/stream-download";
import { typeOrmOptionsFromEnv } from "../../config/typeorm.options";
import { AccountDeletionTombstone } from "../../entities/account-deletion-tombstone.entity";
import { AccountDetail } from "../../entities/account-detail.entity";
import { AccountGoal } from "../../entities/account-goal.entity";
import { Account } from "../../entities/account.entity";
import { AgentAuditEvent } from "../../entities/agent-audit-event.entity";
import { AiDataAccess } from "../../entities/ai-data-access.entity";
import { AskAnswer } from "../../entities/ask-answer.entity";
import { AskUsage } from "../../entities/ask-usage.entity";
import { AuditEvent } from "../../entities/audit-event.entity";
import { BankConnection } from "../../entities/bank-connection.entity";
import { BankOAuthState } from "../../entities/bank-oauth-state.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import { BusinessCost } from "../../entities/business-cost.entity";
import { BusinessDate } from "../../entities/business-date.entity";
import { BusinessMember } from "../../entities/business-member.entity";
import { BusinessMoneyIn } from "../../entities/business-money-in.entity";
import { BusinessPayment } from "../../entities/business-payment.entity";
import { Business } from "../../entities/business.entity";
import { CheckInReminderConsent } from "../../entities/check-in-reminder-consent.entity";
import { CheckInReminderSend } from "../../entities/check-in-reminder-send.entity";
import { Consent } from "../../entities/consent.entity";
import { IdempotencyKey } from "../../entities/idempotency-key.entity";
import { ImportBatch } from "../../entities/import-batch.entity";
import { Invoice } from "../../entities/invoice.entity";
import { InvoicingSettings } from "../../entities/invoicing-settings.entity";
import { LegalNotice } from "../../entities/legal-notice.entity";
import { McpOAuthConnection } from "../../entities/mcp-oauth-connection.entity";
import { McpSignInApproval } from "../../entities/mcp-sign-in-approval.entity";
import { McpToken } from "../../entities/mcp-token.entity";
import { NewsSubscription } from "../../entities/news-subscription.entity";
import { PayHistoryEntry } from "../../entities/pay-history-entry.entity";
import { PayHoursEntry } from "../../entities/pay-hours-entry.entity";
import { PlusEmail } from "../../entities/plus-email.entity";
import { ReceiptRead } from "../../entities/receipt-read.entity";
import { RetirementPlan } from "../../entities/retirement-plan.entity";
import { SavedPlan } from "../../entities/saved-plan.entity";
import { SignUpAdvert } from "../../entities/sign-up-advert.entity";
import { SnapshotCheckin } from "../../entities/snapshot-checkin.entity";
import { TaxRecord } from "../../entities/tax-record.entity";
import { TermsAcceptance } from "../../entities/terms-acceptance.entity";
import { Transaction } from "../../entities/transaction.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";
import { WorkTimer } from "../../entities/work-timer.entity";
import { FeatureStatesService } from "../../features/feature-states.service";
import { InMemoryIdentityAdapter } from "../../identity/identity.adapter";
import { FLUMP_SWITCHES } from "../../product/feature-flags";
import { FLUMP_USER_DATA } from "../../product/flump-user-data";
import {
  CASCADE_ONLY_TABLES,
  ERASURE_QUEUE_COLUMNS,
  NOT_USER_LINK_COLUMNS,
  USER_DATA_REGISTRY,
  USER_LINKED_TABLES,
} from "../../product/user-data-registry";
import { ReceiptCleanup } from "../../receipts/receipt-cleanup";
import { InMemoryReceiptObjectStore, newReceiptKey } from "../../receipts/receipt-object-store";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import {
  allowAllPlanService,
  countingRevenueCatCleanup,
  countingStripeCleanup,
} from "../../testing/billingDeps";
import { CHANGE_HANDLERS_FOR_TESTS } from "../../testing/change-handlers";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { emptyEntityTables } from "../../testing/emptyTables";
import { ALL_AREAS_ON } from "../../testing/feature-states";
import { at, must } from "../../testing/must";
import { BankConsentBeforeErasure } from "../banking/bank-consent-before-erasure";
import { LoggingBankConsentRevoker } from "../banking/bank-consent-revoker";
import { AccountIntakeService } from "../finance/account-intake.service";
import { HouseholdService } from "../household/household.service";
import { ImportsService } from "../imports/imports.service";
import { UserProfileService } from "../profile/user-profile.service";
import { AccountDeletionService } from "./account-deletion.service";
import { AccountExportService } from "./account-export.service";
import { tombstoneSubjectHash } from "./tombstone-key";

// BE-04 on real Postgres: erasure completeness, two-user isolation, rollback, retry after a WorkOS
// failure, export contents and the reset. Drops the public schema, so a throwaway database only:
//   docker run --rm -d --name flump-pg-test --label flump.purpose=test-db --label flump.worktree="$(git rev-parse --show-toplevel)" -e POSTGRES_PASSWORD=postgres \
//     -e POSTGRES_DB=flump_privacy_test -p 55432:5432 postgres:18-alpine
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:55432/flump_privacy_test \
//     bunx vitest run src/modules/privacy
// made-up test user ids and fake token strings the export test proves are left out
// nosemgrep: ajinabraham.njsscan.generic.hardcoded_secrets.node_username
const USER_A = "user_01HZX3Q9V7C2M8N4P6R0S5T1WA";
// nosemgrep: ajinabraham.njsscan.generic.hardcoded_secrets.node_username
const USER_B = "user_01HZX3Q9V7C2M8N4P6R0S5T1WB";
const AI_SIGN_IN_A = "3f0c7a52-8a4e-4a53-9f7e-0c4ff7a4d1a1";
const AI_SIGN_IN_B = "3f0c7a52-8a4e-4a53-9f7e-0c4ff7a4d1b2";
// nosemgrep: ajinabraham.njsscan.generic.hardcoded_secrets.node_secret
const SECRET_ACCESS = "bank-access-token-SECRET-value";
// nosemgrep: ajinabraham.njsscan.generic.hardcoded_secrets.node_secret
const SECRET_REFRESH = "bank-refresh-token-SECRET-value";

describe.skipIf(resolveDbTestMode(process.env) === "skip")("user data (real Postgres)", () => {
  let ds: DataSource;
  let identity: InMemoryIdentityAdapter;
  let deletion: AccountDeletionService;
  let exporter: AccountExportService;
  let receiptStore: InMemoryReceiptObjectStore;
  let receiptCleanup: ReceiptCleanup;
  const savedNodeEnv = process.env.NODE_ENV;

  beforeAll(async () => {
    const url = must(process.env.TEST_DATABASE_URL, "TEST_DATABASE_URL");
    assertSafeTestDatabase(url, process.env);
    process.env.NODE_ENV = "test";
    const options = typeOrmOptionsFromEnv({ NODE_ENV: "test", DATABASE_URL: url });
    ds = new DataSource({
      ...(options as DataSourceOptions),
      migrations: [],
      synchronize: false,
      migrationsRun: false,
    });
    await ds.initialize();
    await resetToMigrated(ds);
  }, 60_000);

  afterAll(async () => {
    process.env.NODE_ENV = savedNodeEnv;
    if (ds?.isInitialized) {
      await ds.destroy();
    }
  });

  beforeEach(async () => {
    await emptyEntityTables(ds);
    identity = new InMemoryIdentityAdapter();
    receiptStore = new InMemoryReceiptObjectStore();
    receiptCleanup = new ReceiptCleanup(ds, receiptStore);
    deletion = new AccountDeletionService(
      ds,
      identity,
      new BankConsentBeforeErasure(ds, new LoggingBankConsentRevoker()),
      receiptCleanup,
      countingStripeCleanup(),
      countingRevenueCatCleanup(),
      FLUMP_USER_DATA,
    );
    exporter = new AccountExportService(ds, receiptStore, FLUMP_USER_DATA);
    vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** The owner-approved finance costs brought forward record: an ordinary tax_records row. */
  const saveBroughtForward = (userId: string) =>
    ds.getRepository(TaxRecord).save(
      ds.getRepository(TaxRecord).create({
        userId,
        type: "expense",
        source: "rental",
        category: "finance_costs_brought_forward",
        name: "Finance costs brought forward",
        amount: 1570,
        frequency: "annual",
        date: "2026-06-06",
      }),
    );

  /** Each seeded user's business. */
  const businesses = new Map<string, string>();

  /** One row in every table that carries a user id, labelled so a leak is easy to spot. */
  const seed = async (userId: string, label: string) => {
    const m = ds.manager;
    const connection = await m.save(
      m.create(BankConnection, {
        userId,
        institutionId: "monzo",
        accessToken: `${SECRET_ACCESS}-${label}`,
        refreshToken: `${SECRET_REFRESH}-${label}`,
      }),
    );
    await m.save(
      m.create(BankOAuthState, {
        userId,
        institutionId: "monzo",
        stateHash: createHash("sha256").update(`state-${label}`).digest("hex"),
        codeVerifier: `verifier-SECRET-${label}`,
        redirectUri: "https://api.example.test/bank-connections/callback",
        expiresAt: new Date(Date.now() + 600_000),
      }),
    );
    const account = await m.save(
      m.create(Account, {
        userId,
        name: `${label} saver`,
        type: "Saving",
        balance: 1234.5,
        connectionId: connection.id,
      }),
    );
    const batch = await m.save(
      m.create(ImportBatch, {
        userId,
        idempotencyKey: `idem-${label}`,
        payload: { accounts: [], balances: [], chunkKeys: [] },
        counts: { rows: 0, staged: 0, new: 0, overwrite: 0, unchanged: 0, skipped: 0, errors: 0 },
        validationErrors: {},
        expiresAt: new Date(Date.now() + 86_400_000),
      }),
    );
    await m.save(
      m.create(AccountDetail, {
        accountId: account.id,
        userId,
        year: 2026,
        month: 10,
        value: 1000,
        asOfDate: "2026-10-31",
        importBatchId: batch.id,
      }),
    );
    await m.save(
      m.create(Transaction, {
        accountId: account.id,
        userId,
        amount: -12.34,
        description: `${label} coffee`,
        category: "food",
      }),
    );
    // A started, unfinished check-in (CH-3): exported with an empty completedAt, erased like any.
    await m.save(m.create(SnapshotCheckin, { userId, month: "2026-11", completedAt: null }));
    await m.save(
      m.create(AccountGoal, {
        userId,
        accountId: account.id,
        targetAmount: 1000,
        targetDate: "2027-06-01",
        label: "Buffer",
      }),
    );
    await m.save(
      m.create(RetirementPlan, {
        userId,
        retirementAge: 67,
        planToAge: 90,
        target: { kind: "typed", yearlyAmount: 26_000 },
      }),
    );
    await m.save(
      m.create(BudgetEntry, { userId, category: "housing", name: `${label} rent`, amount: 900 }),
    );
    await m.save(
      m.create(InvoicingSettings, {
        userId,
        defaultHourlyRate: 75,
        businessName: `${label} Studio`,
        vatNumber: "GB123456789",
        invoicePrefix: "INV-",
        nextInvoiceSequence: 2,
        defaultPaymentTermsDays: 30,
      }),
    );
    const invoice = await m.save(
      m.create(Invoice, {
        userId,
        invoiceNumber: "INV-0001",
        status: "issued",
        clientName: `${label} Client`,
        issueDate: "2026-05-01",
        dueDate: "2026-05-31",
        subtotal: 300,
        vatRatePct: 20,
        vatAmount: 60,
        total: 360,
      }),
    );
    const workEntry = await m.save(
      m.create(WorkLogEntry, {
        userId,
        date: "2026-05-01",
        description: `${label} consulting`,
        hoursWorked: 4,
        hourlyRate: 75,
        amount: 300,
        clientName: `${label} Client`,
        incomeSource: "self-employed",
        invoiceId: invoice.id,
      }),
    );
    // A running work timer pointing at the entry: a reset clears it, erasure deletes it.
    await m.save(
      m.create(WorkTimer, {
        userId,
        startedAt: new Date("2026-05-02T09:00:00Z"),
        description: `${label} consulting`,
        clientName: null,
        hourlyRate: 75,
        workLogEntryId: workEntry.id,
      }),
    );
    await m.save(
      m.create(SavedPlan, {
        userId,
        name: `${label} plan`,
        changes: JSON.stringify([
          {
            id: crypto.randomUUID(),
            kind: "stop",
            line: { link: "housing" },
            lineName: `${label} rent`,
            fromMonth: "2027-01",
            toMonth: null,
          },
        ]),
      }),
    );
    const business = await m.save(
      m.create(Business, {
        userId,
        name: `${label} Ltd`,
        ownerName: `${label} owner`,
        joinedAt: new Date("2026-04-02T09:00:00.000Z"),
        balanceAmount: 1204.5,
        balanceDate: "2026-05-01",
      }),
    );
    businesses.set(userId, business.id);
    await m.save(
      m.create(BusinessMember, {
        id: crypto.randomUUID(),
        businessId: business.id,
        name: `${label} director`,
        role: "director",
      }),
    );
    const businessCost = await m.save(
      m.create(BusinessCost, {
        businessId: business.id,
        name: `${label} hosting`,
        paidTo: null,
        amount: 15.33,
        originalAmount: 20,
        originalCurrency: "USD",
        rate: 1.305,
        frequency: "monthly",
        status: "active",
        dueDate: "2026-05-03",
        sharePercent: 60,
        notes: null,
      }),
    );
    await m.save(
      m.create(BusinessPayment, {
        businessId: business.id,
        costId: businessCost.id,
        name: `${label} hosting`,
        paidTo: "Railway",
        amount: 15.33,
        originalAmount: 20,
        originalCurrency: "USD",
        rate: 1.305,
        paidOn: "2026-05-03",
        paidBy: "owner",
        sharePercent: 60,
        repaidOn: null,
        notes: null,
      }),
    );
    await m.save(
      m.create(BusinessDate, {
        businessId: business.id,
        name: `${label} accounts`,
        dueOn: "2027-09-22",
        repeats: "yearly",
        doneOn: null,
        notes: null,
      }),
    );
    await m.save(
      m.create(BusinessMoneyIn, {
        businessId: business.id,
        name: `${label} sales`,
        amount: 250.75,
        receivedOn: "2026-05-05",
        kind: "sales",
        notes: null,
      }),
    );
    await m.save(
      m.create(PayHoursEntry, {
        userId,
        periodStart: "2026-05-04",
        periodEnd: "2026-05-10",
        hours: 30,
      }),
    );
    await m.save(
      m.create(PayHistoryEntry, {
        userId,
        startMonth: "2026-04-01",
        kind: "salary",
        amount: 30_000,
      }),
    );
    await m.save(
      m.create(TaxRecord, {
        userId,
        type: "expense",
        source: "self-employed",
        category: "office",
        name: `${label} desk`,
        amount: 99,
        date: "2026-05-01",
        receiptFilename: "desk.png",
        receiptMimeType: "image/png",
        receiptData: "data:image/png;base64,AAAA",
      }),
    );
    const token = await m.save(
      m.create(McpToken, {
        userId,
        name: `${label} Claude`,
        tokenHash: `hash-SECRET-${label}`,
        tokenPrefix: "flp_abcd",
      }),
    );
    await m.save(
      m.create(AgentAuditEvent, {
        userId,
        tokenId: token.id,
        toolName: "get_accounts",
        outcome: "ok",
        latencyMs: 12,
        responseBytes: 345,
        argsFingerprint: "f".repeat(64),
      }),
    );
    await m.save(
      m.create(AskAnswer, {
        userId,
        questionId: "budget-improve",
        figuresHash: "a".repeat(64),
        answer: {
          blocks: [
            { kind: "paragraph", pieces: [{ text: `${label} answer ` }, { slot: "left_over" }] },
          ],
        },
      }),
    );
    await m.save(
      m.create(AskUsage, {
        userId,
        questionId: "budget-improve",
        month: "2026-11",
        inputTokens: 3000,
        outputTokens: 500,
        cacheReadTokens: 0,
        costMicroUsd: 11_150,
        outcome: "shown",
        reason: null,
      }),
    );
    await m.save(m.create(ReceiptRead, { userId, outcome: "read", costMicroUsd: 700 }));
    await m.save(
      m.create(AiDataAccess, {
        userId,
        dataSets: ["budget", "workLog"],
        showPersonalDetails: true,
      }),
    );
    await m.save(
      m.create(McpOAuthConnection, {
        userId,
        clientId: "https://claude.example/oauth/client-metadata.json",
        clientName: "claude.example",
        sessionKey: (label === "A" ? "5ea1" : "5eb2").repeat(16),
        scopes: ["openid", "offline_access"],
        approvedAt: new Date("2026-12-21T09:00:00.000Z"),
        allowProposals: true,
      }),
    );
    await m.save(
      m.create(McpSignInApproval, {
        userId,
        clientId: "https://claude.example/oauth/client-metadata.json",
        expiresAt: new Date(Date.now() + 600_000),
      }),
    );
    await m.save(
      m.create(IdempotencyKey, {
        userId,
        routeId: "accounts.create",
        key: `idem-key-SECRET-${label}`,
        requestHash: "e".repeat(64),
        statusCode: 201,
        responseBody: { name: `${label} saver SECRET-echo` },
        responseHeaders: { etag: '"1"' },
      }),
    );
    await m.save(
      m.create(AuditEvent, {
        userId,
        action: "mcp_token.minted",
        targetId: token.id,
        metadata: { scopes: ["mcp:simulate"] },
      }),
    );
    await m.save(
      m.create(Consent, { userId, kind: "ai_access", version: "mcp:simulate", targetId: token.id }),
    );
    await m.save(
      m.create(TermsAcceptance, {
        userId,
        termsVersionAgreed: "0.1",
        privacyNoticeVersionShown: "0.2",
      }),
    );
    await m.save(m.create(LegalNotice, { userId, document: "terms", version: "0.2" }));
    await m.save(
      m.create(CheckInReminderConsent, {
        userId,
        optedIn: true,
        consentedAt: new Date("2026-12-01T10:00:00Z"),
        consentVersion: "check-in-reminders-1",
        // Built at runtime: the unsubscribe secret must never reach the export.
        unsubscribeToken: `tok-${userId}-${Date.now()}`,
      }),
    );
    await m.save(
      m.create(CheckInReminderSend, {
        userId,
        month: "2026-12",
        outcome: "sent",
        sentAt: new Date(),
      }),
    );
    await m.save(
      m.create(PlusEmail, {
        userId,
        providerRef: `sub_email_${userId}`,
        kind: "reminder",
        aboutAt: new Date("2027-07-15T10:00:00Z"),
        outcome: "sent",
        sentAt: new Date(),
      }),
    );
    await m.save(
      m.create(NewsSubscription, {
        userId,
        contactId: `contact-${userId}`,
        subscribed: true,
        consentedAt: new Date("2026-12-22T10:00:00Z"),
        consentVersion: "news-emails-1",
        source: "sign_up",
      }),
    );
    await m.save(m.create(SignUpAdvert, { userId, advert: "meta-budget-jan", accepted: true }));
    // E34 C3: in a household with a partner of their own (never the other seeded user), sharing
    // their joint accounts, and holding an open invitation link.
    const partner = partnerOf(label);
    // E34 C6: sharing their retirement estimate, with a household target of 41,250.50, and the
    // household's last Child Benefit answer: the partner's income (slot 2) was the higher one.
    const [household] = await m.query(
      `INSERT INTO households
         (retirement_target_yearly_gbp, income_comparison_higher_slot, income_comparison_worked_out_at)
       VALUES (41250.50, 2, '2026-11-03T10:00:00Z') RETURNING id`,
    );
    await m.query(
      `INSERT INTO household_members
         (household_id, user_id, slot, shares_joint_summary, shares_retirement_estimate,
          shares_income_comparison, shares_housing_line, retirement_estimate,
          retirement_estimate_at, joined_at)
       VALUES ($1, $2, 1, true, true, true, true, '{"currentAge": 46}', '2026-11-05T10:00:00Z',
               '2026-11-02T10:00:00Z'),
              ($1, $3, 2, false, false, false, false, NULL, NULL, '2026-11-02T10:00:00Z')`,
      [household.id, userId, partner],
    );
    // E34 C4: sharing their saver with that household.
    await m.query(
      `INSERT INTO household_shared_accounts (household_id, account_id, user_id) VALUES ($1, $2, $3)`,
      [household.id, account.id, userId],
    );
    // E34 C5: sharing one of their budget lines with it.
    await m.query(
      `INSERT INTO household_shared_budget_entries (household_id, budget_entry_id, user_id)
       SELECT $1, b.id, b.user_id FROM budget_entries b WHERE b.user_id = $2 LIMIT 1`,
      [household.id, userId],
    );
    // E34 C5: a match on their saver (to its own share here; the owner of the share is not stored).
    await m.query(
      `INSERT INTO household_account_matches (account_id, user_id, share_ref)
       SELECT account_id, user_id, share_ref FROM household_shared_accounts WHERE user_id = $1`,
      [userId],
    );
    await m.query(
      `INSERT INTO household_invitations (token_hash, inviter_user_id, expires_at)
       VALUES ($1, $2, '2026-11-20T10:00:00Z')`,
      [createHash("sha256").update(randomBytes(32)).digest("hex"), userId],
    );
    // Flump Plus for two: the person pays for a second person, is on somebody else's plan themselves,
    // and has an open link (which a real payer has only until the place is taken).
    await m.query(
      `INSERT INTO plus_members (member_user_id, payer_user_id, joined_at)
       VALUES ($1, $2, '2026-11-06T10:00:00Z'), ($3, $1, '2026-11-07T10:00:00Z')`,
      [userId, `payer_for_${label}`, `second_of_${label}`],
    );
    await m.query(
      `INSERT INTO plus_invitations (payer_user_id, token_hash, expires_at)
       VALUES ($1, $2, '2026-11-20T10:00:00Z')`,
      [userId, createHash("sha256").update(randomBytes(32)).digest("hex")],
    );
    // Group expenses: in a group with someone added by name, who paid for a dinner they shared.
    const [group] = await m.query(
      `INSERT INTO split_groups (id, name, currency)
       VALUES (gen_random_uuid(), $1, 'GBP') RETURNING id`,
      [`${label} trip`],
    );
    const [own, friend] = await m.query(
      `INSERT INTO split_people (id, group_id, member_user_id, name, created_at)
       VALUES (gen_random_uuid(), $1, $2, $3, '2026-11-04T10:00:00Z'),
              (gen_random_uuid(), $1, NULL, $4, '2026-11-04T10:00:00Z') RETURNING id`,
      [group.id, userId, `${label}Nick`, `${label}Friend`],
    );
    const [dinner] = await m.query(
      `INSERT INTO split_costs (id, group_id, what, amount, paid_by_id, spent_on, method)
       VALUES (gen_random_uuid(), $1, $2, 30, $3, '2026-11-05', 'equal') RETURNING id`,
      [group.id, `${label} dinner`, friend.id],
    );
    await m.query(
      `INSERT INTO split_cost_parts (cost_id, person_id, amount) VALUES ($1, $2, 15), ($1, $3, 15)`,
      [dinner.id, own.id, friend.id],
    );
    // Send feedback: a note the person sent.
    await m.query(
      `INSERT INTO feedback_reports (user_id, kind, message, source, app_version, platform)
       VALUES ($1, 'idea', $2, 'app.budget', '1.4.0', 'web')`,
      [userId, `${label} feedback note`],
    );
    // Flump Plus: a manual grant and the link to their Stripe customer.
    await m.query(
      `INSERT INTO entitlement_grants (user_id, source, plan, provider_ref, status)
       VALUES ($1, 'manual', 'manual', $2, 'active')`,
      [userId, `grant_${label}_${randomBytes(6).toString("hex")}`],
    );
    await m.query(`INSERT INTO billing_customers (user_id, stripe_customer_id) VALUES ($1, $2)`, [
      userId,
      `cus_${randomBytes(6).toString("hex")}`,
    ]);
    await m.save(
      m.create(UserProfile, {
        userId,
        firstName: `${label}First`,
        annualSalary: 50_000,
        // The hours log's average, kept on the profile: a reset clears it with the log.
        loggedHoursAWeek: 30,
        payDayAmount: 500,
        taxRegion: "SCOTLAND",
        birthYear: 1990,
        childBenefitChildren: 2,
        breathingRoomTargetMonths: 6,
        monthlyHousingCost: 900,
      }),
    );
  };

  /** Each seeded user's household partner, built at run time. */
  const partners = new Map<string, string>();
  const partnerOf = (label: string): string => {
    const id = partners.get(label) ?? `partner_${label}_${randomBytes(6).toString("hex")}`;
    partners.set(label, id);
    return id;
  };
  const membershipOf = async (userId: string) =>
    ds.query(`SELECT household_id, slot FROM household_members WHERE user_id = $1`, [userId]);

  /** Every public table whose rows belong to a business and so have no user_id of its owner's. */
  const businessTables = async (): Promise<Array<string>> => {
    const rows: Array<{ table_name: string }> = await ds.query(
      `SELECT table_name FROM information_schema.columns
       WHERE table_schema = 'public' AND column_name = 'business_id' ORDER BY table_name`,
    );
    return rows.map((r) => r.table_name);
  };
  /** Every public table with a user_id column, straight from the catalogue (not the entities). */
  const userIdTables = async (): Promise<Array<string>> => {
    const rows: Array<{ table_name: string }> = await ds.query(
      `SELECT table_name FROM information_schema.columns
       WHERE table_schema = 'public' AND column_name = 'user_id' ORDER BY table_name`,
    );
    return rows.map((r) => r.table_name);
  };
  const rowsFor = async (table: string, userId: string): Promise<number> => {
    const [{ n }] = await ds.query(`SELECT count(*)::int AS n FROM "${table}" WHERE user_id = $1`, [
      userId,
    ]);
    return n;
  };
  /** By the business's id as it was seeded, so a row left behind counts once the business is gone. */
  const businessRowsFor = async (table: string, userId: string): Promise<number> => {
    const rows: Array<{ n: number }> = await ds.query(
      `SELECT count(*)::int AS n FROM "${table}" WHERE business_id = $1`,
      [must(businesses.get(userId), "the seeded business")],
    );
    return at(rows, 0).n;
  };
  const countsFor = async (userId: string) =>
    Object.fromEntries(
      await Promise.all([
        ...(await userIdTables()).map(async (t) => [t, await rowsFor(t, userId)] as const),
        ...(await businessTables()).map(
          async (t) => [t, await businessRowsFor(t, userId)] as const,
        ),
      ]),
    );

  it("the catalogue's user_id tables are exactly the registry's and linked tables'", async () => {
    const registryTables = [
      ...USER_DATA_REGISTRY.filter((t) => !t.businessColumn).map(
        (t) => ds.getMetadata(t.entity).tableName,
      ),
      ...USER_LINKED_TABLES.filter((t) => t.userColumn === "userId").map(
        (t) => ds.getMetadata(t.entity).tableName,
      ),
    ].sort();
    expect(await userIdTables()).toEqual(registryTables);
  });

  it("the catalogue's business_id tables are exactly the registry's business tables and its people", async () => {
    const registryTables = [
      ...USER_DATA_REGISTRY.filter((t) => t.businessColumn).map((t) => t.entity),
      BusinessMember,
    ]
      .map((entity) => ds.getMetadata(entity).tableName)
      .sort();
    expect(await businessTables()).toEqual(registryTables);
  });

  it("no table outside the registry has a user- or owner-like column or a foreign key into it", async () => {
    const registryTables = USER_DATA_REGISTRY.map((t) => ds.getMetadata(t.entity).tableName);
    const tablesWithUserId = USER_DATA_REGISTRY.filter((t) => !t.businessColumn).map(
      (t) => ds.getMetadata(t.entity).tableName,
    );
    const userColumns: Array<{ table_name: string; column_name: string }> = await ds.query(
      `SELECT table_name, column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name <> 'migrations'
         AND column_name ~* '(user|owner)' ORDER BY table_name, column_name`,
    );
    // An erasure queue holds an erased account's id in its one declared column.
    const userLike = userColumns.filter(
      (c) => ERASURE_QUEUE_COLUMNS[c.table_name]?.column !== c.column_name,
    );
    // Inside the registry, user_id is the only user link; a linked table's links are its declared
    // user columns.
    const notLinks = new Set(Object.values(NOT_USER_LINK_COLUMNS).map((c) => c.column));
    const linked = USER_LINKED_TABLES.flatMap((t) => {
      const meta = ds.getMetadata(t.entity);
      return [t.userColumn, ...(t.secondUserColumn ? [t.secondUserColumn] : [])].map(
        (property) => ({
          table: meta.tableName,
          column: meta.findColumnWithPropertyName(property)?.databaseName,
        }),
      );
    });
    const isLinkedColumn = (c: { table_name: string; column_name: string }) =>
      linked.some((l) => l.table === c.table_name && l.column === c.column_name);
    expect(
      userLike.filter(
        (c) => c.column_name !== "user_id" && !notLinks.has(c.column_name) && !isLinkedColumn(c),
      ),
    ).toEqual([]);
    expect([...new Set(userLike.map((c) => c.table_name))].sort()).toEqual(
      [...new Set([...tablesWithUserId, ...linked.map((l) => l.table)])].sort(),
    );
    // A foreign key into a registry table from outside it would make that table user data too. A
    // linked table (USER_LINKED_TABLES) is user data already, with its own user column.
    const linkedTables = new Set(linked.map((l) => l.table));
    const fks: Array<{ child: string; parent: string }> = await ds.query(
      `SELECT tc.table_name AS child, ccu.table_name AS parent
       FROM information_schema.table_constraints tc
       JOIN information_schema.constraint_column_usage ccu
         ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
       WHERE tc.table_schema = 'public' AND tc.constraint_type = 'FOREIGN KEY'`,
    );
    for (const fk of fks.filter((f) => registryTables.includes(f.parent))) {
      if (CASCADE_ONLY_TABLES[fk.child]?.parent === fk.parent || linkedTables.has(fk.child)) {
        continue;
      }
      expect(registryTables, `${fk.child} references ${fk.parent}`).toContain(fk.child);
    }
  });

  it("deletion leaves no row with the user's id in any table, and the other user's untouched", async () => {
    await seed(USER_A, "A");
    await seed(USER_B, "B");
    await saveBroughtForward(USER_A);
    const before = await countsFor(USER_B);
    expect(Object.values(await countsFor(USER_A)).every((n) => n > 0)).toBe(true);

    await expect(deletion.deleteAccount(USER_A)).resolves.toEqual({ status: "deleted" });

    for (const [table, n] of Object.entries(await countsFor(USER_A))) {
      expect(n, `${table} still holds the deleted user's rows`).toBe(0);
    }
    expect(await countsFor(USER_B)).toEqual(before);
    expect(identity.deletedUsers).toEqual([USER_A]);

    const tombstones = await ds.getRepository(AccountDeletionTombstone).find();
    expect(tombstones).toHaveLength(1);
    const tombstone = at(tombstones, 0);
    expect(tombstone.subjectHash).toBe(
      tombstoneSubjectHash(
        // The dev/test fallback key, as the service resolved it.
        (deletion as unknown as { key: string }).key,
        USER_A,
      ),
    );
    expect(tombstone.identityDeletedAt).toBeInstanceOf(Date);
    expect(JSON.stringify(tombstones)).not.toContain(USER_A);
    const months =
      (tombstone.expiresAt.getUTCFullYear() - tombstone.deletedAt.getUTCFullYear()) * 12 +
      (tombstone.expiresAt.getUTCMonth() - tombstone.deletedAt.getUTCMonth());
    expect(months).toBe(24);
    await expect(deletion.isErased(USER_A)).resolves.toBe(true);
    await expect(deletion.isErased(USER_B)).resolves.toBe(false);
    // E34 C3: A's household closed, so A's partner lost only their membership row; B's household,
    // B's partner and B's invitation are untouched. A's open invitation link is gone.
    expect(await membershipOf(partnerOf("A"))).toEqual([]);
    expect(await membershipOf(partnerOf("B"))).toHaveLength(1);
    expect(Number((await ds.query(`SELECT count(*) AS n FROM households`))[0].n)).toBe(1);
    const inviters: Array<{ inviter_user_id: string }> = await ds.query(
      `SELECT inviter_user_id FROM household_invitations`,
    );
    expect(inviters).toEqual([{ inviter_user_id: USER_B }]);
    // Flump Plus for two: both rows that named A went, as payer and as second person; B's stay.
    expect(
      await ds.query(`SELECT member_user_id, payer_user_id FROM plus_members ORDER BY joined_at`),
    ).toEqual([
      { member_user_id: USER_B, payer_user_id: "payer_for_B" },
      { member_user_id: "second_of_B", payer_user_id: USER_B },
    ]);
    expect(await ds.query(`SELECT payer_user_id FROM plus_invitations`)).toEqual([
      { payer_user_id: USER_B },
    ]);
    // Group expenses: nobody else in A's group has an account, so all of it went. B's is untouched.
    expect(await ds.query(`SELECT name FROM split_groups`)).toEqual([{ name: "B trip" }]);
    expect(await ds.query(`SELECT what FROM split_costs`)).toEqual([{ what: "B dinner" }]);
  });

  it("erases cascade-only rows (the BE-05 sign before-image) with the user's accounts", async () => {
    await seed(USER_A, "A");
    await seed(USER_B, "B");
    const accountOf = async (userId: string) =>
      at(await ds.getRepository(Account).findBy({ userId }), 0).id;
    for (const userId of [USER_A, USER_B]) {
      await ds.query(
        `INSERT INTO liability_sign_backfill (account_id, table_name, row_id, old_value, new_value)
         VALUES ($1, 'accounts', $2, 1, -1)`,
        [await accountOf(userId), "row"],
      );
    }
    const accountB = await accountOf(USER_B);
    await expect(deletion.deleteAccount(USER_A)).resolves.toEqual({ status: "deleted" });
    const rows: Array<{ account_id: string }> = await ds.query(
      "SELECT account_id FROM liability_sign_backfill",
    );
    expect(rows.map((r) => r.account_id)).toEqual([accountB]);
  });

  const profileOf = async (userId: string): Promise<string> =>
    (await ds.query("SELECT id FROM user_profiles WHERE user_id = $1", [userId]))[0].id;

  it("erases the slice 6 before-images with the user's profile", async () => {
    await seed(USER_A, "A");
    await seed(USER_B, "B");
    for (const userId of [USER_A, USER_B]) {
      const profileId = await profileOf(userId);
      await ds.query(
        `INSERT INTO pension_rates_backfill (profile_id, old_pension_percent, old_pension_employer_percent, old_is_salary_sacrifice)
         VALUES ($1, 5, 3, true)`,
        [profileId],
      );
      await ds.query(
        `INSERT INTO student_loan_plan_backfill (profile_id, old_student_loan_plans, new_student_loan_plans)
         VALUES ($1, NULL, 'PLAN_2')`,
        [profileId],
      );
      await ds.query(
        `INSERT INTO paye_salary_record_backfill (profile_id, tax_record_id, record, salary_copied)
         VALUES ($1, $2, $3::jsonb, 40000)`,
        [profileId, crypto.randomUUID(), JSON.stringify({ user_id: userId, amount: 40_000 })],
      );
      await ds.query(
        `INSERT INTO take_home_salary_backfill (profile_id, old_annual_salary, old_monthly_take_home)
         VALUES ($1, 30000, 2500)`,
        [profileId],
      );
      await ds.query(
        `INSERT INTO reset_pension_zeros_backfill (profile_id, old_pension_percent, old_pension_employer_percent, old_is_salary_sacrifice)
         VALUES ($1, 0, 0, false)`,
        [profileId],
      );
    }
    const profileB = await profileOf(USER_B);
    await expect(deletion.deleteAccount(USER_A)).resolves.toEqual({ status: "deleted" });
    for (const table of [
      "pension_rates_backfill",
      "student_loan_plan_backfill",
      "paye_salary_record_backfill",
      "take_home_salary_backfill",
      "reset_pension_zeros_backfill",
    ]) {
      const rows: Array<{ profile_id: string }> = await ds.query(
        `SELECT profile_id FROM "${table}"`,
      );
      expect(
        rows.map((r) => r.profile_id),
        table,
      ).toEqual([profileB]);
    }
  });

  it("clears the slice 6 before-images on a financial data reset, which keeps the profile", async () => {
    // Security review: ON DELETE CASCADE never fires on a reset (the profile row stays), so the
    // reset deletes them itself and no migration down() can bring the reset data back.
    await seed(USER_A, "A");
    await seed(USER_B, "B");
    const profileOf = async (userId: string): Promise<string> =>
      (await ds.query("SELECT id FROM user_profiles WHERE user_id = $1", [userId]))[0].id;
    for (const userId of [USER_A, USER_B]) {
      const profileId = await profileOf(userId);
      await ds.query(
        `INSERT INTO pension_rates_backfill (profile_id, old_pension_percent, old_pension_employer_percent, old_is_salary_sacrifice)
         VALUES ($1, 5, 3, true)`,
        [profileId],
      );
      await ds.query(
        `INSERT INTO paye_salary_record_backfill (profile_id, tax_record_id, record, salary_copied)
         VALUES ($1, $2, $3::jsonb, 40000)`,
        [profileId, crypto.randomUUID(), JSON.stringify({ amount: 40_000 })],
      );
      await ds.query(
        `INSERT INTO take_home_salary_backfill (profile_id, old_annual_salary, old_monthly_take_home)
         VALUES ($1, 30000, 2500)`,
        [profileId],
      );
      await ds.query(
        `INSERT INTO reset_pension_zeros_backfill (profile_id, old_pension_percent, old_pension_employer_percent, old_is_salary_sacrifice)
         VALUES ($1, 0, 0, false)`,
        [profileId],
      );
    }
    const profileB = await profileOf(USER_B);
    const repo = <E extends object>(e: new () => E) => ds.getRepository(e);
    await new UserProfileService(
      repo(UserProfile),
      repo(Account),
      repo(AccountDetail),
      repo(BankConnection),
      identity,
      ds,
      new LoggingBankConsentRevoker(),
      deletion,
      { requirePlus: async () => undefined },
      FLUMP_USER_DATA,
    ).resetFinancialData(USER_A);
    for (const table of [
      "pension_rates_backfill",
      "paye_salary_record_backfill",
      "take_home_salary_backfill",
      "reset_pension_zeros_backfill",
    ]) {
      const rows: Array<{ profile_id: string }> = await ds.query(
        `SELECT profile_id FROM "${table}"`,
      );
      expect(
        rows.map((r) => r.profile_id),
        table,
      ).toEqual([profileB]);
    }
  });

  it("the slice 9 column-drop before-image goes with an erased profile and is cleared by a reset", async () => {
    await seed(USER_A, "A");
    await seed(USER_B, "B");
    const profileOf = async (userId: string): Promise<string> =>
      (await ds.query("SELECT id FROM user_profiles WHERE user_id = $1", [userId]))[0].id;
    for (const userId of [USER_A, USER_B]) {
      await ds.query(
        `INSERT INTO profile_column_drop_backfill (profile_id, column_name, old_value)
         VALUES ($1, 'monthly_savings_target', '300.00')`,
        [await profileOf(userId)],
      );
    }
    const left = async (): Promise<Array<string>> =>
      (
        await ds.query<
          Array<{
            profile_id: string;
          }>
        >("SELECT profile_id FROM profile_column_drop_backfill")
      ).map((r) => r.profile_id);
    const profileB = await profileOf(USER_B);
    await expect(deletion.deleteAccount(USER_A)).resolves.toEqual({ status: "deleted" });
    expect(await left()).toEqual([profileB]);
    const repo = <E extends object>(e: new () => E) => ds.getRepository(e);
    // A reset keeps the profile row, so ON DELETE CASCADE never fires: the reset deletes them.
    await new UserProfileService(
      repo(UserProfile),
      repo(Account),
      repo(AccountDetail),
      repo(BankConnection),
      identity,
      ds,
      new LoggingBankConsentRevoker(),
      deletion,
      { requirePlus: async () => undefined },
      FLUMP_USER_DATA,
    ).resetFinancialData(USER_B);
    expect(await left()).toEqual([]);
  });

  it("erases the slice 4 before-image (account_home_backfill) with the user's accounts", async () => {
    await seed(USER_A, "A");
    await seed(USER_B, "B");
    const accountOf = async (userId: string) =>
      at(await ds.getRepository(Account).findBy({ userId }), 0).id;
    for (const userId of [USER_A, USER_B]) {
      await ds.query(
        `INSERT INTO account_home_backfill (migration, account_id, old_account_subtype)
         VALUES ('kind', $1, NULL)`,
        [await accountOf(userId)],
      );
    }
    const accountB = await accountOf(USER_B);
    await expect(deletion.deleteAccount(USER_A)).resolves.toEqual({ status: "deleted" });
    const rows: Array<{ account_id: string }> = await ds.query(
      "SELECT account_id FROM account_home_backfill",
    );
    expect(rows.map((r) => r.account_id)).toEqual([accountB]);
  });

  it("erases the slice 7 before-image (rental_share_onto_property_backfill) with the user's accounts", async () => {
    await seed(USER_A, "A");
    await seed(USER_B, "B");
    const accountOf = async (userId: string) =>
      at(await ds.getRepository(Account).findBy({ userId }), 0).id;
    for (const userId of [USER_A, USER_B]) {
      await ds.query(
        `INSERT INTO rental_share_onto_property_backfill (account_id, old_sole_or_joint, new_share_percent)
         VALUES ($1, 'sole', 50)`,
        [await accountOf(userId)],
      );
    }
    const accountB = await accountOf(USER_B);
    await expect(deletion.deleteAccount(USER_A)).resolves.toEqual({ status: "deleted" });
    const rows: Array<{ account_id: string }> = await ds.query(
      "SELECT account_id FROM rental_share_onto_property_backfill",
    );
    expect(rows.map((r) => r.account_id)).toEqual([accountB]);
  });

  it("erases the repayment type before-image (mortgage_repayment_type_backfill) with the user's accounts", async () => {
    await seed(USER_A, "A");
    await seed(USER_B, "B");
    const accountOf = async (userId: string) =>
      at(await ds.getRepository(Account).findBy({ userId }), 0).id;
    for (const userId of [USER_A, USER_B]) {
      await ds.query(
        `INSERT INTO mortgage_repayment_type_backfill (account_id, old_repayment_type, new_repayment_type)
         VALUES ($1, NULL, 'interest-only')`,
        [await accountOf(userId)],
      );
    }
    const accountB = await accountOf(USER_B);
    await expect(deletion.deleteAccount(USER_A)).resolves.toEqual({ status: "deleted" });
    const rows: Array<{ account_id: string }> = await ds.query(
      "SELECT account_id FROM mortgage_repayment_type_backfill",
    );
    expect(rows.map((r) => r.account_id)).toEqual([accountB]);
  });

  it("a financial data reset removes the user's repayment type before-image, and no other user's", async () => {
    // The reset deletes the user's accounts, and the before-image goes with them by ON DELETE
    // CASCADE, so no down() can bring a reset account's repayment type back.
    await seed(USER_A, "A");
    await seed(USER_B, "B");
    const accountOf = async (userId: string) =>
      at(await ds.getRepository(Account).findBy({ userId }), 0).id;
    for (const userId of [USER_A, USER_B]) {
      await ds.query(
        `INSERT INTO mortgage_repayment_type_backfill (account_id, old_repayment_type, new_repayment_type)
         VALUES ($1, NULL, 'interest-only')`,
        [await accountOf(userId)],
      );
    }
    const accountB = await accountOf(USER_B);
    const repo = <E extends object>(e: new () => E) => ds.getRepository(e);
    await new UserProfileService(
      repo(UserProfile),
      repo(Account),
      repo(AccountDetail),
      repo(BankConnection),
      identity,
      ds,
      new LoggingBankConsentRevoker(),
      deletion,
      { requirePlus: async () => undefined },
      FLUMP_USER_DATA,
    ).resetFinancialData(USER_A);
    const rows: Array<{ account_id: string }> = await ds.query(
      "SELECT account_id FROM mortgage_repayment_type_backfill",
    );
    expect(rows.map((r) => r.account_id)).toEqual([accountB]);
  });

  it("a financial data reset removes the user's slice 5 rent before-image, and no other user's", async () => {
    // The reset deletes the user's budget lines, and the before-image goes with them by ON DELETE
    // CASCADE, so no down() can bring a reset line's share back.
    await seed(USER_A, "A");
    await seed(USER_B, "B");
    const lineOf = async (userId: string) =>
      at(await ds.getRepository(BudgetEntry).findBy({ userId }), 0).id;
    for (const userId of [USER_A, USER_B]) {
      await ds.query(
        "INSERT INTO rent_share_backfill (budget_entry_id, old_sole_or_joint, old_share_percent) VALUES ($1, 'joint', 50)",
        [await lineOf(userId)],
      );
    }
    const lineB = await lineOf(USER_B);
    const repo = <E extends object>(e: new () => E) => ds.getRepository(e);
    await new UserProfileService(
      repo(UserProfile),
      repo(Account),
      repo(AccountDetail),
      repo(BankConnection),
      identity,
      ds,
      new LoggingBankConsentRevoker(),
      deletion,
      { requirePlus: async () => undefined },
      FLUMP_USER_DATA,
    ).resetFinancialData(USER_A);
    const rows: Array<{ budget_entry_id: string }> = await ds.query(
      "SELECT budget_entry_id FROM rent_share_backfill",
    );
    expect(rows.map((r) => r.budget_entry_id)).toEqual([lineB]);
  });

  it("erases the slice 5 before-image (rent_share_backfill) with the user's budget lines", async () => {
    await seed(USER_A, "A");
    await seed(USER_B, "B");
    const lineOf = async (userId: string) =>
      at(await ds.getRepository(BudgetEntry).findBy({ userId }), 0).id;
    for (const userId of [USER_A, USER_B]) {
      await ds.query(
        "INSERT INTO rent_share_backfill (budget_entry_id, old_sole_or_joint, old_share_percent) VALUES ($1, 'joint', 50)",
        [await lineOf(userId)],
      );
    }
    const lineB = await lineOf(USER_B);
    await expect(deletion.deleteAccount(USER_A)).resolves.toEqual({ status: "deleted" });
    const rows: Array<{ budget_entry_id: string }> = await ds.query(
      "SELECT budget_entry_id FROM rent_share_backfill",
    );
    expect(rows.map((r) => r.budget_entry_id)).toEqual([lineB]);
  });

  it("erases the E34 C1 before-image (budget_entry_share_backfill) with the user's budget lines", async () => {
    await seed(USER_A, "A");
    await seed(USER_B, "B");
    const lineOf = async (userId: string) =>
      at(await ds.getRepository(BudgetEntry).findBy({ userId }), 0).id;
    for (const userId of [USER_A, USER_B]) {
      await ds.query(
        "INSERT INTO budget_entry_share_backfill (budget_entry_id, old_sole_or_joint, old_share_percent) VALUES ($1, 'joint', 100)",
        [await lineOf(userId)],
      );
    }
    const lineB = await lineOf(USER_B);
    await expect(deletion.deleteAccount(USER_A)).resolves.toEqual({ status: "deleted" });
    const rows: Array<{ budget_entry_id: string }> = await ds.query(
      "SELECT budget_entry_id FROM budget_entry_share_backfill",
    );
    expect(rows.map((r) => r.budget_entry_id)).toEqual([lineB]);
  });

  it("erases the invoice tax record category before-image with the user's tax records", async () => {
    await seed(USER_A, "A");
    await seed(USER_B, "B");
    const recordOf = async (userId: string) =>
      at(await ds.getRepository(TaxRecord).findBy({ userId }), 0).id;
    for (const userId of [USER_A, USER_B]) {
      await ds.query(
        "INSERT INTO invoice_tax_record_category_backfill (tax_record_id) VALUES ($1)",
        [await recordOf(userId)],
      );
    }
    const recordB = await recordOf(USER_B);
    await expect(deletion.deleteAccount(USER_A)).resolves.toEqual({ status: "deleted" });
    const rows: Array<{ tax_record_id: string }> = await ds.query(
      "SELECT tax_record_id FROM invoice_tax_record_category_backfill",
    );
    expect(rows.map((r) => r.tax_record_id)).toEqual([recordB]);
  });

  /** Gives the user's first tax record a stored receipt object; answers its key. */
  const storeReceiptFor = async (userId: string): Promise<string> => {
    const record = at(await ds.getRepository(TaxRecord).findBy({ userId }), 0);
    const key = newReceiptKey();
    await receiptStore.put(key, Buffer.from(`receipt of ${userId}`));
    await ds.query(
      `UPDATE "tax_records" SET "receipt_key" = $2, "receipt_size" = 12,
         "receipt_mime_type" = 'image/png', "receipt_filename" = 'r.png' WHERE "id" = $1`,
      [record.id, key],
    );
    return key;
  };
  const queuedKeys = async (): Promise<Array<string>> =>
    (
      await ds.query<Array<{ object_key: string }>>(
        `SELECT "object_key" FROM "receipt_object_deletions" ORDER BY "object_key"`,
      )
    ).map((r) => r.object_key);

  it("erasure deletes the user's receipt objects from storage, and no other user's", async () => {
    await seed(USER_A, "A");
    await seed(USER_B, "B");
    const keyA = await storeReceiptFor(USER_A);
    const keyB = await storeReceiptFor(USER_B);
    const runs = vi.spyOn(receiptCleanup, "run");

    await expect(deletion.deleteAccount(USER_A)).resolves.toEqual({ status: "deleted" });

    // The erasure started a clean-up run after its commit; wait for it rather than run another.
    expect(runs).toHaveBeenCalledTimes(1);
    await runs.mock.results[0]?.value;
    expect(receiptStore.objects.has(keyA)).toBe(false);
    expect(receiptStore.objects.has(keyB)).toBe(true);
    expect(await queuedKeys()).toEqual([]);
  });

  it("an erasure whose clean-up fails leaves the object queued, so a later run deletes it", async () => {
    await seed(USER_A, "A");
    const keyA = await storeReceiptFor(USER_A);
    const failing = vi.spyOn(receiptStore, "delete").mockRejectedValue(new Error("bucket down"));
    const runs = vi.spyOn(receiptCleanup, "run");

    await expect(deletion.deleteAccount(USER_A)).resolves.toEqual({ status: "deleted" });
    await runs.mock.results[0]?.value;
    expect(receiptStore.objects.has(keyA)).toBe(true);
    expect(await queuedKeys()).toEqual([keyA]);

    failing.mockRestore();
    // After the lease the failed run took has run out.
    await receiptCleanup.drain(new Date(Date.now() + 11 * 60 * 1000));
    expect(receiptStore.objects.has(keyA)).toBe(false);
    expect(await queuedKeys()).toEqual([]);
  });

  it("a financial data reset queues the user's receipt objects and the clean-up deletes them, not B's", async () => {
    await seed(USER_A, "A");
    await seed(USER_B, "B");
    const keyA = await storeReceiptFor(USER_A);
    const keyB = await storeReceiptFor(USER_B);
    const repo = <E extends object>(e: new () => E) => ds.getRepository(e);
    await new UserProfileService(
      repo(UserProfile),
      repo(Account),
      repo(AccountDetail),
      repo(BankConnection),
      identity,
      ds,
      new LoggingBankConsentRevoker(),
      deletion,
      { requirePlus: async () => undefined },
      FLUMP_USER_DATA,
    ).resetFinancialData(USER_A);

    expect(await queuedKeys()).toEqual([keyA]);
    await expect(receiptCleanup.drain()).resolves.toEqual({ deleted: 1, failed: 0 });
    expect(receiptStore.objects.has(keyA)).toBe(false);
    expect(receiptStore.objects.has(keyB)).toBe(true);
  });

  it("exports a business payment's receipt, and deletes the file with the account", async () => {
    await seed(USER_A, "A");
    const payments = ds.getRepository(BusinessPayment);
    const plain = must(await payments.findOneBy({ name: "A hosting" }), "the seeded payment");
    const key = newReceiptKey();
    const { id } = await payments.save(
      payments.create({
        businessId: plain.businessId,
        name: "A domain",
        amount: 59.99,
        paidOn: "2026-12-07",
        paidBy: "business",
        receiptKey: key,
        receiptSize: 8,
        receiptFilename: "domain.pdf",
        receiptMimeType: "application/pdf",
        receiptAttachedAt: new Date(),
      }),
    );
    const pdf = Buffer.from("%PDF-1.7");
    await receiptStore.put(key, encryptReceiptBytes(pdf, id));
    const receiptData = `data:application/pdf;base64,${pdf.toString("base64")}`;

    const doc = AccountExportDocument.parse(JSON.parse(await exportFor(USER_A)));
    // The payment with a file comes after the one without.
    expect(doc.businessPayments).toMatchObject([
      { id: plain.id, paidBy: "owner", receiptFilename: null, receiptData: null },
      { id, costId: null, receiptFilename: "domain.pdf", receiptData },
    ]);
    const csv = async (section?: "businessPayments") => {
      const chunks: Array<string> = [];
      await exporter.writeCsvExport(USER_A, async (chunk) => void chunks.push(chunk), { section });
      return chunks.join("");
    };
    const alone = await csv("businessPayments");
    expect(alone).toContain(receiptData);
    expect(alone).toContain(plain.id);
    // The spreadsheet lists both payments too, and says where the file is.
    const [listed = ""] = (await csv()).split("\r\nsection,businessPayments\r\n").slice(1);
    const rows = listed.split("\r\n\r\n")[0]?.split("\r\n").slice(1) ?? [];
    expect(rows.map((row) => row.split(",")[0])).toEqual([plain.id, id]);
    expect(at(rows, 1)).toContain("Receipt file. The JSON file has it.");
    expect(listed).not.toContain(receiptData);

    await deletion.deleteAccount(USER_A);
    expect(await payments.countBy({ businessId: plain.businessId })).toBe(0);
    await receiptCleanup.drain();
    expect(receiptStore.objects.has(key)).toBe(false);
  });

  it("also removes history and transactions keyed to the user's accounts under another user_id", async () => {
    await seed(USER_A, "A");
    const account = at(await ds.getRepository(Account).findBy({ userId: USER_A }), 0);
    await ds.getRepository(Transaction).insert({
      accountId: account.id,
      userId: "user_stray",
      amount: 1,
      description: "stray",
      category: "x",
    });
    await deletion.deleteAccount(USER_A);
    expect(await ds.getRepository(Transaction).countBy({ accountId: account.id })).toBe(0);
  });

  it("sweeps again after the commit, removing rows an in-flight request wrote meanwhile", async () => {
    await seed(USER_A, "A");
    const original = ds.transaction.bind(ds);
    let calls = 0;
    const spy = vi.spyOn(ds, "transaction").mockImplementation((async (...args: Array<never>) => {
      const result = await (original as (...a: Array<never>) => Promise<unknown>)(...args);
      calls += 1;
      // A request that passed the guard before the tombstone committed lands its write now.
      if (calls === 1) {
        await ds.getRepository(BudgetEntry).insert({
          userId: USER_A,
          category: "food",
          name: "late write",
          amount: 1,
        });
      }
      return result;
    }) as never);
    try {
      await expect(deletion.deleteAccount(USER_A)).resolves.toEqual({ status: "deleted" });
    } finally {
      spy.mockRestore();
    }
    expect(calls).toBe(2);
    for (const [table, n] of Object.entries(await countsFor(USER_A))) {
      expect(n, table).toBe(0);
    }
  });

  const queuedAtRevenueCat = async (): Promise<Array<unknown>> => {
    const rows: Array<unknown> = await ds.query(
      `SELECT app_user_id FROM revenuecat_customer_deletions ORDER BY 1`,
    );
    return rows;
  };

  describe("the RevenueCat customer of an erased account", () => {
    beforeEach(() => {
      vi.stubEnv("REVENUECAT_WEBHOOK_AUTH", "Bearer test");
    });

    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it("is queued by the erasure, kept while RevenueCat works, and forgotten once it is gone", async () => {
      await seed(USER_A, "A");
      await seed(USER_B, "B");
      await deletion.deleteAccount(USER_A);
      expect(await queuedAtRevenueCat()).toEqual([{ app_user_id: USER_A }]);

      const answers: Array<RevenueCatDeletion> = ["requested", "gone"];
      const asked: Array<string> = [];
      const cleanup = new RevenueCatCleanup(ds, {
        deleteCustomer: async (id) => {
          asked.push(id);
          return must(answers.shift(), "answer");
        },
      });
      const start = new Date(Date.now() + 1000);
      expect(await cleanup.drain(start)).toEqual({ requested: 1, gone: 0, failed: 0 });
      expect(await queuedAtRevenueCat()).toEqual([{ app_user_id: USER_A }]);
      // The 10-minute lease: not asked again a millisecond before it ends, asked again when it does.
      expect(await cleanup.drain(new Date(start.getTime() + 599_999))).toEqual({
        requested: 0,
        gone: 0,
        failed: 0,
      });
      expect(await cleanup.drain(new Date(start.getTime() + 600_000))).toEqual({
        requested: 0,
        gone: 1,
        failed: 0,
      });
      expect(asked).toEqual([USER_A, USER_A]);
      expect(await queuedAtRevenueCat()).toEqual([]);
    });

    it("stays queued when it is queued again while a deletion is in hand", async () => {
      const past = new Date(Date.now() - 1000);
      await queueRevenueCatDeletion(ds, USER_A);
      const cleanup = new RevenueCatCleanup(ds, {
        deleteCustomer: async (id) => {
          await queueRevenueCatDeletion(ds, id);
          return "gone";
        },
      });
      expect(await cleanup.drain(past)).toEqual({ requested: 0, gone: 0, failed: 0 });
      const start = new Date(Date.now() + 1000);
      expect(await cleanup.drain(start)).toEqual({ requested: 0, gone: 1, failed: 0 });
      // The second request moved the due time back from the lease, so it is due now, not removed.
      const rows: Array<unknown> = await ds.query(
        `SELECT app_user_id, due_at <= now() AS due FROM revenuecat_customer_deletions`,
      );
      expect(rows).toEqual([{ app_user_id: USER_A, due: true }]);
    });

    it("is not queued by an erasure that rolls back, nor where RevenueCat is not in use", async () => {
      await seed(USER_A, "A");
      // The tombstone is written after the queue row, so failing it undoes a row already written.
      await ds.query(`CREATE FUNCTION rc_fail() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'rc forced failure'; END $$`);
      await ds.query(
        "CREATE TRIGGER rc_fail BEFORE INSERT ON account_deletion_tombstones FOR EACH ROW EXECUTE FUNCTION rc_fail()",
      );
      try {
        await expect(deletion.deleteAccount(USER_A)).rejects.toThrow(/rc forced failure/);
      } finally {
        await ds.query("DROP TRIGGER rc_fail ON account_deletion_tombstones");
        await ds.query("DROP FUNCTION rc_fail()");
      }
      expect(await queuedAtRevenueCat()).toEqual([]);

      vi.stubEnv("REVENUECAT_WEBHOOK_AUTH", "");
      await expect(deletion.deleteAccount(USER_A)).resolves.toEqual({ status: "deleted" });
      expect(await queuedAtRevenueCat()).toEqual([]);
    });
  });

  it("rolls everything back when a delete fails mid-transaction", async () => {
    await seed(USER_A, "A");
    const before = await countsFor(USER_A);
    // Accounts are deleted after transactions, history, check-ins and imports.
    await ds.query(`CREATE FUNCTION be04_fail() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'be04 forced failure'; END $$`);
    await ds.query(
      "CREATE TRIGGER be04_fail BEFORE DELETE ON accounts FOR EACH ROW EXECUTE FUNCTION be04_fail()",
    );
    try {
      await expect(deletion.deleteAccount(USER_A)).rejects.toThrow(/be04 forced failure/);
    } finally {
      await ds.query("DROP TRIGGER be04_fail ON accounts");
      await ds.query("DROP FUNCTION be04_fail()");
    }
    expect(await countsFor(USER_A)).toEqual(before);
    expect(await ds.getRepository(AccountDeletionTombstone).count()).toBe(0);
    expect(identity.deletedUsers).toEqual([]);
  });

  const madeUpPerson = async (label: "A" | "B", userId: string) => {
    const id = label === "A" ? AI_SIGN_IN_A : AI_SIGN_IN_B;
    await seed(userId, label);
    await ds.query(
      "INSERT INTO mcp_sign_in_people (id, created_at) VALUES ($1, now() - interval '1 hour')",
      [id],
    );
    await ds.query("UPDATE mcp_oauth_connections SET sign_in_id = $1 WHERE user_id = $2", [
      id,
      userId,
    ]);
  };

  it("an erasure and a reset delete the made-up people of that person's AI app sign-ins only", async () => {
    const repo = <E extends object>(e: new () => E) => ds.getRepository(e);
    const profiles = new UserProfileService(
      repo(UserProfile),
      repo(Account),
      repo(AccountDetail),
      repo(BankConnection),
      identity,
      ds,
      new LoggingBankConsentRevoker(),
      deletion,
      { requirePlus: async () => undefined },
      FLUMP_USER_DATA,
    );
    identity.aiAppSignIns = true;
    await madeUpPerson("A", USER_A);
    await madeUpPerson("B", USER_B);
    await deletion.deleteAccount(USER_A);
    expect(identity.deletedSignInPeople).toEqual([AI_SIGN_IN_A]);
    await profiles.resetFinancialData(USER_B);
    expect(identity.deletedSignInPeople).toEqual([AI_SIGN_IN_A, AI_SIGN_IN_B]);
    expect(await ds.query("SELECT id FROM mcp_sign_in_people")).toEqual([]);
  });

  it("is idempotent: a WorkOS failure answers identity_pending and the same request retried finishes", async () => {
    await seed(USER_A, "A");
    identity.deleteFailure = new Error("WorkOS unavailable");
    await expect(deletion.deleteAccount(USER_A)).resolves.toEqual({ status: "identity_pending" });
    const pending = at(await ds.getRepository(AccountDeletionTombstone).find(), 0);
    expect(pending.identityDeletedAt).toBeNull();
    expect(Object.values(await countsFor(USER_A)).every((n) => n === 0)).toBe(true);

    identity.deleteFailure = null;
    await expect(deletion.deleteAccount(USER_A)).resolves.toEqual({ status: "deleted" });
    const all = await ds.getRepository(AccountDeletionTombstone).find();
    expect(all).toHaveLength(1);
    expect(at(all, 0).id).toBe(pending.id);
    expect(at(all, 0).deletedAt.getTime()).toBe(pending.deletedAt.getTime());
    expect(at(all, 0).identityDeletedAt).toBeInstanceOf(Date);
    expect(identity.deletedUsers).toEqual([USER_A]);
  });

  it("purges tombstones past their 24 months on the next deletion", async () => {
    await ds.getRepository(AccountDeletionTombstone).insert({
      subjectHash: "0".repeat(64),
      deletedAt: new Date("2020-01-01T00:00:00Z"),
      identityDeletedAt: new Date("2020-01-01T00:00:00Z"),
      expiresAt: new Date("2022-01-01T00:00:00Z"),
    });
    await seed(USER_A, "A");
    await deletion.deleteAccount(USER_A);
    const hashes = (await ds.getRepository(AccountDeletionTombstone).find()).map(
      (t) => t.subjectHash,
    );
    expect(hashes).not.toContain("0".repeat(64));
    expect(hashes).toHaveLength(1);
  });

  const exportFor = async (userId: string): Promise<string> => {
    const chunks: Array<string> = [];
    await exporter.writeExport(
      userId,
      async (c) => {
        chunks.push(c);
      },
      new Date("2026-11-14T09:00:00Z"),
    );
    return chunks.join("");
  };

  it("exports a finance costs brought forward record like any tax record", async () => {
    await saveBroughtForward(USER_A);
    const doc = AccountExportDocument.parse(JSON.parse(await exportFor(USER_A)));
    expect(doc.taxRecords).toHaveLength(1);
    expect(at(doc.taxRecords, 0)).toMatchObject({
      category: "finance_costs_brought_forward",
      source: "rental",
    });
  });

  it("exports every table for the caller only, matching the schema, with no secrets", async () => {
    await seed(USER_A, "A");
    await seed(USER_B, "B");
    const text = await exportFor(USER_A);
    const doc = AccountExportDocument.parse(JSON.parse(text));

    expect(doc.schemaVersion).toBe(1);
    expect(doc.exportedAt).toBe("2026-11-14T09:00:00.000Z");
    expect(doc.userId).toBe(USER_A);
    expect(doc.profile?.firstName).toBe("AFirst");
    expect(doc.retirementPlan?.retirementAge).toBe(67);
    for (const t of USER_DATA_REGISTRY) {
      if (
        t.key === "profile" ||
        t.key === "retirementPlan" ||
        t.key === "billingCustomer" ||
        t.key === "checkInReminderConsent" ||
        t.key === "newsEmails" ||
        t.key === "signUpAdvert" ||
        t.key === "aiDataAccess"
      ) {
        continue;
      }
      // auditEvents also holds the user.exported row written just before this export.
      expect((doc[t.key] as Array<unknown>).length, t.key).toBe(t.key === "auditEvents" ? 2 : 1);
    }
    const [customerA] = await ds.query(
      `SELECT stripe_customer_id FROM billing_customers WHERE user_id = $1`,
      [USER_A],
    );
    expect(doc.billingCustomer?.stripeCustomerId).toBe(customerA.stripe_customer_id);
    expect(doc.aiDataAccess).toMatchObject({
      dataSets: ["budget", "workLog"],
      showPersonalDetails: true,
      version: 1,
    });
    expect(doc.entitlementGrants[0]).toMatchObject({ source: "manual", plan: "manual" });
    // The reminder consent without its unsubscribe secret, and the month's send.
    expect(doc.checkInReminderConsent).toMatchObject({
      optedIn: true,
      consentedAt: "2026-12-01T10:00:00.000Z",
      consentVersion: "check-in-reminders-1",
      optedOutAt: null,
      optOutSource: null,
    });
    expect(Object.keys(doc.checkInReminderConsent ?? {})).not.toContain("unsubscribeToken");
    expect(text).not.toContain(`tok-${USER_A}`);
    expect(doc.signUpAdvert).toEqual({
      advert: "meta-budget-jan",
      accepted: true,
      savedAt: expect.any(String),
    });
    // The news consent without Resend's id for the person.
    expect(doc.newsEmails).toEqual({
      subscribed: true,
      consentedAt: "2026-12-22T10:00:00.000Z",
      consentVersion: "news-emails-1",
      source: "sign_up",
      unsubscribedAt: null,
      unsubscribeSource: null,
      updatedAt: expect.any(String),
    });
    expect(text).not.toContain(`contact-${USER_A}`);
    expect(doc.checkInReminderSends).toMatchObject([{ month: "2026-12", outcome: "sent" }]);
    expect(doc.plusEmails).toMatchObject([{ kind: "reminder", outcome: "sent" }]);
    expect(doc.accounts[0]).toMatchObject({ name: "A saver", balance: 1234.5 });
    expect(doc.snapshotCheckins).toEqual([{ month: "2026-11", completedAt: null }]);
    // The wellbeing questions and their table were removed on 28 Nov 2026.
    expect("wellbeingAnswers" in doc).toBe(false);
    expect(doc.profile && "wellbeingQuestions" in doc.profile).toBe(false);
    expect(at(doc.taxRecords, 0).receiptData).toBe("data:image/png;base64,AAAA");
    expect(doc.mcpTokens[0]).toMatchObject({ name: "A Claude", tokenPrefix: "flp_abcd" });
    expect(doc.mcpOAuthConnections[0]).toMatchObject({
      clientName: "claude.example",
      scopes: ["openid", "offline_access"],
      approvedAt: "2026-12-21T09:00:00.000Z",
      allowProposals: true,
      revokedAt: null,
    });
    // The authorization key is never exported.
    expect(Object.keys(doc.mcpOAuthConnections[0] ?? {})).not.toContain("sessionKey");
    expect(text).not.toContain("5ea1".repeat(16));
    // Not stored (E36 D2): derived from institutionId on a real read.
    expect(doc.bankConnections[0]).toMatchObject({
      institutionId: "monzo",
      institutionName: "Monzo Bank",
    });
    // E34 C3: the household membership, the person's own sharing choice and their open link are
    // notes; never the partner's id or anything of theirs.
    expect(doc.notes).toContain("Household: you joined a household on 2026-11-02.");
    expect(doc.notes).toContain(
      "Household invitation link: you have an open link that stops working on 2026-11-20.",
    );
    // E34 C6: the person's own retirement sharing choice and the household's target.
    expect(doc.notes).toContain(
      "Household retirement: you share your retirement estimate with your household.",
    );
    expect(doc.notes).toContain(
      "Household Child Benefit charge: you let your household compare your income with the other member's.",
    );
    // From the person's own side (slot 1), with no date (when it was worked out can be the other
    // member's activity, G4); never the partner's id or an income.
    expect(doc.notes).toContain(
      "Household Child Benefit charge answer: Flump's last answer was that the other member's income was the higher one.",
    );
    expect(text).not.toContain("2026-11-03");
    expect(doc.notes).toContain(
      "Household retirement target: your household's yearly retirement income target is £41,250.50.",
    );
    // E34 C4: the ids of the person's own shared accounts, and never the partner's or B's.
    const [ownShared] = await ds.query(
      `SELECT account_id, to_char(shares_from, 'YYYY-MM') AS shares_from
       FROM household_shared_accounts WHERE user_id = $1`,
      [USER_A],
    );
    expect(doc.notes).toContain(
      `Household sharing: you share these accounts of yours with your household, by account id: ${ownShared.account_id} (balances from ${ownShared.shares_from}).`,
    );
    const [bShared] = await ds.query(
      `SELECT account_id FROM household_shared_accounts WHERE user_id = $1`,
      [USER_B],
    );
    expect(text).not.toContain(bShared.account_id);
    // E34 C5: their matched accounts by their own id, and never the reference to the share.
    expect(doc.notes).toContain(
      `Household check-in: you matched these accounts of yours to one shared in your household, by account id: ${ownShared.account_id}.`,
    );
    const refs: Array<{ share_ref: string }> = await ds.query(
      `SELECT share_ref FROM household_shared_accounts`,
    );
    for (const { share_ref } of refs) {
      expect(text).not.toContain(share_ref);
    }
    // E34 C5: the person's own shared budget lines, and never B's.
    expect(doc.notes).toContain(
      "Household budget: you share the housing line Budget adds from your saved rent or mortgage.",
    );
    const sharedLine = async (userId: string): Promise<string> => {
      const rows: Array<{ budget_entry_id: string }> = await ds.query(
        `SELECT budget_entry_id FROM household_shared_budget_entries WHERE user_id = $1`,
        [userId],
      );
      return rows[0]?.budget_entry_id ?? "no shared line";
    };
    expect(doc.notes).toContain(
      `Household budget: you share these budget lines of yours with your household, by line id: ${await sharedLine(USER_A)}.`,
    );
    expect(text).not.toContain(await sharedLine(USER_B));
    expect(text).not.toContain(partnerOf("A"));
    expect(text).not.toContain(partnerOf("B"));

    // Flump Plus for two: both sides and the open link, never who the other person is.
    expect(doc.notes).toContain(
      "Flump Plus for two: you joined a plan somebody else pays for on 2026-11-06.",
    );
    expect(doc.notes).toContain(
      "Flump Plus for two: a second person joined your plan on 2026-11-07.",
    );
    expect(doc.notes).toContain(
      "Flump Plus for two: your open link for a second person stops working on 2026-11-20.",
    );
    expect(JSON.stringify(doc)).not.toMatch(/payer_for_A|second_of_A/);
    // Group expenses: the person's own name, costs and part, and never the name of anyone else there.
    expect(doc.notes).toContain(
      'Group expenses: you are "ANick" in the group "A trip", which you have been in since 2026-11-04.',
    );
    expect(doc.notes).toContain(
      'Group expenses, "A trip", 2026-11-05: "A dinner", 30.00 GBP, paid by someone else. Your part was 15.00 GBP.',
    );
    expect(text).not.toContain("AFriend");
    expect(text).not.toContain("B trip");

    // Nothing of B's, and no secret of anyone's.
    expect(text).not.toContain(USER_B);
    expect(text).not.toMatch(/\bB (saver|Bank|coffee|rent|desk|Claude)\b/);
    expect(text).not.toContain("BFirst");
    expect(text).not.toContain("B feedback note");
    expect(doc.askAnswers[0]).toMatchObject({
      questionId: "budget-improve",
      figuresHash: "a".repeat(64),
      answer: {
        blocks: [{ kind: "paragraph", pieces: [{ text: "A answer " }, { slot: "left_over" }] }],
      },
    });
    expect(text).not.toContain("B answer");
    expect(doc.receiptReads[0]).toMatchObject({ outcome: "read", costMicroUsd: 700 });
    expect(doc.askUsage[0]).toMatchObject({ outcome: "shown", costMicroUsd: 11_150, reason: null });
    expect(doc.feedbackReports[0]).toMatchObject({
      kind: "idea",
      message: "A feedback note",
      source: "app.budget",
      status: "new",
    });
    expect(text).not.toContain("B worse text");
    expect(text).not.toContain("SECRET");
    expect(text).not.toContain("idem-A");
    expect(text).not.toContain("f".repeat(64));

    // N3: the export left one audit row for the caller, written before the first byte, so the
    // snapshot document already lists it.
    const exported = await ds
      .getRepository(AuditEvent)
      .find({ where: { action: "user.exported" } });
    expect(exported.map((e) => e.userId)).toEqual([USER_A]);
    expect(doc.auditEvents.map((e) => (e as { action?: string }).action)).toContain(
      "user.exported",
    );

    // Including the past balances is their own choice too, so a later copy says so.
    await ds.query(`UPDATE household_shared_accounts SET includes_past = true WHERE user_id = $1`, [
      USER_A,
    ]);
    const later = AccountExportDocument.parse(JSON.parse(await exportFor(USER_A)));
    expect(later.notes).toContain(
      `Household sharing: you share these accounts of yours with your household, by account id: ${ownShared.account_id} (past balances included).`,
    );
  });

  it("the spreadsheet holds a row for every table too, for the caller only", async () => {
    await seed(USER_A, "A");
    await seed(USER_B, "B");
    const chunks: Array<string> = [];
    await exporter.writeCsvExport(USER_A, async (c) => {
      chunks.push(c);
    });
    const text = chunks.join("");

    const written = text.split("\r\nsection,").slice(1);
    const names = written.map((part) => part.slice(0, part.indexOf("\r\n")));
    expect(names.at(-1)).toBe("end of file");
    expect(names.slice(0, -1).sort()).toEqual(USER_DATA_REGISTRY.map((t) => t.key).sort());
    // Below its name, a section has its column names, then at least the one row seeded.
    const empty = written
      .slice(0, -1)
      .flatMap((part, i) => (part.trimEnd().split("\r\n").length < 3 ? [at(names, i)] : []));
    expect(empty).toEqual([]);

    expect(text).toContain("A Ltd");
    expect(text).toMatch(/,A accounts,2027-09-22,yearly,/);
    expect(text).toMatch(/,A sales,250\.75,2026-05-05,sales,/);
    expect(text).toMatch(/,A Ltd,A owner,2026-04-02T09:00:00\.000Z,1204\.5,2026-05-01,/);
    // £15.33 a month, paid as $20 at 1.305 dollars to the pound, 60% for the business.
    expect(text).toMatch(/,A hosting,,15\.33,20,USD,1\.305,monthly,active,2026-05-03,60,/);
    expect(text).not.toContain(USER_B);
    expect(text).not.toMatch(/\bB (saver|Bank|coffee|rent|desk|Claude|Ltd|hosting|plan)\b/);
    expect(text).not.toContain("SECRET");
  });

  it("exports plaintext names while they are stored encrypted (E36 H4)", async () => {
    vi.stubEnv("NAME_ENCRYPTION_MODE", "write");
    vi.stubEnv("NAME_ENCRYPTION_KEYS", "");
    vi.stubEnv("NAME_ENCRYPTION_KEY", "e".repeat(40));
    try {
      await seed(USER_A, "A");
      const stored: Array<{ name: string }> = await ds.query(
        `SELECT name FROM accounts WHERE user_id = $1 UNION ALL SELECT name FROM mcp_tokens WHERE user_id = $1
         UNION ALL SELECT name FROM plans WHERE user_id = $1 UNION ALL SELECT changes FROM plans WHERE user_id = $1`,
        [USER_A],
      );
      expect(stored).toHaveLength(4);
      for (const row of stored) {
        expect(row.name).toMatch(/^v1:[0-9a-f]{24}:[0-9a-f]{32}:[0-9a-f]+$/);
      }
      const text = await exportFor(USER_A);
      const doc = AccountExportDocument.parse(JSON.parse(text));
      expect(doc.accounts[0]).toMatchObject({ name: "A saver" });
      expect(doc.mcpTokens[0]).toMatchObject({ name: "A Claude" });
      expect(doc.plans).toMatchObject([
        { name: "A plan", changes: [{ kind: "stop", lineName: "A rent", fromMonth: "2027-01" }] },
      ]);
      expect(text).not.toMatch(/"v1:[0-9a-f]{24}:/);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("keeps the user.exported audit row when the export then fails mid-stream", async () => {
    await seed(USER_A, "A");
    await expect(
      exporter.writeExport(USER_A, () => Promise.reject(new Error("client closed")), new Date()),
    ).rejects.toThrow("client closed");
    // A record may exist for an export that failed; never an export without a record.
    expect(await ds.getRepository(AuditEvent).count({ where: { action: "user.exported" } })).toBe(
      1,
    );
  });

  it("writes nothing to the response when the audit insert fails", async () => {
    await seed(USER_A, "A");
    // The audit row is written in a transaction of its own, through that transaction's repository.
    const insert = vi
      .spyOn(Repository.prototype, "insert")
      .mockRejectedValueOnce(new Error("audit write failed"));
    const write = vi.fn(async () => {});
    try {
      await expect(exporter.writeExport(USER_A, write, new Date())).rejects.toThrow(
        "audit write failed",
      );
    } finally {
      insert.mockRestore();
    }
    expect(write).not.toHaveBeenCalled();
    expect(await ds.getRepository(AuditEvent).count({ where: { action: "user.exported" } })).toBe(
      0,
    );
  });

  it("aborts a stalled export at the deadline, rolls back and frees the pooled connection", async () => {
    await seed(USER_A, "A");
    let calls = 0;
    const stalled = exporter.writeExport(
      USER_A,
      () => {
        calls += 1;
        // The client stops reading after the first chunk.
        return calls === 1 ? Promise.resolve() : new Promise<void>(() => {});
      },
      new Date(),
      300,
    );
    await expect(stalled).rejects.toBeInstanceOf(DownloadDeadlineError);
    const [{ open }] = await ds.query(
      `SELECT count(*)::int AS open FROM pg_stat_activity
       WHERE datname = current_database() AND state LIKE 'idle in transaction%'`,
    );
    expect(open).toBe(0);
    // The pool still serves a full export afterwards.
    const doc = AccountExportDocument.parse(JSON.parse(await exportFor(USER_A)));
    expect(doc.accounts).toHaveLength(1);
  });

  it("sets the statement and idle-in-transaction timeouts inside the export transaction only", async () => {
    let seen: { statement_timeout: string; idle: string } | undefined;
    // The session default comes from the pool config (BE-02), so compare with it, not with "0".
    const [before] = await ds.query("SELECT current_setting('statement_timeout') AS t");
    const original = ds.transaction.bind(ds);
    const spy = vi.spyOn(ds, "transaction").mockImplementation(((
      level: never,
      run: (m: import("typeorm").EntityManager) => Promise<unknown>,
    ) =>
      original(level, async (m) => {
        const result = await run(m);
        const [row] = await m.query(
          "SELECT current_setting('statement_timeout') AS statement_timeout, current_setting('idle_in_transaction_session_timeout') AS idle",
        );
        seen = row;
        return result;
      })) as never);
    await exportFor(USER_A);
    spy.mockRestore();
    expect(seen).toEqual({ statement_timeout: "30s", idle: "1min" });
    const [after] = await ds.query("SELECT current_setting('statement_timeout') AS t");
    expect(after.t).toBe(before.t);
  });

  it("exports an empty document (profile null) for a user with no data", async () => {
    const doc = AccountExportDocument.parse(JSON.parse(await exportFor(USER_A)));
    expect(doc.profile).toBeNull();
    expect(doc.accounts).toEqual([]);
  });

  it("pages through tables larger than one batch without losing or repeating rows", async () => {
    await seed(USER_A, "A");
    const taxRecords = ds.getRepository(TaxRecord);
    for (let i = 0; i < 12; i++) {
      await taxRecords.save(
        taxRecords.create({
          userId: USER_A,
          type: "income",
          source: "paye",
          category: "salary",
          name: `pay ${i}`,
          amount: i,
          date: "2026-04-06",
        }),
      );
    }
    const doc = AccountExportDocument.parse(JSON.parse(await exportFor(USER_A)));
    expect(doc.taxRecords).toHaveLength(13);
    expect(new Set(doc.taxRecords.map((r) => r.id)).size).toBe(13);
  });

  it("reset clears every financial table and revokes MCP tokens, keeps the audit log and B's data", async () => {
    await seed(USER_A, "A");
    await seed(USER_B, "B");
    await saveBroughtForward(USER_A);
    const beforeB = await countsFor(USER_B);
    const repo = <E extends object>(e: new () => E) => ds.getRepository(e);
    const service = new UserProfileService(
      repo(UserProfile),
      repo(Account),
      repo(AccountDetail),
      repo(BankConnection),
      identity,
      ds,
      new LoggingBankConsentRevoker(),
      deletion,
      { requirePlus: async () => undefined },
      FLUMP_USER_DATA,
    );

    await service.resetFinancialData(USER_A);

    // E34 C5: the housing line's switch goes off with the rent it read; the rest stay as they were.
    // DPIA 12F: the kept estimate goes, and its time stays so a reset cannot start the 30 days again.
    expect(
      await ds.query(
        `SELECT shares_housing_line, shares_retirement_estimate, retirement_estimate, retirement_estimate_at
         FROM household_members WHERE user_id = $1`,
        [USER_A],
      ),
    ).toEqual([
      {
        shares_housing_line: false,
        shares_retirement_estimate: true,
        retirement_estimate: null,
        retirement_estimate_at: new Date("2026-11-05T10:00:00Z"),
      },
    ]);
    const after = await countsFor(USER_A);
    expect(after).toEqual({
      account_details: 0,
      account_goals: 0,
      accounts: 0,
      agent_audit_events: 1,
      // What AI may read goes back to nothing shared, as the AI tokens are revoked.
      ai_data_access: 0,
      // Saved AI answers explain the figures a reset removes; the usage log is kept (13 months).
      ask_answers: 0,
      ask_usage: 1,
      // BE-06: kept by a reset, plus the reset's own record; the consent is withdrawn, not deleted.
      audit_events: 2,
      bank_connections: 0,
      bank_oauth_states: 0,
      // Not financial data, so a reset keeps it: a Flump Plus plan or its Stripe customer link: a reset must not end a paid plan.
      billing_customers: 1,
      budget_entries: 0,
      entitlement_grants: 1,
      // Nor is a household: a reset leaves the person in it.
      household_members: 1,
      // E34 C4: the shares go with the accounts the reset deletes (ON DELETE CASCADE).
      household_shared_accounts: 0,
      // E34 C5: and with the budget lines.
      household_shared_budget_entries: 0,
      household_account_matches: 0,
      idempotency_keys: 0,
      consents: 1,
      import_batches: 0,
      invoices: 0,
      invoicing_settings: 0,
      mcp_tokens: 0,
      // An AI app connected through Flump sign-in is revoked in place, not deleted: its sign-in
      // would otherwise reconnect on its next call.
      mcp_oauth_connections: 1,
      mcp_sign_in_approvals: 0,
      retirement_plans: 0,
      snapshot_checkins: 0,
      tax_records: 0,
      // The record of the terms agreed to is not financial data: a reset keeps it.
      terms_acceptances: 1,
      // Nor is the record of legal change emails: a reset keeps it, so nobody is emailed twice.
      legal_notices: 1,
      // Nor is the log of receipts read: a reset would otherwise clear the daily limit.
      receipt_reads: 1,
      // Nor are reminder consents and sends: a reset neither changes consent nor re-sends a month.
      check_in_reminder_consents: 1,
      check_in_reminder_sends: 1,
      // Nor is a consent to news emails: a reset neither joins nor leaves the list.
      news_subscriptions: 1,
      sign_up_adverts: 1,
      transactions: 0,
      user_profiles: 1,
      work_log_entries: 0,
      work_timers: 0,
      business_costs: 0,
      business_dates: 0,
      business_members: 0,
      business_money_in: 0,
      business_payments: 0,
      businesses: 0,
      plus_emails: 1,
      plans: 0,
      pay_hours: 0,
      pay_history: 0,
      // A note sent about the app is not financial data: a reset keeps it.
      feedback_reports: 1,
    });
    const connection = await repo(McpOAuthConnection).findOneByOrFail({ userId: USER_A });
    expect(connection.revokedAt).toBeInstanceOf(Date);
    // Its authorization ends at WorkOS too, so the app can be connected again afterwards.
    expect(connection.authorizationEndedAt).toBeInstanceOf(Date);
    expect(identity.endedAuthorizations).toEqual([
      { userId: USER_A, clientId: connection.clientId },
    ]);
    const connectionB = await repo(McpOAuthConnection).findOneByOrFail({ userId: USER_B });
    expect(connectionB.revokedAt).toBeNull();
    const profile = await repo(UserProfile).findOneByOrFail({ userId: USER_A });
    expect(profile).toMatchObject({
      firstName: "AFirst",
      annualSalary: null,
      loggedHoursAWeek: null,
      payDayAmount: null,
      taxRegion: null,
      birthYear: null,
      childBenefitChildren: null,
      breathingRoomTargetMonths: null,
      monthlyHousingCost: null,
      hasResetFinancialData: true,
    });
    expect(await countsFor(USER_B)).toEqual(beforeB);
  });

  const repo = <E extends object>(e: new () => E) => ds.getRepository(e);

  const intake = () =>
    new AccountIntakeService(repo(Account), repo(AccountDetail), repo(BankConnection));

  const profiles = () =>
    new UserProfileService(
      repo(UserProfile),
      repo(Account),
      repo(AccountDetail),
      repo(BankConnection),
      identity,
      ds,
      new LoggingBankConsentRevoker(),
      deletion,
      { requirePlus: async () => undefined },
      FLUMP_USER_DATA,
    );

  const addPotAccount = async (over: Partial<Account>): Promise<string> => {
    const m = ds.manager;
    const base = { userId: USER_A, name: "Pot", type: "Saving" as const, balance: 5 };
    return (await m.save(m.create(Account, { ...base, ...over }))).id;
  };
  const savedTaxPot = async (): Promise<string | null> =>
    (await repo(UserProfile).findOneByOrFail({ userId: USER_A })).taxPotAccountId;

  describe("tax pot account", () => {
    it("saves the person's own savings or current account, exports it, and clears on null", async () => {
      const id = await addPotAccount({});
      const view = await profiles().updateProfile(USER_A, { taxPotAccountId: id });
      expect(view.taxPotAccountId).toBe(id);
      const doc = AccountExportDocument.parse(JSON.parse(await exportFor(USER_A)));
      expect(doc.profile).toMatchObject({ taxPotAccountId: id });
      await profiles().updateProfile(USER_A, { firstName: "Again" });
      expect(await savedTaxPot()).toBe(id);
      const cleared = await profiles().updateProfile(USER_A, { taxPotAccountId: null });
      expect(cleared.taxPotAccountId).toBeNull();
    });

    it("refuses another person's account, a missing one and one that cannot be a tax pot, all alike", async () => {
      const own = await addPotAccount({});
      await profiles().updateProfile(USER_A, { taxPotAccountId: own });
      const refused = [
        await addPotAccount({ userId: USER_B }),
        "6f1c2b52-3f0a-4d0e-9a53-0f2f6f0c7a11",
        await addPotAccount({ type: "Investment" }),
        await addPotAccount({ childMoney: true }),
        await addPotAccount({ accountSubtype: "lifetime_isa" }),
        await addPotAccount({ currency: "EUR" }),
        await addPotAccount({ balance: 0, closedOn: "2026-12-20" }),
      ];
      for (const taxPotAccountId of refused) {
        await expect(profiles().updateProfile(USER_A, { taxPotAccountId })).rejects.toThrow(
          "taxPotAccountId must be one of your current or savings accounts, or null",
        );
      }
      expect(await savedTaxPot()).toBe(own);
    });

    it("answers the same when the account is deleted between the check and the save", async () => {
      const id = await addPotAccount({});
      // The profile exists, so the save caught below is the one after the check.
      await profiles().updateProfile(USER_A, { firstName: "Ada" });
      const raced = vi.spyOn(Repository.prototype, "save").mockImplementationOnce(async function (
        this: Repository<UserProfile>,
        row: UserProfile,
      ) {
        // Another connection, committed: the check has read the account, the save has not begun.
        raced.mockRestore();
        expect(row.taxPotAccountId).toBe(id);
        await repo(Account).delete({ id });
        return this.save(row);
      });
      await expect(profiles().updateProfile(USER_A, { taxPotAccountId: id })).rejects.toThrow(
        "taxPotAccountId must be one of your current or savings accounts, or null",
      );
      expect(await savedTaxPot()).toBeNull();
    });

    it("goes with the account when it is deleted, and with a financial data reset", async () => {
      const first = await addPotAccount({});
      await profiles().updateProfile(USER_A, { taxPotAccountId: first });
      await repo(Account).delete({ id: first });
      expect(await savedTaxPot()).toBeNull();
      const second = await addPotAccount({});
      await profiles().updateProfile(USER_A, { taxPotAccountId: second });
      const { profile } = await profiles().resetFinancialData(USER_A);
      expect(profile.taxPotAccountId).toBeNull();
      expect(await savedTaxPot()).toBeNull();
    });
  });

  describe("payments on account in the tax pot", () => {
    it("is off until chosen, is exported, and goes with a financial data reset", async () => {
      const fresh = await profiles().updateProfile(USER_A, { firstName: "Ada" });
      expect(fresh.taxPotPaymentsOnAccount).toBe(false);
      const view = await profiles().updateProfile(USER_A, { taxPotPaymentsOnAccount: true });
      expect(view.taxPotPaymentsOnAccount).toBe(true);
      const doc = AccountExportDocument.parse(JSON.parse(await exportFor(USER_A)));
      expect(doc.profile).toMatchObject({ taxPotPaymentsOnAccount: true });
      const { profile } = await profiles().resetFinancialData(USER_A);
      expect(profile.taxPotPaymentsOnAccount).toBe(false);
    });
  });

  describe("net worth choices", () => {
    it("a new profile has the defaults: property counts, student loans and pensions do not", async () => {
      const view = await profiles().getProfile(USER_A);
      expect(view).toMatchObject({
        netWorthCountsProperty: true,
        netWorthCountsStudentLoan: false,
        netWorthCountsPension: false,
      });
      const row = await repo(UserProfile).findOneByOrFail({ userId: USER_A });
      expect(row).toMatchObject({
        netWorthCountsProperty: true,
        netWorthCountsStudentLoan: false,
        netWorthCountsPension: false,
      });
    });

    it("an update creating the profile also gets the defaults", async () => {
      const view = await profiles().updateProfile(USER_A, { firstName: "A" });
      expect(view).toMatchObject({
        netWorthCountsProperty: true,
        netWorthCountsStudentLoan: false,
        netWorthCountsPension: false,
      });
    });

    it("PATCH round trip: each choice saves alone and reads back", async () => {
      const service = profiles();
      await service.getProfile(USER_A);
      const one = await service.updateProfile(USER_A, { netWorthCountsStudentLoan: true });
      expect(one).toMatchObject({ netWorthCountsProperty: true, netWorthCountsStudentLoan: true });
      const two = await service.updateProfile(USER_A, { netWorthCountsProperty: false });
      expect(two).toMatchObject({ netWorthCountsProperty: false, netWorthCountsStudentLoan: true });
      const three = await service.updateProfile(USER_A, { netWorthCountsPension: true });
      expect(three).toMatchObject({
        netWorthCountsProperty: false,
        netWorthCountsStudentLoan: true,
        netWorthCountsPension: true,
      });
      // An unrelated update leaves both alone.
      await service.updateProfile(USER_A, { firstName: "Again" });
      expect(await service.getProfile(USER_A)).toMatchObject({
        netWorthCountsProperty: false,
        netWorthCountsStudentLoan: true,
      });
    });

    it("a financial data reset keeps the choices", async () => {
      const service = profiles();
      await service.updateProfile(USER_A, {
        netWorthCountsProperty: false,
        netWorthCountsStudentLoan: true,
        netWorthCountsPension: true,
      });
      const { profile } = await service.resetFinancialData(USER_A);
      expect(profile).toMatchObject({
        hasResetFinancialData: true,
        netWorthCountsProperty: false,
        netWorthCountsStudentLoan: true,
        netWorthCountsPension: true,
      });
    });

    it("a financial data reset keeps the saved section order (a layout preference)", async () => {
      const service = profiles();
      await service.updateProfile(USER_A, { dashboardWidgetOrder: ["tax", "debt"] });
      const { profile } = await service.resetFinancialData(USER_A);
      expect(profile.dashboardWidgetOrder).toEqual(["tax", "debt"]);
    });

    it("the export carries the saved section order, and deletion removes it with the profile", async () => {
      await seed(USER_A, "A");
      await profiles().updateProfile(USER_A, { dashboardWidgetOrder: ["budget", "accounts"] });
      const doc = AccountExportDocument.parse(JSON.parse(await exportFor(USER_A)));
      expect(doc.profile).toMatchObject({ dashboardWidgetOrder: ["budget", "accounts"] });
      await expect(deletion.deleteAccount(USER_A)).resolves.toEqual({ status: "deleted" });
      expect(await repo(UserProfile).findOneBy({ userId: USER_A })).toBeNull();
    });

    it("the export carries both choices", async () => {
      await seed(USER_A, "A");
      await profiles().updateProfile(USER_A, { netWorthCountsStudentLoan: true });
      const doc = AccountExportDocument.parse(JSON.parse(await exportFor(USER_A)));
      expect(doc.profile).toMatchObject({
        netWorthCountsProperty: true,
        netWorthCountsStudentLoan: true,
      });
    });

    it("an account read returns only the caller's accounts, whatever the other user chose", async () => {
      const m = ds.manager;
      await m.save(m.create(Account, { userId: USER_A, name: "A", type: "Saving", balance: 5 }));
      await m.save(m.create(Account, { userId: USER_B, name: "B", type: "Saving", balance: 9 }));
      await profiles().updateProfile(USER_B, { netWorthCountsProperty: false });

      const accounts = await intake().getAccounts(USER_A);
      expect(accounts.map((a) => a.name)).toEqual(["A"]);
    });
  });

  /** Resolves once `n` backends wait for an advisory lock. */
  const advisoryLockWaiters = async (n: number) => {
    for (let i = 0; i < 300; i++) {
      const [row] = await ds.query<Array<{ n: number }>>(
        `SELECT count(*)::int AS n FROM pg_locks
           WHERE locktype = 'advisory' AND NOT granted
             AND database = (SELECT oid FROM pg_database WHERE datname = current_database())`,
      );
      if ((row?.n ?? 0) >= n) {
        return;
      }
      await new Promise((r) => {
        setTimeout(r, 10);
      });
    }
    throw new Error(`fewer than ${n} backends waited for the user-data lock`);
  };

  const profileService = () => {
    const repo = <E extends object>(e: new () => E) => ds.getRepository(e);
    return new UserProfileService(
      repo(UserProfile),
      repo(Account),
      repo(AccountDetail),
      repo(BankConnection),
      identity,
      ds,
      new LoggingBankConsentRevoker(),
      deletion,
      { requirePlus: async () => undefined },
      FLUMP_USER_DATA,
    );
  };

  /** Waits until `n` statements wait for a row another transaction holds. */
  const rowLockWaiter = async (n = 1) => {
    for (let i = 0; i < 300; i++) {
      const rows: Array<object> = await ds.query(
        `SELECT 1 FROM pg_locks WHERE locktype = 'transactionid' AND NOT granted`,
      );
      if (rows.length >= n) {
        return;
      }
      await new Promise((r) => {
        setTimeout(r, 10);
      });
    }
    throw new Error("nothing waited for a row lock");
  };

  const householdRows = async () => ({
    households: Number((await ds.query(`SELECT count(*) AS n FROM households`))[0].n),
    members: Number((await ds.query(`SELECT count(*) AS n FROM household_members`))[0].n),
    invitations: Number((await ds.query(`SELECT count(*) AS n FROM household_invitations`))[0].n),
  });

  describe("households (E34 C3): erasure serialises with accept and leave", () => {
    const savedSwitch = process.env.HOUSEHOLD_ENABLED;
    let households: HouseholdService;
    let inviter: string;
    let joiner: string;

    beforeEach(() => {
      process.env.HOUSEHOLD_ENABLED = "true";
      households = new HouseholdService(
        ds,
        deletion,
        Object.create(null),
        new FeatureStatesService(ds, FLUMP_SWITCHES),
      );
      inviter = `user_hh_inviter_${randomBytes(6).toString("hex")}`;
      joiner = `user_hh_joiner_${randomBytes(6).toString("hex")}`;
    });

    afterEach(() => {
      if (savedSwitch === undefined) {
        delete process.env.HOUSEHOLD_ENABLED;
      } else {
        process.env.HOUSEHOLD_ENABLED = savedSwitch;
      }
    });

    it("an accept that waited for the inviter's erasure sees it and is refused; nothing is left", async () => {
      const { token } = await households.createInvitation(inviter);
      // Hold the inviter's shared lock, so the erasure queues for its exclusive lock first and the
      // accept then queues behind the erasure (Postgres grants in order).
      const holder = ds.createQueryRunner();
      await holder.connect();
      await holder.startTransaction();
      await holder.query("SELECT pg_advisory_xact_lock_shared(hashtextextended($1, 0))", [
        `user-data:${inviter}`,
      ]);
      const erasure = deletion.deleteAccount(inviter);
      await advisoryLockWaiters(1);
      const accept = households.acceptInvitation(joiner, token).then(
        () => "joined",
        (error: { status?: number }) => error.status,
      );
      await advisoryLockWaiters(2);
      await holder.commitTransaction();
      await holder.release();

      await expect(erasure).resolves.toEqual({ status: "deleted" });
      expect(await accept).toBe(410);
      expect(await householdRows()).toEqual({ households: 0, members: 0, invitations: 0 });
    });

    it("an accept that commits before the erasure is undone by it: the household closes", async () => {
      const { token } = await households.createInvitation(inviter);
      await households.acceptInvitation(joiner, token);
      expect(await householdRows()).toEqual({ households: 1, members: 2, invitations: 0 });
      await expect(deletion.deleteAccount(inviter)).resolves.toEqual({ status: "deleted" });
      expect(await householdRows()).toEqual({ households: 0, members: 0, invitations: 0 });
      // The joiner reads as never joined.
      await expect(households.get(joiner)).resolves.toEqual({ household: null, invitation: null });
    });

    it("leave and the other person's erasure at once: both finish, and nothing is left", async () => {
      for (let i = 0; i < 5; i++) {
        const a = `${inviter}_${i}`;
        const b = `${joiner}_${i}`;
        const { token } = await households.createInvitation(a);
        await households.acceptInvitation(b, token);
        const [left, erased] = await Promise.all([households.leave(b), deletion.deleteAccount(a)]);
        expect(left).toEqual({ success: true });
        expect(erased).toEqual({ status: "deleted" });
        expect(await householdRows()).toEqual({ households: 0, members: 0, invitations: 0 });
      }
    });

    it("an erasure waiting for the other member's leave holds nothing the leave needs", async () => {
      const account = await ds.manager.save(
        ds.manager.create(Account, {
          userId: inviter,
          name: "Shared bills",
          type: "Current",
          balance: 812.34,
          ownership: "joint",
        }),
      );
      const { token } = await households.createInvitation(inviter);
      await households.acceptInvitation(joiner, token);
      await households.updateSharedAccount(inviter, account.id, true);
      // The joiner's leave, stopped once it holds the household row and before it reaches the shares.
      const leaving = ds.createQueryRunner();
      await leaving.connect();
      await leaving.startTransaction();
      try {
        await leaving.query(`SELECT id FROM households FOR UPDATE`);
        const erasure = deletion.deleteAccount(inviter);
        await expect
          .poll(async () => {
            const rows: Array<{ n: number }> = await ds.query(
              `SELECT count(*)::int AS n FROM pg_stat_activity
               WHERE datname = current_database() AND wait_event_type = 'Lock'
                 AND query LIKE 'DELETE FROM "households"%'`,
            );
            return rows[0]?.n;
          })
          .toBe(1);
        // With the shares already locked by the erasure this was a deadlock.
        await leaving.query(`DELETE FROM households`);
        await leaving.commitTransaction();
        await expect(erasure).resolves.toEqual({ status: "deleted" });
      } finally {
        if (leaving.isTransactionActive) {
          await leaving.rollbackTransaction();
        }
        await leaving.release();
      }
      expect(await householdRows()).toEqual({ households: 0, members: 0, invitations: 0 });
    });

    it("an off waits for an earlier on that is still being saved, so it is the one that stands", async () => {
      const { token } = await households.createInvitation(inviter);
      await households.acceptInvitation(joiner, token);
      const line = await ds.manager.save(
        ds.manager.create(BudgetEntry, {
          userId: joiner,
          name: "Water",
          category: "bills",
          amount: 40,
        }),
      );
      // The earlier share, stopped after its row is written and before it commits.
      const on = ds.createQueryRunner();
      await on.connect();
      await on.startTransaction();
      // The household lock's own key ("HOUS").
      await on.query("SELECT pg_advisory_xact_lock($1, hashtext($2))", [0x48_4f_55_53, joiner]);
      await on.query(
        `INSERT INTO household_shared_budget_entries (household_id, budget_entry_id, user_id)
         SELECT household_id, $1, user_id FROM household_members WHERE user_id = $2`,
        [line.id, joiner],
      );
      const off = households.updateSharedBudgetLine(joiner, line.id, false);
      await advisoryLockWaiters(1);
      await on.commitTransaction();
      await on.release();
      await expect(off).resolves.toEqual({ line: line.id, shared: false });
      expect(await ds.query(`SELECT 1 FROM household_shared_budget_entries`)).toEqual([]);
    });

    /** Two of the person's accounts, shared in the other order to the one they were added in. */
    const shareTwoAccounts = async (userId: string) => {
      const [first, second] = await ds.manager.save(
        ["Bills", "Holiday"].map((name) =>
          ds.manager.create(Account, { userId, name, type: "Current", balance: 1 }),
        ),
      );
      const [a, b] = [must(first, "first account"), must(second, "second account")];
      await households.updateSharedAccount(userId, b.id, true);
      await households.updateSharedAccount(userId, a.id, true);
      return [a, b] as const;
    };

    it("a leave waits for the other person's reset that is deleting two shared accounts, and both finish", async () => {
      const { token } = await households.createInvitation(inviter);
      await households.acceptInvitation(joiner, token);
      const [, b] = await shareTwoAccounts(joiner);
      // Stops the reset at the second account's share, with the first one's already deleted.
      const holder = ds.createQueryRunner();
      await holder.connect();
      await holder.startTransaction();
      await holder.query(
        "SELECT 1 FROM household_shared_accounts WHERE account_id = $1 FOR UPDATE",
        [b.id],
      );
      const reset = profileService().resetFinancialData(joiner);
      await rowLockWaiter();
      const leave = households.leave(inviter);
      await rowLockWaiter(2);
      await holder.commitTransaction();
      await holder.release();

      await expect(Promise.all([reset, leave])).resolves.toHaveLength(2);
      expect(await householdRows()).toEqual({ households: 0, members: 0, invitations: 0 });
      expect(await ds.query(`SELECT 1 FROM accounts WHERE user_id = $1`, [joiner])).toEqual([]);
    });

    it("clearing figures or erasing waits for a leave that has begun, and neither deadlocks", async () => {
      for (const act of [
        (id: string) => deletion.deleteAccount(id),
        (id: string) => profileService().resetFinancialData(id),
      ]) {
        const { token } = await households.createInvitation(inviter);
        await households.acceptInvitation(joiner, token);
        await shareTwoAccounts(joiner);
        // The other person's leave, stopped between taking the household and closing it.
        const leave = ds.createQueryRunner();
        await leave.connect();
        await leave.startTransaction();
        await leave.query("SELECT 1 FROM households FOR UPDATE");
        const waiting = act(joiner);
        await rowLockWaiter();
        // Had the action deleted the person's share first, each would now wait for the other.
        await leave.query("DELETE FROM households");
        await leave.commitTransaction();
        await leave.release();
        await waiting;
        expect(await householdRows()).toEqual({ households: 0, members: 0, invitations: 0 });
        joiner = `${joiner}_next`;
      }
    });

    it("a leave waits for the other person's change set that is deleting shared lines, and both finish", async () => {
      const { token } = await households.createInvitation(inviter);
      await households.acceptInvitation(joiner, token);
      const [first, second] = await ds.manager.save(
        ["Water", "Gas"].map((name) =>
          ds.manager.create(BudgetEntry, { userId: joiner, name, category: "bills", amount: 40 }),
        ),
      );
      const [a, b] = [must(first, "first line"), must(second, "second line")];
      // Shared in the other order, so the leave reaches the second line's share first.
      await households.updateSharedBudgetLine(joiner, b.id, true);
      await households.updateSharedBudgetLine(joiner, a.id, true);
      const imports = new ImportsService(
        ds,
        CHANGE_HANDLERS_FOR_TESTS,
        ALL_AREAS_ON,
        allowAllPlanService(),
      );
      const staged = await imports.stageChanges(joiner, {
        idempotencyKey: "delete-shared-lines",
        changes: [a, b].map((line, i) => ({
          ref: `line-${i}`,
          kind: "budget_entry" as const,
          action: "delete" as const,
          targetId: line.id,
        })),
      });
      // Stops the change set at the second line, with the first and its share already deleted.
      const holder = ds.createQueryRunner();
      await holder.connect();
      await holder.startTransaction();
      await holder.query("SELECT 1 FROM budget_entries WHERE id = $1 FOR KEY SHARE", [b.id]);
      const commit = imports.commit(joiner, staged.batchId, {
        version: 1,
        rows: ["line-0", "line-1"],
        confirmDeletes: true,
      });
      await rowLockWaiter();
      const leave = households.leave(inviter);
      await rowLockWaiter(2);
      await holder.commitTransaction();
      await holder.release();

      await expect(Promise.all([commit, leave])).resolves.toHaveLength(2);
      expect(await householdRows()).toEqual({ households: 0, members: 0, invitations: 0 });
      expect(await ds.query(`SELECT 1 FROM budget_entries WHERE user_id = $1`, [joiner])).toEqual(
        [],
      );
    });

    it("an erasure of the joiner leaves the inviter's own data untouched", async () => {
      const m = ds.manager;
      const account = await m.save(
        m.create(Account, {
          userId: inviter,
          name: "Shared bills",
          type: "Current",
          balance: 812.34,
          ownership: "joint",
        }),
      );
      const before = await ds.query(`SELECT * FROM accounts WHERE user_id = $1 ORDER BY id`, [
        inviter,
      ]);
      const { token } = await households.createInvitation(inviter);
      await households.acceptInvitation(joiner, token);
      await households.updateSharedAccount(inviter, account.id, true);
      await expect(deletion.deleteAccount(joiner)).resolves.toEqual({ status: "deleted" });
      expect(
        await ds.query(`SELECT * FROM accounts WHERE user_id = $1 ORDER BY id`, [inviter]),
      ).toEqual(before);
      expect(await householdRows()).toEqual({ households: 0, members: 0, invitations: 0 });
    });

    it("no invitation can be made or accepted with the switch off, in the service too", async () => {
      const { token } = await households.createInvitation(inviter);
      process.env.HOUSEHOLD_ENABLED = "false";
      await expect(households.createInvitation(joiner)).rejects.toMatchObject({ status: 404 });
      await expect(households.acceptInvitation(joiner, token)).rejects.toMatchObject({
        status: 404,
      });
      await expect(households.previewInvitation(joiner, token)).rejects.toMatchObject({
        status: 404,
      });
      expect(await householdRows()).toEqual({ households: 0, members: 0, invitations: 1 });
      // Erasure runs whatever the switch says.
      await expect(deletion.deleteAccount(inviter)).resolves.toEqual({ status: "deleted" });
      expect(await householdRows()).toEqual({ households: 0, members: 0, invitations: 0 });
    });
  });
});
