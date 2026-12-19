import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { NET_WORTH_BASIS_WITH_PENSION } from "../net-worth-basis.js";
import { PortfolioSnapshot } from "../portfolio.js";
import { selectNetWorthSeries } from "../snapshots.js";
import type { SnapshotRow } from "../snapshots.js";
import {
  calculateUKTax,
  getRecordAnnualTotalForTaxYear,
  getTaxYearForRecordDate,
} from "../tax-calculator.js";
import type { TaxRecord } from "../tax-calculator.js";
import { calculate100kTaxTrap } from "../uk-tax.js";
import {
  dan,
  danTaxYearsExpected,
  debtStressedItemsExpected,
  garethContributionsExpected,
  heavy,
  heavyHistoryExpected,
  heavyTaxYearsExpected,
  newUser,
  PERSONAS,
  priyaTrapExpected,
  trapEdgeTrapExpected,
  trapEdgeVariants,
} from "./__fixtures__/index.js";
import type { PersonaFixture, PersonaName } from "./__fixtures__/index.js";
import { buildFinancialPicture } from "./build.js";
import { isFigureKnown } from "./figure.js";
import { profileFactsFromProfile } from "./input.js";
import { HOME_ESTIMATE_LABEL } from "./selectors/portfolio-totals.js";
import { selectTakeHome } from "./selectors/take-home.js";
import type { TakeHome } from "./selectors/take-home.js";

/**
 * Engine-level persona tests (E23 section 9.2). Tax amounts are never asserted: no 2026/27 tax
 * vector is signed (E23 section 10), so tax figures assert status, provenance, region and
 * relationships. Record sums are plain addition.
 */

const TAX_YEAR = "2026/27";
const OPTS = { taxYear: TAX_YEAR } as const;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-13T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

const NAMES = Object.keys(PERSONAS) as Array<PersonaName>;

type WorkedOutTakeHome = Extract<TakeHome, { basis: "worked-out" }>;

/** The take-home worked out from a saved salary, or a clear failure when it was typed. */
function workedOut(value: TakeHome): WorkedOutTakeHome {
  if (value.basis !== "worked-out") {
    throw new Error(`expected a worked-out take-home: ${JSON.stringify(value)}`);
  }
  return value;
}

function takeHomeValue(fixture: PersonaFixture): WorkedOutTakeHome {
  const fig = selectTakeHome(fixture.profile, OPTS);
  if (!isFigureKnown(fig)) {
    throw new Error(`expected known take-home: ${JSON.stringify(fig)}`);
  }
  return workedOut(fig.value);
}

function snapshot(fixture: PersonaFixture): PortfolioSnapshot {
  return new PortfolioSnapshot(fixture.accounts, fixture.details);
}

/** The saved net worth series for a persona's rows, under the persona's basis. */
function seriesFor(fixture: PersonaFixture, rows = fixture.details) {
  return selectNetWorthSeries(
    fixture.accounts,
    rows as Array<SnapshotRow>,
    NET_WORTH_BASIS_WITH_PENSION,
  );
}

function budgetTotals(fixture: PersonaFixture) {
  const sum = (rows: PersonaFixture["budget"]) => rows.reduce((s, r) => s + r.amount, 0);
  const income = sum(fixture.budget.filter((r) => r.isIncome));
  const spend = fixture.budget.filter((r) => !r.isIncome);
  // Savings rows are their own line whatever their essential flag (selectBudgetTotals agrees).
  const savings = sum(spend.filter((r) => r.category === "savings"));
  const essentials = sum(spend.filter((r) => r.isEssential && r.category !== "savings"));
  const discretionary = sum(spend.filter((r) => !r.isEssential && r.category !== "savings"));
  return {
    income,
    essentials,
    savings,
    discretionary,
    surplus: income - essentials - savings - discretionary,
  };
}

