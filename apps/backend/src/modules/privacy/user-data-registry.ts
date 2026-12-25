import type { AccountExportKey } from "@flump/api-contract";
import { Raw } from "typeorm";
import type { FindOptionsWhere, ObjectLiteral } from "typeorm";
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
import { BillingCustomer } from "../../entities/billing-customer.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import { BusinessCost } from "../../entities/business-cost.entity";
import { BusinessPayment } from "../../entities/business-payment.entity";
import { Business } from "../../entities/business.entity";
import { CheckInReminderConsent } from "../../entities/check-in-reminder-consent.entity";
import { CheckInReminderSend } from "../../entities/check-in-reminder-send.entity";
import { Consent } from "../../entities/consent.entity";
import { EntitlementGrant } from "../../entities/entitlement-grant.entity";
import { FeedbackReport } from "../../entities/feedback-report.entity";
import { HouseholdAccountMatch } from "../../entities/household-account-match.entity";
import { HouseholdInvitation } from "../../entities/household-invitation.entity";
import { HouseholdMember } from "../../entities/household-member.entity";
import { HouseholdSharedAccount } from "../../entities/household-shared-account.entity";
import { HouseholdSharedBudgetEntry } from "../../entities/household-shared-budget-entry.entity";
import { IdempotencyKey } from "../../entities/idempotency-key.entity";
import { ImportBatch } from "../../entities/import-batch.entity";
import { Invoice } from "../../entities/invoice.entity";
import { InvoicingSettings } from "../../entities/invoicing-settings.entity";
import { LegalNotice } from "../../entities/legal-notice.entity";
import { McpOAuthConnection } from "../../entities/mcp-oauth-connection.entity";
import { McpToken } from "../../entities/mcp-token.entity";
import { NewsSubscription } from "../../entities/news-subscription.entity";
import { PayHistoryEntry } from "../../entities/pay-history-entry.entity";
import { PayHoursEntry } from "../../entities/pay-hours-entry.entity";
import { PlusInvitation } from "../../entities/plus-invitation.entity";
import { PlusMember } from "../../entities/plus-member.entity";
import { ReceiptRead } from "../../entities/receipt-read.entity";
import { RetirementPlan } from "../../entities/retirement-plan.entity";
import { SavedPlan } from "../../entities/saved-plan.entity";
import { SnapshotCheckin } from "../../entities/snapshot-checkin.entity";
import { SplitPerson } from "../../entities/split-person.entity";
import { TaxRecord } from "../../entities/tax-record.entity";
import { TermsAcceptance } from "../../entities/terms-acceptance.entity";
import { Transaction } from "../../entities/transaction.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { ViewAccess } from "../../entities/view-access.entity";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";
import { WorkTimer } from "../../entities/work-timer.entity";
import { institutionDisplayName } from "../banking/institution-display-name";

/**
 * What "reset all financial data" does to a table (BE-04, M-PRIV1).
 * - `financial-clear`: every row of the user's is deleted (for the profile: the financial fields
 *   are set back to their defaults and the row stays).
 * - `revoke`: the rows are credentials; deleting them revokes them.
 * - `keep`: the rows survive a reset. Account deletion still removes them.
 */
type ResetHandling = {
  kind: "financial-clear" | "revoke" | "keep";
  reason: string;
};

type Columns<E> = ReadonlyArray<keyof E & string>;

/**
 * An export field that is not stored but computed from a stored column of the same row, so the
 * export document keeps a field the API contract promises after its column was dropped.
 */
interface DerivedExportColumn<E> {
  /** The stored column it is computed from; read even when it is not itself exported. */
  from: keyof E & string;
  /** Turns the stored value into the exported one. */
  compute: (stored: unknown) => string | null;
  /** Why the field is derived rather than stored. */
  reason: string;
}

/** One table of a user's data. `D` names its derived export fields, if any. */
export interface UserDataTable<E extends ObjectLiteral = ObjectLiteral, D extends string = string> {
  entity: new () => E;
  /** Key in the export document and in the audit counts (`removed`). */
  key: AccountExportKey;
  /**
   * Set when the rows belong to a business and not to a person, so the table has no `userId`: the
   * column that names the business. Its owner is then the user. Every read and delete goes through
   * `rowsOfUser`, which knows both kinds.
   */
  businessColumn?: keyof E & string;
  /**
   * Account deletion removes every row that is the user's. Always true: it is here so the
   * coverage test can read one explicit decision per table.
   */
  deleteOnErasure: true;
  export: {
    /** `object`: at most one row, exported as an object or null. `rows`: an array. */
    shape: "object" | "rows";
    /**
     * Allow-list of properties written to the export, in this order: stored columns, and the
     * names in `derived`.
     */
    columns: ReadonlyArray<(keyof E & string) | NoInfer<D>>;
    /** Export fields computed from a stored column instead of read from one of their own. */
    derived?: Readonly<Record<D, DerivedExportColumn<E>>>;
    /** Properties deliberately left out, each with the reason. With `columns`, covers every column. */
    excluded: Partial<Record<keyof E & string, string>>;
    /** Stable order for paging. */
    orderBy: Columns<E>;
    /** Rows read per page. Small where a row can be large (receipts are up to 5 MB). */
    batchSize: number;
  };
  reset: ResetHandling;
  /**
   * Where each column sits in the value map (docs/system/value-map.yaml), for the "One home per
   * value" check (scripts/check-value-map.ts). Either every column is tied to the id of the fact it
   * holds or listed as holding no fact, with the reason; or the whole table holds no fact about the
   * user. user-data-registry.spec.ts checks that every column is covered exactly once.
   */
  valueMap: ValueMapTie<E>;
}

/** A column's place in the value map: the id of the fact it holds, or why it holds none. */
type ValueMapTie<E> =
  | {
      facts: Partial<Record<keyof E & string, string>>;
      notFacts: Partial<Record<keyof E & string, string>>;
    }
  | {
      noUserFacts: string;
      /** Every column, listed so that a new column on the table still has to be placed. */
      columns: ReadonlyArray<keyof E & string>;
    };

/**
 * A table that links to a user but is not a section of the export document (the sections are fixed
 * by the API contract): the household and Split costs tables. Erasure, export and reset are each decided
 * here and applied explicitly by account deletion and the export; user-data-registry.spec.ts and
 * the real-Postgres coverage test hold them to the same column-by-column rules as the registry.
 */
export interface UserLinkedTable<E extends ObjectLiteral = ObjectLiteral> {
  entity: new () => E;
  /** The one column that holds the user's id. */
  userColumn: keyof E & string;
  /**
   * For a row that names two people (who pays for whose Flump Plus): the column with the other
   * one's id. Erasing either person deletes the row, so only with `delete-rows`, unless
   * `keptWithoutSecond` says otherwise.
   */
  secondUserColumn?: keyof E & string;
  /**
   * The row is the first person's own record and stays when the second is erased: which function
   * takes the second person out of it, and why it stays.
   */
  keptWithoutSecond?: string;
  /**
   * `delete-rows`: the rows are the user's; erasure deletes them. `blank-column`: the rows are not
   * the user's (a shared group's); erasure sets `userColumn` to null and keeps the row.
   */
  erasure: "delete-rows" | "blank-column";
  export: {
    /** Where the user's link appears in the export instead of a section of its own. */
    via: string;
    /** Properties described there. */
    columns: Columns<E>;
    /** Properties deliberately left out, each with the reason. With `columns`, covers every column. */
    excluded: Partial<Record<keyof E & string, string>>;
  };
  reset: ResetHandling;
  valueMap: ValueMapTie<E>;
}

/**
 * Checks an entry against its own entity's columns, then widens it for the shared list. One name
 * for both kinds, so scripts/check-value-map.ts reads every `table({ entity, valueMap })` entry.
 */
function table<E extends ObjectLiteral, D extends string = never>(
  t: UserDataTable<E, D>,
): UserDataTable;
function table<E extends ObjectLiteral>(t: UserLinkedTable<E>): UserLinkedTable;
function table(t: unknown): unknown {
  return t;
}

const inBusinessOwnedByUser = (column: string) =>
  `${column} IN (SELECT "id" FROM "businesses" WHERE "user_id" = :businessOwner)`;

/**
 * The rows of `t` that are the user's: how account deletion, the reset and the export pick
 * them, whether the table names the user or a business.
 */
export function rowsOfUser(
  t: Pick<UserDataTable, "businessColumn">,
  userId: string,
): FindOptionsWhere<ObjectLiteral> {
  if (!t.businessColumn) {
    return { userId };
  }
  return { [t.businessColumn]: Raw(inBusinessOwnedByUser, { businessOwner: userId }) };
}

// a description of the userId field, not a credential
// nosemgrep: ajinabraham.njsscan.generic.hardcoded_secrets.node_username
const USER_ID_IN_ENVELOPE = "the same for every row; given once as the document's userId";

/** Reasons for columns that hold no fact about the user, shared by the valueMap entries. */
const ROW_ID = "the row's own id";
const OWNER = "the owner of the row";
const WRITTEN_AT = "when the row was written, kept by the database";

