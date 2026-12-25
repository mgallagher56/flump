import type { ViewAccessDto, ViewAccessFiguresDto } from "@flump/api-contract";
import { selectViewAccessFigures } from "@flump/finance-engine/view-access";

const TODAY = new Date("2026-12-25T12:00:00Z");

const account = (id: string, name: string, type: string, balance: number, more: object = {}) => ({
  id,
  name,
  type,
  balance,
  ...more,
});
const entry = (id: string, category: string, name: string, amount: number, isIncome = false) => ({
  id,
  category,
  name,
  amount,
  frequency: "monthly",
  isIncome,
  isEssential: ["mortgage", "food", "bills"].includes(id),
});
const record = (
  id: string,
  source: "self-employed",
  type: "income" | "expense",
  category: string,
  name: string,
  amount: number,
  date = "2026-06-01",
) => ({
  id,
  source,
  type,
  category,
  name,
  amount,
  frequency: "one-off" as const,
  date,
  endDate: null,
  notes: null,
});

const ROWS: Parameters<typeof selectViewAccessFigures>[0] = {
  today: TODAY,
  profile: {
    employmentType: "employed",
    annualSalary: 48_000,
    taxRegion: "ENGLAND",
    pensionPercent: 5,
    pensionEmployerPercent: 3,
    isSalarySacrifice: false,
    studentLoanPlan: "none",
  },
  accounts: [
    account("cash", "Rainy day savings", "Saving", 6200),
    account("joint", "Joint account", "Current", 1200, { ownership: "joint", sharePercent: 50 }),
    account("home", "Home", "Property", 240_000),
    account("pension", "Workplace pension", "Pension", 31_000),
    account("mortgage", "Mortgage", "Mortgage", 155_000),
    account("card", "Credit card", "Credit Card", 900),
  ],
  budgetEntries: [
    entry("pay", "income", "Take-home pay", 3010, true),
    entry("mortgage", "housing", "Mortgage payment", 820),
    entry("food", "expenses", "Groceries", 380),
    entry("bills", "bills", "Council tax and energy", 295),
    entry("fun", "expenses", "Going out", 220),
    entry("save", "savings", "Rainy day savings", 200),
  ],
  taxRecords: [
    record("t1", "self-employed", "income", "self_employed_income", "Harlow Bakery", 1850),
    record("t2", "self-employed", "income", "self_employed_income", "Mill Lane Studio", 940.5),
    record("t3", "self-employed", "expense", "office_costs", "Printer", 189.99),
    record("t4", "self-employed", "expense", "travel_costs", "Train to a client", 46.2),
    record(
      "t5",
      "self-employed",
      "income",
      "self_employed_income",
      "Harlow Bakery",
      700,
      "2025-06-01",
    ),
  ],
};

export const TAX_YEARS = ["2026/27", "2025/26"];

const figures = (choice: Parameters<typeof selectViewAccessFigures>[1]): ViewAccessFiguresDto =>
  selectViewAccessFigures(ROWS, choice);

/** Everything ticked, worked out as the server works it out. */
export const ALL_FIGURES = figures({ parts: ["pay", "accounts", "budget"], taxYears: TAX_YEARS });
/** One tax year and nothing else, as an accountant may have. */
export const TAX_ONLY_FIGURES = figures({ parts: [], taxYears: ["2026/27"] });

/** Somebody who has saved nothing, with every part ticked. */
export const EMPTY_FIGURES: ViewAccessFiguresDto = selectViewAccessFigures(
  { today: TODAY },
  { parts: ["pay", "accounts", "budget"], taxYears: [] },
);

const ACCESS: ViewAccessDto = {
  id: "0b8f7c1e-2d34-4a56-8b90-1c2d3e4f5a6b",
  email: "sam@example.com",
  kind: "accountant",
  parts: ["pay", "budget"],
  taxYears: ["2026/27"],
  status: "open",
  givenAt: "2026-12-25T12:00:00.000Z",
  endsOn: "2027-03-25",
  linkExpiresAt: null,
  firstLookedOn: "2026-12-27",
  lastLookedOn: "2027-01-04",
  endedOn: null,
};
export const OPEN_ACCESS = ACCESS;
export const WAITING_ACCESS: ViewAccessDto = {
  ...ACCESS,
  id: "1b8f7c1e-2d34-4a56-8b90-1c2d3e4f5a6b",
  email: "jo@example.org",
  kind: "other",
  parts: ["accounts"],
  taxYears: [],
  status: "waiting",
  linkExpiresAt: "2027-01-01T12:00:00.000Z",
  firstLookedOn: null,
  lastLookedOn: null,
};
export const ENDED_ACCESS: ViewAccessDto = {
  ...ACCESS,
  id: "2b8f7c1e-2d34-4a56-8b90-1c2d3e4f5a6b",
  email: null,
  status: "ended",
  endedOn: "2026-11-30",
};

/** Each choice of end, counted from 25 December 2026. */
export const ENDS = [
  { months: 1, endsOn: "2027-01-25" },
  { months: 3, endsOn: "2027-03-25" },
  { months: 12, endsOn: "2027-12-25" },
] as const;

/** A tax year was ticked, and its records are gone since. */
export const NO_FIGURES: ViewAccessFiguresDto = selectViewAccessFigures(
  { today: TODAY },
  { parts: [], taxYears: ["2026/27"] },
);

/** The day the figures were worked out, as the server says it. */
export const FIGURES_ON = "2026-12-25";
