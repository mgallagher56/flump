// @vitest-environment node

import { describe, expect, it } from "vite-plus/test";
import { homeowner } from "./picture/__fixtures__/personas/homeowner.js";
import { sam } from "./picture/__fixtures__/personas/sam.js";
import { buildFinancialPicture } from "./picture/build.js";
import { SAMPLE_HOUSEHOLDS } from "./sample-households.js";
import type { UkTaxYear } from "./types.js";

const AS_OF = new Date("2026-12-16T12:00:00Z");
// The tax year is pinned, so the test does not follow the clock. The previews give none, so they
// use the current year: 2026/27 until 5 April 2027, then 2027/28 (checked below to agree).
const pictureOf = (key: keyof typeof SAMPLE_HOUSEHOLDS, taxYear: UkTaxYear = "2026/27") =>
  buildFinancialPicture(SAMPLE_HOUSEHOLDS[key].fixture, { asOf: AS_OF, taxYear });
const incomeRow = (key: keyof typeof SAMPLE_HOUSEHOLDS) =>
  SAMPLE_HOUSEHOLDS[key].fixture.budget.find((entry) => entry.isIncome)?.amount;

describe("SAMPLE_HOUSEHOLDS", () => {
  it("files each household under its own key", () => {
    for (const [key, household] of Object.entries(SAMPLE_HOUSEHOLDS)) {
      expect(household.key).toBe(key);
    }
    expect(Object.keys(SAMPLE_HOUSEHOLDS).sort()).toEqual(["homeowner", "renter"]);
  });

  it("keeps its own fixtures, apart from the engine's test personas", () => {
    expect(SAMPLE_HOUSEHOLDS.renter.fixture).not.toBe(sam);
    expect(SAMPLE_HOUSEHOLDS.homeowner.fixture).not.toBe(homeowner);
    const personaIds = new Set([...sam.accounts, ...homeowner.accounts].map((a) => a.id));
    for (const household of Object.values(SAMPLE_HOUSEHOLDS)) {
      for (const account of household.fixture.accounts) {
        expect(personaIds.has(account.id)).toBe(false);
      }
    }
  });

  it("gives every household a label and a description to show", () => {
    expect(SAMPLE_HOUSEHOLDS.renter.label).toBe("Renting");
    expect(SAMPLE_HOUSEHOLDS.homeowner.label).toBe("Paying a mortgage");
    for (const household of Object.values(SAMPLE_HOUSEHOLDS)) {
      expect(household.description.trim()).not.toBe("");
    }
  });
});