/**
 * Every entity that carries a user id, with its delete, export and reset handling. The order is the
 * deletion order: children before parents (account_details references import_batches; history and
 * transactions belong to accounts), the profile last.
 *
 * user-data-registry.spec.ts fails when an entity in ENTITIES has a user id column and no entry
 * here, or when an entry does not classify one of its columns as exported or excluded.
 */
export const USER_DATA_REGISTRY: ReadonlyArray<UserDataTable> = [
  table({
    entity: Transaction,
    key: "transactions",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: ["id", "accountId", "amount", "description", "category", "timestamp"],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: { kind: "financial-clear", reason: "account movements are financial data" },
    valueMap: {
      facts: {
        accountId: "transactions",
        amount: "transactions",
        description: "transactions",
        category: "transactions",
        timestamp: "transactions",
      },
      notFacts: { id: ROW_ID, userId: OWNER },
    },
  }),
  table({
    entity: AccountGoal,
    key: "accountGoals",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: ["id", "accountId", "targetAmount", "targetDate", "label", "createdAt", "updatedAt"],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: {
      kind: "financial-clear",
      reason: "account goals belong to accounts that reset removes",
    },
    valueMap: {
      facts: {
        targetAmount: "account-goal",
        targetDate: "account-goal",
        label: "account-goal",
      },
      notFacts: {
        id: ROW_ID,
        accountId: "the account the goal belongs to",
        userId: OWNER,
        createdAt: WRITTEN_AT,
        updatedAt: WRITTEN_AT,
      },
    },
  }),
  table({
    entity: AccountDetail,
    key: "accountDetails",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: [
        "id",
        "accountId",
        "year",
        "month",
        "value",
        "asOfDate",
        "source",
        "importBatchId",
        "updatedAt",
      ],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: { kind: "financial-clear", reason: "monthly balance history is financial data" },
    valueMap: {
      facts: {
        value: "balance-history",
        year: "balance-history",
        month: "balance-history",
        asOfDate: "balance-history",
        source: "balance-history",
      },
      notFacts: {
        id: ROW_ID,
        accountId: "the account the month belongs to",
        userId: OWNER,
        importBatchId: "the import that wrote the row, kept so the import can be undone",
        updatedAt: WRITTEN_AT,
      },
    },
  }),
  table({
    entity: SnapshotCheckin,
    key: "snapshotCheckins",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: ["month", "completedAt"],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["month"],
      batchSize: 500,
    },
    reset: { kind: "financial-clear", reason: "check-ins confirm balances that reset removes" },
    // A row is a started check-in; completedAt (null until then) says it was finished (CH-3).
    valueMap: {
      facts: { month: "check-in-done", completedAt: "check-in-done" },
      notFacts: { userId: OWNER },
    },
  }),
  table({
    entity: ImportBatch,
    key: "importBatches",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: [
        "id",
        "status",
        "payload",
        "counts",
        "validationErrors",
        "revertData",
        "createdAt",
        "updatedAt",
        "committedAt",
        "revertedAt",
        "expiresAt",
      ],
      excluded: {
        userId: USER_ID_IN_ENVELOPE,
        idempotencyKey: "a random retry key made by the browser, not personal data",
      },
      orderBy: ["id"],
      batchSize: 20,
    },
    reset: {
      kind: "financial-clear",
      reason:
        "staged imports and change sets hold account names, values and proposed changes, and their undo data",
    },
    valueMap: {
      facts: { payload: "staged-changes", revertData: "staged-changes" },
      notFacts: {
        id: ROW_ID,
        userId: OWNER,
        status: "where the import is in its staged, committed or reverted steps",
        idempotencyKey: "a random retry key made by the browser",
        counts: "how many rows the import holds, for the review screen",
        validationErrors: "problems found in the file or the changes, for the review screen",
        createdAt: WRITTEN_AT,
        updatedAt: WRITTEN_AT,
        committedAt: "when the import was committed",
        revertedAt: "when the import was undone",
        expiresAt: "when an uncommitted import is cleared",
      },
    },
  }),
  table({
    entity: Account,
    key: "accounts",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: [
        "id",
        "name",
        "type",
        "balance",
        "interestRate",
        "monthlyContribution",
        "termMonths",
        "fixedRateEndDate",
        "isCurrent",
        "currency",
        "studentLoanPlan",
        "ownership",
        "sharePercent",
        // Added after the existing columns, so earlier columns keep their CSV position.
        "accountSubtype",
        "creditLimit",
        "promoZeroPercentUntil",
        "connectionId",
        "externalAccountId",
        "createdAt",
        "updatedAt",
        // System audit slice 4, after the existing columns as above.
        "linkedAccountId",
        "repaymentType",
        // Mortgage rate periods (AddMortgageRatePeriods1797983000000), after the existing columns.
        "ratePeriods",
        // Children's savings (AddAccountChildMoney1798110000000), after the existing columns.
        "childMoney",
        // Closed accounts (AddAccountClosedOn1798477000000), after the existing columns.
        "closedOn",
        // Held before it was added (AddAccountHeldBefore1798710000000), after the existing columns.
        "heldBefore",
      ],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: { kind: "financial-clear", reason: "accounts and balances are financial data" },
    valueMap: {
      facts: {
        name: "account-name",
        type: "account-type",
        accountSubtype: "account-type",
        childMoney: "account-child-money",
        closedOn: "account-closed",
        heldBefore: "account-held-before",
        isCurrent: "account-type",
        balance: "account-balance",
        interestRate: "account-rate",
        monthlyContribution: "account-monthly-amount",
        creditLimit: "card-limit-and-zero-percent-end",
        promoZeroPercentUntil: "card-limit-and-zero-percent-end",
        termMonths: "mortgage-term-and-fix-end",
        fixedRateEndDate: "mortgage-term-and-fix-end",
        currency: "currency-and-country",
        studentLoanPlan: "student-loan-plan",
        ownership: "ownership-share",
        sharePercent: "ownership-share",
        linkedAccountId: "mortgage-property-link",
        repaymentType: "repayment-type",
        ratePeriods: "mortgage-rate-periods",
      },
      notFacts: {
        id: ROW_ID,
        userId: OWNER,
        connectionId: "the bank link for the deferred bank sync; empty today",
        externalAccountId: "the bank's own id for the deferred bank sync; empty today",
        createdAt: WRITTEN_AT,
        updatedAt: WRITTEN_AT,
      },
    },
  }),
  table({
    entity: BankConnection,
    key: "bankConnections",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: [
        "id",
        "institutionId",
        "institutionName",
        "status",
        "authType",
        "expiresAt",
        "lastSyncedAt",
        "createdAt",
        "updatedAt",
      ],
      derived: {
        institutionName: {
          from: "institutionId",
          compute: (id) => institutionDisplayName(String(id)),
          reason: "a fixed lookup from institutionId, so not stored (E36 decision D2)",
        },
      },
      excluded: {
        userId: USER_ID_IN_ENVELOPE,
        accessToken: "secret: a bank credential, never exported",
        refreshToken: "secret: a bank credential, never exported",
        syncStartedAt: "operational: the sync lease, cleared when each sync ends",
      },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: {
      kind: "financial-clear",
      reason: "bank links carry credentials to financial data; consent is revoked first",
    },
    valueMap: {
      noUserFacts:
        "credentials and status of a bank link for the deferred bank sync; no fact about the person's money",
      columns: [
        "id",
        "userId",
        "institutionId",
        "status",
        "accessToken",
        "refreshToken",
        "expiresAt",
        "authType",
        "lastSyncedAt",
        "syncStartedAt",
        "createdAt",
        "updatedAt",
      ],
    },
  }),
  table({
    entity: BankOAuthState,
    key: "bankOAuthStates",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: ["id", "institutionId", "expiresAt", "createdAt"],
      excluded: {
        userId: USER_ID_IN_ENVELOPE,
        stateHash: "secret: identifies a pending bank consent, never exported",
        codeVerifier: "secret: the PKCE verifier for a pending bank consent, never exported",
        redirectUri: "server configuration, not the user's data",
      },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: {
      kind: "revoke",
      reason: "a pending bank consent could link a bank after the reset; it is cancelled",
    },
    valueMap: {
      noUserFacts: "a pending bank consent, kept for minutes while the bank redirects back",
      columns: [
        "id",
        "userId",
        "institutionId",
        "stateHash",
        "codeVerifier",
        "redirectUri",
        "expiresAt",
        "createdAt",
      ],
    },
  }),
  table({
    entity: BudgetEntry,
    key: "budgetEntries",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: [
        "id",
        "category",
        "name",
        "amount",
        "frequency",
        "isIncome",
        "isPrimaryIncome",
        "isEssential",
        "notes",
        "isDefault",
        "ownership",
        "sharePercent",
        "linkKind",
        "linkAccountId",
        "createdAt",
        "updatedAt",
        // Budget lines with dates (AddBudgetEntryDates1798100000000), after the existing columns.
        "startMonth",
        "endMonth",
        "amountChanges",
        "dueMonths",
        "oneOff",
      ],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: { kind: "financial-clear", reason: "income and outgoings are financial data" },
    valueMap: {
      facts: {
        category: "budget-entries",
        name: "budget-entries",
        amount: "budget-entries",
        frequency: "budget-entries",
        isIncome: "budget-entries",
        isPrimaryIncome: "budget-entries",
        isEssential: "budget-entries",
        notes: "budget-entries",
        isDefault: "budget-entries",
        ownership: "budget-entries",
        sharePercent: "budget-entries",
        linkKind: "budget-entry-link-kind",
        linkAccountId: "budget-entry-link-account",
        startMonth: "budget-entry-dates",
        endMonth: "budget-entry-dates",
        amountChanges: "budget-entry-dates",
        dueMonths: "budget-entry-bills",
        oneOff: "budget-entry-bills",
      },
      notFacts: { id: ROW_ID, userId: OWNER, createdAt: WRITTEN_AT, updatedAt: WRITTEN_AT },
    },
  }),
  table({
    entity: SavedPlan,
    key: "plans",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: ["id", "name", "changes", "createdAt", "updatedAt"],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: {
      kind: "financial-clear",
      reason: "a saved plan holds amounts the person typed and names lines of their budget",
    },
    valueMap: {
      facts: { name: "saved-plans", changes: "saved-plans" },
      notFacts: { id: ROW_ID, userId: OWNER, createdAt: WRITTEN_AT, updatedAt: WRITTEN_AT },
    },
  }),
  table({
    entity: PayHoursEntry,
    key: "payHours",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: ["id", "periodStart", "periodEnd", "hours", "createdAt", "updatedAt"],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: {
      kind: "financial-clear",
      reason: "hours worked set hourly pay, which is financial data",
    },
    valueMap: {
      facts: { periodStart: "hours-log", periodEnd: "hours-log", hours: "hours-log" },
      notFacts: { id: ROW_ID, userId: OWNER, createdAt: WRITTEN_AT, updatedAt: WRITTEN_AT },
    },
  }),
  table({
    entity: PayHistoryEntry,
    key: "payHistory",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: ["id", "startMonth", "kind", "amount", "createdAt", "updatedAt"],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: {
      kind: "financial-clear",
      reason: "what a person was paid over time is financial data",
    },
    valueMap: {
      facts: { startMonth: "pay-history", kind: "pay-history", amount: "pay-history" },
      notFacts: { id: ROW_ID, userId: OWNER, createdAt: WRITTEN_AT, updatedAt: WRITTEN_AT },
    },
  }),
  table({
    entity: WorkTimer,
    key: "workTimers",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: [
        "id",
        "startedAt",
        "description",
        "clientName",
        "hourlyRate",
        "workLogEntryId",
        "createdAt",
        "updatedAt",
      ],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: {
      kind: "financial-clear",
      reason: "a running timer becomes a billable work log entry, which is financial data",
    },
    valueMap: {
      facts: {
        startedAt: "work-timer",
        description: "work-timer",
        clientName: "work-timer",
        hourlyRate: "work-timer",
        workLogEntryId: "work-timer",
      },
      notFacts: { id: ROW_ID, userId: OWNER, createdAt: WRITTEN_AT, updatedAt: WRITTEN_AT },
    },
  }),
  table({
    entity: WorkLogEntry,
    key: "workLogEntries",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: [
        "id",
        "date",
        "description",
        "hoursWorked",
        "hourlyRate",
        "amount",
        "clientName",
        "incomeSource",
        "invoiceId",
        "notes",
        "createdAt",
        "updatedAt",
      ],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: { kind: "financial-clear", reason: "billable work log entries are financial data" },
    valueMap: {
      facts: {
        date: "work-log-entries",
        description: "work-log-entries",
        hoursWorked: "work-log-entries",
        hourlyRate: "work-log-entries",
        amount: "work-log-entries",
        clientName: "work-log-entries",
        incomeSource: "work-log-entries",
        invoiceId: "work-log-entries",
        notes: "work-log-entries",
      },
      notFacts: { id: ROW_ID, userId: OWNER, createdAt: WRITTEN_AT, updatedAt: WRITTEN_AT },
    },
  }),
  table({
    entity: Invoice,
    key: "invoices",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: [
        "id",
        "invoiceNumber",
        "status",
        "clientName",
        "clientEmail",
        "clientAddress",
        "issueDate",
        "dueDate",
        "paidDate",
        "subtotal",
        "vatRatePct",
        "vatAmount",
        "total",
        "notes",
        "taxRecordId",
        "voidedEntryIds",
        "voidedLines",
        "createdAt",
        "updatedAt",
      ],
      excluded: {
        userId: USER_ID_IN_ENVELOPE,
        issuedAt:
          "internal timestamp of when the invoice moved from draft to issued; issueDate is exported",
      },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: { kind: "financial-clear", reason: "invoices and billed amounts are financial data" },
    valueMap: {
      facts: {
        invoiceNumber: "invoices",
        status: "invoices",
        clientName: "invoices",
        clientEmail: "invoices",
        clientAddress: "invoices",
        issueDate: "invoices",
        dueDate: "invoices",
        paidDate: "invoices",
        subtotal: "invoices",
        vatRatePct: "invoices",
        vatAmount: "invoices",
        total: "invoices",
        notes: "invoices",
        taxRecordId: "invoices",
        voidedEntryIds: "invoices",
        voidedLines: "invoices",
      },
      notFacts: {
        id: ROW_ID,
        userId: OWNER,
        issuedAt: "when the invoice was issued, for the monthly plan limit",
        createdAt: WRITTEN_AT,
        updatedAt: WRITTEN_AT,
      },
    },
  }),
  // Payments, then costs, then the business they belong to: the foreign keys go that way, and whose
  // the first two are is read from the business.
  table({
    entity: BusinessPayment,
    key: "businessPayments",
    businessColumn: "businessId",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: [
        "id",
        "businessId",
        "costId",
        "name",
        "paidTo",
        "amount",
        "originalAmount",
        "originalCurrency",
        "rate",
        "paidOn",
        "paidBy",
        "sharePercent",
        "repaidOn",
        "notes",
        "receiptFilename",
        "receiptMimeType",
        "receiptData",
        "createdAt",
        "updatedAt",
      ],
      derived: {
        receiptData: {
          from: "receiptFilename",
          compute: () => null,
          reason:
            "the receipt file is not in the table: the export reads it from object storage by its key, and a payment with no receipt has null",
        },
      },
      excluded: {
        receiptKey:
          "the receipt's opaque key in object storage, meaningless outside Flump; the file itself is exported as receiptData",
        receiptSize:
          "the receipt file's size, kept for the receipt allowance; the file itself is exported as receiptData",
        receiptAttachedAt:
          "internal timestamp of when the receipt was attached, for the per-tax-year plan limit",
      },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: { kind: "financial-clear", reason: "what a company paid is financial data" },
    valueMap: {
      facts: {
        costId: "business-payments",
        name: "business-payments",
        paidTo: "business-payments",
        amount: "business-payments",
        originalAmount: "business-payments",
        originalCurrency: "business-payments",
        rate: "business-payments",
        paidOn: "business-payments",
        paidBy: "business-payments",
        sharePercent: "business-payments",
        repaidOn: "business-payments",
        notes: "business-payments",
        receiptFilename: "business-payments",
        receiptMimeType: "business-payments",
      },
      notFacts: {
        id: ROW_ID,
        businessId: "the business the payment belongs to",
        receiptKey:
          "where the receipt file is kept in object storage, an opaque key; the file is the business-payments fact",
        receiptSize: "the receipt file's size, for the receipt allowance; not a fact about money",
        receiptAttachedAt: "when the receipt was attached, for the per-tax-year plan limit",
        createdAt: WRITTEN_AT,
        updatedAt: WRITTEN_AT,
      },
    },
  }),
  table({
    entity: BusinessCost,
    key: "businessCosts",
    businessColumn: "businessId",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: [
        "id",
        "businessId",
        "name",
        "paidTo",
        "amount",
        "originalAmount",
        "originalCurrency",
        "rate",
        "frequency",
        "status",
        "dueDate",
        "sharePercent",
        "notes",
        "createdAt",
        "updatedAt",
      ],
      excluded: {},
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: { kind: "financial-clear", reason: "what a company pays for is financial data" },
    valueMap: {
      facts: {
        name: "business-costs",
        paidTo: "business-costs",
        amount: "business-costs",
        originalAmount: "business-costs",
        originalCurrency: "business-costs",
        rate: "business-costs",
        frequency: "business-costs",
        status: "business-costs",
        dueDate: "business-costs",
        sharePercent: "business-costs",
        notes: "business-costs",
      },
      notFacts: {
        id: ROW_ID,
        businessId: "the business the cost belongs to",
        createdAt: WRITTEN_AT,
        updatedAt: WRITTEN_AT,
      },
    },
  }),
  table({
    entity: Business,
    key: "businesses",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: ["id", "name", "createdAt", "updatedAt"],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: {
      kind: "financial-clear",
      reason: "the business goes with its costs, so a reset starts the area again",
    },
    valueMap: {
      facts: { name: "business" },
      notFacts: { id: ROW_ID, userId: OWNER, createdAt: WRITTEN_AT, updatedAt: WRITTEN_AT },
    },
  }),
  table({
    entity: InvoicingSettings,
    key: "invoicingSettings",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: [
        "id",
        "defaultHourlyRate",
        "businessName",
        "businessAddress",
        "businessEmail",
        "vatNumber",
        "invoicePrefix",
        "nextInvoiceSequence",
        "defaultPaymentTermsDays",
        "createdAt",
        "updatedAt",
      ],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: {
      kind: "financial-clear",
      reason: "invoicing rates, VAT number and sequence settings are financial data",
    },
    valueMap: {
      facts: {
        defaultHourlyRate: "invoicing-settings",
        businessName: "invoicing-settings",
        businessAddress: "invoicing-settings",
        businessEmail: "invoicing-settings",
        vatNumber: "invoicing-settings",
        invoicePrefix: "invoicing-settings",
        nextInvoiceSequence: "invoicing-settings",
        defaultPaymentTermsDays: "invoicing-settings",
      },
      notFacts: { id: ROW_ID, userId: OWNER, createdAt: WRITTEN_AT, updatedAt: WRITTEN_AT },
    },
  }),
  table({
    entity: TaxRecord,
    key: "taxRecords",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: [
        "id",
        "type",
        "source",
        "category",
        "name",
        "amount",
        "frequency",
        "date",
        "endDate",
        "notes",
        "receiptFilename",
        "receiptMimeType",
        "receiptData",
        "receiptDriveFileId",
        "accountId",
        "createdAt",
        "updatedAt",
      ],
      excluded: {
        userId: USER_ID_IN_ENVELOPE,
        receiptKey:
          "the receipt's opaque key in object storage, meaningless outside Flump; the file itself is exported as receiptData",
        receiptSize:
          "the receipt file's size, kept for the receipt allowance; the file itself is exported as receiptData",
        receiptAttachedAt:
          "internal timestamp of when the receipt was attached, for the per-tax-year plan limit",
      },
      orderBy: ["id"],
      // Each row's receipt file (up to 4 MB) is read from object storage into receiptData.
      batchSize: 5,
    },
    reset: { kind: "financial-clear", reason: "tax records and receipts are financial data" },
    valueMap: {
      facts: {
        type: "tax-records",
        source: "tax-records",
        category: "tax-records",
        name: "tax-records",
        amount: "tax-records",
        frequency: "tax-records",
        date: "tax-records",
        endDate: "tax-records",
        notes: "tax-records",
        receiptFilename: "tax-records",
        receiptMimeType: "tax-records",
        receiptData: "tax-records",
        receiptDriveFileId: "tax-records",
        accountId: "tax-records",
      },
      notFacts: {
        id: ROW_ID,
        userId: OWNER,
        createdAt: WRITTEN_AT,
        updatedAt: WRITTEN_AT,
        receiptKey:
          "where the receipt file is kept in object storage, an opaque key; the file is the tax-records fact",
        receiptSize: "the receipt file's size, for the receipt allowance; not a fact about money",
        receiptAttachedAt: "when the receipt was attached, for the per-tax-year plan limit",
      },
    },
  }),
  table({
    entity: AgentAuditEvent,
    key: "agentAuditEvents",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: [
        "id",
        "tokenId",
        "connectionId",
        "clientName",
        "toolName",
        "scopesUsed",
        "outcome",
        "errorCode",
        "latencyMs",
        "responseBytes",
        "createdAt",
      ],
      excluded: {
        userId: USER_ID_IN_ENVELOPE,
        argsFingerprint: "a keyed hash with no meaning outside the server, not the arguments",
      },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: {
      kind: "keep",
      reason:
        "security log of what agents did (tool names, timings, no amounts); kept 13 months so the person can still see past agent access",
    },
    valueMap: {
      noUserFacts: "a security log of what agents did: tool names and timings, no amounts",
      columns: [
        "id",
        "userId",
        "tokenId",
        "connectionId",
        "clientName",
        "toolName",
        "scopesUsed",
        "outcome",
        "errorCode",
        "latencyMs",
        "responseBytes",
        "argsFingerprint",
        "createdAt",
      ],
    },
  }),
  table({
    entity: AskAnswer,
    key: "askAnswers",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: ["id", "questionId", "figuresHash", "answer", "createdAt"],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: {
      kind: "financial-clear",
      reason: "AI answers explain the person's figures, which the reset removes",
    },
    valueMap: {
      noUserFacts:
        "AI explanations of figures stored elsewhere: text and slot ids, never a figure or a name",
      columns: ["id", "userId", "questionId", "figuresHash", "answer", "createdAt"],
    },
  }),
  table({
    entity: AskUsage,
    key: "askUsage",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: [
        "id",
        "questionId",
        "month",
        "inputTokens",
        "outputTokens",
        "cacheReadTokens",
        "costMicroUsd",
        "outcome",
        "reason",
        "createdAt",
      ],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: {
      kind: "keep",
      reason:
        "a usage log of AI questions (tokens, cost, outcome; no figures or text) that counts the monthly allowance; kept 13 months",
    },
    valueMap: {
      noUserFacts:
        "a usage log of AI questions: which question, tokens, cost and outcome, no figures or text",
      columns: [
        "id",
        "userId",
        "questionId",
        "month",
        "inputTokens",
        "outputTokens",
        "cacheReadTokens",
        "costMicroUsd",
        "outcome",
        "reason",
        "createdAt",
      ],
    },
  }),
  table({
    entity: ReceiptRead,
    key: "receiptReads",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: ["id", "outcome", "costMicroUsd", "createdAt"],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: {
      kind: "keep",
      reason:
        "a log of receipts read with AI (cost and outcome; never the file or what it says) that counts the daily limit; kept 13 months",
    },
    valueMap: {
      noUserFacts:
        "a log of receipts read with AI: cost and outcome, never the file or what it says",
      columns: ["id", "userId", "outcome", "costMicroUsd", "createdAt"],
    },
  }),
  table({
    entity: AuditEvent,
    key: "auditEvents",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: ["id", "action", "actorType", "targetId", "requestId", "metadata", "createdAt"],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: {
      kind: "keep",
      reason:
        "security record of sensitive actions (BE-06, H12), the reset itself among them; kept 13 months by the retention job",
    },
    valueMap: {
      noUserFacts: "a security record of sensitive actions, not a fact about the person's money",
      columns: [
        "id",
        "userId",
        "action",
        "actorType",
        "targetId",
        "requestId",
        "metadata",
        "createdAt",
      ],
    },
  }),
  table({
    entity: Consent,
    key: "consents",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: ["id", "kind", "version", "targetId", "grantedAt", "withdrawnAt"],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: {
      kind: "keep",
      reason:
        "record of what the person agreed to and when; the reset withdraws the AI and bank consents rather than deleting them",
    },
    valueMap: {
      noUserFacts: "a record of what the person agreed to and when, not a fact about their money",
      columns: ["id", "userId", "kind", "version", "targetId", "grantedAt", "withdrawnAt"],
    },
  }),
  table({
    entity: TermsAcceptance,
    key: "termsAcceptances",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: ["termsVersionAgreed", "privacyNoticeVersionShown", "acceptedAt"],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["acceptedAt", "termsVersionAgreed", "privacyNoticeVersionShown"],
      batchSize: 500,
    },
    reset: {
      kind: "keep",
      reason:
        "the record of which terms the person agreed to is not financial data; the agreement still stands after a reset",
    },
    valueMap: {
      noUserFacts:
        "a record of which terms of use the person agreed to, which privacy notice they were shown, and when; not a fact about their money",
      columns: ["userId", "termsVersionAgreed", "privacyNoticeVersionShown", "acceptedAt"],
    },
  }),
  table({
    entity: LegalNotice,
    key: "legalNotices",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: ["document", "version", "claimedAt", "sentAt", "skippedReason"],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["claimedAt", "document", "version"],
      batchSize: 500,
    },
    reset: {
      kind: "keep",
      reason:
        "the record of which legal change emails the person was sent is not financial data; without it a new send would email them again",
    },
    valueMap: {
      facts: {
        claimedAt: "legal-notice-sent",
        sentAt: "legal-notice-sent",
        skippedReason: "legal-notice-sent",
      },
      notFacts: {
        userId: OWNER,
        document: "which legal page the email was about (terms or privacy), part of the key",
        version: "which version of that page the email was about, part of the key",
      },
    },
  }),
  table({
    entity: CheckInReminderConsent,
    key: "checkInReminderConsent",
    deleteOnErasure: true,
    export: {
      shape: "object",
      columns: [
        "optedIn",
        "consentedAt",
        "consentVersion",
        "optedOutAt",
        "optOutSource",
        "updatedAt",
      ],
      excluded: {
        userId: USER_ID_IN_ENVELOPE,
        unsubscribeToken:
          "the secret in the reminder email's unsubscribe link; it only turns reminders off, and an export file is often shared, so it stays out",
      },
      orderBy: ["updatedAt"],
      batchSize: 1,
    },
    reset: {
      kind: "keep",
      reason:
        "a consent to reminder emails is not financial data; a reset must not turn reminders off or on",
    },
    valueMap: {
      facts: {
        optedIn: "check-in-reminder-consent",
        consentedAt: "check-in-reminder-consent",
        consentVersion: "check-in-reminder-consent",
        optedOutAt: "check-in-reminder-consent",
        optOutSource: "check-in-reminder-consent",
      },
      notFacts: {
        userId: OWNER,
        unsubscribeToken:
          "the unsubscribe link's secret, made on each opt-in; a means of turning reminders off, not a fact",
        updatedAt: "bookkeeping: when the row last changed",
      },
    },
  }),
  table({
    entity: CheckInReminderSend,
    key: "checkInReminderSends",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: ["month", "claimedAt", "sentAt", "outcome"],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["month"],
      batchSize: 500,
    },
    reset: {
      kind: "keep",
      reason:
        "the record of which reminder emails were sent is not financial data; without it a reset could send a second reminder in the same month",
    },
    valueMap: {
      facts: {
        claimedAt: "check-in-reminder-sent",
        sentAt: "check-in-reminder-sent",
        outcome: "check-in-reminder-sent",
      },
      notFacts: {
        userId: OWNER,
        month: "the Europe/London month the reminder was for, part of the key",
      },
    },
  }),
  table({
    entity: NewsSubscription,
    key: "newsEmails",
    // A trigger on this table queues the contact at Resend for deletion with the row.
    deleteOnErasure: true,
    export: {
      shape: "object",
      columns: [
        "subscribed",
        "consentedAt",
        "consentVersion",
        "source",
        "unsubscribedAt",
        "unsubscribeSource",
        "updatedAt",
      ],
      excluded: {
        userId: USER_ID_IN_ENVELOPE,
        id: "an internal row id that means nothing outside the database",
        contactId: "Resend's id for the person's place on the list; it says nothing about them",
        addressCode: "always empty here: only a website sign-up with no account has one",
        syncDueAt: "bookkeeping: when Resend is next told of a change",
      },
      orderBy: ["updatedAt"],
      batchSize: 1,
    },
    reset: {
      kind: "keep",
      reason:
        "a consent to news emails is not financial data; a reset must not put anyone on or off the list",
    },
    valueMap: {
      facts: {
        subscribed: "news-email-consent",
        consentedAt: "news-email-consent",
        consentVersion: "news-email-consent",
        source: "news-email-consent",
        unsubscribedAt: "news-email-consent",
        unsubscribeSource: "news-email-consent",
      },
      notFacts: {
        id: "an internal row id",
        userId: OWNER,
        contactId: "Resend's id for the same person, so that a change reaches the right contact",
        addressCode: "a one-way code of the address, only while no account holds the row",
        syncDueAt: "bookkeeping: when Resend is next told of a change",
        updatedAt: "bookkeeping: when the row last changed",
      },
    },
  }),
  table({
    entity: McpToken,
    key: "mcpTokens",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: [
        "id",
        "name",
        "tokenPrefix",
        "scopes",
        "anonymizeInstitutions",
        "expiresAt",
        "lastUsedAt",
        "totalToolCalls",
        "revokedAt",
        "createdAt",
      ],
      excluded: {
        userId: USER_ID_IN_ENVELOPE,
        tokenHash: "secret: the hash that authenticates the token, never exported",
      },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: {
      kind: "revoke",
      reason: "an agent token reads financial data; a reset must not leave a working one behind",
    },
    valueMap: {
      noUserFacts: "an agent access token and its settings, not a fact about the person's money",
      columns: [
        "id",
        "userId",
        "name",
        "tokenHash",
        "tokenPrefix",
        "scopes",
        "anonymizeInstitutions",
        "expiresAt",
        "lastUsedAt",
        "totalToolCalls",
        "revokedAt",
        "createdAt",
      ],
    },
  }),
  table({
    entity: AiDataAccess,
    key: "aiDataAccess",
    deleteOnErasure: true,
    export: {
      shape: "object",
      columns: ["dataSets", "showPersonalDetails", "version", "createdAt", "updatedAt"],
      excluded: {
        id: "internal row id, never shown in Flump",
        userId: USER_ID_IN_ENVELOPE,
      },
      orderBy: ["createdAt"],
      batchSize: 1,
    },
    reset: {
      kind: "revoke",
      reason:
        "what AI may read; a reset revokes every AI token and withdraws AI consent, so the choices go back to nothing shared",
    },
    valueMap: {
      noUserFacts:
        "the person's choices about what AI may read (data sets and personal details), not a fact about their money",
      columns: [
        "id",
        "userId",
        "dataSets",
        "showPersonalDetails",
        "version",
        "createdAt",
        "updatedAt",
      ],
    },
  }),
  table({
    entity: McpOAuthConnection,
    key: "mcpOAuthConnections",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: [
        "id",
        "clientId",
        "clientName",
        "scopes",
        "lastUsedAt",
        "totalToolCalls",
        "approvedAt",
        "allowProposals",
        "revokedAt",
        "createdAt",
      ],
      excluded: {
        userId: USER_ID_IN_ENVELOPE,
        sessionKey:
          "a hash of the AuthKit authorization id, used only to match tokens to the connection",
        updatedAt: "the version an edit is checked against, not a fact about the connection",
        authorizationEndedAt:
          "whether the sign-in service has been told of the disconnect, which revokedAt records",
      },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: {
      // Not deleted: a token the AI app already holds stays valid until it expires, so a deleted row
      // would be made again on its next call. resetFinancialData revokes every row instead
      // (approved and waiting), which refuses that sign-in for good, then ends it at WorkOS.
      kind: "keep",
      reason:
        "an AI app's connection; a reset revokes it in place (resetFinancialData), since deleting the row would let the app's still-valid sign-in reconnect on its next call",
    },
    valueMap: {
      noUserFacts:
        "an AI app the person connected through Flump sign-in and its use, not a fact about their money",
      columns: [
        "id",
        "userId",
        "clientId",
        "clientName",
        "sessionKey",
        "scopes",
        "lastUsedAt",
        "totalToolCalls",
        "approvedAt",
        "allowProposals",
        "revokedAt",
        "authorizationEndedAt",
        "createdAt",
        "updatedAt",
      ],
    },
  }),
  table({
    entity: IdempotencyKey,
    key: "idempotencyKeys",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: ["id", "routeId", "statusCode", "createdAt"],
      excluded: {
        userId: USER_ID_IN_ENVELOPE,
        key: "a random retry key made by the client, not personal data",
        requestHash: "a hash of a request body, with no meaning outside the server",
        responseBody:
          "a stored copy of a create response; the rows it describes are exported above",
        responseHeaders: "the ETag and Location of a stored create response, operational only",
      },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: {
      kind: "financial-clear",
      reason:
        "stored create responses (BE-09 Idempotency-Key) echo the accounts and amounts a reset removes",
    },
    valueMap: {
      noUserFacts:
        "a stored create response kept so a retried request is not applied twice; the rows it describes are the facts",
      columns: [
        "id",
        "userId",
        "routeId",
        "key",
        "requestHash",
        "statusCode",
        "responseBody",
        "responseHeaders",
        "createdAt",
      ],
    },
  }),
  table({
    entity: RetirementPlan,
    key: "retirementPlan",
    deleteOnErasure: true,
    export: {
      shape: "object",
      columns: [
        "id",
        "retirementAge",
        "planToAge",
        "target",
        "housingOverride",
        "statePensionAge",
        "statePensionAnnualForecastGbp",
        "statePensionQualifyingYears",
        "growthRates",
        "inflationRate",
        "cashSavingsNominalRate",
        "realRentGrowthRate",
        "excludedAccountIds",
        "spendingSteps",
        "finalSalaryPensions",
        "createdAt",
        "updatedAt",
      ],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["id"],
      batchSize: 1,
    },
    reset: {
      kind: "financial-clear",
      reason: "retirement plan targets and assumptions are financial data",
    },
    valueMap: {
      facts: {
        retirementAge: "retirement-plan",
        planToAge: "retirement-plan",
        target: "retirement-plan",
        housingOverride: "retirement-plan",
        statePensionAge: "retirement-plan",
        statePensionAnnualForecastGbp: "retirement-plan",
        statePensionQualifyingYears: "retirement-plan",
        growthRates: "investment-return",
        inflationRate: "retirement-plan",
        cashSavingsNominalRate: "retirement-plan",
        realRentGrowthRate: "retirement-plan",
        excludedAccountIds: "retirement-plan",
        spendingSteps: "retirement-plan",
        finalSalaryPensions: "retirement-plan",
      },
      notFacts: { id: ROW_ID, userId: OWNER, createdAt: WRITTEN_AT, updatedAt: WRITTEN_AT },
    },
  }),
  table({
    entity: FeedbackReport,
    key: "feedbackReports",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: [
        "id",
        "kind",
        "message",
        "source",
        "appVersion",
        "platform",
        "status",
        "githubIssueUrl",
        "trelloCardUrl",
        "createdAt",
        "updatedAt",
      ],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: {
      kind: "keep",
      reason: "a note the person sent to Flump about the app, not financial data",
    },
    valueMap: {
      noUserFacts:
        "notes the person sent about the app (Send feedback) and the owner's triage, not a fact about their money",
      columns: [
        "id",
        "userId",
        "kind",
        "message",
        "source",
        "appVersion",
        "platform",
        "status",
        "githubIssueUrl",
        "trelloCardUrl",
        "createdAt",
        "updatedAt",
      ],
    },
  }),
  table({
    entity: EntitlementGrant,
    key: "entitlementGrants",
    deleteOnErasure: true,
    export: {
      shape: "rows",
      columns: [
        "id",
        "source",
        "plan",
        "providerRef",
        "status",
        "currentPeriodEnd",
        "endedReason",
        "people",
        "purchasedAt",
        "refundDecidedAt",
        "attributedAt",
        "createdAt",
        "updatedAt",
      ],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["id"],
      batchSize: 500,
    },
    reset: {
      kind: "keep",
      reason: "Flump Plus entitlements are not financial data; a reset must not end a paid plan",
    },
    valueMap: {
      facts: {
        source: "plus-entitlement",
        plan: "plus-entitlement",
        providerRef: "plus-entitlement",
        status: "plus-entitlement",
        currentPeriodEnd: "plus-entitlement",
        endedReason: "plus-entitlement",
        people: "plus-entitlement",
        purchasedAt: "plus-entitlement",
        refundDecidedAt: "plus-entitlement",
        attributedAt: "plus-entitlement",
      },
      notFacts: {
        id: ROW_ID,
        userId: OWNER,
        createdAt: WRITTEN_AT,
        updatedAt: WRITTEN_AT,
      },
    },
  }),
  table({
    entity: BillingCustomer,
    key: "billingCustomer",
    deleteOnErasure: true,
    export: {
      shape: "object",
      columns: ["stripeCustomerId", "createdAt"],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["createdAt"],
      batchSize: 100,
    },
    reset: {
      kind: "keep",
      reason: "billing customer record is not financial data; a reset must not unlink a paid plan",
    },
    valueMap: {
      facts: {
        stripeCustomerId: "billing-customer",
      },
      notFacts: {
        userId: OWNER,
        createdAt: WRITTEN_AT,
      },
    },
  }),
  table({
    entity: UserProfile,
    key: "profile",
    deleteOnErasure: true,
    export: {
      shape: "object",
      columns: [
        "id",
        "firstName",
        "lastName",
        "avatarUrl",
        "currency",
        "country",
        "employmentType",
        "annualSalary",
        "payFrequency",
        "payBasis",
        "hourlyRate",
        "usualHoursAWeek",
        "loggedHoursAWeek",
        "payDayAmount",
        "monthlyTakeHome",
        "secondIncomeMonthly",
        "hasRentalIncome",
        "rentalIncomeMonthly",
        "hasMortgage",
        "mortgageType",
        "propertyOwnershipShare",
        "pensionPercent",
        "pensionEmployerPercent",
        "isSalarySacrifice",
        "isSalarySacrificeEmployerNi",
        "setupChecklistCompletedSteps",
        "setupChecklistDismissed",
        "customBudgetCategories",
        "enabledPages",
        "dashboardWidgets",
        "dashboardWidgetOrder",
        "hasResetFinancialData",
        "onboardingCompleted",
        "taxRegion",
        "birthYear",
        "checkInDay",
        "childBenefitChildren",
        "taxPotAccountId",
        "taxPotPaymentsOnAccount",
        "phoneTabs",
        "quickActions",
        "introsSeen",
        "yourYearHidden",
        "yearStartMonth",
        "goalOrder",
        "homeDefaultCharts",
        "homeCharts",
        "homeLayout",
        "clearView",
        "studentLoanPlans",
        "housingStatus",
        "monthlyHousingCost",
        "monthlyOtherOutgoings",
        "lastActiveAt",
        "netWorthCountsProperty",
        "netWorthCountsStudentLoan",
        "netWorthCountsPension",
        "breathingRoomExcludedAccountIds",
        "breathingRoomKeptIncomeIds",
        "breathingRoomTargetMonths",
        "partnerMode",
        "createdAt",
        "updatedAt",
      ],
      excluded: { userId: USER_ID_IN_ENVELOPE },
      orderBy: ["id"],
      batchSize: 1,
    },
    reset: {
      kind: "financial-clear",
      reason:
        "the row stays (name, avatar and preferences are not financial); every financial field is set back to its default",
    },
    valueMap: {
      facts: {
        firstName: "name-and-avatar",
        lastName: "name-and-avatar",
        avatarUrl: "name-and-avatar",
        currency: "currency-and-country",
        country: "currency-and-country",
        employmentType: "employment-type",
        annualSalary: "salary",
        payFrequency: "pay-frequency",
        payBasis: "hourly-pay",
        hourlyRate: "hourly-pay",
        usualHoursAWeek: "hourly-pay",
        loggedHoursAWeek: "hours-log",
        payDayAmount: "pay-day-amount",
        monthlyTakeHome: "typed-take-home",
        secondIncomeMonthly: "second-and-rental-income",
        hasRentalIncome: "second-and-rental-income",
        rentalIncomeMonthly: "second-and-rental-income",
        hasMortgage: "housing-status",
        mortgageType: "housing-status",
        propertyOwnershipShare: "rental-share-for-tax",
        pensionPercent: "pension-rates",
        pensionEmployerPercent: "pension-rates",
        isSalarySacrifice: "pension-rates",
        isSalarySacrificeEmployerNi: "pension-rates",
        setupChecklistCompletedSteps: "setup-checklist",
        setupChecklistDismissed: "setup-checklist",
        customBudgetCategories: "custom-budget-categories",
        enabledPages: "enabled-pages-and-widgets",
        dashboardWidgets: "enabled-pages-and-widgets",
        dashboardWidgetOrder: "enabled-pages-and-widgets",
        taxRegion: "tax-region",
        birthYear: "birth-year",
        checkInDay: "check-in-day",
        childBenefitChildren: "child-benefit-children",
        taxPotAccountId: "tax-pot-account",
        taxPotPaymentsOnAccount: "tax-pot-payments-on-account",
        phoneTabs: "phone-tabs",
        quickActions: "quick-actions",
        yourYearHidden: "your-year-parts",
        yearStartMonth: "year-plan-start",
        goalOrder: "goal-order",
        homeDefaultCharts: "home-charts",
        homeCharts: "home-charts",
        homeLayout: "home-charts",
        clearView: "clear-view",
        studentLoanPlans: "student-loan-plan",
        housingStatus: "housing-status",
        monthlyHousingCost: "housing-cost",
        monthlyOtherOutgoings: "other-outgoings",
        netWorthCountsProperty: "net-worth-choices",
        netWorthCountsStudentLoan: "net-worth-choices",
        netWorthCountsPension: "net-worth-choices",
        breathingRoomExcludedAccountIds: "breathing-room-choices",
        breathingRoomKeptIncomeIds: "breathing-room-choices",
        breathingRoomTargetMonths: "breathing-room-target",
        partnerMode: "partner-mode",
      },
      notFacts: {
        id: ROW_ID,
        userId: OWNER,
        hasResetFinancialData:
          "app state: the person has used reset; profile-view.ts then shows unset pension rates as 0",
        onboardingCompleted: "app state: onboarding has finished, used to route the first visit",
        introsSeen: "app state: which intros for new users have been shown, so each shows once",
        lastActiveAt: "when the person last used the app, for the inactive-account policy",
        createdAt: WRITTEN_AT,
        updatedAt: WRITTEN_AT,
      },
    },
  }),
];