describe.each(NAMES)("persona %s: take-home", (name) => {
  const { fixture, expected } = PERSONAS[name];
  const th = expected.takeHome;

  it("matches the expected status, provenance, region and relationships", () => {
    const fig = selectTakeHome(fixture.profile, OPTS);
    expect(fig.status).toBe(th.status);
    if (th.status === "unknown") {
      expect(fig).toEqual({ status: "unknown", missing: th.missing, reason: th.reason });
      expect("value" in fig).toBe(false);
      return;
    }
    if (!isFigureKnown(fig)) {
      throw new Error("expected known");
    }
    expect(fig.provenance).toBe(th.provenance);
    expect(fig.assumptions ?? []).toEqual(th.assumptions);
    const v = workedOut(fig.value);
    expect(v.region).toBe(th.region);
    expect(v.taxYear).toBe(TAX_YEAR);
    expect(v.pension).toBe(th.pensionDeduction);
    expect(v.studentLoan > 0).toBe(th.hasStudentLoanDeduction);
    // One single value: the monthly figure is the annual figure over twelve (rounded).
    expect(Math.abs(v.monthly * 12 - v.annual)).toBeLessThanOrEqual(6);
    // Identity: take-home is salary less every deduction (rounded to whole pounds).
    const salary = fixture.profile.annualSalary as number;
    const deductions = v.pension + v.incomeTax + v.nationalInsurance + v.studentLoan;
    expect(Math.abs(v.annual - (salary - deductions))).toBeLessThan(1);
    expect(v.annual).toBeGreaterThan(0);
    expect(v.annual).toBeLessThan(salary);
  });
});

describe.each(NAMES)("persona %s: portfolio totals", (name) => {
  const { fixture, expected } = PERSONAS[name];
  const p = expected.portfolio;

  it("matches the hand-derived totals", () => {
    const snap = snapshot(fixture);
    // Net worth is account rows only: the home estimate is a Property account row (D3).
    expect(snap.getTotalNetWorth(NET_WORTH_BASIS_WITH_PENSION)).toBe(p.netWorth);
    expect(snap.getTotalAssets(NET_WORTH_BASIS_WITH_PENSION)).toBe(p.totalAssets);
    expect(snap.getTotalLiabilities(NET_WORTH_BASIS_WITH_PENSION)).toBe(p.totalLiabilities);
    expect(snap.getTotalConsumerDebt()).toBe(p.consumerDebt);
    expect(snap.getTotalLiquidCash()).toBe(p.liquidCash);
    expect(snap.getTotalInvestments()).toBe(p.investments);
    expect(snap.getTotalPensions()).toBe(p.pensions);
    expect(snap.getTotalProperty()).toBe(p.property);
    expect(snap.getTotalStudentLoans()).toBe(p.studentLoans);
    expect(snap.getTotalMortgageBalance()).toBe(p.mortgageBalance);
    expect(snap.toDebtItems().map((d) => d.id)).toEqual(p.debtItemIds);
    // Net worth is always assets minus liabilities; a student loan is in neither.
    expect(
      snap.getTotalAssets(NET_WORTH_BASIS_WITH_PENSION) -
        snap.getTotalLiabilities(NET_WORTH_BASIS_WITH_PENSION),
    ).toBe(snap.getTotalNetWorth(NET_WORTH_BASIS_WITH_PENSION));
  });

  it("has fixture budget rows that sum to the expected totals", () => {
    expect(budgetTotals(fixture)).toEqual(expected.budget);
  });
});

describe.each(NAMES.filter((n) => n !== "newUser" && PERSONAS[n].fixture.budget.length > 0))(
  "persona %s: budget salary row",
  (name) => {
    it("equals the engine take-home monthly figure (2026/27)", () => {
      const { fixture } = PERSONAS[name];
      const row = fixture.budget.find((b) => b.isIncome && b.name === "Salary (net)");
      expect(row?.amount).toBe(takeHomeValue(fixture).monthly);
    });
  },
);

describe("P1 Sam", () => {
  const { fixture } = PERSONAS.sam;

  it("pays a Plan 2 deduction that lowers take-home, and keeps the loan out of payoff", () => {
    const withLoan = takeHomeValue(fixture);
    const without = takeHomeValue({
      ...fixture,
      profile: { ...fixture.profile, studentLoanPlans: [] },
    });
    expect(withLoan.studentLoan).toBeGreaterThan(0);
    expect(withLoan.monthly).toBeLessThan(without.monthly);
    const snap = snapshot(fixture);
    expect(snap.toDebtItems()).toEqual([]);
    expect(snap.getAccount("sam-student-loan")?.netWorthBalance).toBe(0);
  });
});

