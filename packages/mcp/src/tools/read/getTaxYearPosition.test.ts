import type { BuildContextPackInput, ProfileFacts, TaxRecord } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import { callResult } from "../../testing/call-result.js";
import type { ResultEnvelope } from "../../testing/call-result.js";
import { connectTestClient } from "../../testing/client.js";
import { emptyUser } from "../../testing/personas.js";
import { getTaxYearPositionResult } from "./getTaxYearPosition.js";

// Mostly tool plumbing: field names, missing-data entries, notes and provenance. The tax figures
// asserted here (the 2025/26 allowance split and the 2027/28 property bands) are worked by hand
// in the test comments; the property bands repeat the owner-signed row 2 of
// tax-calculator.property-rates.test.ts.

type Env = ResultEnvelope<typeof getTaxYearPositionResult>;

const facts = (over: Partial<ProfileFacts> = {}): ProfileFacts => ({
  annualSalary: null,
  employmentType: null,
  taxRegion: null,
  studentLoanPlans: null,
  pensionPercent: null,
  isSalarySacrifice: null,
  ...over,
});

const rent = (r: Partial<TaxRecord> = {}): TaxRecord =>
  ({
    id: "rent1",
    userId: "u",
    type: "income",
    source: "rental",
    category: "rental_income",
    name: "Flat rent",
    amount: 500,
    frequency: "monthly",
    date: "2025-04-01",
    endDate: null,
    notes: null,
    receiptFilename: null,
    receiptMimeType: null,
    ...r,
  }) as TaxRecord;

async function position(
  profileFacts: ProfileFacts,
  taxRecords: Array<TaxRecord> = [],
  rows: Pick<BuildContextPackInput, "accounts" | "closedAccounts"> = {},
) {
  const data: BuildContextPackInput = {
    ...emptyUser,
    ...rows,
    profileFacts,
    taxRecords,
  };
  const h = await connectTestClient(data);
  try {
    return await callResult(getTaxYearPositionResult, h, "get_tax_year_position", {
      taxYear: "2025/26",
    });
  } finally {
    await h.close();
  }
}

const expectAsked = (e: Env) => {
  for (const m of e.missing) {
    expect(m.why.length, m.field).toBeGreaterThan(0);
    expect(m.askUser.length, m.field).toBeGreaterThan(0);
  }
};

describe("get_tax_year_position missing data", () => {
  it("with no salary and no records asks for the salary, then about Child Benefit", async () => {
    const e = await position(facts());
    expect(e.missing.map((m) => m.field)).toEqual(["annualSalary", "childBenefit"]);
    expect(e.result.estimate).toBeNull();
    expectAsked(e);
  });

  it("with records but no saved salary asks for the salary and gives no estimate", async () => {
    const e = await position(facts({ employmentType: "employed" }), [rent()]);
    expect(e.missing.map((m) => m.field)).toEqual(["annualSalary", "childBenefit"]);
    expect(e.result.estimate).toBeNull();
    expectAsked(e);
  });

  it("asks a self-employed person for trading records when none are kept", async () => {
    const e = await position(facts({ employmentType: "self-employed", annualSalary: 30_000 }), [
      rent(),
    ]);
    expect(e.missing.map((m) => m.field)).toEqual(["selfEmploymentRecords", "childBenefit"]);
    expect(e.result.estimate).toBeNull();
    expectAsked(e);
  });

  it("asks about income outside PAYE when only a salary is saved", async () => {
    const e = await position(facts({ employmentType: "employed", annualSalary: 40_000 }));
    expect(e.missing.map((m) => m.field)).toEqual(["untaxedIncomeRecords", "childBenefit"]);
    expect(e.result.estimate).toBeNull();
    expectAsked(e);
  });

  it("asks for a salary beside an estimate when the salary does not decide it", async () => {
    // Retired (saved as "other"): the salary is not needed for the estimate, so it is worked out
    // from the rent.
    const e = await position(facts({ employmentType: "other" }), [rent()]);
    expect(e.result.estimate).not.toBeNull();
    expect(e.missing.map((m) => m.field)).toEqual(["annualSalary", "childBenefit"]);
    expectAsked(e);
  });

  it("asks only about Child Benefit when every fact the estimate needs is saved", async () => {
    const e = await position(facts({ employmentType: "employed", annualSalary: 40_000 }), [rent()]);
    expect(e.result.estimate).not.toBeNull();
    expect(e.missing.map((m) => m.field)).toEqual(["childBenefit"]);
    expectAsked(e);
  });
});