/**
 * The household tables (E34 C3) and who is in a Split costs group. None is an export section: the
 * export names the user's household membership, open invitation and shared account ids in its notes
 * (account-export.service.ts).
 * The erasure closes the person's household (leaveHousehold) before this sweep, so the household
 * rows are already gone, and the shares (E34 C4) with them, by cascade.
 */
export const USER_LINKED_TABLES: ReadonlyArray<UserLinkedTable> = [
  table({
    entity: HouseholdMember,
    userColumn: "userId",
    erasure: "delete-rows",
    export: {
      via: "the export's notes: that the person is in a household, since when, their own sharing choices, the retirement figures kept for the household view, the household's retirement target and its last answer to whose income is higher",
      columns: [
        "joinedAt",
        "sharesRetirementEstimate",
        "sharesIncomeComparison",
        "sharesHousingLine",
        "retirementEstimate",
      ],
      excluded: {
        retirementEstimateAt:
          "when the kept figures were worked out, often the moment the other member opened the household view, so it would show their activity (G4)",
        householdId:
          "an internal id that would only link the person to the other member, never exported",
        userId: USER_ID_IN_ENVELOPE,
        sharesJointSummary:
          "retired with the joint summary (23 December 2026): always false, so it says nothing about the person",
        slot: "which of the two places the person holds, a database cap, not a fact about them; read only to give the household's income comparison answer from the person's side",
      },
    },
    reset: {
      kind: "keep",
      reason:
        "a household is not financial data; a reset leaves the person in it, stops sharing their housing line, and clears the retirement figures kept for the household view but not when they were worked out (stopSharingHousing)",
    },
    valueMap: {
      noUserFacts:
        "who is in which household and whether they share their retirement estimate, an income comparison or their housing line. The kept retirement figures are a copy of what their own saved rows work out to (household-retirement-income in the value map), no new fact about their money",
      columns: [
        "householdId",
        "userId",
        "slot",
        "sharesJointSummary",
        "sharesRetirementEstimate",
        "sharesIncomeComparison",
        "sharesHousingLine",
        "retirementEstimate",
        "retirementEstimateAt",
        "joinedAt",
      ],
    },
  }),
  table({
    entity: HouseholdInvitation,
    userColumn: "inviterUserId",
    erasure: "delete-rows",
    export: {
      via: "the export's notes: when the person's open household invitation link stops working",
      columns: ["expiresAt"],
      excluded: {
        id: "the link's own id, meaningless outside Flump",
        tokenHash: "secret: the hash that identifies the link, never exported",
        inviterUserId: USER_ID_IN_ENVELOPE,
        createdAt: "when the link was made, given by its expiry less 48 hours",
      },
    },
    reset: {
      kind: "keep",
      reason: "an open invitation link is not financial data",
    },
    valueMap: {
      noUserFacts: "an open household invitation link, not a fact about the person's money",
      columns: ["id", "tokenHash", "inviterUserId", "createdAt", "expiresAt"],
    },
  }),
  table({
    entity: HouseholdSharedAccount,
    userColumn: "userId",
    erasure: "delete-rows",
    export: {
      via: "the export's notes: the ids of the person's own accounts they share with their household, the month each sharing began and whether past balances are shared",
      columns: ["accountId", "sharesFrom", "includesPast"],
      excluded: {
        householdId:
          "an internal id that would only link the person to the other member, never exported",
        userId: USER_ID_IN_ENVELOPE,
        shareRef: "a random reference the other member's match points at, never exported",
      },
    },
    reset: {
      kind: "financial-clear",
      reason:
        "a reset deletes the person's accounts, and each share goes with its account (ON DELETE CASCADE)",
    },
    valueMap: {
      noUserFacts:
        "which of the person's own accounts they share with their household and from when, not a fact about the person's money",
      columns: ["householdId", "accountId", "userId", "sharesFrom", "includesPast", "shareRef"],
    },
  }),
  // Erasing the payer takes the row, so the second person's Plus ends with it. Their account and
  // figures are untouched.
  table({
    entity: PlusMember,
    userColumn: "memberUserId",
    secondUserColumn: "payerUserId",
    erasure: "delete-rows",
    export: {
      via: "the export's notes: that somebody else pays for the person's Flump Plus, or that they pay for a second person, since when and until when",
      columns: ["joinedAt", "endsAt"],
      excluded: {
        memberUserId: USER_ID_IN_ENVELOPE,
        payerUserId: "the other person's id: neither person is ever told who the other is",
      },
    },
    reset: { kind: "keep", reason: "who pays for Flump Plus is not financial data" },
    valueMap: {
      facts: { payerUserId: "plus-second-place", endsAt: "plus-second-place" },
      notFacts: { memberUserId: OWNER, joinedAt: WRITTEN_AT },
    },
  }),
  table({
    entity: PlusInvitation,
    userColumn: "payerUserId",
    erasure: "delete-rows",
    export: {
      via: "the export's notes: when the person's open link to their Flump Plus plan for two stops working",
      columns: ["expiresAt"],
      excluded: {
        tokenHash: "secret: the hash that identifies the link, never exported",
        payerUserId: USER_ID_IN_ENVELOPE,
        createdAt: "when the link was made, given by its expiry less 7 days",
      },
    },
    reset: { kind: "keep", reason: "an open invitation link is not financial data" },
    valueMap: {
      noUserFacts: "an open link to a plan for two, not a fact about the person's money",
      columns: ["payerUserId", "tokenHash", "createdAt", "expiresAt"],
    },
  }),
  // Erasing the giver takes the row. Erasing the viewer ends it and clears their address and id.
  table({
    entity: ViewAccess,
    userColumn: "giverUserId",
    secondUserColumn: "viewerUserId",
    keptWithoutSecond:
      "forgetViewedAccess, before the sweep, ends the access and clears the viewer's address and id; the rest is the giver's record of who could see their figures (DPIA view-only access)",
    erasure: "delete-rows",
    export: {
      via: "the export's notes: for access the person gave, the address, who it is, what it shows and its dates; for access they were given, who they are to the other person and its dates",
      columns: [
        "email",
        "kind",
        "parts",
        "taxYears",
        "endsOn",
        "linkExpiresAt",
        "firstLookedOn",
        "lastLookedOn",
        "endedOn",
        "createdAt",
      ],
      excluded: {
        id: ROW_ID,
        giverUserId: USER_ID_IN_ENVELOPE,
        viewerUserId: "the other person's id: neither person is ever given the other's",
        tokenHash: "secret: the hash that identifies the link, never exported",
        updatedAt: WRITTEN_AT,
      },
    },
    reset: {
      kind: "keep",
      reason:
        "a reset ends open access and deletes links nobody opened (stopGivenAccess); the record of who could see the old figures stays 13 months",
    },
    valueMap: {
      noUserFacts:
        "who a person lets look at their figures, at which parts and until when, not a fact about the person's money",
      columns: [
        "id",
        "giverUserId",
        "viewerUserId",
        "email",
        "kind",
        "parts",
        "taxYears",
        "endsOn",
        "tokenHash",
        "linkExpiresAt",
        "firstLookedOn",
        "lastLookedOn",
        "endedOn",
        "createdAt",
        "updatedAt",
      ],
    },
  }),
  table({
    entity: HouseholdSharedBudgetEntry,
    userColumn: "userId",
    erasure: "delete-rows",
    export: {
      via: "the export's notes: the ids of the person's own budget lines they share with their household",
      columns: ["budgetEntryId"],
      excluded: {
        householdId:
          "an internal id that would only link the person to the other member, never exported",
        userId: USER_ID_IN_ENVELOPE,
      },
    },
    reset: {
      kind: "financial-clear",
      reason:
        "a reset deletes the person's budget lines, and each share goes with its line (ON DELETE CASCADE)",
    },
    valueMap: {
      noUserFacts:
        "which of the person's own budget lines they share with their household, not a fact about the person's money",
      columns: ["householdId", "budgetEntryId", "userId"],
    },
  }),
  table({
    entity: HouseholdAccountMatch,
    userColumn: "userId",
    erasure: "delete-rows",
    export: {
      via: "the export's notes: the ids of the person's own accounts they matched to one shared in their household",
      columns: ["accountId"],
      excluded: {
        shareRef: "a reference to the other member's shared account, never exported",
        userId: USER_ID_IN_ENVELOPE,
      },
    },
    reset: {
      kind: "financial-clear",
      reason:
        "a reset deletes the person's accounts, and each match goes with its account (ON DELETE CASCADE)",
    },
    valueMap: {
      noUserFacts:
        "which of the person's own accounts they say is the same as one shared with them, not a fact about the person's money",
      columns: ["accountId", "userId", "shareRef"],
    },
  }),
  // The groups themselves belong to everyone in them, so this link is the only user column. Erasure
  // clears the name too, or deletes the group (forgetSplitCosts, before this sweep).
  table({
    entity: SplitPerson,
    userColumn: "memberUserId",
    erasure: "blank-column",
    export: {
      via: "the export's notes: each group the person is in, their name there, since when, and the costs and payments they are part of",
      columns: ["name", "joinedAt"],
      excluded: {
        id: ROW_ID,
        groupId: "the group's own id, meaningless outside Flump; its name is given instead",
        memberUserId: USER_ID_IN_ENVELOPE,
        createdAt: "when somebody added the name to the group, before the person joined it",
        hasLeft: "whether the group leaves them out of new costs, a setting of the group's",
        updatedAt: WRITTEN_AT,
      },
    },
    reset: {
      kind: "keep",
      reason: "the costs belong to everyone in the group; a person leaves a group to be rid of it",
    },
    valueMap: {
      noUserFacts:
        "who is in which Split costs group; a group's costs belong to the group and never feed the person's own figures",
      columns: [
        "id",
        "groupId",
        "memberUserId",
        "joinedAt",
        "name",
        "hasLeft",
        "createdAt",
        "updatedAt",
      ],
    },
  }),
];