describe("P2 Priya", () => {
  it("names both trap rates: 60 income tax and 62 including NI", () => {
    const trap = calculate100kTaxTrap(112_000, 8, true, "ENGLAND_NI_WALES", TAX_YEAR);
    const e = priyaTrapExpected;
    expect(trap.isInTaxTrap).toBe(e.isInTaxTrap);
    expect(trap.isNearTaxTrap).toBe(e.isNearTaxTrap);
    expect(trap.adjustedNetIncome).toBe(e.adjustedNetIncome);
    expect(trap.excessOver100kGbp).toBe(e.excessOver100k);
    expect(trap.personalAllowanceTaperGbp).toBe(e.personalAllowanceTaper);
    expect(trap.marginalRatePct).toBe(e.marginalRatePct);
    expect(trap.effectiveMarginalRatePct).toBe(e.effectiveMarginalRatePct);
    expect(trap.contributionRequiredToEscapeGbp).toBe(e.contributionRequiredToEscape);
    expect(trap.effectiveMarginalRatePct).toBeGreaterThan(trap.marginalRatePct);
  });

  it("carries one take-home value from the salary-sacrifice facts", () => {
    const v = takeHomeValue(PERSONAS.priya.fixture);
    expect(v.pension).toBe(8960);
    expect(Number.isInteger(v.monthly)).toBe(true);
  });
});

describe("trap edges", () => {
  const keys = ["at100k", "at112570", "at125140", "at125141"] as const;

  it.each(keys)("trap fields at %s", (key) => {
    const salary = trapEdgeVariants[key].annualSalary as number;
    const trap = calculate100kTaxTrap(salary, 0, false, "ENGLAND_NI_WALES", TAX_YEAR);
    const e = trapEdgeTrapExpected[key];
    expect(trap.isInTaxTrap).toBe(e.isInTaxTrap);
    expect(trap.isNearTaxTrap).toBe(e.isNearTaxTrap);
    expect(trap.adjustedNetIncome).toBe(e.adjustedNetIncome);
    expect(trap.excessOver100kGbp).toBe(e.excessOver100k);
    expect(trap.personalAllowanceTaperGbp).toBe(e.personalAllowanceTaper);
    expect(trap.marginalRatePct).toBe(e.marginalRatePct);
    expect(trap.effectiveMarginalRatePct).toBe(e.effectiveMarginalRatePct);
    expect(trap.contributionRequiredToEscapeGbp).toBe(e.contributionRequiredToEscape);
  });

  it("escaping saves no more than the marginal rate times the excess (relationship)", () => {
    for (const key of ["at112570", "at125140"] as const) {
      const salary = trapEdgeVariants[key].annualSalary as number;
      const trap = calculate100kTaxTrap(salary, 0, false, "ENGLAND_NI_WALES", TAX_YEAR);
      expect(trap.estimatedTaxSavedByEscapingGbp).toBeGreaterThan(0);
      expect(trap.estimatedTaxSavedByEscapingGbp).toBeLessThanOrEqual(
        (trap.excessOver100kGbp * trap.marginalRatePct) / 100 + 1,
      );
    }
  });

  it("gives a known take-home at every edge, and more pay as salary rises", () => {
    const annual = keys.map((k) => {
      const fig = selectTakeHome(trapEdgeVariants[k], OPTS);
      if (!isFigureKnown(fig)) {
        throw new Error("expected known");
      }
      expect(fig.provenance).toBe("derived");
      return fig.value.annual;
    });
    // Even at 62% marginal, each extra pound still nets 38p, so take-home never falls.
    expect(annual[1]).toBeGreaterThan(annual[0] as number);
    expect(annual[2]).toBeGreaterThan(annual[1] as number);
    // One extra pound nets 53p, which can round to the same whole-pound figure.
    expect(annual[3]).toBeGreaterThanOrEqual(annual[2] as number);
  });
});

