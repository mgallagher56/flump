import { describe, expect, it } from "vite-plus/test";
import { taxRecord } from "./picture/__fixtures__/builders.js";
import type { TaxRecord } from "./tax-calculator.js";
import {
  calculateEstimatedTax,
  estimateInputsFor,
  isLegacySalaryRecord,
  isUntaxedIncomeRecord,
} from "./tax-estimate-inputs.js";

const Y = "2026/27";
let n = 0;
const annual = (
  source: TaxRecord["source"],
  type: TaxRecord["type"],
  category: string,
  amount: number,
  date = "2026-05-01",
): TaxRecord =>
  taxRecord({
    id: `t${n++}`,
    type,
    source,
    category,
    name: category,
    amount,
    date,
    frequency: "annual",
  });
const rent = (amount: number) => annual("rental", "income", "rental_income", amount);
const trading = (amount: number) =>
  annual("self-employed", "income", "self_employed_income", amount);

describe("estimateInputsFor (one rule for every Self Assessment surface)", () => {
  it("employee with a saved salary and rent: known, the salary is the PAYE pay, share 100", () => {
    // Saved salary 30,000 is PAYE pay as saved; no share saved, so 100%.
    const out = estimateInputsFor(
      { employmentType: "employed", annualSalary: 30_000 },
      [rent(12_000)],
      Y,
    );
    expect(out).toMatchObject({ status: "known", payeSalary: 30_000 });
  });

  it("employee with no saved salary and no salary record: unknown, names annualSalary", () => {
    const out = estimateInputsFor(
      { employmentType: "employed", annualSalary: null },
      [rent(12_000)],
      Y,
    );
    expect(out).toEqual({ status: "unknown", missing: ["annualSalary"] });
  });

  it("employment type not answered and no salary: unknown annualSalary, not worked from £0", () => {
    // The person may be employed, so a missing salary is not read as no pay.
    const out = estimateInputsFor({ employmentType: null, annualSalary: null }, [rent(12_000)], Y);
    expect(out).toEqual({ status: "unknown", missing: ["annualSalary"] });
  });

  it("employment type other (not working) and no salary: known, PAYE pay 0, share 100", () => {
    // "other" has no employer, so no salary is the answer, not a gap.
    const out = estimateInputsFor(
      { employmentType: "other", annualSalary: null },
      [rent(12_000)],
      Y,
    );
    expect(out).toMatchObject({ status: "known", payeSalary: 0 });
  });

  it("the baseline spelling PAYE with salary 0 reads the same: unknown annualSalary", () => {
    const out = estimateInputsFor({ employmentType: "PAYE", annualSalary: 0 }, [rent(12_000)], Y);
    expect(out).toEqual({ status: "unknown", missing: ["annualSalary"] });
  });

  it("employee with no saved salary and only a legacy salary record: unknown annualSalary", () => {
    // Slice 6: the record no longer stands in for the salary (before the migration copies it).
    const out = estimateInputsFor(
      { employmentType: "employed", annualSalary: null },
      [rent(12_000), annual("paye", "income", "paye_salary", 30_000)],
      Y,
    );
    expect(out).toEqual({ status: "unknown", missing: ["annualSalary"] });
  });

  it("after the migration copies it: known, the salary 30,000 is the PAYE pay, no record", () => {
    const out = estimateInputsFor(
      { employmentType: "employed", annualSalary: 30_000 },
      [rent(12_000)],
      Y,
    );
    expect(out).toMatchObject({ status: "known", payeSalary: 30_000 });
  });

  it("a legacy salary record left in the data is dropped from the records passed on", () => {
    const legacy = annual("paye", "income", "paye_salary", 40_000);
    const out = estimateInputsFor(
      { employmentType: "employed", annualSalary: 58_000 },
      [rent(10_000), legacy],
      Y,
    );
    expect(out.status === "known" && out.records.map((r) => r.category)).toEqual(["rental_income"]);
  });

  it("self-employed, salary 40,000 kept, rent but no self-employed record: unknown", () => {
    const out = estimateInputsFor(
      { employmentType: "self-employed", annualSalary: 40_000 },
      [rent(10_000)],
      Y,
    );
    expect(out).toEqual({ status: "unknown", missing: ["selfEmploymentRecords"] });
  });

  it("baseline spelling SELF_EMPLOYED with no salary and only rent: unknown", () => {
    const out = estimateInputsFor(
      { employmentType: "SELF_EMPLOYED", annualSalary: null },
      [rent(10_000)],
      Y,
    );
    expect(out).toEqual({ status: "unknown", missing: ["selfEmploymentRecords"] });
  });

  it("self-employed with a trading record: known, the salary is never PAYE pay (decision 15 A)", () => {
    const out = estimateInputsFor(
      { employmentType: "self-employed", annualSalary: 40_000 },
      [trading(30_000), rent(10_000)],
      Y,
    );
    expect(out).toMatchObject({ status: "known", payeSalary: 0 });
  });

  it("self-employed with a saved salary of exactly 0 and only rent: known, PAYE pay 0", () => {
    const out = estimateInputsFor(
      { employmentType: "self-employed", annualSalary: 0 },
      [rent(10_000)],
      Y,
    );
    expect(out).toMatchObject({ status: "known", payeSalary: 0 });
  });

  it("no income outside PAYE in the year: unknown untaxedIncomeRecords, even with no salary", () => {
    // Rent dated in 2025/26 does not count towards 2026/27; ISA interest is tax-free.
    const out = estimateInputsFor(
      { employmentType: "employed", annualSalary: null },
      [
        annual("rental", "income", "rental_income", 9000, "2025-05-01"),
        annual("savings", "income", "isa_interest", 500),
      ],
      Y,
    );
    expect(out).toEqual({ status: "unknown", missing: ["untaxedIncomeRecords"] });
  });

  it("takes the rental share from the accounts, not a profile share (decision 6)", () => {
    const flat = {
      id: "flat",
      type: "Property",
      accountSubtype: "rental",
      ownership: "joint",
      sharePercent: 40,
    };
    const out = estimateInputsFor(
      { employmentType: "employed", annualSalary: 30_000, accounts: [flat] },
      [rent(12_000)],
      Y,
    );
    expect(out).toMatchObject({
      status: "known",
      options: {
        region: "ENGLAND_NI_WALES",
        rentalShares: { byAccountId: { flat: 40 }, unlinked: { share: 40, basis: "only-rental" } },
      },
    });
  });

  it("counts rental records in full when no rental property is saved, and says why", () => {
    const out = estimateInputsFor(
      { employmentType: "employed", annualSalary: 30_000 },
      [rent(12_000)],
      Y,
    );
    expect(out).toMatchObject({
      status: "known",
      options: { rentalShares: { unlinked: { share: 100, basis: "no-rental-property" } } },
    });
  });

  it("passes the Scottish region on; anything else is England, Wales and Northern Ireland", () => {
    const scot = estimateInputsFor(
      { employmentType: "employed", annualSalary: 30_000, taxRegion: "SCOTLAND" },
      [rent(12_000)],
      Y,
    );
    const unset = estimateInputsFor(
      { employmentType: "employed", annualSalary: 30_000, taxRegion: null },
      [rent(12_000)],
      Y,
    );
    expect(scot).toMatchObject({ status: "known", options: { region: "SCOTLAND" } });
    expect(unset).toMatchObject({ status: "known", options: { region: "ENGLAND_NI_WALES" } });
  });

  it("works the estimate out with those options (calculateEstimatedTax)", () => {
    // Salary 30,000, rent 12,000 with the one rental property joint at 50%: 6,000 at 20% = 1,200
    // with costs, or (6,000 - 1,000) at 20% = 1,000 with the property allowance, which wins.
    const inputs = estimateInputsFor(
      {
        employmentType: "employed",
        annualSalary: 30_000,
        accounts: [
          {
            id: "f",
            type: "Property",
            accountSubtype: "rental",
            ownership: "joint",
            sharePercent: 50,
          },
        ],
      },
      [rent(12_000)],
      Y,
    );
    if (inputs.status !== "known") {
      throw new Error("expected a known estimate");
    }
    expect(calculateEstimatedTax(inputs).netAdditionalTaxToPay).toBe(1000);
  });

  it("returns only the records active in the year", () => {
    const old = annual("rental", "income", "rental_income", 9000, "2025-05-01");
    const now = rent(12_000);
    const out = estimateInputsFor(
      { employmentType: "employed", annualSalary: 30_000 },
      [old, now],
      Y,
    );
    expect(out.status === "known" && out.records).toEqual([now]);
  });

  it("the 2026/27 year runs 6 April 2026 to 5 April 2027: records a day either side are left out", () => {
    const inYear = annual("rental", "income", "rental_income", 10_000, "2026-04-06");
    const before = annual("rental", "income", "rental_income", 5000, "2026-04-05");
    const after = annual("rental", "income", "rental_income", 5000, "2027-04-06");
    const out = estimateInputsFor(
      { employmentType: "employed", annualSalary: 30_000 },
      [before, inYear, after],
      Y,
    );
    expect(out.status === "known" && out.records).toEqual([inYear]);
  });
});

