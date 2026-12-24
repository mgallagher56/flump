import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { formatFigureWorking } from "../../figure-working.js";
import { DEFAULT_NET_WORTH_BASIS } from "../../net-worth-basis.js";
import type { TaxRecord } from "../../tax-calculator.js";
import { taxRecord } from "../__fixtures__/builders.js";
import { buildFinancialPicture } from "../build.js";
import type { ProfileFacts } from "../input.js";
import { selectEstimatedTaxDue } from "./estimated-tax-due.js";

/**
 * Golden figures, 2026/27 England, Wales and NI: personal allowance 12,570, basic band 37,700
 * at 20%, higher rate 40%, Class 4 NI 6% from 12,570. Hand-derived.
 */
const Y = "2026/27" as const;

const employee = (annualSalary: number | null): ProfileFacts => ({
  annualSalary,
  employmentType: "employed",
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
  pensionPercent: 0,
  isSalarySacrifice: false,
});

const selfEmployed: ProfileFacts = { ...employee(40_000), employmentType: "self-employed" };

let n = 0;
const annual = (
  source: TaxRecord["source"],
  type: TaxRecord["type"],
  category: string,
  amount: number,
): TaxRecord =>
  taxRecord({
    id: `r${n++}`,
    type,
    source,
    category,
    name: category,
    amount,
    date: "2026-05-01",
    frequency: "annual",
  });

const rent = (amount: number) => annual("rental", "income", "rental_income", amount);
const repairs = (amount: number) => annual("rental", "expense", "repairs_maintenance", amount);

function amount(facts: ProfileFacts, records: Array<TaxRecord>): number {
  const fig = selectEstimatedTaxDue(facts, records, { taxYear: Y });
  if (fig.status !== "known") {
    throw new Error(`expected known: ${JSON.stringify(fig)}`);
  }
  return fig.value.amount;
}

