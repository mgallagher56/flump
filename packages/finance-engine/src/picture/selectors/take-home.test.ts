import { describe, expect, it } from "vite-plus/test";
import { UK_TAX_VECTORS } from "../../test-vectors/uk-tax.vectors.js";
import { figureUnknown, isFigureKnown } from "../figure.js";
import type { Figure } from "../figure.js";
import type { ProfileFacts } from "../input.js";
import { profileFactsFromProfile } from "../input.js";
import {
  ASSUMED_NO_STUDENT_LOAN_NOTE,
  ASSUMED_REGION_NOTE,
  selectTakeHome,
  takeHomeLeavesOut,
} from "./take-home.js";
import type { TakeHome } from "./take-home.js";

const FACTS: ProfileFacts = {
  annualSalary: 50_000,
  employmentType: "employed",
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
  pensionPercent: 5,
  isSalarySacrifice: false,
};

function value(fig: Figure<TakeHome>): TakeHome {
  if (!isFigureKnown(fig)) {
    throw new Error(`expected known, got unknown: ${JSON.stringify(fig)}`);
  }
  return fig.value;
}

/** The known take-home worked out from a saved salary, or a clear failure otherwise. */
function workedOut(fig: Figure<TakeHome>): Extract<TakeHome, { basis: "worked-out" }> {
  const v = value(fig);
  if (v.basis !== "worked-out") {
    throw new Error(`expected a worked-out take-home: ${JSON.stringify(v)}`);
  }
  return v;
}

const opts = { taxYear: "2026/27" } as const;

