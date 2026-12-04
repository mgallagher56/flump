import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
import type { BudgetEntry } from "~/types/budget";
import { buildWorkspacePicture } from "~/utils/financialPicture";
import { BudgetOverview } from "./BudgetOverview";

const entry = (overrides: Partial<BudgetEntry>): BudgetEntry => ({
  id: "e1",
  userId: "u1",
  category: "housing",
  name: "Rent",
  amount: 1000,
  frequency: "monthly",
  isEssential: true,
  isIncome: false,
  isPrimaryIncome: false,
  isDefault: false,
  notes: null,
  createdAt: "2026-01-01",
  updatedAt: "2026-01-01",
  ...overrides,
});

const income = entry({
  id: "i1",
  category: "income",
  name: "Salary",
  amount: 3000,
  isIncome: true,
  isEssential: false,
});

const profile = {
  annualSalary: 38_000,
  employmentType: "employed",
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
  pensionPercent: 5,
  isSalarySacrifice: false,
};

const entries = [
  income,
  entry({}),
  entry({ id: "e2", category: "expenses", name: "Dining", amount: 500, isEssential: false }),
  entry({ id: "isa", category: "savings", name: "ISA", amount: 200, isEssential: false }),
];

describe("<BudgetOverview />", () => {
  it("says the take-home is not set when a linked income line cannot be worked out, never £0", () => {
    // The pay line is linked to the take-home, and no salary is saved: totals are unknown.
    const linked = [
      entry({ ...income, amount: 0, linkKind: "take_home" }),
      entry({ id: "e2", category: "expenses", name: "Food", amount: 300 }),
    ];
    const picture = buildWorkspacePicture({ budgetEntries: linked });
    const { container } = customRender(<BudgetOverview entries={linked} picture={picture} />);
    expect(container.querySelector('[data-figure="budget.surplus"]')).toBeNull();
    expect(
      screen.getByText(/Your take-home pay is not set, so what is left over is unknown/),
    ).toBeDefined();
    expect(screen.getByTestId("hero-figure").textContent).toContain("Add your salary");
    expect(screen.queryByText("Short each month")).toBeNull();
  });

  it("leads with Left over each month in the one hero, then money in and going out", () => {
    const { container } = customRender(<BudgetOverview entries={entries} />);
    expect(container.querySelectorAll('[data-tone="hero"]')).toHaveLength(1);
    expect(screen.getByText("Left over each month")).toBeDefined();
    // 3,000 - 1,000 - 500 - 200
    expect(container.querySelector('[data-figure="budget.surplus"]')?.textContent).toBe("£1,300");
    expect(screen.getByText("Money in each month")).toBeDefined();
    expect(screen.getByText("£3,000")).toBeDefined();
    expect(screen.getByText("Going out each month")).toBeDefined();
    // 1,000 essentials + 500 flexible + 200 savings
    expect(screen.getByText("£1,700")).toBeDefined();
    expect(screen.queryByText("Months of cover")).toBeNull();
    // Spending categories live in the list below, not in the first view.
    expect(screen.queryByText("Bills and essentials")).toBeNull();
    expect(screen.queryByText("Flexible spending")).toBeNull();
    expect(screen.queryByText("Each month")).toBeNull();
  });

  it("does not show the old E16 equation chip and instead explains left over through FigureWorking", () => {
    customRender(<BudgetOverview entries={entries} />);
    expect(screen.queryByTestId("budget-equation")).toBeNull();
    expect(
      screen.getByRole("button", { name: "How left over each month is worked out" }),
    ).toBeDefined();
  });

  it("shows 4 figures: the hero, the monthly figure after essentials, money in and going out", () => {
    const picture = buildWorkspacePicture({
      userProfile: profile,
      accounts: [{ id: "s", name: "Saver", type: "Saving", balance: 6000, currency: "GBP" }],
      accountDetails: [],
      budgetEntries: entries,
    } as never);
    const { container } = customRender(<BudgetOverview entries={entries} picture={picture} />);
    expect(container.querySelector('[data-figure="monthsOfCover"]')).toBeNull();
    const figures = container.querySelectorAll(
      '[data-figure="budget.surplus"], [data-figure="safeToSpend.monthly"]',
    );
    expect(figures).toHaveLength(2);
    // The other two are money in and going out.
    expect(screen.getByText("£3,000")).toBeDefined();
    expect(screen.getByText("£1,700")).toBeDefined();
    // Two KPI cards, never more.
    expect(screen.getAllByText(/^(Money in each month|Going out each month)$/)).toHaveLength(2);
  });

  it("explains the hero, money in, and going out with FigureWorking", () => {
    customRender(<BudgetOverview entries={entries} />);
    expect(
      screen.getByRole("button", { name: "How left over each month is worked out" }),
    ).toBeDefined();
    expect(
      screen.getByRole("button", { name: "How money in each month is worked out" }),
    ).toBeDefined();
    expect(
      screen.getByRole("button", { name: "How going out each month is worked out" }),
    ).toBeDefined();
  });

  it("asks for income and spending when there is neither, never showing 0", () => {
    const { container } = customRender(<BudgetOverview entries={[]} />);
    expect(
      screen.getByText("Add your income and spending to see money in and going out"),
    ).toBeDefined();
    expect(container.querySelector('[data-figure="monthsOfCover"]')).toBeNull();
    expect(screen.queryByText("0 months")).toBeNull();
  });

  it("shows the monthly figure after essentials as the hero's sub-line, from the picture", () => {
    const picture = buildWorkspacePicture({ userProfile: profile, budgetEntries: entries });
    if (picture.safeToSpend.status !== "known") {
      throw new Error("expected known");
    }
    const { container } = customRender(<BudgetOverview entries={entries} picture={picture} />);
    const hero = container.querySelector('[data-tone="hero"]');
    const monthly = hero?.querySelector('[data-figure="safeToSpend.monthly"]');
    expect(monthly?.textContent).toBe(
      `£${Math.round(picture.safeToSpend.value.monthly).toLocaleString("en-GB")}`,
    );
    expect(hero?.textContent).not.toMatch(/a day/);
    // The second figure is named before it is given, so it never reads as "left over" (P23).
    expect(hero?.textContent).toMatch(/Safe to spend before flexible spending: £[\d,]+ a month,/);
  });

  // Audit slice 5 (link L34): safe to spend starts from the budget's income, as left over does,
  // so a typed income line is enough; no salary is needed.
  it("works out safe to spend from the typed income when no salary is saved", () => {
    const { container } = customRender(<BudgetOverview entries={entries} />);
    // 3,000 income - 1,000 rent (essential) - 200 ISA (savings) = 1,800; dining is what it is
    // spent on, so it is not taken off.
    expect(container.querySelector('[data-figure="safeToSpend.monthly"]')?.textContent).toBe(
      "£1,800",
    );
    expect(screen.queryByText(/Add your salary/)).toBeNull();
  });

  it("shows income and left over as Not set without an income row, not £0", () => {
    const { container } = customRender(<BudgetOverview entries={[entry({})]} />);
    expect(container.querySelector('[data-figure="budget.surplus"]')).toBeNull();
    expect(container.querySelector('[data-tone="hero"]')).toBeNull();
    expect(screen.getByText("Add your income to see what is left over each month.")).toBeDefined();
  });

  it("states a short budget plainly: no alarm, no charities, no ranking of bills", () => {
    const { container } = customRender(
      <BudgetOverview entries={[{ ...income, amount: 500 }, entry({})]} />,
    );
    expect(screen.getByText("Short each month")).toBeDefined();
    expect(container.querySelector('[data-figure="budget.surplus"]')?.textContent).toBe("£500");
    expect(screen.queryByText(/StepChange|National Debtline|Citizens Advice/)).toBeNull();
    expect(screen.queryByText(/priority bills/i)).toBeNull();
    expect(container.querySelector('[class*="danger"], [class*="warning"]')).toBeNull();
  });
});

