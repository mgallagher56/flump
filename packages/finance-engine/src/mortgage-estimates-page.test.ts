// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { calculateBudgetLoanEstimate } from "./mortgage-affordability.js";
import type { BudgetLoanEstimateResult } from "./mortgage-affordability.js";
import {
  currentHousingFact,
  DEFAULT_RATE_CHANGE_DELTA_PCT,
  depositDrawerStartsOpen,
  estimateSpanText,
  estimateTermMonths,
  estimatesBudgetLoanInput,
  estimatesDefaultMonthlyPayment,
  estimatesIncomeInput,
  estimatesRateChangeLoan,
  estimatesRateChangeRate,
  estimatesResidentialMortgage,
  estimatesSavedSalary,
  estimatesShowsStampDuty,
  estimatesStampDutyFromTool,
  formatLongMonthYear,
  formatTax,
  housingRoomShown,
  INCOME_MULTIPLE_LIMITS,
  incomeMultipleFallback,
  incomeMultipleView,
  LOAN_FROM_PAYMENT_LIMITS,
  loanFromPaymentView,
  mortgageEstimatesHousingRoom,
  mortgageEstimatesSavedScenario,
  RATE_CHANGE_LIMITS,
  rateChangeDeltaUnit,
  rateChangeFixEnd,
  rateChangeView,
  readIncomeMultiple,
  selectMortgageEstimatesFromRows,
  selectMortgageEstimatesSaved,
  stampDutyView,
  taxLabel,
  toNumber,
} from "./mortgage-estimates-page.js";
import { figureKnown, figureUnknown } from "./picture/figure.js";
import type { Figure } from "./picture/figure.js";
import type { StoredProfile } from "./picture/input.js";
import type { HousingRoom } from "./picture/selectors/housing-room.js";
import { solvePropertyPrice } from "./property-price-solver.js";
import { calculatePropertyTransactionTax } from "./uk-property-transaction-tax.js";

const ROOM: HousingRoom = {
  monthly: 1234.5,
  takeHomeMonthly: 2600.49,
  essentialsWithoutHousing: 950.5,
  debtCommitment: 150.51,
  plannedSavings: 200,
  otherSpending: 150,
  includeSavings: false,
  includeOtherSpending: false,
  currentHousingMonthly: 900,
  currentHousingKind: "rent",
  currentHousingEstimated: false,
  currentHousingShared: false,
};
const known = (over: Partial<HousingRoom> = {}) =>
  figureKnown<HousingRoom>({ ...ROOM, ...over }, "derived");
const unknownRoom: Figure<HousingRoom> = figureUnknown(["annualSalary"], "not-set");

const pounds = (value: number) => `£${value.toLocaleString("en-GB")}`;

/** A budget loan result with only the fields the fallbacks read set. */
const NO_LOAN = calculateBudgetLoanEstimate({ monthlyPaymentGbp: 0, termMonths: 300 });
const estimate = (over: Partial<BudgetLoanEstimateResult>): BudgetLoanEstimateResult => ({
  ...NO_LOAN,
  loanGbp: null,
  lowLoanGbp: null,
  lowAnnualRatePct: null,
  ...over,
});

/** The saved figures for no rows, for tests that read only the accounts and the profile. */
const NO_FIGURES = selectMortgageEstimatesFromRows({
  today: new Date("2026-12-05T12:00:00Z"),
}).figures;

const SALARY_PROFILE: StoredProfile = {
  annualSalary: 45_000,
  employmentType: "employed",
  taxRegion: "ENGLAND",
  pensionPercent: 0,
  isSalarySacrifice: false,
  studentLoanPlans: [],
};

const typed = (over: Partial<Parameters<typeof stampDutyView>[0]>) =>
  stampDutyView({
    propertyPriceGbp: 300_000,
    jurisdiction: "ENGLAND_NI",
    allFirstTimeBuyersMainHome: false,
    fromEstimate: null,
    ...over,
  });

describe("toNumber", () => {
  it("reads finite numbers and numeric strings, and nothing else", () => {
    expect(toNumber(180_000)).toBe(180_000);
    expect(toNumber(0)).toBe(0);
    expect(toNumber("4.25")).toBe(4.25);
    expect(toNumber(" 12 ")).toBe(12);
    expect(toNumber("")).toBeNull();
    expect(toNumber("   ")).toBeNull();
    expect(toNumber("abc")).toBeNull();
    expect(toNumber("Infinity")).toBeNull();
    expect(toNumber(Number.NaN)).toBeNull();
    expect(toNumber(Number.POSITIVE_INFINITY)).toBeNull();
    expect(toNumber(null)).toBeNull();
    expect(toNumber(undefined)).toBeNull();
    expect(toNumber(true)).toBeNull();
  });
});

