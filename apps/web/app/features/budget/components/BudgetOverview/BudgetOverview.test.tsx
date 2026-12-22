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
    expect(screen.queryByText("Short")).toBeNull();
  });

  it("leads with Left over in the one hero, then money in and going out (owner, 20 Dec 2026)", () => {
    const { container } = customRender(<BudgetOverview entries={entries} />);
    expect(container.querySelectorAll('[data-tone="hero"]')).toHaveLength(1);
    expect(screen.getByText("Left over")).toBeDefined();
    // 3,000 - 1,000 - 500 - 200
    expect(container.querySelector('[data-figure="budget.surplus"]')?.textContent).toBe("£1,300");
    expect(screen.getByText("Money in")).toBeDefined();
    expect(screen.getByText("£3,000")).toBeDefined();
    expect(screen.getByText("Going out")).toBeDefined();
    // No "each month" in the three titles, and no caption under the two cards.
    expect(screen.queryByText(/each month$/)).toBeNull();
    expect(screen.queryByText("After tax")).toBeNull();
    expect(screen.queryByText("Bills, spending and savings")).toBeNull();
    // Going out is spending only (owner, 21 Dec 2026): 1,000 essentials + 500 flexible.
    expect(screen.getByText("£1,500")).toBeDefined();
    // The 200 of savings is its own figure, not part of going out.
    expect(screen.getByText("Saved")).toBeDefined();
    expect(screen.getByText("£200")).toBeDefined();
    expect(screen.queryByText("£1,700")).toBeNull();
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

  it("shows at most 4 figures and no safe to spend, even when it is known (owner, 20 Dec 2026)", () => {
    const picture = buildWorkspacePicture({
      userProfile: profile,
      accounts: [{ id: "s", name: "Saver", type: "Saving", balance: 6000, currency: "GBP" }],
      accountDetails: [],
      budgetEntries: entries,
    } as never);
    expect(picture.safeToSpend.status).toBe("known");
    const { container } = customRender(<BudgetOverview entries={entries} picture={picture} />);
    expect(container.querySelector('[data-figure="monthsOfCover"]')).toBeNull();
    expect(container.querySelector('[data-figure="safeToSpend.monthly"]')).toBeNull();
    expect(container.textContent).not.toMatch(/safe to spend/i);
    expect(container.textContent).not.toMatch(/after essential spending/);
    expect(container.querySelector('[data-working-id="budget-safe-to-spend-working"]')).toBeNull();
    expect(container.querySelectorAll('[data-figure="budget.surplus"]')).toHaveLength(1);
    // The others are money in, going out (spending only) and saved.
    expect(screen.getByText("£3,000")).toBeDefined();
    expect(screen.getByText("£1,500")).toBeDefined();
    expect(screen.getByText("£200")).toBeDefined();
    // Three KPI cards, never more.
    expect(screen.getAllByText(/^(Money in|Going out|Saved)$/)).toHaveLength(3);
    // The hero keeps one info button: its own working.
    const hero = container.querySelector('[data-tone="hero"]');
    expect(hero?.querySelectorAll("[data-figure-working-trigger]")).toHaveLength(1);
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
    expect(screen.getByText("Short")).toBeDefined();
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
    expect(screen.getByTestId("hero-figure").textContent).toContain(note);
  });

  it("pairs Budget FigureWorking triggers with figure ids", () => {
    const { container } = customRender(<BudgetOverview entries={entries} />);
    expect(container.querySelector('[data-working-id="budget-left-over-working"]')).not.toBeNull();
    expect(container.querySelector('[data-working-id="budget-money-in-working"]')).not.toBeNull();
    expect(container.querySelector('[data-working-id="budget-going-out-working"]')).not.toBeNull();
    expect(container.querySelector('[data-working-id="budget-saved-working"]')).not.toBeNull();
  });

  it("explains saved with its own working, row by row (owner, 21 Dec 2026)", () => {
    customRender(<BudgetOverview entries={entries} />);
    expect(
      screen.getByRole("button", { name: "How saved each month is worked out" }),
    ).toBeDefined();
  });

  it("shows no £0 Saved card when the budget has no savings rows", () => {
    const noSavings = entries.filter((e) => e.category !== "savings");
    const { container } = customRender(<BudgetOverview entries={noSavings} />);
    expect(screen.queryByText("Saved")).toBeNull();
    expect(container.querySelector('[data-working-id="budget-saved-working"]')).toBeNull();
    // 3,000 - 1,000 - 500
    expect(container.querySelector('[data-figure="budget.surplus"]')?.textContent).toBe("£1,500");
  });

  it("shows no Saved card when savings are below £0", () => {
    // A 100 withdrawal entered as a savings row of -100: Saved is shown only above £0.
    const drawdown = [
      ...entries.filter((e) => e.category !== "savings"),
      entry({
        id: "draw",
        category: "savings",
        name: "Drawdown",
        amount: -100,
        isEssential: false,
      }),
    ];
    const { container } = customRender(<BudgetOverview entries={drawdown} />);
    expect(screen.queryByText("Saved")).toBeNull();
    // 3,000 - 1,000 - 500 - (-100)
    expect(container.querySelector('[data-figure="budget.surplus"]')?.textContent).toBe("£1,600");
  });
});

describe("<BudgetOverview /> outside the UK", () => {
  it("asks for the take-home pay, not a salary, when none is saved", () => {
    const linked = [entry({ ...income, amount: 0, linkKind: "take_home" })];
    const picture = buildWorkspacePicture({
      budgetEntries: linked,
      userProfile: { ...profile, country: "IE" },
    });
    customRender(<BudgetOverview entries={linked} picture={picture} />);
    const hero = screen.getByTestId("hero-figure").textContent;
    expect(hero).toContain("Add your take-home pay");
    expect(hero).not.toContain("salary");
  });
});