describe("Scottish 50k 2026/27", () => {
  const { fixture } = PERSONAS.scottish;

  it("uses Scottish bands: more income tax and less take-home than England on the same facts", () => {
    const scot = takeHomeValue(fixture);
    const eng = takeHomeValue({
      ...fixture,
      profile: { ...fixture.profile, taxRegion: "ENGLAND" },
    });
    expect(scot.region).toBe("SCOTLAND");
    expect(eng.region).toBe("ENGLAND_NI_WALES");
    expect(scot.incomeTax).toBeGreaterThan(eng.incomeTax);
    expect(scot.nationalInsurance).toBe(eng.nationalInsurance);
    expect(scot.monthly).toBeLessThan(eng.monthly);
  });

  it("has a higher Scottish trap rate: 67.5 income tax and 69.5 including NI", () => {
    const trap = calculate100kTaxTrap(110_000, 0, false, "SCOTLAND", TAX_YEAR);
    expect(trap.marginalRatePct).toBe(67.5);
    expect(trap.effectiveMarginalRatePct).toBe(69.5);
  });

  it.todo(
    "assert the Scottish 50,000 income tax amount once vector scotland.incomeTax.2026-27.50000 is signed off",
  );
});

describe("P3 Gareth", () => {
  const { fixture } = PERSONAS.gareth;
  const snap = snapshot(fixture);

  it("keeps contributions per pot, not as one global figure (D21)", () => {
    const e = garethContributionsExpected;
    expect(snap.getAccount("gareth-workplace")?.monthlyContribution).toBe(e["gareth-workplace"]);
    expect(snap.getAccount("gareth-sipp")?.monthlyContribution).toBe(e["gareth-sipp"]);
    expect(snap.getAccount("gareth-isa")?.monthlyContribution).toBe(e["gareth-isa"]);
    expect(snap.getAccount("gareth-sipp")?.monthlyContributionKnown).toBe(true);
    const pensionMonthly = snap
      .getAccountsByCategory("pensions")
      .reduce((s, a) => s + a.monthlyContribution, 0);
    expect(pensionMonthly).toBe(e.pensionsMonthly);
  });

  it("matches the workplace pot to the profile pension percentage", () => {
    const v = takeHomeValue(fixture);
    expect(v.pension / 12).toBe(snap.getAccount("gareth-workplace")?.monthlyContribution);
  });

  it("has a mortgage near its end: small balance, few months left, known rate", () => {
    const mortgage = snap.getAccount("gareth-mortgage");
    expect(mortgage?.interestRateKnown).toBe(true);
    expect(mortgage?.nominalBalance).toBeLessThan(snap.getTotalProperty() * 0.1);
    const raw = fixture.accounts.find((a) => a.id === "gareth-mortgage");
    expect(raw?.termMonths).toBe(36);
  });

  // Audit slice 5 (HM-1): the payment saved on the mortgage account is the housing cost, ahead of
  // the balance, rate and term estimate. Gareth's mortgage saves £1,150 a month.
  it("takes the housing cost from the mortgage account's saved payment, not the budget row", () => {
    const picture = buildFinancialPicture(
      { ...fixture, profile: { ...fixture.profile, housingStatus: "mortgage" } },
      OPTS,
    );
    if (!isFigureKnown(picture.housingCost)) {
      throw new Error("expected known housing cost");
    }
    const v = picture.housingCost.value;
    expect(v.kind).toBe("mortgage");
    expect(v.monthly).toBe(1150);
    expect(v.paymentEstimated).toBe(false);
    expect(v.takeHomeMonthly).toBe(takeHomeValue(fixture).monthly);
    // The share is rounded to one decimal place, so it is within 0.05 of the exact ratio.
    expect(Math.abs(v.sharePct - (v.monthly / v.takeHomeMonthly) * 100)).toBeLessThanOrEqual(
      0.0500001,
    );
  });
});