describe("the saved half", () => {
  it("picks the first mortgage not marked buy to let, as web always has", () => {
    const btl = { type: "Mortgage", propertyCategory: "buy_to_let", balance: 1 };
    const saving = { type: "Saving", balance: 2 };
    const home = { type: "Mortgage", propertyCategory: null, balance: 3 };
    const second = { type: "Mortgage", propertyCategory: "residential", balance: 4 };
    expect(estimatesResidentialMortgage([btl, saving, home, second])).toBe(home);
    expect(estimatesResidentialMortgage([btl, saving])).toBeNull();
    expect(estimatesResidentialMortgage([])).toBeNull();
  });

  it("takes a saved salary only above £0", () => {
    expect(estimatesSavedSalary(45_000)).toBe(45_000);
    expect(estimatesSavedSalary(0.01)).toBe(0.01);
    expect(estimatesSavedSalary(0)).toBeNull();
    expect(estimatesSavedSalary(-1)).toBeNull();
    expect(estimatesSavedSalary(null)).toBeNull();
    expect(estimatesSavedSalary(undefined)).toBeNull();
  });

  it("reads the residential mortgage's balance, rate and term as saved", () => {
    const figures = NO_FIGURES;
    const saved = selectMortgageEstimatesSaved({
      figures,
      accounts: [
        { type: "Mortgage", propertyCategory: "buy_to_let", balance: 99, remainingTermMonths: 60 },
        { type: "Mortgage", balance: "180000", interestRate: "4.25", remainingTermMonths: 235 },
      ],
      profile: { annualSalary: 62_000 },
    });
    expect(saved.figures).toBe(figures);
    expect(saved.salaryGbp).toBe(62_000);
    expect(saved.mortgageBalanceGbp).toBe(180_000);
    expect(saved.mortgageRatePct).toBe(4.25);
    // 235 months / 12 = 19.5833...: kept, never rounded to 20 years.
    expect(saved.mortgageTermYears).toBe(235 / 12);
  });

  it("gives the amount owed when the mortgage is stored as minus it, as the account form saves it", () => {
    // The account form stores £180,000 owed as -180000 (accountBalanceStored); owed = |-180000| = 180,000.
    const saved = selectMortgageEstimatesSaved({
      figures: NO_FIGURES,
      accounts: [{ type: "Mortgage", balance: "-180000", interestRate: "4.25" }],
      profile: null,
    });
    expect(saved.mortgageBalanceGbp).toBe(180_000);
  });

  it("falls back to the 25-year term and no balance or rate without a residential mortgage", () => {
    const saved = selectMortgageEstimatesSaved({
      figures: NO_FIGURES,
      accounts: [],
      profile: null,
    });
    expect(saved.residentialMortgage).toBeNull();
    expect(saved.salaryGbp).toBeNull();
    expect(saved.mortgageBalanceGbp).toBeNull();
    expect(saved.mortgageRatePct).toBeNull();
    // DEFAULT_ESTIMATE_TERM_MONTHS = 300; 300 / 12 = 25.
    expect(saved.mortgageTermYears).toBe(25);
  });

  it("reads a term saved in years as months: 20.5 years is 246 months, 20.5 years", () => {
    const saved = selectMortgageEstimatesSaved({
      figures: NO_FIGURES,
      accounts: [{ type: "Mortgage", remainingTermYears: 20.5 }],
      profile: null,
    });
    expect(saved.mortgageTermYears).toBe(20.5);
  });
});

describe("the housing room for the switches", () => {
  const { figures } = selectMortgageEstimatesFromRows({
    profile: SALARY_PROFILE,
    budgetEntries: [
      { id: "b1", name: "Groceries", category: "expenses", amount: 500, isEssential: true },
      { id: "b2", name: "ISA", category: "savings", amount: 200 },
      { id: "b3", name: "Takeaways", category: "expenses", amount: 150 },
    ],
    today: new Date("2026-12-05T12:00:00Z"),
  });

  it("hands back the saved figure with both switches off", () => {
    expect(
      mortgageEstimatesHousingRoom(figures, { includeSavings: false, includeOtherSpending: false }),
    ).toBe(figures.housingRoom);
  });

  it("works the figure out again with either switch on", () => {
    // Take-home £2,993 a month (£45,000 in England, 2026/27: worked out below) - 500 essentials
    // - 0 debt = 2,493; less 200 savings = 2,293; less 150 other = 2,343; less both = 2,143.
    const savings = mortgageEstimatesHousingRoom(figures, {
      includeSavings: true,
      includeOtherSpending: false,
    });
    const other = mortgageEstimatesHousingRoom(figures, {
      includeSavings: false,
      includeOtherSpending: true,
    });
    const both = mortgageEstimatesHousingRoom(figures, {
      includeSavings: true,
      includeOtherSpending: true,
    });
    expect(figures.housingRoom.status === "known" && figures.housingRoom.value.monthly).toBe(2493);
    expect(savings.status === "known" && savings.value.monthly).toBe(2293);
    expect(other.status === "known" && other.value.monthly).toBe(2343);
    expect(both.status === "known" && both.value.monthly).toBe(2143);
  });
});

describe("the hero, the strip and the first payment", () => {
  it("rounds each figure to whole pounds, or shows none while unknown", () => {
    // 1,234.5 -> 1,235; 2,600.49 -> 2,600; 950.5 -> 951; 150.51 -> 151.
    expect(housingRoomShown(known())).toEqual({
      monthly: 1235,
      takeHomeMonthly: 2600,
      essentialsWithoutHousing: 951,
      debtCommitment: 151,
    });
    // A negative figure keeps its sign: -120.5 rounds to -120 (half rounds up).
    expect(housingRoomShown(known({ monthly: -120.5 }))?.monthly).toBe(-120);
    expect(housingRoomShown(unknownRoom)).toBeNull();
  });

  it("starts the monthly payment from what is left above £0, in whole pounds", () => {
    expect(estimatesDefaultMonthlyPayment(known())).toBe(1235);
    expect(estimatesDefaultMonthlyPayment(known({ monthly: 0.4 }))).toBe(0);
    expect(estimatesDefaultMonthlyPayment(known({ monthly: 0 }))).toBeNull();
    expect(estimatesDefaultMonthlyPayment(known({ monthly: -50 }))).toBeNull();
    expect(estimatesDefaultMonthlyPayment(unknownRoom)).toBeNull();
  });
});