describe("selectTakeHome", () => {
  it("uses Scottish bands for a Scottish employed £50,000 (vector value) and differs from England", () => {
    const vector = UK_TAX_VECTORS.find((v) => v.id === "scotland.incomeTax.2026-27.50000");
    expect(vector?.expected).toBe(8982.05);
    // Pension is net-pay, so income tax is on 50,000 less the pension; use 0% to hit the vector.
    const scot = value(
      selectTakeHome({ ...FACTS, taxRegion: "SCOTLAND", pensionPercent: 0 }, opts),
    );
    const eng = value(selectTakeHome({ ...FACTS, pensionPercent: 0 }, opts));
    expect(scot.incomeTax).toBe(vector?.expected);
    expect(scot.region).toBe("SCOTLAND");
    expect(eng.region).toBe("ENGLAND_NI_WALES");
    expect(scot.incomeTax).not.toBe(eng.incomeTax);
    expect(scot.monthly).not.toBe(eng.monthly);
  });

  it("applies a Plan 2 student loan at £38,000", () => {
    const base = { ...FACTS, annualSalary: 38_000 };
    const none = value(selectTakeHome(base, opts));
    const plan2 = value(selectTakeHome({ ...base, studentLoanPlans: ["PLAN_2"] }, opts));
    expect(none.studentLoan).toBe(0);
    expect(plan2.studentLoan).toBeGreaterThan(0);
    expect(plan2.monthly).toBeLessThan(none.monthly);
  });

  it("prefers an undergraduate plan over postgraduate", () => {
    const fig = value(
      selectTakeHome(
        { ...FACTS, annualSalary: 38_000, studentLoanPlans: ["POSTGRAD", "PLAN_2"] },
        opts,
      ),
    );
    const plan2 = value(
      selectTakeHome({ ...FACTS, annualSalary: 38_000, studentLoanPlans: ["PLAN_2"] }, opts),
    );
    expect(fig.studentLoan).toBe(plan2.studentLoan);
  });

  it.each([
    ["annualSalary", { annualSalary: null }],
    ["annualSalary", { annualSalary: 0 }],
    ["employmentType", { employmentType: null }],
    ["pensionPercent", { pensionPercent: null }],
    ["isSalarySacrifice", { isSalarySacrifice: null }],
  ] as const)("is unknown when %s is missing", (key, patch) => {
    const fig = selectTakeHome({ ...FACTS, ...patch }, opts);
    expect(fig).toEqual({ status: "unknown", missing: [key], reason: "not-set" });
  });

  it("lists every missing key at once", () => {
    const fig = selectTakeHome(
      { ...FACTS, employmentType: null, pensionPercent: null, isSalarySacrifice: null },
      opts,
    );
    expect(fig).toEqual({
      status: "unknown",
      missing: ["employmentType", "pensionPercent", "isSalarySacrifice"],
      reason: "not-set",
    });
  });

  it("never returns gross as take-home for 'other' employment", () => {
    const fig = selectTakeHome({ ...FACTS, employmentType: "other" }, opts);
    expect(fig.status).toBe("unknown");
    expect(fig.status === "unknown" && fig.missing).toContain("employmentType");
  });

  it("assumes England, Wales and Northern Ireland rates when the region is not set", () => {
    const fig = selectTakeHome({ ...FACTS, taxRegion: null }, opts);
    expect(fig).toMatchObject({ status: "known", provenance: "assumption" });
    expect(isFigureKnown(fig) && fig.assumptions).toEqual([
      "Assuming England, Wales and Northern Ireland rates.",
    ]);
    expect(ASSUMED_REGION_NOTE).toBe("Assuming England, Wales and Northern Ireland rates.");
    expect(value(fig).region).toBe("ENGLAND_NI_WALES");
  });

  it("assumes no student loan when the plans are not answered", () => {
    const fig = selectTakeHome({ ...FACTS, studentLoanPlans: null }, opts);
    expect(isFigureKnown(fig) && fig.assumptions).toEqual([ASSUMED_NO_STUDENT_LOAN_NOTE]);
    expect(value(fig).studentLoan).toBe(0);
  });

  it("is derived with no assumptions when everything is answered", () => {
    const fig = selectTakeHome(FACTS, opts);
    expect(fig).toMatchObject({ status: "known", provenance: "derived" });
    expect(isFigureKnown(fig) && fig.assumptions).toBeUndefined();
  });

  it("maps Wales and Northern Ireland to the England, NI and Wales bands", () => {
    const eng = value(selectTakeHome(FACTS, opts));
    for (const taxRegion of ["WALES", "NORTHERN_IRELAND"] as const) {
      expect(value(selectTakeHome({ ...FACTS, taxRegion }, opts)).incomeTax).toBe(eng.incomeTax);
    }
  });

  it("charges exact Class 4 NI on £50,000 self-employed profit in 2026/27", () => {
    // (50,000 - 12,570) x 6% = 2,245.80; above the upper profits limit only 2% applies.
    const fig = selectTakeHome(
      { ...FACTS, employmentType: "self-employed", pensionPercent: 0, isSalarySacrifice: null },
      opts,
    );
    expect(value(fig).nationalInsurance).toBeCloseTo(2245.8, 2);
  });

  it("does not ask the self-employed about salary sacrifice", () => {
    const fig = selectTakeHome(
      { ...FACTS, employmentType: "self-employed", isSalarySacrifice: null },
      opts,
    );
    expect(fig.status).toBe("known");
  });

  it("takes sacrificed salary out of take-home (hand-calculated, England 2026/27)", () => {
    // £40,000 with 5% sacrificed: pay 38,000; tax (38,000 - 12,570) x 20% = 5,086;
    // NI (38,000 - 12,570) x 8% = 2,034.40; net 30,879.60.
    const fig = selectTakeHome(
      { ...FACTS, annualSalary: 40_000, pensionPercent: 5, isSalarySacrifice: true },
      opts,
    );
    expect(value(fig)).toMatchObject({ pension: 2000, annual: 30_880, monthly: 2573 });
    expect(value(fig).incomeTax).toBeCloseTo(5086, 2);
    expect(value(fig).nationalInsurance).toBeCloseTo(2034.4, 2);
  });

  it("combines Scottish bands with a Plan 2 loan; the loan does not depend on region", () => {
    const base = { ...FACTS, annualSalary: 38_000, studentLoanPlans: ["PLAN_2"] };
    const scot = value(selectTakeHome({ ...base, taxRegion: "SCOTLAND" }, opts));
    const eng = value(selectTakeHome({ ...base, taxRegion: "ENGLAND" }, opts));
    expect(scot.region).toBe("SCOTLAND");
    expect(scot.studentLoan).toBeGreaterThan(0);
    expect(scot.studentLoan).toBe(eng.studentLoan);
    expect(scot.incomeTax).not.toBe(eng.incomeTax);
  });

  it("uses Class 4 NI for the self-employed", () => {
    const emp = value(selectTakeHome(FACTS, opts));
    const se = value(selectTakeHome({ ...FACTS, employmentType: "self-employed" }, opts));
    expect(se.nationalInsurance).toBeGreaterThan(0);
    expect(se.nationalInsurance).not.toBe(emp.nationalInsurance);
  });

  it("returns unknown 'unsupported-year' instead of throwing", () => {
    // @ts-expect-error -- the tax year type lists only supported years, and this test checks an unsupported one gives unknown
    const fig = selectTakeHome(FACTS, { taxYear: "2099/00" });
    expect(fig).toEqual({ status: "unknown", missing: [], reason: "unsupported-year" });
  });

  it("reports whole-pound monthly and annual that reconcile with the deductions", () => {
    const v = workedOut(selectTakeHome(FACTS, opts));
    expect(Number.isInteger(v.monthly)).toBe(true);
    expect(Number.isInteger(v.annual)).toBe(true);
    expect(v.annual).toBe(
      Math.round(50_000 - v.pension - v.incomeTax - v.nationalInsurance - v.studentLoan),
    );
    expect(v.taxYear).toBe("2026/27");
  });

  it("merges overrides over the facts", () => {
    const withPension = value(selectTakeHome(FACTS, opts));
    const without = value(selectTakeHome(FACTS, { ...opts, overrides: { pensionPercent: 0 } }));
    expect(without.pension).toBe(0);
    expect(without.monthly).toBeGreaterThan(withPension.monthly);
    expect(selectTakeHome(FACTS, { ...opts, overrides: { annualSalary: null } }).status).toBe(
      "unknown",
    );
  });
});

