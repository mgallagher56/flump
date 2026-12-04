import { describe, expect, it } from "vite-plus/test";
import {
  class4AnnualMaximumNote,
  class4AnnualMaximumShortNote,
} from "./class4-annual-maximum-note.js";
import { formatFigureWorking } from "./figure-working.js";
import type { FigureWorking } from "./figure-working.js";
import { taxRecord } from "./picture/__fixtures__/builders.js";
import type { ProfileFacts } from "./picture/input.js";
import { selectEstimatedTaxDue } from "./picture/selectors/estimated-tax-due.js";
import { selectIsaAllowanceDetails } from "./picture/selectors/isa-allowance-used.js";
import { selectMonthsOfCover } from "./picture/selectors/months-of-cover.js";
import { selectTakeHome } from "./picture/selectors/take-home.js";
import { PortfolioSnapshot } from "./portfolio.js";
import type { TaxRecord } from "./tax-calculator.js";

/** A working as the panel lays it out: each line as [sign, label, amount], the answer, the notes. */
function laidOut(working: FigureWorking) {
  const formatted = formatFigureWorking(working);
  return {
    rows: formatted.rows?.map((row) => [row.op?.visual ?? "", row.label, row.amount]),
    result: formatted.result ? [formatted.result.label, formatted.result.amount] : null,
    notes: formatted.notes,
  };
}

const employee = (annualSalary: number | null): ProfileFacts => ({
  annualSalary,
  employmentType: "employed",
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
  pensionPercent: 0,
  isSalarySacrifice: false,
});

let n = 0;
const annual = (source: TaxRecord["source"], category: string, amount: number): TaxRecord =>
  taxRecord({
    id: `r${n++}`,
    type: "income",
    source,
    category,
    name: category,
    amount,
    date: "2026-05-01",
    frequency: "annual",
  });

function taxDue(facts: ProfileFacts, records: Array<TaxRecord>) {
  const fig = selectEstimatedTaxDue(facts, records, { taxYear: "2026/27" });
  if (fig.status !== "known") {
    throw new Error(`expected known: ${JSON.stringify(fig)}`);
  }
  return laidOut(fig.value.working);
}

const RATES = "Estimated at 2026/27 rates for England, Wales and Northern Ireland.";

describe("class4AnnualMaximumShortNote", () => {
  const caseC = {
    class4AnnualMaximumApplied: true,
    seClass4NIDue: 393.67,
    class4BeforeAnnualMaximum: 1045.8,
    class1AssumedAtMainRate: 2194.4,
  };

  it("states the cap and the main-rate Class 1 it assumes, in whole pounds and in pence", () => {
    // Case C, 2026/27: Class 4 393.67 after the maximum, 1,045.80 before, Class 1 2,194.40.
    expect(class4AnnualMaximumShortNote(caseC)).toBe(
      "Class 4 is capped at £394, not £1,046, as you also pay Class 1 on a salary. Assumes £2,194 of main-rate Class 1, from one job.",
    );
    expect(class4AnnualMaximumShortNote(caseC, { showPence: true })).toBe(
      "Class 4 is capped at £393.67, not £1,045.80, as you also pay Class 1 on a salary. Assumes £2,194.40 of main-rate Class 1, from one job.",
    );
  });

  it("is null exactly when the long note is null", () => {
    const cases = [
      caseC,
      { ...caseC, class4AnnualMaximumApplied: false },
      // £67.67 and £67.80 both read £68 in whole pounds, but not in pence.
      { ...caseC, seClass4NIDue: 67.67, class4BeforeAnnualMaximum: 67.8 },
    ];
    for (const result of cases) {
      for (const showPence of [false, true]) {
        expect(class4AnnualMaximumShortNote(result, { showPence }) === null).toBe(
          class4AnnualMaximumNote(result, { showPence }) === null,
        );
      }
    }
  });
});