describe("selectEstimatedTaxDue (C-11)", () => {
  it("typical rental: 30,000 salary, 10,000 rental profit all in the basic band = 2,000", () => {
    expect(amount(employee(30_000), [rent(12_000), repairs(2000)])).toBe(2000);
  });

  it("rental pushing into the higher rate: 60,000 salary, 10,000 profit at 40% = 4,000", () => {
    expect(amount(employee(60_000), [rent(12_000), repairs(2000)])).toBe(4000);
  });

  it("self-employed: 25,000 profit; 12,430 x 20% + 12,430 x 6% Class 4 = 3,232", () => {
    const records = [
      annual("self-employed", "income", "self_employed_income", 30_000),
      annual("self-employed", "expense", "office_costs", 5000),
    ];
    // The self-employed profile salary is trading income, not PAYE pay, so it is not added.
    expect(amount(selfEmployed, records)).toBe(3232);
  });

  it("SA-1 audit case: salary 40,000, trading income 40,000, no expenses = 6,872 (as the page)", () => {
    // 40,000 less the 1,000 trading allowance = 39,000 profit. (39,000 - 12,570) = 26,430 at 20%
    // = 5,286, plus Class 4 26,430 at 6% = 1,585.80. 6,871.80 rounds to 6,872.
    expect(
      amount(selfEmployed, [annual("self-employed", "income", "self_employed_income", 40_000)]),
    ).toBe(6872);
  });

  it("is unknown for a self-employed user whose trading income is not logged (never a known 0)", () => {
    // A 40,000 profile figure with only a 10,000 rental record: the trading income decides the
    // band the rent falls in, and the profile figure may be turnover, not profit.
    expect(selectEstimatedTaxDue(selfEmployed, [rent(10_000)], { taxYear: Y })).toEqual({
      status: "unknown",
      missing: ["selfEmploymentRecords"],
      reason: "not-set",
    });
    const noSaved = { ...selfEmployed, annualSalary: null };
    expect(selectEstimatedTaxDue(noSaved, [rent(10_000)], { taxYear: Y }).status).toBe("unknown");
  });

  it("a self-employed user with a saved income of 0 and only rent is estimated on the rent", () => {
    const none = { ...selfEmployed, annualSalary: 0 };
    // 20,000 rent less the 1,000 property allowance: 6,430 above the personal allowance at 20% = 1,286.
    expect(amount(none, [rent(20_000)])).toBe(1286);
  });

  it("is a known 0 below the allowance: 10,000 self-employed profit", () => {
    expect(
      amount(selfEmployed, [annual("self-employed", "income", "self_employed_income", 10_000)]),
    ).toBe(0);
  });

  it("is a known 0 for a rental loss (expenses above rent)", () => {
    expect(amount(employee(30_000), [rent(5000), repairs(8000)])).toBe(0);
  });

  it("is a known 0 for savings interest inside the 1,000 personal savings allowance", () => {
    expect(amount(employee(30_000), [annual("savings", "income", "savings_interest", 800)])).toBe(
      0,
    );
  });

  it("is unknown with no records, and with PAYE-only or ISA-only records", () => {
    const unknown = { status: "unknown", missing: ["untaxedIncomeRecords"], reason: "not-set" };
    expect(selectEstimatedTaxDue(employee(30_000), [], { taxYear: Y })).toEqual(unknown);
    expect(selectEstimatedTaxDue(employee(30_000), null, { taxYear: Y })).toEqual(unknown);
    const payeOnly = [annual("paye", "income", "paye_bonus", 5000)];
    expect(selectEstimatedTaxDue(employee(30_000), payeOnly, { taxYear: Y })).toEqual(unknown);
    const isaOnly = [annual("savings", "income", "isa_interest", 900)];
    expect(selectEstimatedTaxDue(employee(30_000), isaOnly, { taxYear: Y })).toEqual(unknown);
  });

  it("ignores records from other tax years", () => {
    const old = { ...rent(12_000), date: "2024-05-01", endDate: "2025-04-05" };
    expect(selectEstimatedTaxDue(employee(30_000), [old], { taxYear: Y }).status).toBe("unknown");
  });

  it("is unknown for an employee with no saved salary (the band depends on it)", () => {
    expect(selectEstimatedTaxDue(employee(null), [rent(12_000)], { taxYear: Y })).toEqual({
      status: "unknown",
      missing: ["annualSalary"],
      reason: "not-set",
    });
  });

  // Slice 6: a legacy PAYE salary record never stands in for the saved salary. The migration
  // copies the latest yearly record into an empty profile salary and removes the records.
  it("an employee with only a legacy salary record: unknown before the migration", () => {
    // Profile salary empty, one yearly paye_salary record of 30,000. The record is left out, so
    // the salary is not set and the estimate names it (it used to be worked from the record).
    const logged = annual("paye", "income", "paye_salary", 30_000);
    expect(
      selectEstimatedTaxDue(employee(null), [logged, rent(12_000), repairs(2000)], { taxYear: Y }),
    ).toEqual({ status: "unknown", missing: ["annualSalary"], reason: "not-set" });
  });

  it("the same employee after the migration: 30,000 copied to the salary, the same £2,000", () => {
    // Rental profit 12,000 - 2,000 = 10,000. Salary 30,000 uses the 12,570 allowance, so the
    // basic band runs to 50,270 and 30,000 + 10,000 = 40,000 sits inside it: 10,000 x 20% = £2,000.
    // That is the figure the record gave before, so this employee sees no change.
    expect(amount(employee(30_000), [rent(12_000), repairs(2000)])).toBe(2000);
  });

  it("a legacy record no longer replaces a saved salary (SA-6)", () => {
    // Saved 58,000 and a yearly record of 40,000; rent 12,000 less repairs 2,000 is a profit of
    // 10,000 (the costs beat the 1,000 property allowance). Before: 40,000 + 10,000 = 50,000 <
    // 50,270, so 10,000 x 20% = £2,000. Now the saved 58,000 counts: all 10,000 is above 50,270,
    // so 10,000 x 40% = £4,000.
    const logged = annual("paye", "income", "paye_salary", 40_000);
    expect(amount(employee(58_000), [logged, rent(12_000), repairs(2000)])).toBe(4000);
    expect(amount(employee(40_000), [rent(12_000), repairs(2000)])).toBe(2000);
  });

  it("applies the rental property account's share (decision 6)", () => {
    // Rent 12,000 less 2,000 of costs, the one rental property joint at 50%: 5,000 at 20% = 1,000.
    const flat = {
      id: "flat",
      type: "Property" as const,
      accountSubtype: "rental",
      ownership: "joint",
      sharePercent: 50,
    };
    const fig = selectEstimatedTaxDue(employee(30_000), [rent(12_000), repairs(2000)], {
      taxYear: Y,
      accounts: [flat],
    });
    expect(fig.status === "known" && fig.value.amount).toBe(1000);
  });

  it("uses Scottish bands for a Scottish taxpayer, with no assumption note (decision 7)", () => {
    // Salary 30,000, rent 5,000, 2026/27. Taxable income before the rent 17,430, so the rent sits
    // in the Scottish intermediate band (16,956 to 31,092) at 21%. With the 1,000 property
    // allowance (no costs recorded): 4,000 x 21% = 840. England bands gave 4,000 x 20% = 800.
    const fig = selectEstimatedTaxDue(
      { ...employee(30_000), taxRegion: "SCOTLAND" },
      [rent(5000)],
      {
        taxYear: Y,
      },
    );
    expect(fig.status === "known" && fig.value.amount).toBe(840);
    expect(fig.status === "known" ? (fig.assumptions ?? []) : null).toEqual([]);
  });

  it("is unknown for an unsupported tax year", () => {
    expect(
      // @ts-expect-error -- the tax year type lists only supported years, and this test checks an unsupported one gives unknown
      selectEstimatedTaxDue(employee(30_000), [rent(1)], { taxYear: "1999/00" }),
    ).toEqual({ status: "unknown", missing: [], reason: "unsupported-year" });
  });

  it("is on the picture, built from the input's tax records", () => {
    const picture = buildFinancialPicture(
      {
        profile: employee(30_000),
        netWorthBasis: DEFAULT_NET_WORTH_BASIS,
        accounts: [],
        details: [],
        budget: [],
        taxRecords: [rent(12_000), repairs(2000)],
      },
      { taxYear: Y },
    );
    expect(picture.estimatedTaxDue.status === "known" && picture.estimatedTaxDue.value.amount).toBe(
      2000,
    );
  });
});