describe("sample household figures (owner, 16 December 2026: same net worth, typical salary)", () => {
  it("both earn £35,000 in England with a 5% pension", () => {
    for (const household of Object.values(SAMPLE_HOUSEHOLDS)) {
      expect(household.fixture.profile.annualSalary).toBe(35_000);
      expect(household.fixture.profile.taxRegion).toBe("ENGLAND");
      expect(household.fixture.profile.pensionPercent).toBe(5);
    }
  });

  it("has the same £40,000 net worth for both under the default basis", () => {
    // Renter: 1,500 current + 8,500 cash ISA + 31,000 pension - 1,000 card = 40,000.
    // Homeowner: 5,000 cash + 21,000 pension + 175,000 home - 155,000 mortgage - 1,200 card
    //   - 4,800 loan = 40,000.
    const renter = pictureOf("renter").netWorth;
    const owner = pictureOf("homeowner").netWorth;
    expect(renter.netWorth).toBe(40_000);
    expect(renter.studentLoans).toBe(0);
    expect(owner.netWorth).toBe(40_000);
    expect(owner.homeEstimate).toBe(175_000);
  });

  it("has no student loan in either household", () => {
    for (const household of Object.values(SAMPLE_HOUSEHOLDS)) {
      expect(household.fixture.profile.studentLoanPlans).toEqual([]);
      expect(household.fixture.accounts.some((a) => a.type === "Student Loan")).toBe(false);
    }
  });

  it.each(["2026/27", "2027/28"] as const)(
    "takes home what the budget's salary row says in %s",
    (taxYear) => {
      // Both, 2026/27: 35,000 - 1,750 pension (5%, net pay) = 33,250 taxable pay.
      //   Income tax (33,250 - 12,570) x 20% = 4,136. NI (35,000 - 12,570) x 8% = 1,794.40.
      //   35,000 - 1,750 - 4,136 - 1,794.40 = 27,319.60 a year / 12 = 2,276.63, 2,277.
      // 2027/28: the personal allowance (12,570), basic rate (20%), NI primary threshold (12,570)
      //   and main rate (8%) are unchanged, so the same 2,277.
      const renter = pictureOf("renter", taxYear).takeHome;
      const owner = pictureOf("homeowner", taxYear).takeHome;
      expect(renter.status === "known" && renter.value.monthly).toBe(2277);
      expect(owner.status === "known" && owner.value.monthly).toBe(2277);
      expect(incomeRow("renter")).toBe(2277);
      expect(incomeRow("homeowner")).toBe(2277);
    },
  );

  it("leaves a modest amount over each month for both", () => {
    // Renter: 2,277 - (850 rent + 260 bills + 280 groceries + 40 card) - 200 ISA saving
    //   - 300 going out = 2,277 - 1,430 - 200 - 300 = 347.
    // Homeowner: 2,277 - (800 mortgage + 280 bills + 300 groceries + 190 card and loan)
    //   - 150 cash saving - 250 going out = 2,277 - 1,570 - 150 - 250 = 307.
    const renter = pictureOf("renter").budget;
    const owner = pictureOf("homeowner").budget;
    expect(renter.status === "known" && renter.value.surplus).toBe(347);
    expect(owner.status === "known" && owner.value.surplus).toBe(307);
  });

  it("has a few months of breathing room for both", () => {
    // Renter: (1,500 current + 8,500 cash ISA) / 1,430 essentials = 6.99, stored 7.
    // Homeowner: 5,000 cash / (1,380 non-debt essentials + 190 card and loan, the minimums and
    //   the budget row agree so it counts once) = 5,000 / 1,570 = 3.18, stored 3.2.
    const renter = pictureOf("renter").monthsOfCover;
    const owner = pictureOf("homeowner").monthsOfCover;
    expect(renter.status === "known" && renter.value.months).toBe(7);
    expect(owner.status === "known" && owner.value.months).toBe(3.2);
  });

  it("marks the income row as income and housing, bills, food and debt payments as essential", () => {
    for (const household of Object.values(SAMPLE_HOUSEHOLDS)) {
      const income = household.fixture.budget.filter((entry) => entry.isIncome);
      const essential = household.fixture.budget.filter((entry) => entry.isEssential);
      expect(income.map((entry) => entry.category)).toEqual(["income"]);
      expect(essential.map((entry) => entry.category)).toEqual([
        "housing",
        "bills",
        "food",
        "debt",
      ]);
    }
  });

  it("has one budget row per category, so each row's id (its category) is unique", () => {
    for (const household of Object.values(SAMPLE_HOUSEHOLDS)) {
      const ids = household.fixture.budget.map((entry) => entry.id);
      expect(new Set(ids).size).toBe(household.fixture.budget.length);
      expect(household.fixture.budget.every((entry) => entry.id === entry.category)).toBe(true);
    }
  });

  it("uses only budget categories the marketing budget sample colours, plus one going out row", () => {
    const coloured = new Set(["income", "housing", "bills", "food", "savings", "debt", "leisure"]);
    for (const household of Object.values(SAMPLE_HOUSEHOLDS)) {
      for (const entry of household.fixture.budget) {
        expect(coloured.has(entry.category)).toBe(true);
      }
    }
  });
});