/** Row counts per registry table, for audit events. Counts only, never values. */
export type RemovedCounts = Partial<Record<AccountExportKey, number>>;

/**
 * Entities in ENTITIES that are deliberately not user data, each with the reason. The coverage
 * tests fail on any other entity that has a user-like column (/user|owner/i) or a relation and is
 * not in the registry.
 */
export const NON_USER_ENTITIES: Readonly<Record<string, string>> = {
  AccountDeletionTombstone:
    "proof of erasure: a keyed hash of the user id and timestamps, no user id and no personal data",
  Household:
    "a household's id, creation time, the household's own retirement target (E34 C6, set by either member, no user id) and its last answer to whose income is higher for the Child Benefit charge (a member slot and when, no user id, kept up to 30 days, DPIA 12B); who is in it lives in household_members (a linked table), the export notes the target and the answer for each member, and the household goes on leaving or erasure",
  SplitGroup:
    "a Split costs group's name and currency, shared by everyone in it; who is in it lives in split_people (a linked table), the export notes give the person's groups, and erasure deletes a group nobody else with an account is in",
  SplitCost:
    "a cost in a Split costs group, tied to people in the group and to no user id; the export notes give the ones the person paid or has a part in, and it goes with its group",
  SplitCostPart:
    "one person's part of a Split costs cost, tied to people in the group and to no user id; the export notes give the person's own part, and it goes with its cost",
  SplitPayment:
    "a payment between two people in a Split costs group, with no user id; the export notes give the person's own, and it goes with its group",
  SplitActivity:
    "who in a Split costs group changed what, tied to people in the group and to no user id; it goes with its group and is not exported: it is the group's shared history of its costs and payments, earlier wording and amounts included",
  ExchangeRateDay:
    "average exchange rates for a day, from Frankfurter: a date, currency codes and rates, no user id and nothing about who needed them",
  SplitLink:
    "a Split costs group's share link: its secret (encrypted), the secret's hash and when it was made; it belongs to the group and to no person, goes with the group, and is never exported",
  FeatureState:
    "the rollout state the owner set for an area of Flump: an area key, off, testers or on, and when; no user id (testers are the beta admins)",
  FeatureReview:
    "a review step the owner recorded for an area of Flump: the area, the step, a name as typed, a date, a link and a note; no user id and nothing about any member's money",
  ReceiptObjectDeletion:
    "the queue of receipt objects to delete from storage: an opaque object key and when, no user id; erasure queues the person's objects here so they are deleted after the rows",
  BillingEvent:
    "Stripe and RevenueCat webhook event idempotency log: provider event id, type and timestamp, no user id and no personal data",
  StripeCustomerDeletion:
    "the queue of Stripe customers to cancel and delete after account erasure: a Stripe customer id and retry schedule, no user id",
  RevenueCatCustomerDeletion:
    "the queue of RevenueCat customers to delete after account erasure: RevenueCat knows them by the Flump user id, so it holds that id and a retry schedule, only until RevenueCat says the customer is gone; written by the erasure itself, so never there for a live account and not exported",
  ResendContactDeletion:
    "the queue of contacts to delete from the news list at Resend: a Resend contact id and retry schedule, no user id and no address",
};