describe("the scenario", () => {
  it("leaves the rate empty with no mortgage rate above 0 saved, so the default band is used", () => {
    const start = { monthlyPaymentGbp: 1235, termYears: 25, salaryGbp: 45_000 };
    expect(mortgageEstimatesSavedScenario({ ...start, ratePct: null }).annualRatePct).toBeNull();
    expect(mortgageEstimatesSavedScenario({ ...start, ratePct: 0 }).annualRatePct).toBeNull();
  });

  it("starts from the saved payment, term, rate and salary, web's multiples and a 1 point change, with no place", () => {
    expect(
      mortgageEstimatesSavedScenario({
        monthlyPaymentGbp: 1235,
        termYears: 25,
        salaryGbp: 45_000,
        ratePct: 4.2,
      }),
    ).toEqual({
      monthlyPaymentGbp: 1235,
      annualRatePct: 4.2,
      termYears: 25,
      depositGbp: null,
      buyingCostsGbp: null,
      primaryAnnualIncomeGbp: 45_000,
      secondAnnualIncomeGbp: null,
      lowMultiple: 4,
      highMultiple: 4.5,
      rateChangeLoanGbp: null,
      rateChangeRatePct: null,
      rateChangeDeltaPct: 1,
      stampDutyPriceGbp: null,
      propertyJurisdiction: null,
      allFirstTimeBuyersMainHome: null,
    });
    expect(DEFAULT_RATE_CHANGE_DELTA_PCT).toBe(1);
  });

  it("rounds the term to whole months, never below 0", () => {
    // 23.5 x 12 = 282; 235 / 12 x 12 = 235; 0.05 x 12 = 0.6 -> 1; 0.04 x 12 = 0.48 -> 0.
    expect(estimateTermMonths(23.5)).toBe(282);
    expect(estimateTermMonths(235 / 12)).toBe(235);
    expect(estimateTermMonths(0.05)).toBe(1);
    expect(estimateTermMonths(0.04)).toBe(0);
    expect(estimateTermMonths(-1)).toBe(0);
  });

  it("reads an empty payment or income as £0", () => {
    expect(
      estimatesBudgetLoanInput({
        monthlyPaymentGbp: null,
        termYears: 25,
        annualRatePct: 4.5,
        depositGbp: 10_000,
        buyingCostsGbp: 500,
      }),
    ).toEqual({
      monthlyPaymentGbp: 0,
      termMonths: 300,
      annualRatePct: 4.5,
      depositGbp: 10_000,
      buyingCostsGbp: 500,
    });
    expect(
      estimatesIncomeInput({
        primaryAnnualIncomeGbp: null,
        secondAnnualIncomeGbp: 20_000,
        lowMultiple: 3,
        highMultiple: 5,
        depositGbp: null,
        buyingCostsGbp: null,
      }),
    ).toEqual({
      primaryAnnualIncomeGbp: 0,
      secondAnnualIncomeGbp: 20_000,
      lowMultiple: 3,
      highMultiple: 5,
      depositGbp: null,
      buyingCostsGbp: null,
    });
  });
});

describe("the stamp duty price source", () => {
  const england = { jurisdiction: "ENGLAND_NI" as const, isFirstTimeBuyer: false };
  const incomeInput = estimatesIncomeInput({
    primaryAnnualIncomeGbp: 50_000,
    secondAnnualIncomeGbp: null,
    lowMultiple: 4,
    highMultiple: 4.5,
    depositGbp: 27_500,
    buyingCostsGbp: null,
  });
  const budgetInput = estimatesBudgetLoanInput({
    monthlyPaymentGbp: 1000,
    termYears: 25,
    annualRatePct: 4.5,
    depositGbp: 30_000,
    buyingCostsGbp: null,
  });
  const budgetEstimate = calculateBudgetLoanEstimate({ ...budgetInput, propertyTax: england });

  it("asks for a typed price on If rates change", () => {
    expect(
      estimatesStampDutyFromTool({
        activeTool: "rate-change",
        budgetInput,
        budgetEstimate,
        incomeInput,
        propertyTax: england,
      }),
    ).toBeNull();
  });

  it("uses the monthly payment tool's solutions once it has a price", () => {
    const from = estimatesStampDutyFromTool({
      activeTool: "from-payment",
      budgetInput,
      budgetEstimate,
      incomeInput,
      propertyTax: england,
    });
    expect(from?.low).toBe(budgetEstimate.lowPriceSolution);
    expect(from?.high).toBe(budgetEstimate.highPriceSolution);
  });

  it("asks for a typed price when the monthly payment tool has no deposit", () => {
    const noDeposit = { ...budgetInput, depositGbp: null };
    expect(
      estimatesStampDutyFromTool({
        activeTool: "from-payment",
        budgetInput: noDeposit,
        budgetEstimate: calculateBudgetLoanEstimate(noDeposit),
        incomeInput,
        propertyTax: england,
      }),
    ).toBeNull();
  });

  it("keeps the tool's price when the tax leaves no default band, so the section does not swap back", () => {
    // £1,000 over 25 years, no rate, deposit £21,000: the 90% band fits without tax and none with
    // SDLT (web's container test works it out), so both ends are null but the source stays.
    const banded = estimatesBudgetLoanInput({
      monthlyPaymentGbp: 1000,
      termYears: 25,
      annualRatePct: null,
      depositGbp: 21_000,
      buyingCostsGbp: null,
    });
    expect(
      estimatesStampDutyFromTool({
        activeTool: "from-payment",
        budgetInput: banded,
        budgetEstimate: calculateBudgetLoanEstimate({ ...banded, propertyTax: england }),
        incomeInput,
        propertyTax: england,
      }),
    ).toEqual({ low: null, high: null });
  });

  it("uses the income tool's taxed solutions with some income and a deposit", () => {
    // £50,000 x 4 = £200,000 and x 4.5 = £225,000, deposit £27,500 in England: £225,491 (tax
    // £2,009) and £250,000 (tax £2,500), as web's stamp duty tests work out.
    const from = estimatesStampDutyFromTool({
      activeTool: "from-income",
      budgetInput,
      budgetEstimate,
      incomeInput,
      propertyTax: england,
    });
    expect(from?.low?.status === "solved" && from.low.propertyTax.taxGbp).toBe(2009);
    expect(from?.high?.status === "solved" && from.high.propertyTax.taxGbp).toBe(2500);
    // Before the tax answers are in the solutions are null, but the source is still the tool.
    expect(
      estimatesStampDutyFromTool({
        activeTool: "from-income",
        budgetInput,
        budgetEstimate,
        incomeInput,
        propertyTax: null,
      }),
    ).toEqual({ low: null, high: null });
  });

  it("asks for a typed price on From income without income or without a deposit", () => {
    const base = { activeTool: "from-income" as const, budgetInput, budgetEstimate };
    expect(
      estimatesStampDutyFromTool({
        ...base,
        incomeInput: { ...incomeInput, primaryAnnualIncomeGbp: 0 },
        propertyTax: england,
      }),
    ).toBeNull();
    expect(
      estimatesStampDutyFromTool({
        ...base,
        incomeInput: { ...incomeInput, depositGbp: null },
        propertyTax: england,
      }),
    ).toBeNull();
  });
});

