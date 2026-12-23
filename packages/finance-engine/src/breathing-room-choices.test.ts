import { describe, expect, it } from "vite-plus/test";
import { buildFlumpAiContextPack } from "./ai-context-pack.js";
import type { BudgetEntryItem } from "./ai-context-pack.js";
import {
  breathingRoomChoicesFromProfile,
  DEFAULT_BREATHING_ROOM_CHOICES,
} from "./breathing-room-choices.js";
import { runwayIllustration, runwaySetup } from "./budget-page.js";
import { buildFinancialPicture, financialPictureInputFromRows } from "./picture/build.js";
import { isFigureKnown } from "./picture/figure.js";
import type { Figure } from "./picture/figure.js";
import { selectMonthsOfCover } from "./picture/selectors/months-of-cover.js";
import type { MonthsOfCover } from "./picture/selectors/months-of-cover.js";
import { PortfolioSnapshot } from "./portfolio.js";
import { DEFAULT_FINANCIAL_BASELINE } from "./profile.js";

// Every expected value below is worked out by hand in the comment above it, never read from the
// code under test (owner, 20 Dec 2026: Breathing room's choices).

const row = (over: Partial<BudgetEntryItem>): BudgetEntryItem => ({
  id: "r",
  category: "bills",
  name: "Row",
  amount: 0,
  frequency: "monthly",
  isIncome: false,
  isEssential: true,
  ...over,
});

// Essential spending: rent 1,200 + food 300 = 1,500 a month. Eating out 200 is not essential.
// Income: salary 2,500 (stops), rent from a lodger 600 a month, a pension 1,800 a month.
const RENT = row({ id: "rent", category: "housing", name: "Rent", amount: 1200 });
const FOOD = row({ id: "food", category: "food", name: "Groceries", amount: 300 });
const EATING_OUT = row({
  id: "out",
  category: "food",
  name: "Eating out",
  amount: 200,
  isEssential: false,
});
const SALARY = row({
  id: "salary",
  category: "income",
  name: "Salary",
  amount: 2500,
  isIncome: true,
  isEssential: false,
});
const LODGER = row({
  id: "lodger",
  category: "income",
  name: "Lodger",
  amount: 600,
  isIncome: true,
  isEssential: false,
});
const PENSION = row({
  id: "pension",
  category: "income",
  name: "Pension",
  amount: 1800,
  isIncome: true,
  isEssential: false,
});
const BUDGET = [RENT, FOOD, EATING_OUT, SALARY, LODGER, PENSION];

// To draw on: current 1,000 + easy access 5,000 + ISA 9,000 = 15,000. The pension pot never counts.
const ACCOUNTS = [
  { id: "cur", name: "Current", type: "Current", balance: 1000 },
  { id: "easy", name: "Easy access", type: "Saving", balance: 5000 },
  { id: "isa", name: "Stocks ISA", type: "Investment", balance: 9000 },
  { id: "pot", name: "Workplace pension", type: "Pension", balance: 40_000 },
];

function known(fig: Figure<MonthsOfCover>): MonthsOfCover {
  if (!isFigureKnown(fig)) {
    throw new Error("expected a known figure");
  }
  return fig.value;
}

describe("breathingRoomChoicesFromProfile", () => {
  it("reads no profile, or no saved choice, as the default: nothing left out, nothing kept", () => {
    expect(breathingRoomChoicesFromProfile(null)).toEqual({
      excludedAccountIds: [],
      keptIncomeIds: [],
    });
    expect(
      breathingRoomChoicesFromProfile({
        breathingRoomExcludedAccountIds: null,
        breathingRoomKeptIncomeIds: undefined,
      }),
    ).toEqual({ excludedAccountIds: [], keptIncomeIds: [] });
  });

  it("keeps each id once and drops anything that is not a non-empty string", () => {
    expect(
      breathingRoomChoicesFromProfile({
        breathingRoomExcludedAccountIds: ["isa", "isa", "", 7, null],
        breathingRoomKeptIncomeIds: ["lodger"],
      }),
    ).toEqual({ excludedAccountIds: ["isa"], keptIncomeIds: ["lodger"] });
  });
});

const snapshot = () => new PortfolioSnapshot(ACCOUNTS);