describe("selectEstimatedTaxDue: untaxed income and provenance", () => {
  it("adds every kind of income outside PAYE: rent, trading, savings interest and dividends", () => {
    // Gross amounts, not profit: 12,000 rent + 8,000 trading income + 1,500 interest + 600
    // dividends = 22,100.
    const fig = selectEstimatedTaxDue(
      employee(30_000),
      [
        rent(12_000),
        annual("self-employed", "income", "self_employed_income", 8000),
        annual("savings", "income", "savings_interest", 1500),
        annual("savings", "income", "dividend_income", 600),
      ],
      { taxYear: Y },
    );
    expect(fig.status === "known" && fig.value.untaxedIncome).toBe(22_100);
  });

  it("is derived with no assumptions for an English taxpayer", () => {
    const fig = selectEstimatedTaxDue(employee(30_000), [rent(5000)], { taxYear: Y });
    expect(fig.status).toBe("known");
    expect(fig.status === "known" && fig.provenance).toBe("derived");
    expect(fig.status === "known" && fig.assumptions).toBeUndefined();
  });

  it("is derived, not an assumption, for a Scottish taxpayer: Scottish bands are used (slice 7)", () => {
    const fig = selectEstimatedTaxDue(
      { ...employee(30_000), taxRegion: "SCOTLAND" },
      [rent(5000)],
      {
        taxYear: Y,
      },
    );
    expect(fig.status === "known" && fig.provenance).toBe("derived");
  });
});

function workingText(facts: ProfileFacts, records: Array<TaxRecord>): string {
  const fig = selectEstimatedTaxDue(facts, records, { taxYear: Y });
  if (fig.status !== "known") {
    throw new Error(`expected known: ${JSON.stringify(fig)}`);
  }
  return formatFigureWorking(fig.value.working).text;
}

const designWork = (amount: number) =>
  annual("self-employed", "income", "self_employed_income", amount);

