import { ALL_TAX_CATEGORIES } from "@flump/finance-engine";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ACCOUNT_CATEGORIES } from "../tools/read/common.js";
import { TAX_SOURCES } from "../tools/read/tax-common.js";

export const SCHEMA_RESOURCE_URI = "flump://schema";

const LIABILITY_CATEGORIES = new Set(["debt", "mortgages", "studentLoans"]);

const CATEGORY_MEANING: Record<(typeof ACCOUNT_CATEGORIES)[number], string> = {
  cash: "Current accounts. An overdrawn balance is negative.",
  savings: "Savings accounts and cash ISAs.",
  investments: "Investment accounts, including stocks and shares ISAs.",
  pensions: "Pension pots.",
  debt: "Credit cards, loans, overdraft facilities and money owed.",
  mortgages: "Mortgages.",
  property: "Property value.",
  studentLoans:
    "UK student loans. Income-contingent, so never in debt totals. In net worth and monthly history only when the user's choices count them.",
  childSavings:
    "Savings and investment accounts the user marked as a child's money, Junior ISAs included. The child's, so in no total of the user's own, such as net worth, savings or the ISA allowance.",
  other: "Anything else.",
};

/**
 * The data dictionary: what the stored data means, independent of any user. Contains no user data,
 * so it is the same for every token.
 */
export const SCHEMA_DOCUMENT = {
  schemaVersion: "1",
  currency:
    "Every money figure is in the user's one currency, which each answer names in its currency field, with at most 2 decimal places. Nothing is converted.",
  ids: "Accounts and tax records are named by short opaque ids (acc_..., tax_...) that are stable for one access token. Labels such as 'Saving #2' are generic unless the user has turned on personal details.",
  signConvention:
    "What is owned keeps its real sign (an overdrawn current account is negative). What is owed (debts, mortgages, student loans) is always the amount owed as a positive number, so a falling figure is a smaller debt. Net worth is what is owned minus what is owed, under the user's choices: property values with their mortgages count unless the user turned that off, and student loans and pensions count only if the user turned that on. Other debts, including loans secured on a home, always count. Tools that report net worth list what it leaves out in netWorthLeavesOut.",
  accountCategories: ACCOUNT_CATEGORIES.map((id) => ({
    id,
    isLiability: LIABILITY_CATEGORIES.has(id),
    meaning: CATEGORY_MEANING[id],
  })),
  monthlyHistory: {
    grain:
      "One value per account per calendar month (Europe/London), the balance at month end. A later value for the same month replaces the earlier one.",
    carryForward:
      "A month with no recorded value shows the account's last earlier value, flagged carriedForward. Carried values are worked out when read, never stored.",
    sources: {
      onboarding: "Entered while setting up Flump.",
      manual: "Entered or edited by the user.",
      connected: "Read from a connected bank.",
      backfill:
        "The balance an account was added with, or a figure filled in from earlier records. Not a monthly check-in answer.",
    },
    changes: "Every change is current minus previous, whether the figure went up or down.",
  },
  taxRecords: {
    taxYear:
      "UK tax years run 6 April to 5 April and are written 2025/26. Records are grouped by calendar month, so April belongs wholly to the year that starts in it.",
    frequencies: {
      "one-off": "Counts once, in the month of its date.",
      monthly: "Counts every month from its date to its end date (or indefinitely).",
      annual: "Counts once, in the month of its date, in the tax year containing that date.",
    },
    pensionPayments:
      "A personal_pension record is money the user pays into their own pension. Its amount is what they paid, before the provider's basic rate top-up, so never propose the amount with the top-up. It is not counted as a cost.",
    sources: TAX_SOURCES,
    categories: ALL_TAX_CATEGORIES.map((c) => ({ id: c.id, source: c.source, type: c.type })),
  },
  hoursLog:
    "For hourly pay, the user logs the hours worked in a stretch of days (a week or a month, up to 31 days, already ended, no day logged twice). The logged hours a week are the average over the newest stretches covering about the last 13 weeks; with hourly pay the salary is the hourly rate times those hours times 52.",
  payoffGoals:
    "A paid-off-by month is the month a credit card, loan or mortgage is to be cleared by, one per debt, never on a student loan. The monthly payment it takes clears the whole balance by then at the saved rate, rounded up to a whole amount.",
  tools: {
    get_financial_snapshot: "Current totals, or totals as at a past month (asOfMonth).",
    get_balance_history: "Balances over time by account, category or total.",
    get_data_coverage: "Which months have recorded balances, per account.",
    list_accounts:
      "Accounts with balances and stored terms, with the version stage_changes takes and whether each is bank-connected.",
    list_balances: "Month-end balances in a range, with the id and version stage_changes takes.",
    list_check_ins:
      "Monthly check-ins: the month each covered, whether it was finished and the accounts with a balance for it, and what this month's still needs.",
    list_savings_goals: "Savings goals, with the id and version stage_changes takes.",
    get_budget_summary: "Monthly budget totals.",
    list_budget_entries: "Budget entries as stored, with the id and version stage_changes takes.",
    get_debt_overview:
      "Debts, APRs and minimum payments, and each debt's paid-off-by month with the id and version stage_changes takes.",
    list_tax_records:
      "Tax records and totals for a tax year, with the id and version stage_changes takes.",
    get_tax_year_position: "Income, allowances and tax estimates for a tax year.",
    list_work_log: "Work log entries in a date range, with the id and version stage_changes takes.",
    list_invoices:
      "Invoices with totals, with the id and version stage_changes takes, and the invoicing settings version.",
    get_retirement_picture:
      "Retirement plan estimate in today's prices, State Pension, housing in retirement, and monthly counted-pots series.",
    get_profile_and_plan:
      "The profile's financial details and the retirement plan details, with the versions stage_changes takes.",
    list_hours_log:
      "The hours log for hourly pay in a date range, with the id and version stage_changes takes.",
    list_business:
      "The user's company's costs and recorded payments, with the ids and versions stage_changes takes.",
    get_pay_history: "Each change of the user's pay that Flump has kept, with the month it began.",
    get_tax_allowances:
      "How much of the ISA, Personal Savings and dividend allowances the saved figures use this tax year.",
    get_year_plan:
      "The budget month by month over a year, with the bills due and the months that fall short.",
    get_year_history: "Net worth and each account's change, one calendar year at a time.",
    stage_import:
      "Stages the user's own accounts and month-end balances for them to review and commit in Flump. Never saves anything itself.",
    stage_changes:
      "Stages proposed adds, edits and deletes of the user's records for them to review and save in Flump, on their own or in a batch with accounts and balances. Never saves anything itself.",
    get_import_status:
      "Whether a staged import or change set is waiting for review, saved, undone or expired.",
  },
} as const;