// The homeowner answers housing (a mortgage); every other persona leaves it unanswered.
describe.each(NAMES.filter((n) => n !== "homeowner"))("persona %s: housing cost (E32)", (name) => {
  const { fixture } = PERSONAS[name];

  it("is unknown and names the housing status while it is not answered", () => {
    const fig = buildFinancialPicture(fixture, OPTS).housingCost;
    expect(fig.status).toBe("unknown");
    if (fig.status === "unknown") {
      expect(fig.missing[0]).toBe("housingStatus");
    }
  });

  it("uses the saved rent once renting is answered, whatever the budget says", () => {
    const renting = {
      ...fixture,
      profile: { ...fixture.profile, housingStatus: "renting" as const, monthlyHousingCost: 875 },
    };
    const fig = buildFinancialPicture(renting, OPTS).housingCost;
    const takeHome = selectTakeHome(fixture.profile, OPTS);
    if (!isFigureKnown(takeHome)) {
      expect(fig.status).toBe("unknown");
      return;
    }
    if (!isFigureKnown(fig)) {
      throw new Error("expected known housing cost");
    }
    expect(fig.value.monthly).toBe(875);
    expect(fig.value.sharePct).toBe(Math.round((875 / takeHome.value.monthly) * 1000) / 10);
  });
});

describe("P4 Dan: self assessment records over two tax years", () => {
  const expectedYears = Object.keys(danTaxYearsExpected);

  it.each(expectedYears)("sums the rental records for %s", (year) => {
    const r = calculateUKTax(year, dan.taxRecords, 46_000, 100);
    const e = danTaxYearsExpected[year];
    expect(r.rentalIncomeGross).toBe(e?.rentalIncomeGross);
    expect(r.rentalExpensesExclInterest).toBe(e?.rentalExpensesExclInterest);
    expect(r.rentalMortgageInterest).toBe(e?.rentalMortgageInterest);
    expect(r.rentalProfitBeforeInterest).toBe(e?.rentalProfitBeforeInterest);
    expect(r.seProfit).toBe(e?.seProfit);
  });

  it("counts each annual record once, in its own year only", () => {
    const annual = dan.taxRecords.filter((t) => t.frequency === "annual");
    expect(annual).toHaveLength(4);
    for (const rec of annual) {
      const own = getTaxYearForRecordDate(rec.date);
      const other = own === "2026/27" ? "2025/26" : "2026/27";
      expect(getRecordAnnualTotalForTaxYear(rec, own)).toBe(Number(rec.amount));
      expect(getRecordAnnualTotalForTaxYear(rec, other)).toBe(0);
      expect(getRecordAnnualTotalForTaxYear(rec, "2024/25")).toBe(0);
    }
  });

  it("applies the Section 24 credit at 20% of the finance cost, and owes extra tax on top of PAYE", () => {
    for (const year of ["2025/26", "2026/27"]) {
      const r = calculateUKTax(year, dan.taxRecords, 46_000, 100);
      expect(r.rentalPropertyTaxCredit).toBeCloseTo(
        (danTaxYearsExpected[year]?.rentalMortgageInterest ?? 0) * 0.2,
        2,
      );
      expect(r.rentalPropertyTaxDueAfterCredit).toBeCloseTo(
        r.rentalPropertyTaxDueBeforeCredit - r.rentalPropertyTaxCredit,
        2,
      );
      expect(r.netAdditionalTaxToPay).toBeGreaterThan(0);
      expect(r.effectivePayeSalary).toBe(46_000);
    }
  });

  it("owes nothing extra in a year with no records (2024/25)", () => {
    const r = calculateUKTax("2024/25", dan.taxRecords, 46_000, 100);
    expect(r.rentalIncomeGross).toBe(0);
    expect(r.netAdditionalTaxToPay).toBe(0);
  });
});