describe("selectEstimatedTaxDue: the Class 4 annual maximum note on working 26", () => {
  it("case C: salary 40,000 and design work 31,000 fill the main band, so the note explains the cap", () => {
    // Profit 31,000 - 1,000 trading allowance = 30,000.
    // Class 1 at the main rate on the salary: (40,000 - 12,570) x 8% = 27,430 x 8% = 2,194.40.
    // Normal Class 4: profit in the main band (42,570 - 12,570 capped at 50,270) is
    // 30,000 - 12,570 = 17,430 x 6% = 1,045.80.
    // Annual maximum (SSCR 2001 reg 100): step 1 = 37,700 x 6% = 2,262; step 4 = 2,262 - 2,194.40
    // = 67.60; step 5 = 67.60 / 6% = 1,126.67; step 7 = 17,430 - 1,126.67 = 16,303.33 at 2% =
    // 326.07; maximum = 67.60 + 326.07 = 393.67. Class 4 = min(1,045.80, 393.67) = 393.67 -> £394.
    // Income Tax on 70,000: 57,430 taxable = 37,700 x 20% (7,540) + 19,730 x 40% (7,892) = 15,432.
    // PAYE on the salary: 27,430 x 20% = 5,486. 15,432 + 393.67 - 5,486 = 10,339.67 -> £10,340.
    // The cap working (Case 2) writes the steps in pence, so the sum and the note move to pence:
    // 2,262.00 - 2,194.40 + 326.07 (16,303.33 x 2% = 326.0667) = 393.67, the Class 4 in the sum.
    expect(workingText(employee(40_000), [designWork(31_000)])).toBe(
      "£15,432.00 total Income Tax + £393.67 Class 4 National Insurance \u2212 £5,486.00 tax already taken through PAYE = £10,339.67 estimated to pay. 2026/27 tax year, England, Wales and Northern Ireland rates. Class 4 is £393.67, not £1,045.80, because National Insurance has a yearly maximum when you also pay Class 1 on a salary. This assumes £2,194.40 of Class 1 at the main rate on your salary, from one job. The yearly maximum is £2,262.00 at 6% on the £37,700.00 between the profit limits \u2212 £2,194.40 Class 1 + £326.07 at 2% on the remaining £16,303.33 of profit = £393.67.",
    );
  });

  it("case B: salary 30,000 and design work 20,000 stay under the cap, so there is no note", () => {
    // Profit 19,000. Class 1 main = 17,430 x 8% = 1,394.40; step 4 = 2,262 - 1,394.40 = 867.60.
    // Normal Class 4 = (19,000 - 12,570) = 6,430 x 6% = 385.80; step 5 = 14,460; step 7 =
    // max(0, 6,430 - 14,460) = 0; maximum = 867.60. Class 4 = min(385.80, 867.60) = 385.80 -> £386.
    // Income Tax on 49,000: 36,430 x 20% = 7,286. PAYE: 17,430 x 20% = 3,486.
    // 7,286 + 385.80 - 3,486 = 4,185.80 -> £4,186.
    expect(workingText(employee(30_000), [designWork(20_000)])).toBe(
      "£7,286 total Income Tax + £386 Class 4 National Insurance \u2212 £3,486 tax already taken through PAYE = £4,186 estimated to pay. 2026/27 tax year, England, Wales and Northern Ireland rates.",
    );
  });

  it("case (a): salary 40,000 and profit 13,700, where the capped and full Class 4 both read £68, so there is no note", () => {
    // Design work 14,700 - 1,000 trading allowance = 13,700 profit.
    // Class 1 at the main rate: 27,430 x 8% = 2,194.40. Normal Class 4: 13,700 - 12,570 = 1,130
    // x 6% = 67.80. Maximum: step 4 = 2,262 - 2,194.40 = 67.60; step 5 = 1,126.67; step 7 = 1,130
    // - 1,126.67 = 3.33 at 2% = 0.07; maximum = 67.67. Class 4 = 67.67: £68 against £68.
    // Income Tax on 53,700: 41,130 taxable = 7,540 + 3,430 x 40% (1,372) = 8,912. PAYE 5,486.
    // 8,912 + 67.67 - 5,486 = 3,493.67 -> £3,494; whole pounds add up, so no pence.
    expect(workingText(employee(40_000), [designWork(14_700)])).toBe(
      "£8,912 total Income Tax + £68 Class 4 National Insurance \u2212 £5,486 tax already taken through PAYE = £3,494 estimated to pay. 2026/27 tax year, England, Wales and Northern Ireland rates.",
    );
  });

  it("one pound apart as displayed: salary 40,000 and profit 13,720 show the note", () => {
    // Normal Class 4: 1,150 x 6% = 69.00. Maximum: 67.60 + (1,150 - 1,126.67 = 23.33) x 2% (0.47)
    // = 68.07. Class 4 = 68.07: £68 against £69. Income Tax on 53,720: 7,540 + 3,450 x 40% (1,380)
    // = 8,920. 8,920 + 68.07 - 5,486 = 3,502.07 -> £3,502.
    // Cap working in pence: 2,262.00 - 2,194.40 + 0.47 (23.33 x 2% = 0.4667) = 68.07.
    expect(workingText(employee(40_000), [designWork(14_720)])).toBe(
      "£8,920.00 total Income Tax + £68.07 Class 4 National Insurance \u2212 £5,486.00 tax already taken through PAYE = £3,502.07 estimated to pay. 2026/27 tax year, England, Wales and Northern Ireland rates. Class 4 is £68.07, not £69.00, because National Insurance has a yearly maximum when you also pay Class 1 on a salary. This assumes £2,194.40 of Class 1 at the main rate on your salary, from one job. The yearly maximum is £2,262.00 at 6% on the £37,700.00 between the profit limits \u2212 £2,194.40 Class 1 + £0.47 at 2% on the remaining £23.33 of profit = £68.07.",
    );
  });

  it("case (b): salary 40,845 and main-band profit £20, where the sum shows pence, so the note does too", () => {
    // Design work 13,590 - 1,000 = 12,590 profit, 20 in the main band.
    // Class 1 at the main rate: (40,845 - 12,570) = 28,275 x 8% = 2,262.00, so step 4 = 0.
    // Normal Class 4: 20 x 6% = 1.20. Maximum: 0 + 20 x 2% = 0.40. Class 4 = 0.40.
    // Income Tax on 53,435: 40,865 taxable = 7,540 + 3,165 x 40% (1,266) = 8,806.
    // PAYE: 28,275 x 20% = 5,655. 8,806 + 0.40 - 5,655 = 3,151.40.
    // The £0.40 part would read £0, so the sum is in pence, and the note uses pence with it.
    // Step 4 is 0 (Case 3): Class 1 of 2,262.00 covers all 2,262.00, so the maximum is the 20 of
    // profit between the limits at 2% = 0.40.
    expect(workingText(employee(40_845), [designWork(13_590)])).toBe(
      "£8,806.00 total Income Tax + £0.40 Class 4 National Insurance \u2212 £5,655.00 tax already taken through PAYE = £3,151.40 estimated to pay. 2026/27 tax year, England, Wales and Northern Ireland rates. Class 4 is £0.40, not £1.20, because National Insurance has a yearly maximum when you also pay Class 1 on a salary. This assumes £2,262.00 of Class 1 at the main rate on your salary, from one job. Class 1 of £2,262.00 covers all £2,262.00 at 6% on the £37,700.00 between the profit limits, so the yearly maximum is £0.40 at 2% on the £20.00 of profit between the profit limits = £0.40.",
    );
  });

  it("case D: salary 60,000 and design work 21,000, with Class 1 at the upper limit", () => {
    // Profit 21,000 - 1,000 = 20,000. Class 1 at the main rate stops at 50,270: 37,700 x 8% =
    // 3,016, so step 4 = max(0, 2,262 - 3,016) = 0. Normal Class 4: 7,430 x 6% = 445.80.
    // Maximum: 0 + 7,430 x 2% = 148.60. Class 4 = 148.60 -> £149, not £446.
    // Income Tax on 80,000: 67,430 taxable = 7,540 + 29,730 x 40% (11,892) = 19,432.
    // PAYE on 60,000: 47,430 taxable = 7,540 + 9,730 x 40% (3,892) = 11,432.
    // 19,432 + 148.60 - 11,432 = 8,148.60 -> £8,149.
    // Cap working (Case 3), in pence: Class 1 of 3,016.00 covers all 2,262.00, so the maximum is
    // 7,430.00 x 2% = 148.60.
    expect(workingText(employee(60_000), [designWork(21_000)])).toBe(
      "£19,432.00 total Income Tax + £148.60 Class 4 National Insurance \u2212 £11,432.00 tax already taken through PAYE = £8,148.60 estimated to pay. 2026/27 tax year, England, Wales and Northern Ireland rates. Class 4 is £148.60, not £445.80, because National Insurance has a yearly maximum when you also pay Class 1 on a salary. This assumes £3,016.00 of Class 1 at the main rate on your salary, from one job. Class 1 of £3,016.00 covers all £2,262.00 at 6% on the £37,700.00 between the profit limits, so the yearly maximum is £148.60 at 2% on the £7,430.00 of profit between the profit limits = £148.60.",
    );
  });
});

