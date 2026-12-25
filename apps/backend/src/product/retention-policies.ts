import { AUDIT_EVENTS_POLICY } from "../audit/retention-policies";
import { IDEMPOTENCY_KEYS_POLICY } from "../contract/retention-policies";
import { FEEDBACK_REPORTS_POLICY } from "../feedback/retention-policies";
import type { RetentionPolicy } from "../jobs/retention-policy";
import {
  AGENT_AUDIT_EVENTS_POLICY,
  MCP_TOKENS_CLOSED_POLICY,
  MCP_OAUTH_CONNECTIONS_DISCONNECTED_POLICY,
  MCP_SIGN_IN_APPROVALS_POLICY,
} from "../modules/ai-data-access/retention-policies";
import {
  ASK_USAGE_POLICY,
  ASK_USAGE_STALE_PENDING_POLICY,
} from "../modules/ask/retention-policies";
import { BANK_OAUTH_STATES_POLICY } from "../modules/banking/retention-policies";
import {
  PLUS_INVITATIONS_EXPIRED_POLICY,
  PLUS_MEMBERS_ENDED_POLICY,
} from "../modules/billing/plus-sharing.retention-policies";
import { BUSINESS_INVITATIONS_EXPIRED_POLICY } from "../modules/business/retention-policies";
import { HOUSEHOLD_INVITATIONS_EXPIRED_POLICY } from "../modules/household/retention-policies";
import {
  IMPORT_BATCHES_POLICY,
  IMPORT_BATCHES_STAGED_EXPIRED_POLICY,
} from "../modules/imports/retention-policies";
import { ACCOUNT_DELETION_TOMBSTONES_POLICY } from "../modules/privacy/retention-policies";
import {
  RECEIPT_READS_POLICY,
  RECEIPT_READS_STALE_PENDING_POLICY,
} from "../modules/receipt-reading/retention-policies";
import { SIGN_IN_CODES_EXPIRED_POLICY } from "../modules/sign-in/retention-policies";
import {
  VIEW_ACCESSES_LINKS_EXPIRED_POLICY,
  VIEW_ACCESSES_ENDED_POLICY,
} from "../modules/view-access/retention-policies";
import { RATE_LIMIT_BUCKETS_EXPIRED_POLICY } from "../security/retention-policies";

/**
 * Ruling D4: audit records 13 months, import batches 30 days, inactive accounts 24 months.
 * Feedback notes 12 months (owner, 11 Dec 2026).
 *
 * Each feature keeps the policies for its own tables in `retention-policies.ts`. The before-images of
 * migrations belong to no feature and are written here.
 */
