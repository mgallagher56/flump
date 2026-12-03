import { describe, expect, it } from "vite-plus/test";
import type { ProfileFacts } from "../input.js";
import * as psaBand from "./psa-band.js";
import { selectPsaBand } from "./psa-band.js";

const FACTS: ProfileFacts = {
  annualSalary: 32_000,
  employmentType: "employed",
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
  pensionPercent: 5,
  isSalarySacrifice: null,
};

const opts = { taxYear: "2026/27" } as const;

describe("selectPsaBand", () => {
  it("is basic for an English employee on £32,000", () => {
    expect(selectPsaBand(FACTS, opts)).toBe("basic");
  });

  it("is higher for £70,000 and additional above £125,140", () => {
    expect(selectPsaBand({ ...FACTS, annualSalary: 70_000 }, opts)).toBe("higher");
    expect(selectPsaBand({ ...FACTS, annualSalary: 200_000 }, opts)).toBe("additional");
  });

  it("maps Scottish bands to the PSA bands", () => {
    expect(selectPsaBand({ ...FACTS, taxRegion: "SCOTLAND" }, opts)).toBe("basic");
    expect(selectPsaBand({ ...FACTS, taxRegion: "SCOTLAND", annualSalary: 70_000 }, opts)).toBe(
      "higher",
    );
  });

  it("claims no band when income is not saved", () => {
    expect(selectPsaBand({ ...FACTS, annualSalary: null }, opts)).toBeNull();
    expect(selectPsaBand({ ...FACTS, annualSalary: 0 }, opts)).toBeNull();
  });

  it("counts other income: £45,000 salary plus £10,000 other income is higher rate", () => {
    // £45,000 is below the £50,270 higher-rate threshold. With £10,000 more it is £55,000, still
    // above it after the 5% pension (£2,250) either reduces the income or extends the basic band.
    const salaryOnly = { ...FACTS, annualSalary: 45_000 };
    expect(selectPsaBand(salaryOnly, opts)).toBe("basic");
    expect(selectPsaBand(salaryOnly, { ...opts, otherAnnualIncome: 10_000 })).toBe("higher");
  });
});

describe("psa-band module", () => {
  it("no longer exports the profile rental income reader (system audit slice 9 part two)", () => {
    expect("otherAnnualIncomeFromProfile" in psaBand).toBe(false);
  });
});

describe("selectPsaBand: facts it needs and the year it uses", () => {
  it("claims no band when the pension rate is not set", () => {
    expect(selectPsaBand({ ...FACTS, pensionPercent: null }, opts)).toBeNull();
  });

  it("claims no band for a tax year it has no rates for", () => {
    // @ts-expect-error -- the tax year type lists only supported years, and this test checks an unsupported one gives no band
    expect(selectPsaBand(FACTS, { taxYear: "1999/00" })).toBeNull();
  });

  it("uses England, Wales and NI bands of the year asked for: 2020/21 higher rate above 50,000", () => {
    // GOV.UK Income Tax rates and Personal Allowances, 2020/21: allowance 12,500, basic rate band
    // 37,500, so the higher rate starts above 50,000 of pay. No pension.
    // 50,000: taxable 37,500, not over the band: basic. 50,100: taxable 37,600: higher.
    const y2020 = { taxYear: "2020/21" } as const;
    const eng = { ...FACTS, pensionPercent: 0 };
    expect(selectPsaBand({ ...eng, annualSalary: 50_000 }, y2020)).toBe("basic");
    expect(selectPsaBand({ ...eng, annualSalary: 50_100 }, y2020)).toBe("higher");
  });
});