describe("get_tax_year_position notes, provenance and bands", () => {
  it("explains an assumed region and names where the figures come from", async () => {
    const e = await position(facts({ employmentType: "employed", annualSalary: 40_000 }), [rent()]);
    const region = e.assumptions.find((a) => a.field === "region");
    expect(region?.source).toBe("default");
    expect(region?.reason?.length).toBeGreaterThan(0);
    expect(e.provenance).toMatchObject({
      income: "profile_and_tax_records",
      estimate: "tax_page_calculation",
    });
  });

  it("outside Scotland has the three general notes and nothing about Scottish rates", async () => {
    const e = await position(facts({ employmentType: "employed", annualSalary: 40_000 }), [rent()]);
    expect(e.result.notes).toHaveLength(3);
    for (const n of e.result.notes) {
      expect(n.length).toBeGreaterThan(0);
    }
    expect(e.result.notes.join(" ")).not.toMatch(/Scottish/);
  });

  it("says Flump does not send anything to HMRC or file returns (E28)", async () => {
    const e = await position(facts({ employmentType: "self-employed" }), [rent()]);
    expect(e.result.notes).toContain("Flump does not send anything to HMRC or file tax returns.");
  });

  it("reads taxable non-savings income from the engine's allowance split", async () => {
    // The tool must not take the whole allowance off non-savings income itself. 2025/26: salary
    // 50,000 and dividends 10,000, taxable 47,430. Setting 270 of the 12,570 allowance against
    // the dividends puts their 500 allowance wholly above the 37,700 basic rate limit: 270 x
    // 33.75% saved for 270 x 20% more on the salary (ITA 2007 s.25(2)). So 12,300 is set
    // against the salary and taxable non-savings income is 50,000 - 12,300 = 37,700 (the old
    // rule gave 37,430).
    const dividends = rent({
      id: "div1",
      source: "savings",
      category: "dividend_income",
      amount: 10_000,
      frequency: "annual",
      date: "2025-06-06",
    });
    const e = await position(facts({ employmentType: "employed", annualSalary: 50_000 }), [
      dividends,
    ]);
    expect(e.result.incomeTaxBands?.taxableGbp).toBe(37_700);
  });

  it("lists the bands from the lowest rate up", async () => {
    const e = await position(facts({ employmentType: "employed", annualSalary: 40_000 }), [rent()]);
    const rates = e.result.incomeTaxBands?.bands.map((b) => b.ratePct) ?? [];
    expect(rates.length).toBeGreaterThan(1);
    expect(rates).toEqual([...rates].sort((a, b) => a - b));
  });
});

