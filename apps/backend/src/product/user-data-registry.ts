import type { AccountExportKey } from "@flump/api-contract";
import type { ObjectLiteral } from "typeorm";
import { AUDIT_EVENTS, CONSENTS } from "../audit/user-data";
import { IDEMPOTENCY_KEYS } from "../contract/user-data";
import { FEEDBACK_REPORTS } from "../feedback/user-data";
import { SIGN_UP_ADVERT } from "../modules/adverts/user-data";
import {
  AGENT_AUDIT_EVENTS,
  AI_DATA_ACCESS,
  MCP_OAUTH_CONNECTIONS,
  MCP_SIGN_IN_APPROVALS,
  MCP_TOKENS,
} from "../modules/ai-data-access/user-data";
import { ASK_ANSWERS, ASK_USAGE } from "../modules/ask/user-data";
import { BANK_CONNECTIONS, BANK_OAUTH_STATES } from "../modules/banking/user-data";
import { PLUS_MEMBERS, PLUS_INVITATIONS } from "../modules/billing/plus-sharing.user-data";
import { ENTITLEMENT_GRANTS, BILLING_CUSTOMER, PLUS_EMAILS } from "../modules/billing/user-data";
import { BUDGET_ENTRIES } from "../modules/budget/user-data";
import {
  BUSINESS_PAYMENTS,
  BUSINESS_COSTS,
  BUSINESS_DATES,
  BUSINESS_MONEY_IN,
  BUSINESS_MEMBERS,
  BUSINESSES,
} from "../modules/business/user-data";
import {
  CHECK_IN_REMINDER_CONSENT,
  CHECK_IN_REMINDER_SENDS,
} from "../modules/check-in-reminders/user-data";
import {
  TRANSACTIONS,
  ACCOUNT_GOALS,
  ACCOUNT_DETAILS,
  ACCOUNTS,
} from "../modules/finance/user-data";
import {
  HOUSEHOLD_MEMBERS,
  HOUSEHOLD_INVITATIONS,
  HOUSEHOLD_SHARED_ACCOUNTS,
  HOUSEHOLD_SHARED_BUDGET_ENTRIES,
  HOUSEHOLD_ACCOUNT_MATCHES,
} from "../modules/household/user-data";
import { IMPORT_BATCHES } from "../modules/imports/user-data";
import {
  WORK_TIMERS,
  WORK_LOG_ENTRIES,
  INVOICES,
  INVOICING_SETTINGS,
} from "../modules/invoicing/user-data";
import { LEGAL_NOTICES, TERMS_ACCEPTANCES } from "../modules/legal-notices/user-data";
import { NEWS_EMAILS } from "../modules/news-emails/user-data";
import { PLANS } from "../modules/plans/user-data";
import { PAY_HOURS, PAY_HISTORY, USER_PROFILE } from "../modules/profile/user-data";
import { RECEIPT_READS } from "../modules/receipt-reading/user-data";
import { RETIREMENT_PLAN } from "../modules/retirement/user-data";
import { SNAPSHOT_CHECKINS } from "../modules/snapshots/user-data";
import { SPLIT_PEOPLE } from "../modules/split-costs/user-data";
import { TAX_RECORDS } from "../modules/tax/user-data";
import { VIEW_ACCESS } from "../modules/view-access/user-data";
import type { UserDataTable, UserLinkedTable } from "../user-data/user-data";

/**
 * Every entity that carries a user id, with its delete, export and reset handling. The order is the
 * deletion order: children before parents (account_details references import_batches; history and
 * transactions belong to accounts), the profile last.
 *
 * user-data-registry.spec.ts fails when an entity in ENTITIES has a user id column and no entry
 * here, or when an entry does not classify one of its columns as exported or excluded.
 */
export const USER_DATA_REGISTRY: ReadonlyArray<
  UserDataTable<ObjectLiteral, string, AccountExportKey>
