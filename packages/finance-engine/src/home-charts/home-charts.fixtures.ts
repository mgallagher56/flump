import type { selectHomeChart } from "./index.js";
import { homeChartDataInFull } from "./worked-out.js";
import type { EveryHomeChartRow, HomeChartData } from "./worked-out.js";

/** A balance recorded for one account in one month ("2026-06"). */
export const recorded = (accountId: string, month: string, value: number) => ({
  accountId,
  year: Number(month.slice(0, 4)),
  month: Number(month.slice(5)),
  value,
});

const NOW = new Date("2026-12-24T12:00:00Z");

const ACCOUNTS: EveryHomeChartRow["accounts"] = [
  { id: "home", name: "Home", type: "Property", balance: 240_000 },
  { id: "mortgage", name: "Mortgage", type: "Mortgage", balance: 148_000 },
  { id: "isa", name: "Shares ISA", type: "Investment", balance: 8200 },
  { id: "saver", name: "Easy access", type: "Saving", balance: 4300 },
  { id: "current", name: "Current", type: "Current", balance: -150 },
  { id: "card", name: "Card", type: "Credit Card", balance: 1850 },
];

const DETAILS: EveryHomeChartRow["accountDetails"] = [
  recorded("home", "2025-12", 234_000),
  recorded("mortgage", "2025-12", 151_000),
  recorded("isa", "2025-12", 5900),
  recorded("saver", "2025-12", 4000),
  recorded("current", "2025-12", 2000),
  recorded("card", "2025-12", 1000),
  recorded("card", "2026-06", 1400),
];

const PROFILE: EveryHomeChartRow["profile"] = {
  country: "GB",
  annualSalary: 38_400,
  employmentType: "employed",
  taxRegion: "ENGLAND",
  pensionPercent: 5,
  isSalarySacrifice: false,
  studentLoanPlans: [],
};

/** One household's saved rows, a year apart, with any part replaced. */
export const chartData = (rows: Partial<EveryHomeChartRow> = {}): HomeChartData =>
  homeChartDataInFull({
    now: NOW,
    checkedIn: true,
    profile: PROFILE,
    accounts: ACCOUNTS,
    accountDetails: DETAILS,
    budgetEntries: [],
    goals: [],
    payHistory: [],
    work: [],
    retirement: null,
    invoices: [],
    closed: [],
    ...rows,
  });

export const chartProfile = (changes: Partial<NonNullable<EveryHomeChartRow["profile"]>>) => ({
  ...PROFILE,
  ...changes,
});

type Figures = ReturnType<typeof selectHomeChart>;

/** The figures as the kind they should be, or a failure that says what came back. */
export function drawn<K extends Figures["kind"]>(
  figures: Figures,
  kind: K,
): Extract<Figures, { kind: K }> {
  const isKind = (f: Figures): f is Extract<Figures, { kind: K }> => f.kind === kind;
  if (!isKind(figures)) {
    throw new Error(`Expected ${kind}, got ${JSON.stringify(figures)}`);
  }
  return figures;
}