describe("tax due this tax year, laid out", () => {
  it("a sum: Income Tax plus Class 4 less PAYE, with the cap in one line (case C, in pence)", () => {
    // 15,432.00 + 393.67 - 5,486.00 = 10,339.67 (worked in estimated-tax-due.test.ts, case C).
    expect(
      taxDue(employee(40_000), [annual("self-employed", "self_employed_income", 31_000)]),
    ).toEqual({
      rows: [
        ["", "Total Income Tax", "£15,432.00"],
        ["+", "Class 4 National Insurance", "£393.67"],
        ["−", "Tax already taken through PAYE", "£5,486.00"],
      ],
      result: ["Estimated to pay", "£10,339.67"],
      notes: [
        RATES,
        "Class 4 is capped at £393.67, not £1,045.80, as you also pay Class 1 on a salary. Assumes £2,194.40 of main-rate Class 1, from one job.",
      ],
    });
  });

  it("covered by PAYE: the two amounts with no minus written, and £0 to pay", () => {
    // Salary 40,000: (40,000 - 12,570) x 20% = 5,486 through PAYE. Rent of 500 is inside the
    // 1,000 property allowance, so the total Income Tax is also 5,486 and nothing more is due.
    expect(taxDue(employee(40_000), [annual("rental", "rental_income", 500)])).toEqual({
      rows: [
        ["", "Income Tax", "£5,486"],
        ["", "Taken through PAYE", "£5,486"],
      ],
      result: ["Estimated to pay", "£0"],
      notes: ["PAYE covers it, so there is nothing extra to pay.", RATES],
    });
  });

  it("no PAYE: income outside PAYE within the allowances, and £0 to pay", () => {
    // Salary 10,000 is under the 12,570 Personal Allowance, so there is no PAYE; rent of 900 is
    // inside the 1,000 property allowance.
    expect(taxDue(employee(10_000), [annual("rental", "rental_income", 900)])).toEqual({
      rows: [["", "Income outside PAYE", "£900"]],
      result: ["Estimated to pay", "£0"],
      notes: ["It falls within your allowances.", RATES],
    });
  });
});

describe("take-home pension, laid out", () => {
  it("relief at source: the net contribution over 12 months, and where the relief goes", () => {
    // 5% of 40,000 = 2,000 gross; after 20% basic-rate relief 1,600 a year; 1,600 / 12 = 133.33.
    const fig = selectTakeHome(
      { ...employee(40_000), pensionPercent: 5, pensionMethod: "relief-at-source" },
      { taxYear: "2026/27" },
    );
    if (fig.status !== "known" || fig.value.basis !== "worked-out") {
      throw new Error("expected a worked-out take-home");
    }
    expect(laidOut(fig.value.workings.thirdCard)).toEqual({
      rows: [
        ["", "Your 5% pension a year", "£1,600"],
        ["÷", "Months", "12"],
      ],
      result: ["Your 5% pension a month", "£133"],
      notes: ["Shown after basic-rate tax relief, which is added into your pension separately."],
    });
  });
});

describe("ISA allowance used, laid out", () => {
  const today = new Date(2026, 10, 14);

  it("capped: the part over the allowance is its own line, so the lines reach the answer", () => {
    // 5,000 x 8 months = 40,000; 40,000 - 20,000 over the 2026/27 allowance = 20,000.
    expect(
      laidOut(
        selectIsaAllowanceDetails([{ name: "Cash ISA", monthlyContribution: 5000 }], today).working,
      ),
    ).toEqual({
      rows: [
        ["", "Saved into adult ISAs each month", "£5,000"],
        ["×", "Months since 6 April", "8"],
        ["−", "Over the annual ISA allowance", "£20,000"],
      ],
      result: ["Paid into ISAs this tax year", "£20,000"],
      notes: ["Lump sums, transfers and Junior ISAs are not counted."],
    });
  });

  it("not capped: the monthly amount times the months started", () => {
    // 300 x 8 = 2,400.
    expect(
      laidOut(
        selectIsaAllowanceDetails([{ name: "Cash ISA", monthlyContribution: 300 }], today).working,
      ),
    ).toEqual({
      rows: [
        ["", "Saved into adult ISAs each month", "£300"],
        ["×", "Months since 6 April", "8"],
      ],
      result: ["Paid into ISAs this tax year", "£2,400"],
      notes: ["Lump sums, transfers and Junior ISAs are not counted."],
    });
  });
});

