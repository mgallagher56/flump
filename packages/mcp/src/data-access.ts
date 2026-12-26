import {
  AI_DATA_SET_NAME,
  AI_DATA_SETS,
  AI_DATA_SETS_WITH_CHANGES,
  AI_EXPORT_DATA_SETS,
  CHANGE_KIND_DATA_SET,
} from "@flump/api-contract";
import type { AiDataSet, ChangeKind } from "@flump/api-contract";
import type { AccountCategory, BudgetRowLink, HousingPayment } from "@flump/finance-engine";

/**
 * AI data access (owner, 20 Dec 2026): what the user lets AI read. Read per request by the host
 * and passed to `createFlumpMcpServer`, so a data set switched off is gone from the next request.
 *
 * - `dataSets`: the sets the user has turned on. A tool whose set is off is not registered (it is
 *   missing from tools/list and the schema resource), and stage_changes refuses its kinds.
 * - `showPersonalDetails`: names and the user's own text (account and institution names, business
 *   names, what a business pays for and to whom, budget
 *   entry names, tax record names, work log descriptions, client names on invoices and work log entries, savings goal
 *   purposes) are sent only when true. Client email and postal address, free-text notes and
 *   receipts are never sent, whatever this says.
 */
export interface McpDataAccess {
  dataSets: ReadonlyArray<AiDataSet>;
  showPersonalDetails: boolean;
}

/** Nothing shared and personal details hidden: the default for anyone who has not chosen. */
export const NO_DATA_ACCESS: McpDataAccess = Object.freeze({
  dataSets: Object.freeze([]) as ReadonlyArray<AiDataSet>,
  showPersonalDetails: false,
});

/** Every set on, personal details as given. */
export function allDataSets(showPersonalDetails: boolean): McpDataAccess {
  return { dataSets: [...AI_DATA_SETS], showPersonalDetails };
}

export function localDataSets(showPersonalDetails: boolean): McpDataAccess {
  return { dataSets: AI_EXPORT_DATA_SETS, showPersonalDetails };
}

/**
 * A tool that reads one data set, or the staging tools, which serve every set that can take a
 * change and stay while at least one of those is on.
 */
export type ToolDataSet = AiDataSet | "anySetWithChanges";

/**
 * The data set each tool reads, by tool name. Every registered tool must have an entry (the
 * server refuses to start otherwise, and data-access.test.ts checks every tool): a tool with no
 * entry would read data the user has not chosen to share.
 *
 * A set is a page of Flump: a tool reads the figures that page shows. Where a tool also returns
 * figures from another page, it nulls them while that set is off and says so in missing[]:
 * get_financial_snapshot (the budget figures) and get_profile_and_plan (the retirement plan).
 */
export const MCP_TOOL_DATA_SETS = {
  get_financial_snapshot: "accounts",
  get_balance_history: "accounts",
  get_data_coverage: "accounts",
  list_accounts: "accounts",
  list_balances: "accounts",
  // When each monthly check-in happened and the accounts its month holds balances for.
  list_check_ins: "accounts",
  list_savings_goals: "savingsGoals",
  get_budget_summary: "budget",
  list_budget_entries: "budget",
  get_debt_overview: "debt",
  list_tax_records: "selfAssessment",
  get_tax_year_position: "selfAssessment",
  list_work_log: "workLog",
  list_invoices: "workLog",
  get_retirement_picture: "retirement",
  get_profile_and_plan: "profile",
  // The hours log sets the logged hours average, and for hourly pay the salary, on the Pay page.
  list_hours_log: "profile",
  get_pay_history: "profile",
  list_business: "business",
  get_tax_allowances: "accounts",
  get_year_plan: "budget",
  get_year_history: "accounts",
  // stage_import adds accounts and month-end balances.
  stage_import: "accounts",
  // Each change kind is checked against its own set (CHANGE_KIND_DATA_SET).
  stage_changes: "anySetWithChanges",
  get_import_status: "anySetWithChanges",
} as const satisfies Readonly<Record<string, ToolDataSet>>;

/**
 * The tools whose figures or records rest on Flump's UK rules: tax, the retirement plan and State
 * Pension, and the hours log that sets a salary. Not registered for a person in a country where
 * those rules do not apply (`ukRules` false), so stage_changes refuses their kinds too.
 */
const UK_RULES_TOOLS: ReadonlySet<string> = new Set([
  "list_tax_records",
  "get_tax_year_position",
  "get_retirement_picture",
  "list_hours_log",
  "get_tax_allowances",
] satisfies ReadonlyArray<keyof typeof MCP_TOOL_DATA_SETS>);

/** Whether a tool needs Flump's UK rules to mean anything. */
export function isUkRulesTool(toolName: string): boolean {
  return UK_RULES_TOOLS.has(toolName);
}