/**
 * Tables with no entity that reference a registry table, each erased by an ON DELETE CASCADE from
 * that parent, with the reason they are not exported. The integration test fails on any other
 * foreign key into the registry.
 */
export const CASCADE_ONLY_TABLES: Readonly<Record<string, { parent: string; reason: string }>> = {
  account_home_backfill: {
    parent: "accounts",
    reason:
      "system audit slice 4 migration before-image (the kinds, links and repayment types it filled, and the accounts and history rows it added) kept so each down() can undo it; rows go with the account by ON DELETE CASCADE; not exported, as the accounts and their history are in the export",
  },
  mortgage_repayment_type_backfill: {
    parent: "accounts",
    reason:
      "migration before-image (the repayment types BackfillMortgageRepaymentType copied from the profile to sole residential mortgages) kept 90 days so its down() can undo it; rows go with the account by ON DELETE CASCADE; not exported, as it is a rollback copy and the current repayment types are in the export",
  },
  rent_share_backfill: {
    parent: "budget_entries",
    reason:
      "system audit slice 5 migration before-image (the ownership and share of renters' linked rent lines it set to sole) kept 90 days so its down() can restore them; rows go with the budget line by ON DELETE CASCADE; not exported, as it is a rollback copy and the current lines are in the export",
  },
  invoice_tax_record_category_backfill: {
    parent: "tax_records",
    reason:
      'migration before-image (the ids of the invoice-linked tax records InvoiceTaxRecordCategory moved from "Freelance / Invoice" to self-employed income) kept 90 days so its down() can undo it; rows go with the tax record by ON DELETE CASCADE; not exported, as it is a rollback copy and the current tax records are in the export',
  },
  budget_entry_share_backfill: {
    parent: "budget_entries",
    reason:
      "E34 C1 migration before-image (the ownership and share of budget lines it set to sole with no share) kept 90 days so its down() can restore them; rows go with the budget line by ON DELETE CASCADE; not exported, as it is a rollback copy and the current lines are in the export",
  },
  rental_share_onto_property_backfill: {
    parent: "accounts",
    reason:
      "system audit slice 7 migration before-image (the ownership and share of sole rental Property accounts it set to the profile's share) kept 90 days so its down() can restore them; rows go with the account by ON DELETE CASCADE; not exported, as it is a rollback copy and the current accounts are in the export",
  },
  liability_sign_backfill: {
    parent: "accounts",
    reason:
      "BE-05 migration before-image (old and new balance signs) kept so its down() can restore them; rows go with the account by ON DELETE CASCADE; not exported, as the current balances are in the export",
  },
  pension_rates_backfill: {
    parent: "user_profiles",
    reason:
      "slice 6 migration before-image (the cleared default pension rates) kept 90 days so its down() can restore them; rows go with the profile by ON DELETE CASCADE; not exported, as it is a rollback copy and the current answers are in the export",
  },
  student_loan_plan_backfill: {
    parent: "user_profiles",
    reason:
      "slice 6 migration before-image (the student loan plans copied from accounts) kept 90 days so its down() can restore them; rows go with the profile by ON DELETE CASCADE; not exported, as it is a rollback copy and the current plans are in the export",
  },
  profile_column_drop_backfill: {
    parent: "user_profiles",
    reason:
      "system audit slice 9 before-image of the retired profile columns it drops (each value that differs from the column's default) kept 30 days so each drop's down() can restore it; rows go with the profile by ON DELETE CASCADE and a financial data reset clears them; not exported, as nothing reads these columns and it is a rollback copy",
  },
  paye_salary_record_backfill: {
    parent: "user_profiles",
    reason:
      "slice 6 migration before-image holding the legacy PAYE salary records removed from tax_records (their own fields, never a receipt) kept 90 days so its down() can restore them; rows go with the profile by ON DELETE CASCADE; not exported, as it is a rollback copy and the salary is in the export",
  },
  take_home_salary_backfill: {
    parent: "user_profiles",
    reason:
      "migration before-image (the salaries ClearTakeHomeSalaries cleared, written by the old onboarding as take-home x 12, with the take-home beside them) kept 90 days so its down() can restore them; rows go with the profile by ON DELETE CASCADE; not exported, as it is a rollback copy and the current salary and take-home are in the export",
  },
  reset_pension_zeros_backfill: {
    parent: "user_profiles",
    reason:
      "migration before-image (the 0/0/false pension answers the old financial data reset wrote, cleared by ClearResetPensionZeros) kept 90 days so its down() can restore them; rows go with the profile by ON DELETE CASCADE; not exported, as it is a rollback copy and the current answers are in the export",
  },
};