describe("selectEstimatedTaxDue: the Class 4 annual maximum working reconciles on working 26", () => {
  it("salary 20,000 and design work 61,000: profit above the upper limit adds Step Nine", () => {
    // Profit 61,000 - 1,000 trading allowance = 60,000. Class 1 at the main rate on the salary:
    // (20,000 - 12,570) x 8% = 594.40. Normal Class 4: 37,700 x 6% (2,262) + 9,730 x 2% (194.60)
    // = 2,456.60. Maximum: step 4 = 2,262 - 594.40 = 1,667.60; step 5 = 27,793.33; step 7 =
    // 37,700 - 27,793.33 = 9,906.67 at 2% = 198.13; step 9 = 194.60; 1,667.60 + 198.13 + 194.60
    // = 2,060.33. Class 4 = min(2,456.60, 2,060.33) = 2,060.33.
    // Income Tax on 80,000: 67,430 taxable = 7,540 + 29,730 x 40% (11,892) = 19,432.
    // PAYE: 7,430 x 20% = 1,486. 19,432 + 2,060.33 - 1,486 = 20,006.33.
    // The cap working's lines: 2,262.00 - 594.40 + 198.13 + 194.60 = 2,060.33, the sum's Class 4.
    expect(workingText(employee(20_000), [designWork(61_000)])).toBe(
      "£19,432.00 total Income Tax + £2,060.33 Class 4 National Insurance − £1,486.00 tax already taken through PAYE = £20,006.33 estimated to pay. 2026/27 tax year, England, Wales and Northern Ireland rates. Class 4 is £2,060.33, not £2,456.60, because National Insurance has a yearly maximum when you also pay Class 1 on a salary. This assumes £594.40 of Class 1 at the main rate on your salary, from one job. The yearly maximum is £2,262.00 at 6% on the £37,700.00 between the profit limits − £594.40 Class 1 + £198.13 at 2% on the remaining £9,906.67 of profit + £194.60 at 2% on £9,730.00 of profit above the upper limit = £2,060.33.",
    );
  });
});