describe("profileFactsFromProfile", () => {
  it("does not invent defaults", () => {
    expect(profileFactsFromProfile({})).toEqual({
      annualSalary: null,
      employmentType: null,
      taxRegion: null,
      studentLoanPlans: null,
      pensionPercent: null,
      isSalarySacrifice: null,
      monthlyTakeHome: null,
      housingStatus: null,
      monthlyHousingCost: null,
      propertyOwnershipShare: null,
    });
  });

  it("converts numeric strings, blanks to null, keeps 0 and [] meaningful", () => {
    const facts = profileFactsFromProfile({
      annualSalary: "42000",
      pensionPercent: "0",
      employmentType: "employed",
      taxRegion: "WALES",
      studentLoanPlans: [],
      isSalarySacrifice: false,
    });
    expect(facts).toMatchObject({
      annualSalary: 42_000,
      pensionPercent: 0,
      studentLoanPlans: [],
      isSalarySacrifice: false,
    });
    expect(profileFactsFromProfile({ annualSalary: "" }).annualSalary).toBeNull();
  });

  it("falls back to the legacy single plan only when plans are absent", () => {
    expect(profileFactsFromProfile({ studentLoanPlan: "PLAN_2" }).studentLoanPlans).toEqual([
      "PLAN_2",
    ]);
    expect(profileFactsFromProfile({ studentLoanPlan: "NONE" }).studentLoanPlans).toEqual([]);
    expect(
      profileFactsFromProfile({ studentLoanPlan: "PLAN_2", studentLoanPlans: ["PLAN_1"] })
        .studentLoanPlans,
    ).toEqual(["PLAN_1"]);
  });
});