describe("P6 debt-stressed", () => {
  const { fixture } = PERSONAS.debtStressed;
  const snap = snapshot(fixture);

  it("counts the overdrawn account as consumer debt and as a liability (C-15)", () => {
    const current = snap.getAccount("debt-current");
    expect(current?.nominalBalance).toBe(-640);
    expect(current?.overdrawnAmount).toBe(640);
    expect(snap.getTotalConsumerDebt()).toBe(15_010);
  });

  it("never invents a rate or payment for a card with none stored", () => {
    const items = snap.toDebtItems();
    expect(items).toHaveLength(3);
    for (const item of items) {
      const e = debtStressedItemsExpected[item.id as keyof typeof debtStressedItemsExpected];
      expect(item.balance).toBe(e.balance);
      expect(item.apr).toBe(e.apr);
      expect(item.aprKnown).toBe(e.aprKnown);
      expect(item.minimumPayment).toBe(e.minimumPayment);
      expect(item.minimumPaymentEstimated).toBe(e.estimated);
    }
  });

  it("spends more than it earns", () => {
    expect(budgetTotals(fixture).surplus).toBeLessThan(0);
  });
});

describe("new user", () => {
  it("is unknown for take-home and names exactly the missing facts", () => {
    const fig = selectTakeHome(newUser.profile, OPTS);
    expect(fig).toEqual({
      status: "unknown",
      missing: ["employmentType", "pensionPercent", "isSalarySacrifice"],
      reason: "not-set",
    });
  });

  it("invents nothing when the stored profile only holds a salary", () => {
    const facts = profileFactsFromProfile({ annualSalary: "32000" });
    expect(facts).toEqual({
      annualSalary: 32_000,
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
    expect(facts).toEqual(newUser.profile);
  });

  it("has no portfolio, history, budget or tax rows", () => {
    const snap = snapshot(newUser);
    expect(snap.getResolvedAccounts()).toEqual([]);
    expect(seriesFor(newUser)).toEqual([]);
    expect(snap.toDebtItems()).toEqual([]);
    expect(newUser.budget).toEqual([]);
    expect(newUser.taxRecords).toEqual([]);
  });
});

describe("heavy persona", () => {
  const snap = snapshot(heavy);

  it("has the E16 dataset shape: 17 accounts, 22 budget entries, 28 tax records", () => {
    expect(heavy.accounts).toHaveLength(17);
    expect(heavy.budget).toHaveLength(22);
    expect(heavy.taxRecords).toHaveLength(28);
    const types = new Set(heavy.accounts.map((a) => a.type));
    for (const t of ["Property", "Student Loan", "Owed"]) {
      expect(types.has(t)).toBe(true);
    }
  });

  it("treats the Owed IOU as an asset that is neither cash nor debt", () => {
    const owed = snap.getAccount("heavy-owed");
    expect(owed?.isAsset).toBe(true);
    expect(owed?.category).toBe("other");
    expect(snap.toDebtItems().map((d) => d.id)).not.toContain("heavy-owed");
  });

  // Without `through` the series only includes accounts that have detail rows, so its end-state
  // net worth differs from getTotalNetWorth(); the saved balances join only in the through month.
  it("carries values forward month by month, with the later duplicate row winning", () => {
    const history = seriesFor(heavy);
    expect(history).toHaveLength(heavyHistoryExpected.length);
    history.forEach((point, i) => {
      const e = heavyHistoryExpected[i];
      expect(point.month).toBe(`${e?.year}-${String(e?.month).padStart(2, "0")}`);
      expect(point.totalAssets).toBe(e?.totalAssets);
      expect(point.totalLiabilities).toBe(e?.totalLiabilities);
      expect(point.netWorth).toBe(e?.netWorth);
    });
  });

  it("excludes the student loan from history", () => {
    const withoutLoanRow = seriesFor(
      heavy,
      heavy.details.filter((d) => d.accountId !== "heavy-student-loan"),
    );
    expect(withoutLoanRow).toEqual(seriesFor(heavy));
  });

  it.each(Object.keys(heavyTaxYearsExpected))("sums the records for %s on its own", (year) => {
    const r = calculateUKTax(year, heavy.taxRecords, 118_000, 100);
    const e = heavyTaxYearsExpected[year];
    expect(r.rentalIncomeGross).toBe(e?.rentalIncomeGross);
    expect(r.rentalExpensesExclInterest).toBe(e?.rentalExpensesExclInterest);
    expect(r.rentalMortgageInterest).toBe(e?.rentalMortgageInterest);
    expect(r.rentalProfitBeforeInterest).toBe(e?.rentalProfitBeforeInterest);
    expect(r.seIncomeGross).toBe(e?.seIncomeGross);
    expect(r.seExpenses).toBe(e?.seExpenses);
    expect(r.seProfit).toBe(e?.seProfit);
    expect(r.savingsInterestGross).toBe(e?.savingsInterestGross);
    expect(r.dividendIncomeGross).toBe(e?.dividendIncomeGross);
    expect(r.rentalPropertyTaxCredit).toBeCloseTo((e?.rentalMortgageInterest ?? 0) * 0.2, 2);
    expect(r.netAdditionalTaxToPay).toBeGreaterThan(0);
  });

  it("files annual records once each in four separate years", () => {
    const years = Object.keys(heavyTaxYearsExpected);
    expect(years).toHaveLength(4);
    const annual: Array<TaxRecord> = heavy.taxRecords.filter((t) => t.frequency === "annual");
    expect(annual).toHaveLength(24);
    for (const rec of annual) {
      const hits = years.filter((y) => getRecordAnnualTotalForTaxYear(rec, y) > 0);
      expect(hits, rec.id).toHaveLength(1);
      expect(getRecordAnnualTotalForTaxYear(rec, hits[0] as string)).toBe(Number(rec.amount));
    }
    const interestAcrossYears = years.reduce(
      (s, y) => s + calculateUKTax(y, heavy.taxRecords, 118_000, 100).rentalMortgageInterest,
      0,
    );
    expect(interestAcrossYears).toBe(26_000); // 6,000 + 6,250 + 6,750 + 7,000
  });

  it("sits in the trap with the 8% sacrifice and gives one named pair of rates", () => {
    const trap = calculate100kTaxTrap(118_000, 8, true, "ENGLAND_NI_WALES", TAX_YEAR);
    expect(trap.adjustedNetIncome).toBe(108_560); // 118,000 - 9,440
    expect(trap.isInTaxTrap).toBe(true);
    expect(trap.marginalRatePct).toBe(60);
    expect(trap.effectiveMarginalRatePct).toBe(62);
  });
});

describe.each(NAMES)("persona %s: financial picture (E23 section 2)", (name) => {
  const { fixture, expected } = PERSONAS[name];
  const picture = buildFinancialPicture(fixture, OPTS);

  it("budget totals match the hand-derived sums, or are unknown with no rows", () => {
    if (fixture.budget.length === 0) {
      expect(picture.budget).toEqual({ status: "unknown", missing: ["budget"], reason: "not-set" });
      return;
    }
    if (!isFigureKnown(picture.budget)) {
      throw new Error("expected known budget");
    }
    const { income, essentials, savings, discretionary, surplus, outgoings } = picture.budget.value;
    expect({ income, essentials, savings, discretionary, surplus }).toEqual(expected.budget);
    expect(outgoings).toBe(essentials + discretionary);
  });

  it("months of cover and safe to spend match the hand-derived values", () => {
    const c = expected.cover;
    const cover = picture.monthsOfCover;
    const sts = picture.safeToSpend;
    if (c.monthsOfCover === null) {
      expect(cover.status).toBe("unknown");
    } else {
      if (!isFigureKnown(cover)) {
        throw new Error("expected known months of cover");
      }
      expect(cover.value.months).toBe(c.monthsOfCover);
      expect(cover.value.monthlyEssentials).toBe(c.essentialCommitments);
      // Breathing room draws on cash, savings and investments (owner, 4 December 2026); no
      // persona holds an investment below £0, so the two hand-derived totals add.
      expect(cover.value.liquidCash).toBe(
        expected.portfolio.liquidCash + expected.portfolio.investments,
      );
    }
    if (c.safeToSpendMonthly === null) {
      expect(sts.status).toBe("unknown");
    } else {
      if (!isFigureKnown(sts)) {
        throw new Error("expected known safe to spend");
      }
      expect(sts.value.monthly).toBe(c.safeToSpendMonthly);
      expect(sts.value.commitments.total).toBe(c.essentialCommitments);
      // Safe to spend and months of cover divide the same commitments.
      if (isFigureKnown(cover)) {
        expect(cover.value.commitments).toEqual(sts.value.commitments);
      }
    }
  });

  it("net worth and debt come from the same snapshot the portfolio test checks", () => {
    expect(picture.netWorth.netWorth).toBe(expected.portfolio.netWorth);
    expect(picture.netWorth.totalAssets).toBe(expected.portfolio.totalAssets);
    expect(picture.netWorth.homeEstimate).toBe(expected.portfolio.homeEstimate ?? 0);
    // Net worth is always assets minus liabilities.
    expect(picture.netWorth.totalAssets - picture.netWorth.totalLiabilities).toBe(
      picture.netWorth.netWorth,
    );
    expect(picture.netWorth.liquidCash).toBe(expected.portfolio.liquidCash);
    expect(picture.debt.consumerDebt).toBe(expected.portfolio.consumerDebt);
    expect(picture.debt.debtCount).toBe(expected.portfolio.debtItemIds.length);
  });
});

describe("E16 PR 3 homeowner: the home counts once, labelled (D3)", () => {
  const { fixture } = PERSONAS.homeowner;
  const picture = buildFinancialPicture(fixture, OPTS);

  // E42 S8 added a 1,800 card and a 7,200 loan: 310,000 + 21,000 + 96,000 - 186,000 - 1,800
  // - 7,200 = 232,000.
  it("net worth is 310,000 + 21,000 + 96,000 - 186,000 - 9,000 = 232,000, the home counted once", () => {
    expect(picture.netWorth.netWorth).toBe(232_000);
    expect(picture.netWorth.property).toBe(310_000);
    expect(picture.netWorth.homeEstimate).toBe(310_000);
    expect(HOME_ESTIMATE_LABEL).toBe("Home (your estimate)");
  });

  it("loan to value is 186,000 / 310,000 = 60%, from the same home value", () => {
    expect(picture.loanToValue).toEqual({
      status: "known",
      value: { percent: 60, homeValue: 310_000, mortgageBalance: 186_000 },
      provenance: "derived",
    });
  });

  it("a profile homeValue is never counted: the Property account is the single source", () => {
    const withProfileValue = {
      ...fixture,
      profile: { ...fixture.profile, homeValue: 500_000 } as PersonaFixture["profile"],
    };
    expect(buildFinancialPicture(withProfileValue, OPTS).netWorth.netWorth).toBe(232_000);
    // A sold home (account deleted) leaves nothing behind, whatever the profile once said.
    const sold: PersonaFixture = {
      ...withProfileValue,
      accounts: fixture.accounts.filter((a) => a.type !== "Property"),
    };
    const p = buildFinancialPicture(sold, OPTS);
    expect(p.netWorth.netWorth).toBe(232_000 - 310_000);
    expect(p.netWorth.homeEstimate).toBe(0);
    expect(p.loanToValue.status).toBe("unknown");
  });

  it("has no estimated tax due: PAYE only, nothing outside PAYE to estimate", () => {
    expect(picture.estimatedTaxDue).toEqual({
      status: "unknown",
      missing: ["untaxedIncomeRecords"],
      reason: "not-set",
    });
  });
});

describe("estimated tax due across the personas (C-11)", () => {
  it("is unknown for PAYE-only personas and known for the rental and self-employed ones", () => {
    const status = (name: PersonaName) =>
      buildFinancialPicture(PERSONAS[name].fixture, OPTS).estimatedTaxDue.status;
    expect(status("sam")).toBe("unknown");
    expect(status("homeowner")).toBe("unknown");
    expect(status("dan")).toBe("known");
    expect(status("heavy")).toBe("known");
  });

  it("equals calculateUKTax's tax on top of PAYE for Dan's rental records", () => {
    const fig = buildFinancialPicture(dan, OPTS).estimatedTaxDue;
    const direct = calculateUKTax(TAX_YEAR, dan.taxRecords, 46_000, 100).netAdditionalTaxToPay;
    expect(isFigureKnown(fig) && fig.value.amount).toBe(Math.round(direct));
  });
});