describe("a sum's lines", () => {
  it("keep a typed name as typed, and lay out nothing for a sum with no parts", () => {
    const sum: FigureWorking = {
      kind: "sum",
      figureLabel: "total savings",
      parts: [
        { labelKey: "a", label: "eToro", sign: "+", amount: 100 },
        { labelKey: "b", label: "rainy day", sign: "+", amount: 50 },
      ],
      total: 150,
    };
    expect(laidOut(sum).rows).toEqual([
      ["", "eToro", "£100"],
      ["+", "Rainy day", "£50"],
    ]);
    expect(laidOut({ ...sum, parts: [], total: 0 })).toEqual({
      rows: undefined,
      result: null,
      notes: [],
    });
  });
});

const rent = (amount: number) => ({
  id: "rent",
  category: "housing",
  name: "Rent",
  amount,
  frequency: "monthly",
  isIncome: false,
  isEssential: true,
  ownership: "sole",
  sharePercent: null,
});
const cover = (balances: Array<[string, string, number]>, rentAmount: number) => {
  const fig = selectMonthsOfCover(
    [rent(rentAmount)],
    new PortfolioSnapshot(
      balances.map(([name, type, balance], i) => ({ id: `a${i}`, name, type, balance })),
      [],
    ),
  );
  if (fig.status !== "known") {
    throw new Error("expected breathing room");
  }
  return fig.value.workings;
};
describe("breathing room's lines", () => {
  const NOTE =
    "Current, savings and investment accounts count at your share. Pensions and overdrawn accounts are left out.";

  it("divides the money to draw on by essential spending, shown to the nearest half month", () => {
    // Worked by hand: 3,000 + 1,300 = 4,300 to draw on; 4,300 / 1,000 = 4.3, read as about 4.5.
    const workings = cover(
      [
        ["Main current", "Current", 3000],
        ["Stocks", "Investment", 1300],
        ["Pension", "Pension", 10_000],
      ],
      1000,
    );
    expect(laidOut(workings.months)).toEqual({
      rows: [
        ["", "Money to draw on", "£4,300"],
        ["\u00f7", "Essential spending a month", "£1,000"],
      ],
      result: ["Breathing room", "About 4.5 months"],
      notes: ["Shown to the nearest half month.", NOTE],
    });
    expect(laidOut(workings.liquidCash).result).toEqual(["Money to draw on", "£4,300"]);
  });

  it("from a year, shows whole months rounded down", () => {
    // Worked by hand: 14,600 / 1,000 = 14.6, read as 1 year 2 months.
    const workings = cover([["Saver", "Saving", 14_600]], 1000);
    expect(laidOut(workings.months)).toMatchObject({
      result: ["Breathing room", "About 1 year 2 months"],
      notes: ["Shown in whole months, rounded down.", NOTE],
    });
  });

  it("names the edges: a year from 11.75, no rounding note under a quarter or past the cap", () => {
    // Worked by hand: 11,800 / 1,000 = 11.8, the nearest half month is 12, read as about 1 year.
    expect(laidOut(cover([["Saver", "Saving", 11_800]], 1000).months)).toMatchObject({
      result: ["Breathing room", "About 1 year"],
      notes: ["Shown to the nearest half month.", NOTE],
    });
    // 200 / 1,000 = 0.2: less than half a month, so nothing is rounded to show.
    expect(laidOut(cover([["Saver", "Saving", 200]], 1000).months)).toMatchObject({
      result: ["Breathing room", "Less than 0.5 months"],
      notes: [NOTE],
    });
    // 130,000 / 1,000 = 130 months, past the 10 year cap.
    expect(laidOut(cover([["Saver", "Saving", 130_000]], 1000).months)).toMatchObject({
      result: ["Breathing room", "More than 10 years"],
      notes: [NOTE],
    });
  });

  it("with nothing to draw on, keeps the sentence and lays out no lines", () => {
    const workings = cover([["Current", "Current", -120]], 1000);
    expect(laidOut(workings.months)).toEqual({ rows: undefined, result: null, notes: [NOTE] });
  });
});