/**
 * The meanings that differ outside the UK: no ISAs. Student loans stay, not called UK ones, as one
 * saved before a move is still counted.
 */
const CATEGORY_MEANING_OUTSIDE_UK: Partial<Record<(typeof ACCOUNT_CATEGORIES)[number], string>> = {
  savings: "Savings accounts.",
  investments: "Investment accounts.",
  studentLoans:
    "Student loans. Never in debt totals. In net worth and monthly history only when the user's choices count them.",
  childSavings:
    "Savings and investment accounts the user marked as a child's money. The child's, so in no total of the user's own, such as net worth or savings.",
};

/** The dictionary without what belongs to UK rules: tax records, the hours log and ISAs. */
function outsideUk() {
  const { taxRecords: _taxRecords, hoursLog: _hoursLog, ...shared } = SCHEMA_DOCUMENT;
  return {
    ...shared,
    ids: shared.ids.replace(
      "Accounts and tax records are named by short opaque ids (acc_..., tax_...)",
      "Accounts are named by short opaque ids (acc_...)",
    ),
    accountCategories: shared.accountCategories.map((c) => ({
      ...c,
      meaning: CATEGORY_MEANING_OUTSIDE_UK[c.id] ?? c.meaning,
    })),
  };
}

/**
 * The dictionary as one caller sees it: tools the host hides from this caller are left out of
 * `tools`, so the resource never names a tool that tools/list does not offer. Outside the UK
 * (`ukRules` false) it does not describe the records only those tools hold.
 */
export function schemaDocumentFor(isToolAvailable?: (toolName: string) => boolean, ukRules = true) {
  const document = ukRules ? SCHEMA_DOCUMENT : outsideUk();
  if (!isToolAvailable) {
    return document;
  }
  return {
    ...document,
    tools: Object.fromEntries(
      Object.entries(SCHEMA_DOCUMENT.tools).filter(([name]) => isToolAvailable(name)),
    ),
  };
}

export function registerSchemaResource(
  server: McpServer,
  isToolAvailable?: (toolName: string) => boolean,
  ukRules = true,
) {
  const text = JSON.stringify(schemaDocumentFor(isToolAvailable, ukRules));
  server.registerResource(
    "schema",
    SCHEMA_RESOURCE_URI,
    {
      title: "Flump data dictionary",
      description: ukRules
        ? "What Flump's data means: account categories, the sign convention for what is owed, monthly history and carry-forward, and tax-record categories. Contains no user data."
        : "What Flump's data means: account categories, the sign convention for what is owed, and monthly history and carry-forward. Contains no user data.",
      mimeType: "application/json",
    },
    async (uri) => ({
      contents: [{ uri: uri.href, mimeType: "application/json", text }],
    }),
  );
}