describe("the rate change fallbacks", () => {
  it("takes the typed loan, else the tool's loan, else its low end, else a saved balance above £0", () => {
    const base = { budgetEstimate: estimate({}), savedBalanceGbp: 180_000 };
    expect(estimatesRateChangeLoan({ ...base, typedLoanGbp: 250_000 })).toBe(250_000);
    expect(estimatesRateChangeLoan({ ...base, typedLoanGbp: 0 })).toBe(0);
    expect(
      estimatesRateChangeLoan({
        typedLoanGbp: null,
        budgetEstimate: estimate({ loanGbp: 179_910, lowLoanGbp: 150_000 }),
        savedBalanceGbp: 180_000,
      }),
    ).toBe(179_910);
    expect(
      estimatesRateChangeLoan({
        typedLoanGbp: null,
        budgetEstimate: estimate({ lowLoanGbp: 150_000 }),
        savedBalanceGbp: 180_000,
      }),
    ).toBe(150_000);
    expect(estimatesRateChangeLoan({ ...base, typedLoanGbp: null })).toBe(180_000);
    expect(estimatesRateChangeLoan({ ...base, typedLoanGbp: null, savedBalanceGbp: 0.01 })).toBe(
      0.01,
    );
    expect(estimatesRateChangeLoan({ ...base, typedLoanGbp: null, savedBalanceGbp: 0 })).toBeNull();
    expect(
      estimatesRateChangeLoan({ ...base, typedLoanGbp: null, savedBalanceGbp: -5 }),
    ).toBeNull();
    expect(
      estimatesRateChangeLoan({ ...base, typedLoanGbp: null, savedBalanceGbp: null }),
    ).toBeNull();
  });

  it("takes the typed rate, else the tool's typed rate, else its band's low rate, else a saved rate above 0%", () => {
    const base = { budgetEstimate: estimate({}), savedRatePct: 4.25 };
    expect(estimatesRateChangeRate({ ...base, typedRatePct: 5, loanToolRatePct: 4 })).toBe(5);
    expect(estimatesRateChangeRate({ ...base, typedRatePct: 0, loanToolRatePct: 4 })).toBe(0);
    expect(estimatesRateChangeRate({ ...base, typedRatePct: null, loanToolRatePct: 4 })).toBe(4);
    expect(
      estimatesRateChangeRate({
        typedRatePct: null,
        loanToolRatePct: null,
        budgetEstimate: estimate({ lowAnnualRatePct: 4.49 }),
        savedRatePct: 4.25,
      }),
    ).toBe(4.49);
    expect(estimatesRateChangeRate({ ...base, typedRatePct: null, loanToolRatePct: null })).toBe(
      4.25,
    );
    expect(
      estimatesRateChangeRate({
        ...base,
        typedRatePct: null,
        loanToolRatePct: null,
        savedRatePct: 0,
      }),
    ).toBeNull();
    expect(
      estimatesRateChangeRate({
        ...base,
        typedRatePct: null,
        loanToolRatePct: null,
        savedRatePct: null,
      }),
    ).toBeNull();
  });
});

describe("whether a stamp duty figure shows", () => {
  const solved = solvePropertyPrice({
    loanGbp: 225_000,
    depositGbp: 27_500,
    jurisdiction: "WALES",
  });

  it("follows the tool's solutions when it supplies the price", () => {
    const base = { propertyPriceGbp: 300_000, jurisdiction: "WALES" as const };
    expect(
      estimatesShowsStampDuty({
        ...base,
        allFirstTimeBuyersMainHome: null,
        fromEstimate: { low: null, high: null },
      }),
    ).toBe(false);
    expect(
      estimatesShowsStampDuty({
        ...base,
        allFirstTimeBuyersMainHome: null,
        fromEstimate: { low: solved, high: solved },
      }),
    ).toBe(true);
  });

  it("follows the typed price otherwise", () => {
    expect(
      estimatesShowsStampDuty({
        propertyPriceGbp: 300_000,
        jurisdiction: "ENGLAND_NI",
        allFirstTimeBuyersMainHome: false,
        fromEstimate: null,
      }),
    ).toBe(true);
    expect(
      estimatesShowsStampDuty({
        propertyPriceGbp: 300_000,
        jurisdiction: "ENGLAND_NI",
        allFirstTimeBuyersMainHome: null,
        fromEstimate: null,
      }),
    ).toBe(false);
    expect(
      estimatesShowsStampDuty({
        propertyPriceGbp: 0,
        jurisdiction: "WALES",
        allFirstTimeBuyersMainHome: null,
        fromEstimate: null,
      }),
    ).toBe(false);
  });
});

describe("Your details", () => {
  it("labels the current payment by its kind, with the estimate flag", () => {
    expect(currentHousingFact(ROOM)).toEqual({
      label: "rent",
      monthly: 900,
      estimated: false,
      shared: false,
    });
    expect(
      currentHousingFact({
        ...ROOM,
        currentHousingKind: "mortgage",
        currentHousingEstimated: true,
        currentHousingShared: true,
      }),
    ).toEqual({ label: "mortgage", monthly: 900, estimated: true, shared: true });
    expect(currentHousingFact({ ...ROOM, currentHousingKind: "household" })?.label).toBe("housing");
    expect(currentHousingFact({ ...ROOM, currentHousingKind: null })?.label).toBe("housing");
    expect(currentHousingFact({ ...ROOM, currentHousingMonthly: null })).toBeNull();
    expect(currentHousingFact({ ...ROOM, currentHousingMonthly: 0 })?.monthly).toBe(0);
  });
});

