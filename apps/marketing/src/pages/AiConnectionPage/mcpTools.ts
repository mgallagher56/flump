/**
 * The tools Flump MCP registers today, in the order `packages/mcp/src/server.ts` lists them
 * (`READ_TOOLS`, `WRITE_TOOLS`). `AiConnectionPage.test.tsx` reads the tool names from
 * the `packages/mcp` source and fails if this list drifts from it.
 */
type McpToolKind = "read" | "stage";

export interface McpToolEntry {
  name: string;
  kind: McpToolKind;
  description: string;
}

export const MCP_TOOLS: ReadonlyArray<McpToolEntry> = [
  {
    name: "get_financial_snapshot",
    kind: "read",
    description:
      "A summary of your saved figures: net worth, cash, investments, pensions and debts. It adds what is left over each month and your breathing room when you have a budget. Anything you have not recorded is reported as not set, never guessed.",
  },
  {
    name: "get_balance_history",
    kind: "read",
    description:
      "Month-end balances recorded in Flump between two months, per account, per category or as a net worth total. Not yet available in the local preview.",
  },
  {
    name: "get_data_coverage",
    kind: "read",
    description:
      "Shows which months have a recorded balance for each account, and where the gaps are. Not yet available in the local preview.",
  },
  {
    name: "list_accounts",
    kind: "read",
    description:
      "Lists your saved accounts with a generic label, category and balance. Mortgages show the remaining term and fixed-rate end date when you have recorded them.",
  },
  {
    name: "list_balances",
    kind: "read",
    description:
      "The month-end balances you have recorded for your accounts over a range of months, and how each was recorded.",
  },
  {
    name: "list_check_ins",
    kind: "read",
    description:
      "Your monthly check-ins: the month each covered, whether you finished it, and how many accounts have a balance for that month. No notes are sent.",
  },
  {
    name: "list_savings_goals",
    kind: "read",
    description:
      "Your savings goals: the account, target amount and target date. What a goal is for is sent only with full read access.",
  },
  {
    name: "get_budget_summary",
    kind: "read",
    description:
      "Monthly totals from your budget entries: income, essential and flexible spending, what is left over, and spending by category. Weekly and yearly entries are converted to monthly.",
  },
  {
    name: "list_budget_entries",
    kind: "read",
    description:
      "Your budget entries as you saved them: name, category, amount, how often and your share. Notes are never sent.",
  },
  {
    name: "get_debt_overview",
    kind: "read",
    description:
      "Your debts with balance, APR and minimum payment, plus overdraft, mortgage and student loan totals. It also reads any paid-off-by month you set and the monthly payment the Debt page says it takes. An APR you have not recorded is reported as unknown, not guessed.",
  },
  {
    name: "list_tax_records",
    kind: "read",
    description:
      "The income and expense records you keep for a UK tax year, with totals by source and a month-by-month or per-category breakdown.",
  },
  {
    name: "get_tax_year_position",
    kind: "read",
    description:
      "Your UK tax position for a tax year, from your saved salary and tax records. It shows income by source and the Income Tax bands for your region. It also shows Class 4 National Insurance on self-employed profit and where income sits against the Personal Allowance taper.",
  },
  {
    name: "list_work_log",
    kind: "read",
    description:
      "Your self-employed work log entries between two dates: date, hours, rate, amount and whether each is on an invoice. Client names and notes are never sent.",
  },
  {
    name: "list_invoices",
    kind: "read",
    description:
      "Your invoices: number, status, dates, VAT rate, totals and the work log entries on each. Client names are sent only with full read access. Client email addresses, postal addresses and notes are never sent.",
  },
  {
    name: "get_retirement_picture",
    kind: "read",
    description:
      "Your estimated yearly retirement income in today's prices from counted accounts, State Pension details, and saved housing details, beside your own yearly target.",
  },
  {
    name: "get_profile_and_plan",
    kind: "read",
    description:
      "The financial details saved in your profile, such as your year of birth, salary, other and rental income, pension contributions and tax region. It also reads your student loan plan, housing costs, whether you have a mortgage and your retirement plan details, including the accounts it leaves out. Your name, email and other settings are never sent.",
  },
  {
    name: "list_hours_log",
    kind: "read",
    description:
      "The hours you logged for hourly pay on the Pay page, with the dates and hours of each week or month, and your logged hours a week.",
  },
  {
    name: "stage_import",
    kind: "stage",
    description:
      "Stages your own account list and month-end balances as an import for you to review. It saves nothing: you check and confirm the import in Flump.",
  },
  {
    name: "stage_changes",
    kind: "stage",
    description:
      "Proposes adding, changing or deleting your work log entries, Self Assessment records, budget entries, draft invoices, month-end balances, savings goals, logged hours and paid-off-by months, changes to your accounts, invoicing settings, retirement plan and the financial details in your profile, and deleting accounts, for you to review. It saves nothing: you tick the changes and save them in Flump, and you confirm any delete yourself. It cannot change your name, email or picture, rename an account, delete a bank-connected account, or issue, send, mark paid or void an invoice.",
  },
  {
    name: "get_import_status",
    kind: "stage",
    description:
      "Shows whether a staged import is waiting for you, confirmed, undone or expired. It cannot confirm anything.",
  },
];