describe("<BudgetOverview /> in 2027/28 (refused rates)", () => {
  afterEach(() => vi.useRealTimers());

  it("says why a linked take-home line has no figure for a Scottish taxpayer, never 'not set' or £0", () => {
    // Fixed date in tax year 2027/28, when Scottish rates are not published.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-05-01T12:00:00Z"));
    const linked = [
      entry({ ...income, amount: 0, linkKind: "take_home" }),
      entry({ id: "e2", category: "expenses", name: "Food", amount: 300 }),
    ];
    const picture = buildWorkspacePicture({
      budgetEntries: linked,
      userProfile: { ...profile, taxRegion: "SCOTLAND" },
    });
    const { container } = customRender(<BudgetOverview entries={linked} picture={picture} />);
    expect(container.querySelector('[data-figure="budget.surplus"]')).toBeNull();
    expect(container.textContent).toContain(
      "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.",
    );
    expect(container.textContent).not.toContain("Your take-home pay is not set");
  });
});

describe("<BudgetOverview /> with a refused Plan 1 in 2027/28", () => {
  afterEach(() => vi.useRealTimers());

  it("says money in leaves the loan out, beside the figure", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-05-01T12:00:00Z"));
    const linked = [
      entry({ ...income, amount: 0, linkKind: "take_home" }),
      entry({ id: "e2", category: "expenses", name: "Food", amount: 300 }),
    ];
    const picture = buildWorkspacePicture({
      budgetEntries: linked,
      userProfile: { ...profile, studentLoanPlans: ["PLAN_1"] },
    });
    const { container } = customRender(<BudgetOverview entries={linked} picture={picture} />);
    expect(container.querySelector('[data-figure="budget.surplus"]')).not.toBeNull();
    const note =
      "The 2027/28 repayment threshold for this student loan plan is not published yet, so repayments are not included.";
    // Said once, beside the left over figure it changes, not again on the money-in card.
    expect(container.textContent?.split(note).length).toBe(2);
    expect(container.textContent).toContain("After tax");
  });

  it("pairs Budget FigureWorking triggers with figure ids and styles the hero subline trigger for light-on-hero contrast", () => {
    const { container } = customRender(<BudgetOverview entries={entries} />);
    expect(container.querySelector('[data-working-id="budget-left-over-working"]')).not.toBeNull();
    const safeToSpendBtn = container.querySelector(
      '[data-working-id="budget-safe-to-spend-working"]',
    );
    expect(safeToSpendBtn).not.toBeNull();
    expect(safeToSpendBtn?.className).toMatch(/onHero/);
    // The trigger closes the sentence, so it never sits between the figure and "a month".
    const subline = safeToSpendBtn?.parentElement;
    expect(subline?.textContent?.trimEnd()).toMatch(
      /a month, after essential spending, debt payments and savings\.$/,
    );
    expect(subline?.lastElementChild).toBe(safeToSpendBtn);
    expect(container.querySelector('[data-working-id="budget-money-in-working"]')).not.toBeNull();
    expect(container.querySelector('[data-working-id="budget-going-out-working"]')).not.toBeNull();
  });
});