describe("From a monthly payment", () => {
  const base = {
    monthlyPaymentGbp: 1000,
    annualRatePct: 4.5,
    termYears: 25,
    depositGbp: null,
    buyingCostsGbp: null,
    propertyTax: null,
    referenceDate: new Date("2026-12-04T12:00:00Z"),
  };

  it("holds web's field limits: rate 0% to 12%, term 5 to 40 years", () => {
    expect(LOAN_FROM_PAYMENT_LIMITS).toEqual({
      ratePct: { min: 0, max: 12, step: 0.05 },
      termYears: { min: 5, max: 40, step: 1 },
    });
  });

  it("opens the deposit drawer only when the deposit or costs hold more than £0", () => {
    expect(depositDrawerStartsOpen(null, null)).toBe(false);
    expect(depositDrawerStartsOpen(0, 0)).toBe(false);
    expect(depositDrawerStartsOpen(0.01, null)).toBe(true);
    expect(depositDrawerStartsOpen(null, 0.01)).toBe(true);
  });

  it("gives one loan and a one-figure deposit row with loan to value rounded whole", () => {
    // £1,000 at 4.5% over 25 years = £179,910.32 (web's hand-worked test). With a £30,000
    // deposit: price £209,910.32, loan to value 179,910.32 / 209,910.32 = 85.71% -> 86%.
    const view = loanFromPaymentView({ ...base, depositGbp: 30_000 });
    expect(view.figure?.kind).toBe("one");
    expect(view.figure?.kind === "one" && view.figure.value).toBeCloseTo(179_910.32, 2);
    expect(view.depositRow?.depositGbp).toBe(30_000);
    expect(view.depositRow?.loanToValuePct).toEqual({ kind: "one", value: 86 });
    expect(
      view.depositRow?.propertyPrice.kind === "one" && view.depositRow.propertyPrice.value,
    ).toBeCloseTo(209_910.32, 2);
    expect(view.rateHelper).toBe("one-rate");
    expect(view.band).toBeNull();
    expect(view.showsStaleNotice).toBe(false);
    expect(view.termFractionDigits).toBe(0);
  });

  it("shows a part-year term to two decimals", () => {
    expect(loanFromPaymentView({ ...base, termYears: 23.5 }).termFractionDigits).toBe(2);
  });

  it("uses the 90% band with no rate typed: a range and a range row", () => {
    // Loan at 4.49% is £180,094.18 (web's container test), price £210,094.18, 85.72% -> the 90% band.
    const view = loanFromPaymentView({ ...base, annualRatePct: null, depositGbp: 30_000 });
    expect(view.band).toEqual({ maxLtvPct: 90, lowAnnualRatePct: 4.49, highAnnualRatePct: 4.94 });
    expect(view.rateHelper).toBe("band");
    expect(view.figure?.kind).toBe("range");
    expect(view.figure?.kind === "range" && view.figure.high).toBeCloseTo(180_094.18, 2);
    expect(view.depositRow?.loanToValuePct.kind).toBe("range");
    const ltv = view.depositRow?.loanToValuePct;
    expect(ltv?.kind === "range" && ltv.high).toBe(86);
  });

  it("flags the band's table as stale six months after November 2026, and only for the band", () => {
    const banded = { ...base, annualRatePct: null, depositGbp: 30_000 };
    expect(
      loanFromPaymentView({ ...banded, referenceDate: new Date("2027-05-31T12:00:00Z") })
        .showsStaleNotice,
    ).toBe(false);
    expect(
      loanFromPaymentView({ ...banded, referenceDate: new Date("2027-06-01T12:00:00Z") })
        .showsStaleNotice,
    ).toBe(true);
    expect(
      loanFromPaymentView({
        ...banded,
        annualRatePct: 4,
        referenceDate: new Date("2028-01-01T12:00:00Z"),
      }).showsStaleNotice,
    ).toBe(false);
  });

  it("says no band fits above 90% with a deposit, a payment and no rate", () => {
    const view = loanFromPaymentView({
      ...base,
      monthlyPaymentGbp: 3000,
      annualRatePct: null,
      depositGbp: 5000,
    });
    expect(view.rateHelper).toBe("above-90");
    expect(view.prompt).toBe("above-90");
    expect(view.figure).toBeNull();
    expect(view.depositRow).toBeNull();
  });

  it("asks for a payment first, then a rate or a deposit", () => {
    expect(loanFromPaymentView({ ...base, monthlyPaymentGbp: null }).prompt).toBe("payment");
    expect(loanFromPaymentView({ ...base, monthlyPaymentGbp: 0 }).prompt).toBe("payment");
    const noRate = loanFromPaymentView({ ...base, annualRatePct: null });
    expect(noRate.prompt).toBe("rate-or-deposit");
    expect(noRate.rateHelper).toBe("one-rate");
    expect(noRate.figure).toBeNull();
    // A deposit with no payment is not "above 90%": the payment prompt comes first.
    const depositOnly = loanFromPaymentView({
      ...base,
      monthlyPaymentGbp: null,
      annualRatePct: null,
      depositGbp: 5000,
    });
    expect(depositOnly.prompt).toBe("payment");
    expect(depositOnly.rateHelper).not.toBe("above-90");
  });

  it("shows no deposit row once buying costs use the deposit up", () => {
    const view = loanFromPaymentView({ ...base, depositGbp: 5000, buyingCostsGbp: 5000 });
    expect(view.figure?.kind).toBe("one");
    expect(view.depositRow).toBeNull();
  });
});

