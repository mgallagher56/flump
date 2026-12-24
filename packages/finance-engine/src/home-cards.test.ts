// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { selectHomeCardsFromRows } from "./home-cards.js";
import type { HomeCardsRows } from "./home-cards.js";
import { budgetEntry, taxRecord } from "./picture/__fixtures__/builders.js";
import { buildFinancialPicture, financialPictureInputFromRows } from "./picture/build.js";
import type { RawAccount } from "./portfolio.js";

const TODAY = new Date("2026-11-20T12:00:00Z");
const cards = (rows: Partial<HomeCardsRows> = {}) =>
  selectHomeCardsFromRows({ today: TODAY, ...rows });

const account = (
  id: string,
  type: RawAccount["type"],
  balance: number,
  more: Partial<RawAccount> = {},
): RawAccount => ({ id, name: id, type, balance, ...more });

const FULL = {
  accounts: [
    account("current", "Current", 2000),
    account("isa", "Saving", 10_000),
    account("pot", "Pension", 40_000),
    account("home-loan", "Mortgage", 150_000),
    account("card", "Credit Card", 1200, { interestRate: 20, monthlyContribution: 100 }),
  ],
  budgetEntries: [
    budgetEntry("pay", "income", "Pay", 2500, { isIncome: true }),
    budgetEntry("rent", "housing", "Rent", 900, { isEssential: true }),
    budgetEntry("fun", "expenses", "Going out", 100),
  ],
};

const rent = (date: string) =>
  taxRecord({
    id: `rent-${date}`,
    type: "income",
    source: "rental",
    category: "rental_income",
    name: "Rent",
    amount: 5000,
    date,
    frequency: "one-off",
  });

describe("selectHomeCardsFromRows", () => {
  it("has nothing to show for a person with nothing saved", () => {
    const { rates, ...sections } = cards();
    expect(Object.values(sections).map((card) => card.hasData)).toEqual(Array(6).fill(false));
    expect(sections.budget.spending).toBeNull();
    expect(sections.savings.balance).toBeNull();
    expect(sections.tax.due).toBeNull();
    expect(rates?.calendarYear).toBe("2026/27");
  });

  it("shows the saved figures, one per section", () => {
    const home = cards(FULL);
    expect(home.budget).toMatchObject({ hasData: true, spending: 1000, notice: null });
    expect(home.savings).toMatchObject({ hasData: true, balance: 10_000 });
    expect(home.pension).toMatchObject({ hasData: true, balance: 40_000 });
    expect(home.mortgage).toMatchObject({ hasData: true, balance: 150_000 });
    expect(home.debt).toMatchObject({ hasData: true, aprUnknown: false, assumesRevertRate: false });
    expect(home.debt.debtFreeDate).not.toBeNull();
    expect(home.tax.hasData).toBe(false);
  });

  it("income with no spending is a missing figure, never £0 spent", () => {
    const income = FULL.budgetEntries?.filter((row) => row.isIncome);
    expect(income).not.toHaveLength(0);
    expect(cards({ ...FULL, budgetEntries: income }).budget).toMatchObject({
      hasData: true,
      spending: null,
      spendingMissing: true,
      monthsOfCover: null,
      working: null,
    });
    expect(cards(FULL).budget.spendingMissing).toBe(false);
  });

  it("reads the same figures and workings as the financial picture web's Home shows", () => {
    const home = cards(FULL);
    const picture = buildFinancialPicture(financialPictureInputFromRows(FULL), {
      asOf: TODAY,
      taxYear: "2026/27",
    });
    expect(picture.budget.status).toBe("known");
    if (picture.budget.status === "known") {
      expect(home.budget.working).toEqual(picture.budget.value.workings.outgoings);
    }
    if (picture.monthsOfCover.status === "known") {
      expect(home.budget.monthsOfCover).toBe(picture.monthsOfCover.value.months);
    }
    expect(home.debt.debtFreeDate).toBe(picture.debtSummary?.debtFreeDate);
    expect(home.debt.working).toEqual(picture.debtSummary?.workings.debtFreeDate);
    expect(home.savings.working).toEqual(picture.savings.working);
    expect(home.pension.working).toEqual(picture.pensionPotsWorking);
    expect(home.mortgage.working).toEqual(picture.mortgageBalanceWorking);
  });

  it("withholds the debt-free date while a rate is not known", () => {
    const { debt } = cards({
      accounts: [account("card", "Credit Card", 1200, { monthlyContribution: 100 })],
    });
    expect(debt).toMatchObject({
      hasData: true,
      aprUnknown: true,
      debtFreeDate: null,
      working: null,
    });
  });

  it("shows a mortgage with no balance as not set, never £0", () => {
    const { mortgage } = cards({ accounts: [account("home-loan", "Mortgage", 0)] });
    expect(mortgage).toEqual({ hasData: true, balance: null, working: null });
  });

  it("shows the budget and pension cards once their set-up steps are done", () => {
    const home = cards({ completedSteps: ["budget", "pension"] });
    expect(home.budget).toMatchObject({ hasData: true, spending: null });
    expect(home.pension).toMatchObject({ hasData: true, balance: null });
  });

  it("estimates tax on this tax year's income outside PAYE and leaves other years out", () => {
    const profile = { employmentType: "employed", annualSalary: 40_000 } as const;
    const now = cards({ profile, taxRecords: [rent("2026-06-01")] }).tax;
    // £5,000 less the £1,000 property allowance, at 20%.
    expect(now).toMatchObject({ hasData: true, due: 800, missing: [], notice: null });
    expect(now.working).not.toBeNull();
    expect(cards({ profile, taxRecords: [rent("2024-06-01")] }).tax.hasData).toBe(false);
  });

  it("names the fact an unknown tax estimate is missing", () => {
    const { tax } = cards({
      profile: { employmentType: "employed" },
      taxRecords: [rent("2026-06-01")],
    });
    expect(tax).toMatchObject({ hasData: true, due: null, missing: ["annualSalary"] });
  });

  it("still answers when the phone's clock is before the earliest tax year Flump knows", () => {
    const home = selectHomeCardsFromRows({ ...FULL, today: new Date("2001-01-01T12:00:00Z") });
    expect(home.rates).toBeNull();
    expect(home.savings.balance).toBe(10_000);
  });
});