/**
 * The import prompts drive stage_import (accounts and balances). Setting up from a spreadsheet
 * starts with accounts and balances too; each change it then proposes is checked against its own
 * set by stage_changes. Logging work proposes work log entries.
 */
export const MCP_PROMPT_DATA_SETS = {
  "import-spreadsheet": "accounts",
  "monthly-check-in": "accounts",
  "set-up-from-spreadsheet": "accounts",
  "log-work": "workLog",
} as const satisfies Readonly<Record<string, AiDataSet>>;

const TOOL_SETS = new Map<string, ToolDataSet>(Object.entries(MCP_TOOL_DATA_SETS));
const PROMPT_SETS = new Map<string, AiDataSet>(Object.entries(MCP_PROMPT_DATA_SETS));

export function isDataSetOn(access: McpDataAccess, set: AiDataSet): boolean {
  return access.dataSets.includes(set);
}

/** The data set a tool reads, or undefined for a tool with no entry (denied). */
export function toolDataSet(toolName: string): ToolDataSet | undefined {
  return TOOL_SETS.get(toolName);
}

/** Whether a tool may be registered for this access. A tool with no entry never is (fail closed). */
export function isToolInDataAccess(access: McpDataAccess, toolName: string): boolean {
  const set = TOOL_SETS.get(toolName);
  if (set === undefined) {
    return false;
  }
  if (set === "anySetWithChanges") {
    return AI_DATA_SETS_WITH_CHANGES.some((s) => isDataSetOn(access, s));
  }
  return isDataSetOn(access, set);
}

/** Whether a prompt may be registered for this access. A prompt with no entry never is. */
export function isPromptInDataAccess(access: McpDataAccess, promptName: string): boolean {
  const set = PROMPT_SETS.get(promptName);
  return set !== undefined && isDataSetOn(access, set);
}

/** The data set a change kind writes to. */
export function changeKindDataSet(kind: ChangeKind): AiDataSet {
  return CHANGE_KIND_DATA_SET[kind];
}

/**
 * The missing[] entry a tool adds when it nulls figures from a data set the user has not shared.
 * It names the set and says where the user can turn it on; it never presses them to.
 */
export function notSharedMissing(set: AiDataSet, field: string) {
  const name = AI_DATA_SET_NAME[set];
  return {
    field,
    why: `The user has not shared "${name}" with AI, so these figures are left out.`,
    askUser: `Would you like to share "${name}" with AI? You can turn it on in Flump, in Connect AI under "What AI can use".`,
  };
}

/**
 * Where the budget's housing payment was read, and whether it was estimated from a mortgage's
 * rate. Null when no payment is known.
 */
export type HousingSource = Partial<Pick<HousingPayment, "source" | "paymentEstimated">> | null;

/**
 * The sets a budget line's figure is read from, beyond the budget itself. `link` is what the line
 * (or a saved figure offered for the budget) is linked to; a line with no link holds an amount the
 * user typed into the budget, so it needs nothing more.
 * - take-home pay reads the saved salary or take-home pay ("Income and profile details");
 * - housing reads the mortgage accounts, or the rent or household contribution saved in the
 *   profile. With no source known, both are needed (fail closed). A mortgage payment nobody saved
 *   is estimated from the mortgage's rate, which could be worked back from it with the balance and
 *   term, so it needs "Debt details" too;
 * - a savings line reads its account's monthly saving;
 * - a debt line reads its debt's monthly payment.
 */
export function budgetLinkDataSets(
  link: BudgetRowLink | null | undefined,
  housing: HousingSource,
): ReadonlyArray<AiDataSet> {
  switch (link) {
    case undefined:
    case null:
      return [];
    case "take_home":
      return ["profile"];
    case "housing":
      return [
        ...(housing?.source ? [housing.source] : (["accounts", "profile"] as const)),
        ...(housing?.paymentEstimated ? (["debt"] as const) : []),
      ];
    case "savings":
      return ["accounts"];
    case "debt":
      return ["debt"];
  }
}

/**
 * Whether an account's saved rate is what borrowing costs, so "Debt details" rather than
 * "Accounts and net worth": debts, mortgages, student loans, and a current account, whose rate is
 * its arranged overdraft's. Balances always belong to the accounts.
 */
export function isBorrowingRate(category: AccountCategory): boolean {
  switch (category) {
    case "cash":
    case "debt":
    case "mortgages":
    case "studentLoans":
      return true;
    default:
      return false;
  }
}

/** Whether a set is on for this call. A context with no data access reads as nothing shared. */
export function dataSetOn(ctx: { dataAccess?: McpDataAccess }, set: AiDataSet): boolean {
  return ctx.dataAccess !== undefined && isDataSetOn(ctx.dataAccess, set);
}

export const GOAL_ORDER_DATA_SETS = [
  "savingsGoals",
  "debt",
] as const satisfies ReadonlyArray<AiDataSet>;