// Slice 6 (owner decision 3): the pension columns have no default, so a stored value is the
// user's answer, including exactly 5% and 3%, and an unset rate is unknown, never 5% or 0.
describe("pension answers (slice 6)", () => {
  const employee30k: ProfileFacts = {
    annualSalary: 30_000,
    employmentType: "employed",
    taxRegion: "ENGLAND",
    studentLoanPlans: [],
    pensionPercent: null,
    isSalarySacrifice: false,
  };

  it("an unset pension rate leaves take-home unknown, naming pensionPercent", () => {
    expect(selectTakeHome(employee30k, opts)).toEqual({
      status: "unknown",
      missing: ["pensionPercent"],
      reason: "not-set",
    });
  });

  it("an unset rate and method name both, never a stand-in", () => {
    const fig = selectTakeHome({ ...employee30k, isSalarySacrifice: null }, opts);
    expect(fig.status === "unknown" && fig.missing).toEqual([
      "pensionPercent",
      "isSalarySacrifice",
    ]);
  });

  it("a chosen 5% by net pay counts as chosen: £1,993 a month on £30,000", () => {
    // 2026/27, England. Pension 30,000 x 5% = 1,500 (net pay: off before tax, not before NI).
    // Tax (30,000 - 1,500 - 12,570) x 20% = 3,186. NI (30,000 - 12,570) x 8% = 1,394.40.
    // Take-home 30,000 - 1,500 - 3,186 - 1,394.40 = 23,919.60 a year; / 12 = 1,993.30 -> £1,993.
    const v = value(selectTakeHome({ ...employee30k, pensionPercent: 5 }, opts));
    expect(v).toMatchObject({ basis: "worked-out", annual: 23_920, monthly: 1993, pension: 1500 });
  });

  it("a chosen 5% with salary sacrifice is kept as chosen: £2,003 a month", () => {
    // Salary sacrifice: pay for tax and NI is 28,500. Tax (28,500 - 12,570) x 20% = 3,186.
    // NI (28,500 - 12,570) x 8% = 1,274.40. Take-home 30,000 - 1,500 - 3,186 - 1,274.40 =
    // 24,039.60; / 12 = 2,003.30 -> £2,003. (Before slice 6 a stored true beside 5% and 3% was
    // read as not set.)
    const facts = profileFactsFromProfile({
      annualSalary: 30_000,
      employmentType: "employed",
      taxRegion: "ENGLAND",
      studentLoanPlans: [],
      pensionPercent: 5,
      pensionEmployerPercent: 3,
      isSalarySacrifice: true,
    });
    expect(facts.isSalarySacrifice).toBe(true);
    expect(value(selectTakeHome(facts, opts)).monthly).toBe(2003);
  });

  it("a stored null method and rates read as not set", () => {
    const facts = profileFactsFromProfile({
      pensionPercent: null,
      pensionEmployerPercent: null,
      isSalarySacrifice: null,
    });
    expect(facts).toMatchObject({ pensionPercent: null, isSalarySacrifice: null });
  });
});