/**
 * Columns outside the registry that do hold a user id, but only of an account already erased: the
 * erasure writes the row itself, in its own transaction, so that another service's copy is deleted
 * too, and the row goes when that is done. Never written for a live account, so there is nothing to
 * export or reset. Keys are table names.
 */
export const ERASURE_QUEUE_COLUMNS: Readonly<Record<string, { column: string; reason: string }>> = {
  revenuecat_customer_deletions: {
    column: "app_user_id",
    reason:
      "RevenueCat knows a customer only by the Flump user id, so deleting them there needs it; the row goes once RevenueCat says the customer is gone",
  },
};

/**
 * Columns whose names match /user|owner/i but are not links to a user, each with the reason.
 * Keys are `Entity.property` for the unit test; the integration test uses the column names.
 */
export const NOT_USER_LINK_COLUMNS: Readonly<Record<string, { column: string; reason: string }>> = {
  "Account.ownership": {
    column: "ownership",
    reason: "ownership mode ('sole' | 'joint') for E34, not a link to a user",
  },
  "BudgetEntry.ownership": {
    column: "ownership",
    reason: "ownership mode ('sole' | 'joint') for E34, not a link to a user",
  },
  "UserProfile.propertyOwnershipShare": {
    column: "property_ownership_share",
    reason: "the share of a property the person owns, a percentage, not a link to a user",
  },
};