describe("From income", () => {
  const base = {
    primaryAnnualIncomeGbp: 38_000,
    secondAnnualIncomeGbp: 27_000,
    lowMultiple: 4,
    highMultiple: 4.5,
    depositGbp: null,
    buyingCostsGbp: null,
    propertyTax: null,
  };

  it("gives a range on the combined income and the note's parts", () => {
    // £38,000 + £27,000 = £65,000; x 4 = £260,000; x 4.5 = £292,500.
    const view = incomeMultipleView(base);
    expect(view.hasIncome).toBe(true);
    expect(view.figure).toEqual({ kind: "range", low: 260_000, high: 292_500 });
    expect(view.note).toEqual({ incomeGbp: 65_000, lowMultiple: 4, highMultiple: 4.5 });
    expect(view.depositRow).toBeNull();
  });

  it("gives one figure when the multiples match, and a range row with a deposit", () => {
    // £50,000 x 4.5 = £225,000 at both ends; deposit £30,000: price £255,000,
    // 225,000 / 255,000 = 88.24% -> 88%, written as a range as web does.
    const view = incomeMultipleView({
      ...base,
      primaryAnnualIncomeGbp: 50_000,
      secondAnnualIncomeGbp: null,
      lowMultiple: 4.5,
      depositGbp: 30_000,
    });
    expect(view.figure).toEqual({ kind: "one", value: 225_000 });
    expect(view.depositRow).toEqual({
      depositGbp: 30_000,
      propertyPrice: { kind: "range", low: 255_000, high: 255_000 },
      loanToValuePct: { kind: "range", low: 88, high: 88 },
    });
  });

  it("rounds each end's loan to value whole", () => {
    // £50,000 x 4 = £200,000, price £230,000: 86.96% -> 87%; x 4.5: 88.24% -> 88%.
    const view = incomeMultipleView({
      ...base,
      primaryAnnualIncomeGbp: 50_000,
      secondAnnualIncomeGbp: null,
      depositGbp: 30_000,
    });
    expect(view.depositRow?.loanToValuePct).toEqual({ kind: "range", low: 87, high: 88 });
  });

  it("shows nothing without income", () => {
    const view = incomeMultipleView({
      ...base,
      primaryAnnualIncomeGbp: null,
      secondAnnualIncomeGbp: null,
      depositGbp: 30_000,
    });
    expect(view.hasIncome).toBe(false);
    expect(view.figure).toBeNull();
    expect(view.note).toBeNull();
    expect(view.depositRow).toBeNull();
  });

  it("reads a typed multiple from 0 to 10 times, and nothing else", () => {
    expect(INCOME_MULTIPLE_LIMITS).toEqual({ min: 0, max: 10 });
    expect(readIncomeMultiple("4")).toBe(4);
    expect(readIncomeMultiple(" 4.25 ")).toBe(4.25);
    expect(readIncomeMultiple("10")).toBe(10);
    expect(readIncomeMultiple("0")).toBe(0);
    expect(readIncomeMultiple("")).toBe(0);
    expect(readIncomeMultiple("10.01")).toBeNull();
    expect(readIncomeMultiple("-0.01")).toBeNull();
    expect(readIncomeMultiple("abc")).toBeNull();
    expect(readIncomeMultiple("Infinity")).toBeNull();
  });

  it("puts back the multiple held, or the default when none is held", () => {
    expect(incomeMultipleFallback(3, "low")).toBe(3);
    expect(incomeMultipleFallback(0, "low")).toBe(4);
    expect(incomeMultipleFallback(5, "high")).toBe(5);
    expect(incomeMultipleFallback(0, "high")).toBe(4.5);
  });
});

describe("estimate text", () => {
  it("writes one figure or a range, each rounded to three significant figures", () => {
    // 179,910.32 -> 180,000; 292,500 -> 293,000 (half rounds up).
    expect(estimateSpanText({ kind: "one", value: 179_910.32 }, pounds)).toBe("~£180,000");
    expect(estimateSpanText({ kind: "range", low: 260_000, high: 292_500 }, pounds)).toBe(
      "~£260,000 to ~£293,000",
    );
  });
});