describe("get_tax_year_position bands for 2027/28 property income (ITA 2007 s.16A)", () => {
  // The other income is 45,000 either way: a salary, or a salary of 30,000 and a trade that took
  // 16,000, less the 1,000 trading allowance (ITTOIA 2005 s.783A) = 15,000.
  it.each([
    ["a salary", 45_000, 0],
    ["a salary and a trade", 30_000, 16_000],
  ] as const)(
    "shows property income at the property rates, stacked above %s",
    async (_other, annualSalary, trade) => {
      // Signed row 2 of tax-calculator.property-rates.test.ts. 2027/28, England: salary 45,000,
      // rent 25,000 less 5,000 repairs = profit 20,000 (finance costs 6,000 only give the credit).
      // Allowance 12,570 against the salary first (ITA 2007 s.25(3A)): salary taxable 32,430,
      // all basic at 20% = 6,486. Property is the top slice, 32,430 to 52,430, at 24/44/49:
      // 37,700 - 32,430 = 5,270 x 24% = 1,264.80; 20,000 - 5,270 = 14,730 x 44% = 6,481.20.
      // Total property tax 7,746, the ledger's rental tax before the credit.
      const at = { date: "2027-06-06", frequency: "annual" } as Partial<TaxRecord>;
      const records = [
        rent({ ...at, amount: 25_000 }),
        rent({
          ...at,
          id: "rep1",
          type: "expense",
          category: "repairs_maintenance",
          amount: 5000,
        }),
        rent({
          ...at,
          id: "int1",
          type: "expense",
          category: "mortgage_interest",
          amount: 6000,
        }),
        ...(trade > 0
          ? [
              rent({
                ...at,
                id: "trade1",
                source: "self-employed",
                category: "self_employed_income",
                amount: trade,
              }),
            ]
          : []),
      ];
      const h = await connectTestClient({
        ...emptyUser,
        profileFacts: facts({ employmentType: "employed", annualSalary, taxRegion: "ENGLAND" }),
        taxRecords: records,
      });
      try {
        const e = await callResult(getTaxYearPositionResult, h, "get_tax_year_position", {
          taxYear: "2027/28",
        });
        const { incomeTaxBands, section24 } = e.result;
        expect(incomeTaxBands?.taxableGbp).toBe(52_430);
        expect(incomeTaxBands?.bands).toEqual([
          { name: "Basic", ratePct: 20, taxableGbp: 32_430, taxGbp: 6486 },
          { name: "Higher", ratePct: 40, taxableGbp: 0, taxGbp: 0 },
          { name: "Additional", ratePct: 45, taxableGbp: 0, taxGbp: 0 },
          { name: "Property basic", ratePct: 24, taxableGbp: 5270, taxGbp: 1264.8 },
          { name: "Property higher", ratePct: 44, taxableGbp: 14_730, taxGbp: 6481.2 },
          { name: "Property additional", ratePct: 49, taxableGbp: 0, taxGbp: 0 },
        ]);
        expect(incomeTaxBands?.topBand).toBe("Property higher");
        expect(section24.rentalTaxBeforeCreditGbp).toBe(7746);
      } finally {
        await h.close();
      }
    },
  );
});

describe("get_tax_year_position verification for a provisional year (ruling B)", () => {
  it("gives 2027/28 as unverified: rates announced but not yet law", async () => {
    const h = await connectTestClient({ ...emptyUser, profileFacts: facts() });
    try {
      const e = await callResult(getTaxYearPositionResult, h, "get_tax_year_position", {
        taxYear: "2027/28",
      });
      expect(e.verification).toEqual({
        status: "unverified",
        detail:
          "2027/28 figures use rates that are announced but not yet law. They have been checked against the announced rates. Treat them as an estimate.",
      });
    } finally {
      await h.close();
    }
  });
});

describe("get_tax_year_position with a jointly owned rental sold and closed since", () => {
  it("still takes the person's half of its rent, as when it was open", async () => {
    // £20,000 a year from a flat held half and half, beside a house of their own, so an unlinked
    // record would count whole. Their half is 10,000, less the
    // 1,000 property allowance.
    const flat = {
      id: "flat",
      name: "Flat",
      type: "Property",
      accountSubtype: "rental",
      balance: 0,
      ownership: "joint",
      sharePercent: 50,
    } as const;
    const house = { ...flat, id: "house", ownership: "sole", sharePercent: null } as const;
    const record = rent({
      amount: 20_000,
      frequency: "annual",
      date: "2025-05-01",
      accountId: "flat",
    });
    const me = facts({ employmentType: "employed", annualSalary: 40_000 });
    const open = await position(me, [record], { accounts: [house, flat] });
    const closed = await position(me, [record], {
      accounts: [house],
      closedAccounts: [{ ...flat, closedOn: "2025-12-22" }],
    });
    expect(open.result.income.rentalProfitShareGbp).toBe(9000);
    expect(closed.result.income).toEqual(open.result.income);
    expect(closed.result.estimate).toEqual(open.result.estimate);
  });
});

