import { selectTaxAllowances } from "@flump/finance-engine/savings";
import type { TaxAllowances, TaxAllowancesInput } from "@flump/finance-engine/savings";
import { describe, expect, it } from "vite-plus/test";
import {
  allowanceNotes,
  allowanceRows,
  allowancesIntro,
  allowanceWorking,
} from "./taxAllowances.js";

const TODAY = new Date("2026-12-22T12:00:00Z");
type Records = NonNullable<TaxAllowancesInput["records"]>;

const income = (category: "savings_interest" | "dividend_income", amount: number) => ({
  id: `${category}-${amount}`,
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
const interest = (amount: number) => income("savings_interest", amount);
const dividends = (amount: number) => income("dividend_income", amount);
const isa = (monthlyContribution: number) => [
  { id: "a", name: "Cash ISA", type: "Saving", monthlyContribution },
];

const worked = (
  annualSalary: number | null,
  records: Records | null,
  over: Partial<TaxAllowancesInput> = {},
) =>
  selectTaxAllowances({
    accounts: [],
    closedAccounts: [],
    facts: { employmentType: "employed", annualSalary },
    records,
    today: TODAY,
    ...over,
  });
const row = (allowances: TaxAllowances, id: string) => {
  const found = allowanceRows(allowances).find((r) => r.id === id);
  return found && [found.figure, found.note];
};

/** The reason under a row that has no figure. */
const why = (allowances: TaxAllowances, id = "savings-interest") => {
  const [figure, note] = row(allowances, id) ?? [];
  expect(figure).toBe("Not worked out");
  return note;
};

// The figures are the engine's, worked by hand in its own test (`tax-allowances.test.ts`).
describe("the rows", () => {
  it("keeps one order and names each allowance", () => {
    expect(allowanceRows(worked(30_000, [])).map((r) => r.label)).toEqual([
      "ISA allowance",
      "Personal Savings Allowance",
      "Dividend allowance",
    ]);
  });

  it("states the ISA allowance used, what the saving comes to when over, or why not", () => {
    // 700 x 9 = 6,300. 2,500 x 9 = 22,500.
    expect(row(worked(null, [], { accounts: isa(700) }), "isa")).toEqual([
      "£6,300 of £20,000",
      "Paid in from your monthly saving since 6 April.",
    ]);
    expect(row(worked(null, [], { accounts: isa(2500) }), "isa")).toEqual([
      "£20,000 of £20,000",
      "Your monthly saving since 6 April comes to £22,500. The allowance is £20,000.",
    ]);
    expect(row(worked(null, []), "isa")).toEqual([
      "Not worked out",
      "No monthly saving is set on an adult ISA.",
    ]);
    const closedAccounts = [{ ...isa(0)[0]!, closedOn: "2026-10-14" }];
    expect(row(worked(null, [], { accounts: isa(700), closedAccounts }), "isa")).toEqual([
      "Not worked out",
      "You closed an ISA this tax year, so what you paid in is not known.",
    ]);
  });

  it("states interest under, over and outside the allowance", () => {
    const estimate =
      "Estimate for the whole tax year based on the interest in your Self Assessment records.";
    expect(row(worked(30_000, [interest(600)]), "savings-interest")).toEqual([
      "£600 of £1,000",
      estimate,
    ]);
    expect(row(worked(30_000, [interest(1400)]), "savings-interest")).toEqual([
      "£1,000 of £1,000",
      `${estimate} £400 more interest is above the allowance in this estimate.`,
    ]);
    expect(row(worked(12_000, [interest(300)]), "savings-interest")).toEqual([
      "£0 of £1,000",
      "Your recorded interest of £300 falls within your Personal Allowance or the starting rate for savings.",
    ]);
    expect(row(worked(130_000, [interest(800)]), "savings-interest")).toEqual([
      "No allowance at this income",
      "The Personal Savings Allowance is £0 when taxable income is over £125,140.",
    ]);
  });

  it("states dividends under, over and outside the allowance", () => {
    const estimate =
      "Estimate for the whole tax year based on the dividends in your Self Assessment records.";
    expect(row(worked(10_000, [dividends(3000)]), "dividends")).toEqual(["£430 of £500", estimate]);
    expect(row(worked(40_000, [dividends(2000)]), "dividends")).toEqual([
      "£500 of £500",
      `${estimate} £1,500 more in dividends is above the allowance in this estimate.`,
    ]);
    expect(row(worked(10_000, [dividends(700)]), "dividends")).toEqual([
      "£0 of £500",
      "Your recorded dividends of £700 fall within your Personal Allowance.",
    ]);
  });

  it("says why there is no figure, never £0", () => {
    expect(why(worked(30_000, []))).toBe("No taxable interest is recorded for this tax year.");
    expect(why(worked(30_000, []), "dividends")).toBe(
      "No taxable dividends are recorded for this tax year.",
    );
    expect(why(worked(null, [interest(600)]))).toBe(
      "Flump needs your salary to know which tax band your interest falls in.",
    );
    expect(why(worked(null, [dividends(600)]), "dividends")).toBe(
      "Flump needs your salary to work out how much of your dividends the Personal Allowance covers.",
    );
    const selfEmployed = { facts: { employmentType: "self-employed", annualSalary: null } };
    expect(why(worked(null, [interest(600)], selfEmployed))).toBe(
      "Flump needs your self-employed income for this tax year first.",
    );
    expect(why(worked(30_000, null))).toBe("Your Self Assessment records could not be loaded.");
    const refused: TaxAllowances = {
      ...worked(30_000, []),
      savingsInterest: { status: "refused", notice: "The engine's own words." },
    };
    expect(why(refused)).toBe("The engine's own words.");
  });
});

describe("the notes and the working", () => {
  it("names the tax year in words", () => {
    expect(allowancesIntro(worked(null, []))).toBe(
      "What Flump can work out for the 2026 to 2027 tax year, from your saved figures.",
    );
  });

  it("says capital gains are not shown, with the year's amount, only when it is held", () => {
    const allowances = worked(null, []);
    expect(allowanceNotes(allowances).at(-1)).toBe(
      "Capital Gains Tax has a tax-free amount of £3,000 a year. Flump does not record sales or gains, so it is not shown.",
    );
    expect(allowanceNotes({ ...allowances, capitalGainsExemptAmount: null })).toHaveLength(4);
  });

  it("shows how each known figure adds up, in pence when any part has them", () => {
    // 2,570 at the starting rate, 1,000 by the allowance, 430 above: 4,000.
    const lines = allowanceWorking(
      worked(15_000, [interest(4000), dividends(100.5)], { accounts: isa(100) }),
    );
    expect(lines).toHaveLength(6);
    expect(lines[1]).toBe(
      "Interest recorded: £4,000. Covered: £0 by the Personal Allowance, £2,570 by the starting rate for savings, £1,000 by the Personal Savings Allowance. Above: £430.",
    );
    expect(lines[2]).toBe(
      "Dividends recorded: £100.50. Covered: £0.00 by the Personal Allowance, £100.50 by the dividend allowance. Above: £0.00.",
    );
  });

  it("leaves out the sum of a figure that is not known, an ISA's £0 included", () => {
    const lines = allowanceWorking(worked(null, []));
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(
      "The Personal Savings Allowance is £1,000 for basic rate taxpayers and £500 for higher rate taxpayers.",
    );
  });

  it("never says what is left, or what to do with it", () => {
    const every = [worked(30_000, [interest(1400), dividends(200)], { accounts: isa(700) })]
      .flatMap((a) => [
        ...allowanceRows(a).map((r) => `${r.figure} ${r.note}`),
        ...allowanceNotes(a),
        ...allowanceWorking(a),
      ])
      .join(" ");
    expect(every).not.toMatch(/\b(left|remaining|unused|should|could use|before 5 April)\b/i);
  });
});