describe("If rates change", () => {
  const base = {
    loanGbp: 200_000,
    annualRatePct: 4,
    termYears: 25,
    deltaPct: 2,
    mortgageType: "repayment" as const,
    fixEnd: null,
    currentMonthlyPaymentGbp: null,
  };

  it("holds web's limits: rate 0% to 12%, the change 0.25 to 5 points", () => {
    expect(RATE_CHANGE_LIMITS).toEqual({
      ratePct: { min: 0, max: 12, step: 0.05 },
      deltaPct: { min: 0.25, max: 5, step: 0.25 },
    });
  });

  it("gives the rounded comparison and the term note", () => {
    // At 4%: £1,055.67 -> £1,056. At 6%: £1,288.60 -> £1,289 (+£233). At 2%: £847.71 -> £848 (-£208).
    const view = rateChangeView(base);
    expect(view.calculation?.shown).toEqual({
      base: 1056,
      higher: 1289,
      higherChange: 233,
      lower: 848,
      lowerChange: 208,
      lowerSame: false,
    });
    expect(view.calculation?.fixEndLabel).toBeNull();
    expect(view.note).toEqual({ kind: "term", termYears: 25, mortgageType: "repayment" });
    expect(view.deltaUnit).toBe("points");
    expect(view.fixedUntilLabel).toBeNull();
  });

  it("gives no figure and no note without a loan", () => {
    const view = rateChangeView({ ...base, loanGbp: null });
    expect(view.calculation).toBeNull();
    expect(view.note).toBeNull();
  });

  it("gives no note for interest-only with no term", () => {
    const view = rateChangeView({ ...base, mortgageType: "interest-only", termYears: null });
    expect(view.calculation).not.toBeNull();
    expect(view.note).toBeNull();
    const zero = rateChangeView({ ...base, mortgageType: "interest-only", termYears: 0 });
    expect(zero.note).toBeNull();
  });

  it("starts from the balance at a future fix end", () => {
    // Fix ends in 2 months: £100,000 at 3% over 240 months, paying £500 -> £99,499.38 -> £99,499.
    const fixEnd = rateChangeFixEnd("2027-01-21", new Date("2026-11-21T00:00:00Z"));
    const view = rateChangeView({
      ...base,
      loanGbp: 100_000,
      annualRatePct: 3,
      termYears: 20,
      deltaPct: 1,
      fixEnd,
      currentMonthlyPaymentGbp: 500,
    });
    expect(view.note).toEqual({ kind: "fix-end", balanceGbp: 99_499, monthYear: "January 2027" });
    expect(view.fixedUntilLabel).toBe("January 2027");
    expect(view.deltaUnit).toBe("point");
  });

  it("names no fix-end month once the fix has ended", () => {
    const fixEnd = rateChangeFixEnd("2025-09-01", new Date("2026-12-04T12:00:00Z"));
    expect(fixEnd?.ended).toBe(true);
    const view = rateChangeView({ ...base, fixEnd });
    expect(view.fixedUntilLabel).toBeNull();
    expect(view.note?.kind).toBe("term");
  });

  it("reads no fix end without a date", () => {
    expect(rateChangeFixEnd(null, new Date("2026-12-04T12:00:00Z"))).toBeNull();
    expect(rateChangeFixEnd("", new Date("2026-12-04T12:00:00Z"))).toBeNull();
  });

  it("says point for exactly 1 and points otherwise", () => {
    expect(rateChangeDeltaUnit(1)).toBe("point");
    expect(rateChangeDeltaUnit(0.25)).toBe("points");
    expect(rateChangeDeltaUnit(1.25)).toBe("points");
    expect(rateChangeDeltaUnit(2)).toBe("points");
  });

  it("writes the long month for a full ISO date only", () => {
    expect(formatLongMonthYear("2028-03-01")).toBe("March 2028");
    expect(formatLongMonthYear("2045-09-30")).toBe("September 2045");
    expect(formatLongMonthYear("2028-03")).toBeNull();
    expect(formatLongMonthYear("2028-3-01")).toBeNull();
    expect(formatLongMonthYear(" 2028-03-01")).toBeNull();
    expect(formatLongMonthYear("2028-03-01T00:00:00Z")).toBeNull();
  });
});

describe("the stamp duty estimate", () => {
  it("asks for the price, then the place, then the first-time buyer answer", () => {
    expect(typed({ propertyPriceGbp: null }).prompt).toBe("price");
    expect(typed({ propertyPriceGbp: 0 }).prompt).toBe("price");
    expect(typed({ jurisdiction: null }).prompt).toBe("place");
    expect(typed({ allFirstTimeBuyersMainHome: null }).prompt).toBe("first-time-buyer");
    expect(typed({ allFirstTimeBuyersMainHome: null }).figure).toBeNull();
  });

  it("with the tool's price asks for no price, then for a rate once every answer is in", () => {
    const empty = { low: null, high: null };
    expect(typed({ propertyPriceGbp: null, fromEstimate: empty, jurisdiction: null }).prompt).toBe(
      "place",
    );
    const noAnswer = typed({ fromEstimate: empty, allFirstTimeBuyersMainHome: null });
    expect(noAnswer.prompt).toBe("first-time-buyer");
    expect(noAnswer.usesEstimate).toBe(true);
    expect(typed({ fromEstimate: empty }).prompt).toBe("rate");
    expect(typed({ fromEstimate: empty, jurisdiction: "WALES" }).prompt).toBe("rate");
  });

  it("works out SDLT on a typed price: £300,000 is £5,000, or £0 for first-time buyers", () => {
    // 125,000 x 0% + 125,000 x 2% + 50,000 x 5% = 2,500 + 2,500 = £5,000. First-time buyer:
    // 300,000 x 0% = £0.
    const view = typed({});
    expect(view.figure).toBe("~£5,000");
    expect(view.taxLabel).toBe("stamp duty");
    expect(view.asksFirstTimeBuyer).toBe(true);
    expect(view.ratesEffectiveFrom).toBe("1 April 2025");
    expect(view.sourcesCheckedOn).toBe("22 November 2026");
    expect(view.shortNote).toBeNull();
    expect(typed({ allFirstTimeBuyersMainHome: true }).figure).toBe("~£0");
  });

  it("uses each tax's own name in Scotland and Wales", () => {
    // LBTT £300,000: 105,000 x 2% + 50,000 x 5% = 2,100 + 2,500 = £4,600.
    const scotland = typed({ jurisdiction: "SCOTLAND" });
    expect(scotland.figure).toBe("~£4,600");
    expect(scotland.taxLabel).toBe("Land and Buildings Transaction Tax");
    // LTT £400,000: 175,000 x 6% = £10,500, with no first-time buyer question.
    const wales = typed({
      jurisdiction: "WALES",
      propertyPriceGbp: 400_000,
      allFirstTimeBuyersMainHome: null,
    });
    expect(wales.figure).toBe("~£10,500");
    expect(wales.taxLabel).toBe("Land Transaction Tax");
    expect(wales.asksFirstTimeBuyer).toBe(false);
    expect(wales.ratesEffectiveFrom).toBe("10 October 2022");
  });

  it("shows one figure, a range, and which end the deposit falls short at", () => {
    const at250k = solvePropertyPrice({
      loanGbp: 225_000,
      depositGbp: 27_500,
      jurisdiction: "ENGLAND_NI",
    });
    const at225k = solvePropertyPrice({
      loanGbp: 200_000,
      depositGbp: 27_500,
      jurisdiction: "ENGLAND_NI",
    });
    const short = solvePropertyPrice({
      loanGbp: 300_000,
      depositGbp: 4000,
      jurisdiction: "ENGLAND_NI",
    });
    // £2,500 at £250,000; £2,009 at £225,491 (floored); £5,000 at the £300,000 loan, short.
    expect(typed({ fromEstimate: { low: at250k, high: at250k } }).figure).toBe("~£2,500");
    expect(typed({ fromEstimate: { low: at225k, high: at250k } }).figure).toBe(
      "~£2,009 to ~£2,500",
    );
    const bothShort = typed({ fromEstimate: { low: short, high: short } });
    expect(bothShort.figure).toBe("~£5,000");
    expect(bothShort.shortNote).toBe("low");
    expect(typed({ fromEstimate: { low: at250k, high: short } }).shortNote).toBe("high");
    expect(typed({ fromEstimate: { low: at250k, high: null } }).figure).toBeNull();
    expect(typed({ fromEstimate: { low: at250k, high: null } }).result).toBeNull();
  });

  it("writes pence only when the figure has them", () => {
    expect(formatTax(2500)).toBe("£2,500");
    expect(formatTax(3809.52)).toBe("£3,809.52");
    expect(formatTax(0)).toBe("£0");
  });

  it("calls SDLT stamp duty and the others by name", () => {
    const sdlt = calculatePropertyTransactionTax({
      propertyPriceGbp: 300_000,
      jurisdiction: "ENGLAND_NI",
      isFirstTimeBuyer: false,
    });
    expect(taxLabel(sdlt)).toBe("stamp duty");
    expect(taxLabel({ ...sdlt, regime: "LTT", taxName: "Land Transaction Tax" })).toBe(
      "Land Transaction Tax",
    );
  });
});