// Slice 6 (owner decision 2 option A): a take-home typed in onboarding is stored as net pay and
// the salary left empty. It is the take-home when no salary is saved.
describe("typed take-home (slice 6)", () => {
  const typedOnly: ProfileFacts = {
    annualSalary: null,
    employmentType: "employed",
    taxRegion: null,
    studentLoanPlans: null,
    pensionPercent: null,
    isSalarySacrifice: null,
    monthlyTakeHome: 2500,
  };

  it("a typed £2,500 a month is the take-home as given: £2,500 a month, £30,000 a year", () => {
    // Net pay as typed: 2,500 a month; 2,500 x 12 = 30,000 a year. Nothing is taken off it, and
    // tax, NI, pension and student loan are not set (they need pay before tax).
    expect(selectTakeHome(typedOnly, opts)).toEqual({
      status: "known",
      provenance: "user",
      value: {
        basis: "typed",
        monthly: 2500,
        annual: 30_000,
        incomeTax: null,
        nationalInsurance: null,
        studentLoan: null,
        pension: null,
        taxYear: null,
        region: null,
      },
    });
  });

  it("reads monthly_take_home from the stored profile", () => {
    const facts = profileFactsFromProfile({ monthlyTakeHome: "2500" });
    expect(facts.monthlyTakeHome).toBe(2500);
    expect(profileFactsFromProfile({ monthlyTakeHome: 0 }).monthlyTakeHome).toBeNull();
  });

  it("a saved salary wins over a typed take-home", () => {
    const fig = value(
      selectTakeHome(
        {
          ...typedOnly,
          annualSalary: 30_000,
          pensionPercent: 5,
          isSalarySacrifice: false,
          taxRegion: "ENGLAND",
          studentLoanPlans: [],
        },
        opts,
      ),
    );
    expect(fig).toMatchObject({ basis: "worked-out", monthly: 1993 });
  });

  it("with neither salary nor typed take-home, it is unknown and names the salary", () => {
    const fig = selectTakeHome({ ...typedOnly, monthlyTakeHome: null }, opts);
    expect(fig.status === "unknown" && fig.missing).toContain("annualSalary");
  });
});

describe("typed take-home: when it is used", () => {
  const typedOnly: ProfileFacts = {
    annualSalary: null,
    employmentType: "employed",
    taxRegion: null,
    studentLoanPlans: null,
    pensionPercent: null,
    isSalarySacrifice: null,
    monthlyTakeHome: 2500,
  };

  it("uses the typed take-home when the saved salary is 0, since 0 is not a salary", () => {
    const fig = value(selectTakeHome({ ...typedOnly, annualSalary: 0 }, opts));
    expect(fig).toMatchObject({ basis: "typed", monthly: 2500 });
  });

  it("does not use a typed take-home of 0 or less", () => {
    for (const monthlyTakeHome of [0, -100]) {
      const fig = selectTakeHome({ ...typedOnly, monthlyTakeHome }, opts);
      expect(fig.status === "unknown" && fig.missing).toContain("annualSalary");
    }
  });
});

// Pension methods, hand-worked for 2026/27 England, Wales and NI: Personal Allowance 12,570,
// basic rate 20% on the first 37,700 of taxable income, higher rate 40% (GOV.UK Income Tax rates
// and Personal Allowances, 2026/27); Class 1 employee NI 8% from 12,570 to 50,270 (GOV.UK Rates and
// thresholds for employers 2026 to 2027); Class 4 NI 6% from 12,570 to 50,270 and 2% above (GOV.UK
// Self-employed National Insurance rates, 2026/27). Relief at source: a percentage is the total
// going into the pension, including basic-rate relief (owner decision, 19 Nov 2026: "Yes,
// including relief"). The member pays 80% of it from take-home and the gross extends the basic
// rate band (FA 2004 s.192; ITA 2007 s.414 by analogy).
describe("pension method answers", () => {
  const selfEmployed80k: ProfileFacts = {
    annualSalary: 80_000,
    employmentType: "self-employed",
    taxRegion: "ENGLAND",
    studentLoanPlans: [],
    pensionPercent: 5,
    isSalarySacrifice: null,
  };

  it("keeps a self-employed relief-at-source answer: income tax 18,632 on 80,000 profit", () => {
    // Gross 5% x 80,000 = 4,000 in the pension; paid from take-home 4,000 x 0.8 = 3,200.
    // Taxable 80,000 - 12,570 = 67,430. Basic band 37,700 + 4,000 = 41,700 x 20% = 8,340;
    // 67,430 - 41,700 = 25,730 x 40% = 10,292. Income tax 8,340 + 10,292 = 18,632.
    // Class 4 is on profit, not the pension: 37,700 x 6% = 2,262 plus (80,000 - 50,270) x 2% =
    // 594.60, total 2,856.60.
    const v = value(
      selectTakeHome({ ...selfEmployed80k, pensionMethod: "relief-at-source" }, opts),
    );
    expect(v.incomeTax).toBe(18_632);
    // Floating point: 2,856.60 to the penny.
    expect(v.nationalInsurance).toBeCloseTo(2856.6, 2);
    expect(v.pension).toBe(3200);
  });

  it("treats a self-employed salary sacrifice answer as net pay: income tax 17,832", () => {
    // Salary sacrifice needs an employer, so the 4,000 is taken off income before tax (net pay).
    // Taxable 80,000 - 4,000 - 12,570 = 63,430. 37,700 x 20% = 7,540; 25,730 x 40% = 10,292.
    // Income tax 7,540 + 10,292 = 17,832.
    const v = value(
      selectTakeHome({ ...selfEmployed80k, pensionMethod: "salary-sacrifice" }, opts),
    );
    expect(v.incomeTax).toBe(17_832);
    expect(v.pension).toBe(4000);
  });

  it("keeps an employee's relief-at-source answer over the salary sacrifice answer", () => {
    // Employee 30,000, 5% relief at source: 1,500 in the pension, 1,500 x 0.8 = 1,200 paid from
    // take-home. Tax is on the full pay: (30,000 - 12,570) x 20% = 3,486. NI 17,430 x 8% = 1,394.40.
    // Take-home 30,000 - 3,486 - 1,394.40 - 1,200 = 23,919.60; a month 1,993.30, so 1,993.
    const v = value(
      selectTakeHome(
        {
          annualSalary: 30_000,
          employmentType: "employed",
          taxRegion: "ENGLAND",
          studentLoanPlans: [],
          pensionPercent: 5,
          isSalarySacrifice: false,
          pensionMethod: "relief-at-source",
        },
        opts,
      ),
    );
    expect(v.incomeTax).toBe(3486);
    expect(v.pension).toBe(1200);
    expect(v.monthly).toBe(1993);
  });
});