export const FLUMP_RETENTION_POLICIES: ReadonlyArray<RetentionPolicy> = [
  AUDIT_EVENTS_POLICY,
  AGENT_AUDIT_EVENTS_POLICY,
  ASK_USAGE_POLICY,
  ASK_USAGE_STALE_PENDING_POLICY,
  RECEIPT_READS_POLICY,
  RECEIPT_READS_STALE_PENDING_POLICY,
  IMPORT_BATCHES_POLICY,
  IMPORT_BATCHES_STAGED_EXPIRED_POLICY,
  MCP_TOKENS_CLOSED_POLICY,
  MCP_OAUTH_CONNECTIONS_DISCONNECTED_POLICY,
  MCP_SIGN_IN_APPROVALS_POLICY,
  BANK_OAUTH_STATES_POLICY,
  IDEMPOTENCY_KEYS_POLICY,
  HOUSEHOLD_INVITATIONS_EXPIRED_POLICY,
  PLUS_INVITATIONS_EXPIRED_POLICY,
  BUSINESS_INVITATIONS_EXPIRED_POLICY,
  PLUS_MEMBERS_ENDED_POLICY,
  VIEW_ACCESSES_LINKS_EXPIRED_POLICY,
  VIEW_ACCESSES_ENDED_POLICY,
  FEEDBACK_REPORTS_POLICY,
  ACCOUNT_DELETION_TOMBSTONES_POLICY,
  {
    name: "liability_sign_backfill",
    table: "liability_sign_backfill",
    where: `"backfilled_at" < $1::timestamptz - interval '90 days'`,
    reason:
      "BE-05 before-image, kept 90 days so the migration can be rolled back; after that its down() restores nothing",
  },
  {
    name: "pension_rates_backfill",
    table: "pension_rates_backfill",
    where: `"backfilled_at" < $1::timestamptz - interval '90 days'`,
    reason:
      "slice 6 migration before-image, kept 90 days so the migration can be rolled back; after that its down() restores nothing",
  },
  {
    name: "student_loan_plan_backfill",
    table: "student_loan_plan_backfill",
    where: `"backfilled_at" < $1::timestamptz - interval '90 days'`,
    reason:
      "slice 6 migration before-image, kept 90 days so the migration can be rolled back; after that its down() restores nothing",
  },
  {
    name: "paye_salary_record_backfill",
    table: "paye_salary_record_backfill",
    where: `"backfilled_at" < $1::timestamptz - interval '90 days'`,
    reason:
      "slice 6 migration before-image, kept 90 days so the migration can be rolled back; after that its down() restores nothing",
  },
  {
    name: "account_home_backfill",
    table: "account_home_backfill",
    where: `"backfilled_at" < $1::timestamptz - interval '90 days'`,
    reason:
      "system audit slice 4 before-image, kept 90 days so its migrations can be rolled back; after that their down() undoes nothing",
  },
  {
    name: "mortgage_repayment_type_backfill",
    table: "mortgage_repayment_type_backfill",
    where: `"backfilled_at" < $1::timestamptz - interval '90 days'`,
    reason:
      "before-image of the repayment types copied to sole residential mortgages, kept 90 days so the migration can be rolled back; after that its down() restores nothing",
  },
  {
    name: "take_home_salary_backfill",
    table: "take_home_salary_backfill",
    where: `"backfilled_at" < $1::timestamptz - interval '90 days'`,
    reason:
      "before-image of the salaries cleared because the old onboarding wrote them as take-home x 12, kept 90 days so the migration can be rolled back; after that its down() restores nothing",
  },
  {
    name: "reset_pension_zeros_backfill",
    table: "reset_pension_zeros_backfill",
    where: `"backfilled_at" < $1::timestamptz - interval '90 days'`,
    reason:
      "before-image of the pension zeros the old financial data reset wrote, kept 90 days so the migration can be rolled back; after that its down() restores nothing",
  },
  {
    name: "rent_share_backfill",
    table: "rent_share_backfill",
    where: `"backfilled_at" < $1::timestamptz - interval '90 days'`,
    reason:
      "system audit slice 5 before-image, kept 90 days so its migration can be rolled back; after that its down() restores nothing",
  },
  {
    name: "profile_column_drop_backfill",
    table: "profile_column_drop_backfill",
    where: `"backfilled_at" < $1::timestamptz - interval '30 days'`,
    reason:
      "system audit slice 9 column-drop before-image, kept 30 days (the plan's rollback window); after that each drop's down() re-adds its column with the default only",
  },
  {
    name: "rental_share_onto_property_backfill",
    table: "rental_share_onto_property_backfill",
    where: `"backfilled_at" < $1::timestamptz - interval '90 days'`,
    reason:
      "system audit slice 7 before-image, kept 90 days so its migration can be rolled back; after that its down() restores nothing",
  },
  {
    name: "budget_entry_share_backfill",
    table: "budget_entry_share_backfill",
    where: `"backfilled_at" < $1::timestamptz - interval '90 days'`,
    reason:
      "E34 C1 one-home share before-image, kept 90 days so its migration can be rolled back; after that its down() restores nothing",
  },
  {
    name: "invoice_tax_record_category_backfill",
    table: "invoice_tax_record_category_backfill",
    where: `"backfilled_at" < $1::timestamptz - interval '90 days'`,
    reason:
      "before-image of the invoice-linked tax records moved to self-employed income, kept 90 days so the migration can be rolled back; after that its down() restores nothing",
  },
  SIGN_IN_CODES_EXPIRED_POLICY,
  RATE_LIMIT_BUCKETS_EXPIRED_POLICY,
];