describe("selectEstimatedTaxDue: the Class 4 note is chosen at the rounding the sum shows", () => {
  it("salary 40,845 and profit 12,575: the sum is in pence, so £0.10 and £0.30 differ and both show", () => {
    // Design work 13,575 - 1,000 = 12,575 profit, 5 in the main band. Class 1 at the main rate:
    // 28,275 x 8% = 2,262.00, so step 4 = 0 (Case 3). Normal Class 4: 5 x 6% = 0.30.
    // Maximum: 5 x 2% = 0.10. In whole pounds both read £0, but the £0.10 part puts the sum in
    // pence, so the note is chosen in pence and shows, with the cap working.
    // Income Tax on 53,420: 40,850 taxable = 7,540 + 3,150 x 40% (1,260) = 8,800. PAYE 5,655.
    // 8,800 + 0.10 - 5,655 = 3,145.10.
    expect(workingText(employee(40_845), [designWork(13_575)])).toBe(
      "£8,800.00 total Income Tax + £0.10 Class 4 National Insurance − £5,655.00 tax already taken through PAYE = £3,145.10 estimated to pay. 2026/27 tax year, England, Wales and Northern Ireland rates. Class 4 is £0.10, not £0.30, because National Insurance has a yearly maximum when you also pay Class 1 on a salary. This assumes £2,262.00 of Class 1 at the main rate on your salary, from one job. Class 1 of £2,262.00 covers all £2,262.00 at 6% on the £37,700.00 between the profit limits, so the yearly maximum is £0.10 at 2% on the £5.00 of profit between the profit limits = £0.10.",
    );
  });
});