describe("get_tax_year_position while next year's Scottish rates are not published", () => {
  it("still counts half the rent of a flat held in halves", async () => {
    // Rent of 20,000 halved = 10,000, less the £1,000 property allowance (ITTOIA 2005 s.783BD)
    // = 9,000. With the 40,000 salary: 49,000.
    const h = await connectTestClient({
      ...emptyUser,
      profileFacts: facts({
        employmentType: "employed",
        annualSalary: 40_000,
        taxRegion: "SCOTLAND",
      }),
      accounts: [
        {
          id: "flat",
          name: "Flat",
          type: "Property",
          accountSubtype: "rental",
          balance: 0,
          ownership: "joint",
          sharePercent: 50,
        },
      ],
      taxRecords: [
        rent({ amount: 20_000, frequency: "annual", date: "2027-06-06", accountId: "flat" }),
      ],
    });
    try {
      const { result } = await callResult(getTaxYearPositionResult, h, "get_tax_year_position", {
        taxYear: "2027/28",
      });
      expect(result.incomeTaxBands).toBeNull();
      expect(result.income).toMatchObject({ rentalProfitShareGbp: 9000, totalGbp: 49_000 });
    } finally {
      await h.close();
    }
  });
});

describe("get_tax_year_position and the Personal Allowance taper", () => {
  // 2025/26: the allowance falls by £1 for every £2 over £100,000 and is gone at £125,140
  // (ITA 2007 s.35; gov.uk/income-tax-rates). So both ends of the taper are outside it.
  it.each([
    [100_000, "below_taper"],
    [100_002, "in_taper"],
    [125_138, "in_taper"],
    [125_140, "above_taper"],
  ])("reads a total of %s as %s", async (annualSalary, where) => {
    const e = await position(facts({ employmentType: "employed", annualSalary }));
    expect(e.result.income.totalGbp).toBe(annualSalary);
    expect(e.result.personalAllowance.position).toBe(where);
  });

  it("charges the salary and the trading profit together", async () => {
    // Salary 30,000 and trading income of 11,000 less the £1,000 trading allowance (ITTOIA 2005
    // s.783A) = 10,000: 40,000. Less the 12,570 allowance (ITA 2007 s.35) = 27,430 taxable, all
    // inside the 37,700 basic rate band (s.10), at 20%: 27,430 x 0.2 = 5,486.
    const e = await position(facts({ employmentType: "employed", annualSalary: 30_000 }), [
      rent({
        id: "se1",
        source: "self-employed",
        category: "self_employed_income",
        amount: 11_000,
        frequency: "one-off",
        date: "2025-06-01",
      }),
    ]);
    const charged = (e.result.incomeTaxBands?.bands ?? []).filter((b) => b.taxableGbp > 0);
    expect(charged.map((b) => [b.ratePct, b.taxableGbp, b.taxGbp])).toEqual([[20, 27_430, 5486]]);
  });
});

describe("get_tax_year_position says why there is no estimate", () => {
  it("tells no salary at all from a salary the estimate waits for", async () => {
    const nothing = await position(facts());
    expect(nothing.missing[0]?.why).toMatch(/no tax records fall in this tax year/);
    const waiting = await position(facts({ employmentType: "employed" }), [rent()]);
    expect(waiting.missing[0]?.field).toBe("annualSalary");
    expect(waiting.missing[0]?.why).toMatch(/the estimate is not worked out/);
  });
});

describe("payments into the user's own pension", () => {
  it("lower the income the allowance and the Child Benefit charge read, and raise the bands", async () => {
    const own = { frequency: "annual", date: "2025-06-01" } as const;
    const { result } = await position(facts({ employmentType: "self-employed" }), [
      rent({ ...own, source: "self-employed", category: "self_employed_income", amount: 71_000 }),
      rent({
        ...own,
        source: "savings",
        type: "expense",
        category: "personal_pension",
        amount: 8000,
      }),
    ]);
    // Profit 70,000 after the 1,000 trading allowance. 8,000 is 10,000 with the top-up, so adjusted
    // net income is 60,000: no Child Benefit charge, where 70,000 would give 50%.
    expect(result.income.totalGbp).toBe(70_000);
    expect(result.childBenefitCharge.chargePctAtThisIncome).toBe(0);
    // Taxable 57,430: the basic rate band is 37,700 + 10,000 = 47,700, and 9,730 is above it.
    const bands = result.incomeTaxBands?.bands.map((b) => b.taxableGbp).slice(0, 2);
    expect(bands).toEqual([47_700, 9730]);
    // Income Tax 9,540 + 3,892 = 13,432. Class 4 6% of 37,700 is 2,262, and 2% of 19,730 is 394.60.
    expect(result.estimate?.selfAssessmentGbp).toBe(16_088.6);
  });
});