describe("takeHomeLeavesOut", () => {
  const LOAN_NOTE =
    "The 2027/28 repayment threshold for this student loan plan is not published yet, so repayments are not included.";

  it("is empty for an unknown take-home", () => {
    expect(takeHomeLeavesOut(figureUnknown(["annualSalary"], "not-set"))).toEqual([]);
  });

  it("keeps only the refused-plan notice, not the other assumptions", () => {
    // 2027/28 with Plan 1 (no published threshold) and no region saved: two assumptions, and
    // only the loan notice says what the take-home leaves out.
    const fig = selectTakeHome(
      { ...FACTS, taxRegion: null, studentLoanPlans: ["PLAN_1"] },
      { taxYear: "2027/28" },
    );
    if (!isFigureKnown(fig)) {
      throw new Error(`expected known, got unknown: ${JSON.stringify(fig)}`);
    }
    expect(fig.assumptions).toEqual([ASSUMED_REGION_NOTE, LOAN_NOTE]);
    expect(takeHomeLeavesOut(fig)).toEqual([LOAN_NOTE]);
  });

  it("is empty when the take-home leaves nothing out", () => {
    expect(takeHomeLeavesOut(selectTakeHome({ ...FACTS, taxRegion: null }, opts))).toEqual([]);
    expect(takeHomeLeavesOut(selectTakeHome(FACTS, opts))).toEqual([]);
  });
});

describe("selectTakeHome outside the UK", () => {
  const abroad: ProfileFacts = { ...FACTS, ukRules: false };

  it("uses the typed take-home and leaves a saved salary out", () => {
    const v = value(selectTakeHome({ ...abroad, monthlyTakeHome: 2900 }, opts));
    expect(v.basis).toBe("typed");
    expect(v.monthly).toBe(2900);
  });

  it("asks for the take-home, never a salary, when none is typed", () => {
    expect(selectTakeHome(abroad, opts)).toMatchObject({
      status: "unknown",
      missing: ["monthlyTakeHome"],
    });
    // The same facts in the UK work one out.
    expect(value(selectTakeHome(FACTS, opts)).basis).toBe("worked-out");
  });
});