> = [
  TRANSACTIONS,
  ACCOUNT_GOALS,
  ACCOUNT_DETAILS,
  SNAPSHOT_CHECKINS,
  IMPORT_BATCHES,
  ACCOUNTS,
  BANK_CONNECTIONS,
  BANK_OAUTH_STATES,
  BUDGET_ENTRIES,
  PLANS,
  PAY_HOURS,
  PAY_HISTORY,
  WORK_TIMERS,
  WORK_LOG_ENTRIES,
  INVOICES,
  // Payments, then costs, then dates and money in, then the business they all belong to: the foreign
  // keys go that way, and whose the others are is read from the business.
  BUSINESS_PAYMENTS,
  BUSINESS_COSTS,
  BUSINESS_DATES,
  BUSINESS_MONEY_IN,
  BUSINESSES,
  INVOICING_SETTINGS,
  TAX_RECORDS,
  AGENT_AUDIT_EVENTS,
  ASK_ANSWERS,
  ASK_USAGE,
  RECEIPT_READS,
  AUDIT_EVENTS,
  CONSENTS,
  TERMS_ACCEPTANCES,
  LEGAL_NOTICES,
  CHECK_IN_REMINDER_CONSENT,
  CHECK_IN_REMINDER_SENDS,
  PLUS_EMAILS,
  NEWS_EMAILS,
  SIGN_UP_ADVERT,
  MCP_TOKENS,
  AI_DATA_ACCESS,
  MCP_OAUTH_CONNECTIONS,
  MCP_SIGN_IN_APPROVALS,
  IDEMPOTENCY_KEYS,
  RETIREMENT_PLAN,
  FEEDBACK_REPORTS,
  ENTITLEMENT_GRANTS,
  BILLING_CUSTOMER,
  USER_PROFILE,
];

/**
 * The household tables (E34 C3) and who is in a Split costs group. None is an export section: the
 * export names the user's household membership, open invitation and shared account ids in its notes
 * (account-export.service.ts).
 * The erasure closes the person's household (leaveHousehold) before this sweep, so the household
 * rows are already gone, and the shares (E34 C4) with them, by cascade.
 */
export const USER_LINKED_TABLES: ReadonlyArray<UserLinkedTable> = [
  HOUSEHOLD_MEMBERS,
  HOUSEHOLD_INVITATIONS,
  HOUSEHOLD_SHARED_ACCOUNTS,
  PLUS_MEMBERS,
  PLUS_INVITATIONS,
  VIEW_ACCESS,
  HOUSEHOLD_SHARED_BUDGET_ENTRIES,
  HOUSEHOLD_ACCOUNT_MATCHES,
  SPLIT_PEOPLE,
  BUSINESS_MEMBERS,
];

/**
 * Entities in ENTITIES that are deliberately not user data, each with the reason. The coverage
 * tests fail on any other entity that has a user-like column (/user|owner/i) or a relation and is
 * not in the registry.
 */
export const NON_USER_ENTITIES: Readonly<Record<string, string>> = {
  AccountDeletionTombstone:
    "proof of erasure: a keyed hash of the user id and timestamps, no user id and no personal data",
  Household:
    "a household's id, creation time, the household's own retirement target (E34 C6, set by either member, no user id) and its last answer to whose income is higher for the Child Benefit charge (a member slot and when, no user id, kept up to 30 days, DPIA 12B); who is in it lives in a linked table of its own, the export notes the target and the answer for each member, and the household goes on leaving or erasure",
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
  McpSignInPerson:
    "the made-up people AI app sign-ins are finished as at the sign-in service, until they are deleted there: a random id and when, no user id and no address; the row that ties an id to a person is an approval or a connection, and both go with the account",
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
  "Business.ownerName": {
    column: "owner_name",
    reason:
      "the owner's name as they typed it for the others in the business, not a link to a user",
  },
  "UserProfile.propertyOwnershipShare": {
    column: "property_ownership_share",
    reason: "the share of a property the person owns, a percentage, not a link to a user",
  },
};