describe("isLegacySalaryRecord", () => {
  it("needs both the paye source and the paye_salary category", () => {
    expect(isLegacySalaryRecord({ source: "paye", category: "paye_salary" })).toBe(true);
    expect(isLegacySalaryRecord({ source: "paye", category: "bonus" })).toBe(false);
    expect(isLegacySalaryRecord({ source: "rental", category: "paye_salary" })).toBe(false);
  });
});

describe("isUntaxedIncomeRecord", () => {
  it("never counts an expense, even a rental or self-employed one", () => {
    expect(isUntaxedIncomeRecord(annual("rental", "expense", "repairs_maintenance", 500))).toBe(
      false,
    );
    expect(isUntaxedIncomeRecord(annual("self-employed", "expense", "office_costs", 500))).toBe(
      false,
    );
  });

  it("counts taxable savings interest and dividends from the savings source", () => {
    expect(isUntaxedIncomeRecord(annual("savings", "income", "savings_interest", 500))).toBe(true);
    expect(isUntaxedIncomeRecord(annual("savings", "income", "dividend_income", 500))).toBe(true);
  });

  it("does not count a savings category from another source", () => {
    expect(isUntaxedIncomeRecord(annual("paye", "income", "savings_interest", 500))).toBe(false);
  });
});

describe("estimateInputsFor: the facts that decide it", () => {
  it("reads an employment type left out the same as one not answered", () => {
    // Not answered could be an employee, so a missing salary is unknown, not worked from £0.
    expect(estimateInputsFor({ annualSalary: null }, [rent(12_000)], Y)).toEqual({
      status: "unknown",
      missing: ["annualSalary"],
    });
    expect(
      estimateInputsFor({ employmentType: "", annualSalary: null }, [rent(12_000)], Y),
    ).toEqual({ status: "unknown", missing: ["annualSalary"] });
  });

  it("is unknown untaxedIncomeRecords when there are no records at all", () => {
    expect(
      estimateInputsFor({ employmentType: "employed", annualSalary: 30_000 }, null, Y),
    ).toEqual({
      status: "unknown",
      missing: ["untaxedIncomeRecords"],
    });
  });

  it("does not read a salary that is not a finite positive number as saved", () => {
    for (const annualSalary of [0, -5000, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(
        estimateInputsFor({ employmentType: "employed", annualSalary }, [rent(12_000)], Y),
      ).toEqual({ status: "unknown", missing: ["annualSalary"] });
    }
  });

  it("does not take a self-employed expense record as logged trading income", () => {
    const out = estimateInputsFor(
      { employmentType: "self-employed", annualSalary: 40_000 },
      [rent(12_000), annual("self-employed", "expense", "office_costs", 500)],
      Y,
    );
    expect(out).toEqual({ status: "unknown", missing: ["selfEmploymentRecords"] });
  });

  it("reads the share of unlinked rent from the rental property account (slice 7, decision 6)", () => {
    // The profile's property_ownership_share is no longer read. One rental property: its share,
    // with joint and no share read as 50% and a negative share as 50% (resolveAccountSharePercent).
    const share = (ownership: string, sharePercent: number | null) => {
      const out = estimateInputsFor(
        {
          employmentType: "employed",
          annualSalary: 30_000,
          accounts: [
            { id: "f", type: "Property", accountSubtype: "rental", ownership, sharePercent },
          ],
        },
        [rent(12_000)],
        Y,
      );
      return out.status === "known" ? out.options.rentalShares.unlinked.share : "unknown";
    };
    expect(share("sole", null)).toBe(100);
    expect(share("joint", null)).toBe(50);
    expect(share("joint", -10)).toBe(50);
    expect(share("joint", 100)).toBe(100);
    expect(share("joint", 40)).toBe(40);
  });
});

describe("the saved pension method reaches the estimate", () => {
  // 2026/27: 35,000 saved salary (before any sacrifice), 5,000 logged as employee pension,
  // 42,000 trading income less 2,000 costs (more than the 1,000 trading allowance, so the costs
  // are used): profit 40,000.
  // Class 4 before the maximum: 27,430 x 6% = 1,645.80.
  // Salary sacrifice: Class 1 pay 30,000, Class 1 17,430 x 8% = 1,394.40; Step 4 2,262 - 1,394.40
  // = 867.60 (Case 2); Step 5 14,460; Step 7 27,430 - 14,460 = 12,970; Step 8 259.40. 1,127.00.
  // Net pay: Class 1 pay 35,000, Class 1 1,794.40; Step 4 467.60; Step 5 7,793.33; Step 7
  // 19,636.67; Step 8 392.73. 860.33.
  const records = [
    annual("self-employed", "income", "self_employed_income", 42_000),
    annual("self-employed", "expense", "office_costs", 2000),
    annual("paye", "expense", "paye_pension", 5000),
  ];
  const facts = { employmentType: "employed", annualSalary: 35_000 };
  const class4For = (isSalarySacrifice: boolean | null | undefined) => {
    const inputs = estimateInputsFor({ ...facts, isSalarySacrifice }, records, Y);
    if (inputs.status !== "known") {
      throw new Error(`expected a known estimate, got ${inputs.status}`);
    }
    return { inputs, result: calculateEstimatedTax(inputs) };
  };

  it("salary sacrifice: the option is set and Class 4 is 1,127.00", () => {
    const { inputs, result } = class4For(true);
    expect(inputs.options.isSalarySacrifice).toBe(true);
    expect(result.class1AssumedAtMainRate).toBe(1394.4);
    expect(result.seClass4NIDue).toBe(1127);
  });

  it.each([
    ["net pay", false],
    ["not answered (null)", null],
    ["left out", undefined],
  ])("%s: net pay, Class 4 is 860.33", (_label, method) => {
    const { inputs, result } = class4For(method);
    expect(inputs.options.isSalarySacrifice).toBe(false);
    expect(result.class1AssumedAtMainRate).toBe(1794.4);
    expect(result.seClass4NIDue).toBe(860.33);
  });
});