describe("selectMonthsOfCover with the person's choices", () => {
  it("leaves the figure as it always was by default", () => {
    // 15,000 / 1,500 = 10 months. No income is kept, so all 1,500 is drawn from savings.
    const value = known(selectMonthsOfCover(BUDGET, snapshot()));
    expect(value).toMatchObject({
      months: 10,
      liquidCash: 15_000,
      monthlyEssentials: 1500,
      keptIncome: 0,
      monthlyFromSavings: 1500,
      coveredByIncome: false,
    });
    // Passing the default explicitly gives the same figure.
    expect(known(selectMonthsOfCover(BUDGET, snapshot(), DEFAULT_BREATHING_ROOM_CHOICES))).toEqual(
      value,
    );
  });

  it("does not draw on the accounts left out", () => {
    // Without the ISA: 1,000 + 5,000 = 6,000. 6,000 / 1,500 = 4 months.
    const value = known(
      selectMonthsOfCover(BUDGET, snapshot(), { excludedAccountIds: ["isa"], keptIncomeIds: [] }),
    );
    expect(value).toMatchObject({ months: 4, liquidCash: 6000, monthlyFromSavings: 1500 });
    // The working lists only the accounts drawn on.
    expect(
      value.workings.liquidCash.kind === "sum" &&
        value.workings.liquidCash.parts.map((p) => p.label),
    ).toEqual(["Current", "Easy access"]);
  });

  it("takes the income kept off what is drawn each month", () => {
    // Lodger 600 kept: 1,500 - 600 = 900 drawn a month. 15,000 / 900 = 16.67, one place 16.7,
    // read as 1 year and 4 whole months, with "about" as it is not exact.
    const value = known(
      selectMonthsOfCover(BUDGET, snapshot(), {
        excludedAccountIds: [],
        keptIncomeIds: ["lodger"],
      }),
    );
    expect(value).toMatchObject({
      months: 16.7,
      liquidCash: 15_000,
      monthlyEssentials: 1500,
      keptIncome: 600,
      monthlyFromSavings: 900,
      coveredByIncome: false,
    });
    expect(value.workings.months.kind === "formula" && value.workings.months.sentence).toBe(
      "£15,000 money to draw on divided by £900 drawn from savings a month = about 1 year 4 months.",
    );
  });

  it("has no end date when the income kept covers all essential spending", () => {
    // Pension 1,800 kept, above 1,500: nothing is drawn. Held just above the 120-month cap: 121.
    const value = known(
      selectMonthsOfCover(BUDGET, snapshot(), {
        excludedAccountIds: [],
        keptIncomeIds: ["pension"],
      }),
    );
    expect(value).toMatchObject({
      months: 121,
      keptIncome: 1800,
      monthlyFromSavings: 0,
      coveredByIncome: true,
    });
  });

  it("ignores an id that names no account or income line, and spending marked as kept", () => {
    // "gone" is no account; "food" is spending, not income: still 15,000 / 1,500 = 10 months.
    const value = known(
      selectMonthsOfCover(BUDGET, snapshot(), {
        excludedAccountIds: ["gone"],
        keptIncomeIds: ["food"],
      }),
    );
    expect(value).toMatchObject({ months: 10, liquidCash: 15_000, keptIncome: 0 });
  });
});

describe("the choices reach every surface through the one row mapper", () => {
  it("buildFinancialPicture reads them from the saved profile", () => {
    // ISA left out and the lodger kept: 6,000 / (1,500 - 600 = 900) = 6.67, one place 6.7.
    const picture = buildFinancialPicture(
      financialPictureInputFromRows({
        profile: {
          breathingRoomExcludedAccountIds: ["isa"],
          breathingRoomKeptIncomeIds: ["lodger"],
        },
        accounts: ACCOUNTS,
        budgetEntries: BUDGET,
      }),
    );
    expect(known(picture.monthsOfCover)).toMatchObject({
      months: 6.7,
      liquidCash: 6000,
      monthlyFromSavings: 900,
    });
  });

  it("the AI summary uses them when it builds the picture itself", () => {
    // ISA left out and the lodger kept, as above: 6,000 / 900 = 6.7. By default 15,000 / 1,500 = 10.
    const input = {
      baseline: { ...DEFAULT_FINANCIAL_BASELINE, userId: "u" },
      netWorthBasis: { countProperty: true, countStudentLoan: false, countPension: false },
      accounts: ACCOUNTS,
      budgetEntries: BUDGET,
    };
    expect(buildFlumpAiContextPack(input).budgetSummary.emergencyRunwayMonths).toBe(10);
    const breathingRoomChoices = { excludedAccountIds: ["isa"], keptIncomeIds: ["lodger"] };
    const chosen = buildFlumpAiContextPack({ ...input, breathingRoomChoices });
    expect(chosen.budgetSummary.emergencyRunwayMonths).toBe(6.7);
  });

  it("the estimate starts from the same accounts and income as the saved figure", () => {
    const baseline = selectMonthsOfCover(BUDGET, new PortfolioSnapshot(ACCOUNTS), {
      excludedAccountIds: ["isa"],
      keptIncomeIds: ["lodger"],
    });
    const setup = runwaySetup(baseline, BUDGET, ACCOUNTS, []);
    expect(setup.defaultAccounts).toEqual({ cur: true, easy: true, isa: false });
    expect(setup.defaultIncome).toEqual({ salary: false, lodger: true, pension: false });
    // Untouched: 6,000 to draw on and 900 a month, as the saved figure.
    expect(runwayIllustration(setup)).toMatchObject({ pool: 6000, monthlyBurn: 900, months: 6.7 });
    // A 3,000 lump sum and a 300 cut: 9,000 / 600 = 15 months.
    expect(runwayIllustration(setup, { severanceLump: 3000, extraMonthlyCut: 300 })).toMatchObject({
      pool: 9000,
      monthlyBurn: 600,
      months: 15,
    });
  });
});