describe("the saved half from the four reads", () => {
  const profile = SALARY_PROFILE;
  const groceries = {
    id: "b1",
    name: "Groceries",
    category: "expenses",
    amount: 500,
    isEssential: true,
  };

  it("works out the room from today's tax year", () => {
    // £45,000 in England, 2026/27: tax 20% x (45,000 - 12,570) = 6,486; NI 8% x 32,430 =
    // 2,594.40; take-home 35,919.60 a year, £2,993 a month (rounded by the take-home).
    // Less £500 essentials and no debt: £2,493 left before housing.
    const saved = selectMortgageEstimatesFromRows({
      profile,
      accounts: [],
      details: [],
      budgetEntries: [null, groceries],
      today: new Date("2026-12-05T12:00:00Z"),
    });
    expect(
      saved.figures.housingRoom.status === "known" && saved.figures.housingRoom.value.monthly,
    ).toBe(2493);
    // The empty row is skipped, so the rows match those read without it.
    expect(saved.figures.budgetRows).toEqual(
      selectMortgageEstimatesFromRows({
        profile,
        accounts: [],
        details: [],
        budgetEntries: [groceries],
        today: new Date("2026-12-05T12:00:00Z"),
      }).figures.budgetRows,
    );
    expect(saved.salaryGbp).toBe(45_000);
  });

  it("reads the tax year from the date given, not the clock: 2019 is before the earliest supported year", () => {
    const saved = selectMortgageEstimatesFromRows({
      profile,
      accounts: [],
      details: [],
      budgetEntries: [groceries],
      today: new Date("2019-06-01T12:00:00Z"),
    });
    expect(saved.figures.takeHome).toEqual({
      status: "unknown",
      missing: [],
      reason: "unsupported-year",
    });
    expect(saved.figures.housingRoom.status).not.toBe("known");
  });

  it("reads missing reads as empty", () => {
    const saved = selectMortgageEstimatesFromRows({
      profile: null,
      accounts: null,
      details: null,
      budgetEntries: null,
      today: new Date("2026-12-05T12:00:00Z"),
    });
    expect(saved.figures.budgetRows).toEqual([]);
    expect(saved.residentialMortgage).toBeNull();
    expect(saved.salaryGbp).toBeNull();
    expect(saved.mortgageTermYears).toBe(25);
  });
});

describe("edges the guards hold", () => {
  it("never starts If rates change from a saved rate below 0%", () => {
    expect(
      estimatesRateChangeRate({
        typedRatePct: null,
        loanToolRatePct: null,
        budgetEstimate: estimate({}),
        savedRatePct: -1,
      }),
    ).toBeNull();
  });

  it("asks for a payment when a negative one is typed", () => {
    expect(
      loanFromPaymentView({
        monthlyPaymentGbp: -5,
        annualRatePct: 4.5,
        termYears: 25,
        depositGbp: null,
        buyingCostsGbp: null,
        propertyTax: null,
        referenceDate: new Date("2026-12-04T12:00:00Z"),
      }).prompt,
    ).toBe("payment");
  });

  it("is not above 90% once buying costs use the deposit up, and the band case prompts for nothing new", () => {
    const base = {
      monthlyPaymentGbp: 1000,
      annualRatePct: null,
      termYears: 25,
      propertyTax: null,
      referenceDate: new Date("2026-12-04T12:00:00Z"),
    };
    const usedUp = loanFromPaymentView({ ...base, depositGbp: 5000, buyingCostsGbp: 5000 });
    expect(usedUp.rateHelper).toBe("one-rate");
    expect(usedUp.prompt).toBe("rate-or-deposit");
    const banded = loanFromPaymentView({ ...base, depositGbp: 30_000, buyingCostsGbp: null });
    expect(banded.prompt).toBe("rate-or-deposit");
  });

  it("shows no stamp duty figure until both ends have a result", () => {
    const at250k = solvePropertyPrice({
      loanGbp: 225_000,
      depositGbp: 27_500,
      jurisdiction: "ENGLAND_NI",
    });
    const view = stampDutyView({
      propertyPriceGbp: null,
      jurisdiction: "ENGLAND_NI",
      allFirstTimeBuyersMainHome: false,
      fromEstimate: { low: null, high: at250k },
    });
    expect(view.figure).toBeNull();
    expect(view.result).toBeNull();
    expect(view.prompt).toBe("rate");
  });
});