describe("selectEstimatedTaxDue in a bundle that omits workings (the marketing site)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("keeps the SA-1 estimate of 6,872", async () => {
    vi.resetModules();
    vi.stubGlobal("__FLUMP_OMIT_FIGURE_WORKINGS__", true);
    const omitted = await import("./estimated-tax-due.js");
    const due = omitted.selectEstimatedTaxDue(
      selfEmployed,
      [annual("self-employed", "income", "self_employed_income", 40_000)],
      { taxYear: Y },
    );
    if (due.status !== "known") {
      throw new Error("the SA-1 case has a known estimate");
    }
    // As SA-1 above: 5,286 + 1,585.80 = 6,871.80, rounds to 6,872.
    expect(due.value.amount).toBe(6872);
  });
});

describe("the saved pension method reaches the Dashboard estimate", () => {
  // 2026/27: 35,000 saved salary (before any sacrifice), 5,000 logged as employee pension, 42,000
  // trading income less 2,000 costs: profit 40,000. Income Tax on the profit, either method:
  // taxable pay 30,000 uses 17,430 of the 37,700 basic band, so 20,270 x 20% + 19,730 x 40% =
  // 4,054 + 7,892 = 11,946.
  // Salary sacrifice: Class 1 pay 30,000, Class 1 1,394.40, Class 4 maximum 867.60 + 12,970 x 2%
  // (259.40) = 1,127.00. Bill 11,946 + 1,127 = 13,073.
  // Net pay: Class 1 pay 35,000, Class 1 1,794.40, Class 4 maximum 467.60 + 19,636.67 x 2%
  // (392.73) = 860.33. Bill 11,946 + 860.33 = 12,806.33, 12,806 in whole pounds.
  const records = [
    annual("self-employed", "income", "self_employed_income", 42_000),
    annual("self-employed", "expense", "office_costs", 2000),
    annual("paye", "expense", "paye_pension", 5000),
  ];

  it("salary sacrifice: 13,073", () => {
    expect(amount({ ...employee(35_000), isSalarySacrifice: true }, records)).toBe(13_073);
  });

  it("net pay: 12,806", () => {
    expect(amount({ ...employee(35_000), isSalarySacrifice: false }, records)).toBe(12_806);
  });
});

describe("payments into the person's own pension reach the Dashboard estimate", () => {
  // 2026/27, self-employed: 60,000 of income takes the 1,000 trading allowance, so profit 59,000.
  // Income Tax: 37,700 x 20% + 8,730 x 40% = 11,032. Class 4: 37,700 x 6% + 8,730 x 2% = 2,436.60.
  // Bill 13,468.60. 8,000 paid is 10,000 with the top-up, so the basic band covers the other 8,730
  // too: 8,730 x 20% = 1,746 less, 11,722.60.
  const income = annual("self-employed", "income", "self_employed_income", 60_000);
  const payment = annual("savings", "expense", "personal_pension", 8000);

  it("13,469 without the payment, 11,723 with it, and the working says what came off", () => {
    expect(amount(selfEmployed, [income])).toBe(13_469);
    const due = selectEstimatedTaxDue(selfEmployed, [income, payment], { taxYear: Y });
    if (due.status !== "known") {
      throw new Error("the estimate is known");
    }
    expect(due.value.amount).toBe(11_723);
    expect(due.value.working.notes).toContain(
      "Takes off £1,746 of extra tax relief on pension payments.",
    );
  });
});
