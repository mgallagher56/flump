import { selectTaxAllowances } from "@flump/finance-engine/savings";
import type { TaxAllowancesInput } from "@flump/finance-engine/savings";
import type { TaxAllowancesProps } from "./TaxAllowances";

const record = (category: "savings_interest" | "dividend_income", amount: number) => ({
  id: category,
  name: category,
  type: "income" as const,
  source: "savings" as const,
  category,
  amount,
  frequency: "one-off" as const,
  date: "2026-06-01",
  endDate: null,
  notes: null,
});

/** The engine's figures on a fixed day in the 2026/27 tax year. */
const worked = (
  annualSalary: number,
  monthlyIsa: number,
  records: TaxAllowancesInput["records"],
): TaxAllowancesProps => ({
  allowances: selectTaxAllowances({
    accounts: [{ name: "Cash ISA", type: "Saving", monthlyContribution: monthlyIsa }],
    closedAccounts: [],
    facts: { employmentType: "employed", annualSalary },
    records,
    today: new Date("2026-12-22T12:00:00Z"),
  }),
});

export const taxAllowancesStates = {
  used: worked(30_000, 700, [record("savings_interest", 600), record("dividend_income", 300)]),
  above: worked(40_000, 2500, [record("savings_interest", 1400), record("dividend_income", 2000)]),
  nothingRecorded: worked(30_000, 0, []),
  recordsNotRead: worked(30_000, 700, null),
} satisfies Record<string, TaxAllowancesProps>;
