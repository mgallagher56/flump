// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { DEFAULT_BREATHING_ROOM_CHOICES } from "../breathing-room-choices.js";
import { NET_WORTH_BASIS_WITH_PENSION } from "../net-worth-basis.js";
import { PortfolioSnapshot } from "../portfolio.js";
import { SAMPLE_HOUSEHOLDS } from "../sample-households.js";
import { selectHeadlineFigures } from "./headline-figures.js";
import type { FinancialPictureInput } from "./input.js";

const asOf = new Date("2026-11-19T12:00:00Z");

/** Savings £6,000, a £2,000 loan, £2,500 a month in and £1,000 of bills out. */
const household: FinancialPictureInput = {
  ...SAMPLE_HOUSEHOLDS.renter.fixture,
  profile: { ...SAMPLE_HOUSEHOLDS.renter.fixture.profile, monthlyHousingCost: null },
  accounts: [
    { id: "s", name: "Saver", type: "Saving", balance: 6000 },
    { id: "l", name: "Loan", type: "Loan", balance: 2000, monthlyContribution: 200 },
  ],
  details: [],
  budget: [
    {
      id: "in",
      category: "income",
      name: "Other income",
      amount: 2500,
      frequency: "monthly",
      isIncome: true,
      isEssential: false,
    },
    {
      id: "out",
      category: "bills",
      name: "Bills",
      amount: 1000,
      frequency: "monthly",
      isIncome: false,
      isEssential: true,
    },
  ],
};

/** Every module a file reaches through value imports and re-exports (type-only ones are erased). */
function reach(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) {
    return seen;
  }
  seen.add(file);
  const source = readFileSync(file, "utf8");
  for (const [, path = ""] of source.matchAll(
    /^(?:import|export)\s+(?!type\b)[^;]*?from\s+"(\.[^"]+)"/gms,
  )) {
    reach(resolve(dirname(file), path.replace(/\.js$/, ".ts")), seen);
  }
  return seen;
}

describe("selectHeadlineFigures", () => {
  it("works out net worth, what is owed and breathing room", () => {
    const figures = selectHeadlineFigures(household, { asOf });
    // £6,000 saved less £2,000 owed.
    expect(figures.netWorth.netWorth).toBe(4000);
    expect(figures.consumerDebtTotal).toBe(2000);
    // £6,000 over £1,000 of bills and the £200 loan payment: 5 months.
    expect(figures.monthsOfCover).toMatchObject({ status: "known", value: { months: 5 } });
  });

  it("counts the budget in the month it is given", () => {
    // The gym starts in January: £2,500 less £1,000 in November, £50 less from then on.
    const withGym: FinancialPictureInput = {
      ...household,
      budget: [
        ...household.budget,
        {
          id: "gym",
          category: "leisure",
          name: "Gym",
          amount: 50,
          frequency: "monthly",
          isIncome: false,
          isEssential: false,
          startMonth: "2027-01",
        },
      ],
    };
    const november = selectHeadlineFigures(withGym, { asOf });
    expect(november.budget).toMatchObject({ value: { surplus: 1500 } });
    const january = selectHeadlineFigures(withGym, { asOf: new Date("2027-01-19T12:00:00Z") });
    expect(january.budget).toMatchObject({ value: { surplus: 1450 } });
  });

  it("follows the person's own choices for net worth and breathing room", () => {
    const pension = { id: "p", name: "Pension", type: "Pension", balance: 10_000 };
    const figures = selectHeadlineFigures(
      {
        ...household,
        accounts: [...household.accounts, pension],
        netWorthBasis: NET_WORTH_BASIS_WITH_PENSION,
        breathingRoomChoices: { ...DEFAULT_BREATHING_ROOM_CHOICES, excludedAccountIds: ["s"] },
      },
      { asOf },
    );
    // £6,000 and the £10,000 pension less £2,000; no savings left to draw on.
    expect(figures.netWorth.netWorth).toBe(14_000);
    expect(figures.monthsOfCover).toMatchObject({ value: { months: 0 } });
  });

  it("reads the snapshot and the tax year it is given", () => {
    const figures = selectHeadlineFigures(household, {
      asOf,
      snapshot: new PortfolioSnapshot([{ id: "s", name: "Saver", type: "Saving", balance: 9000 }]),
      taxYear: "2025/26",
    });
    expect(figures.netWorth.netWorth).toBe(9000);
    expect(figures.takeHome).toMatchObject({ value: { taxYear: "2025/26" } });
  });

  it("reaches none of the code for the figures it does not show", () => {
    const files = [...reach(resolve(__dirname, "headline-figures.ts"))].map((file) =>
      file.slice(resolve(__dirname, "..").length + 1),
    );
    expect(files).toContain("picture/selectors/take-home.ts");
    for (const file of [
      "picture/build.ts",
      "picture/selectors/debt-summary.ts",
      "picture/selectors/estimated-tax-due.ts",
      "picture/selectors/housing-room.ts",
      "picture/selectors/isa-allowance-used.ts",
      "picture/selectors/loan-to-value.ts",
      "debt-payoff.ts",
      "retirement.ts",
    ]) {
      expect(files).not.toContain(file);
    }
  });
});
