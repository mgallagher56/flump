import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { buildWorkspacePicture } from "~/utils/financialPicture";
import { RunwayCalculator } from "./RunwayCalculator";

const results = () => within(screen.getByTestId("runway-result"));
/** The illustrated figure in the zone's result card, or its prompt when there is none. */
const outcomeFigure = () =>
  screen.getByTestId("runway-result").querySelector('[data-slot="figure"], [data-slot="empty"]')
    ?.textContent;
/** The result card's two rows: "Money to draw on", then "Essential spending a month". */
const supporting = (term: string) => {
  const terms = results()
    .getAllByRole("term")
    .map((t) => t.textContent);
  expect(terms).toEqual(["Money to draw on", "Essential spending a month"]);
  return results().getAllByRole("definition")[terms.indexOf(term)]?.textContent ?? "";
};

describe("RunwayCalculator", () => {
  beforeEach(() => {
    localStorage.clear();
  });
  const mockAccounts = [
    { id: "acc-1", name: "Main Current", type: "Current", balance: 2000, currency: "GBP" },
    { id: "acc-2", name: "Emergency Fund", type: "Saving", balance: 8000, currency: "GBP" },
    { id: "acc-3", name: "Vanguard S&S ISA", type: "Investment", balance: 3000, currency: "GBP" },
    { id: "acc-4", name: "Workplace Pension", type: "Pension", balance: 50_000, currency: "GBP" },
    { id: "acc-5", name: "Home Mortgage", type: "Mortgage", balance: -200_000, currency: "GBP" },
  ];

  const mockEntries = [
    {
      id: "ent-1",
      userId: "user-1",
      name: "Rent",
      category: "housing" as const,
      amount: 1000,
      frequency: "monthly" as const,
      isIncome: false,
      isPrimaryIncome: false,
      isEssential: true,
      notes: null,
      isDefault: false,
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
    },
    {
      id: "ent-2",
      userId: "user-1",
      name: "Groceries",
      category: "expenses" as const,
      amount: 500,
      frequency: "monthly" as const,
      isIncome: false,
      isPrimaryIncome: false,
      isEssential: true,
      notes: null,
      isDefault: false,
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
    },
  ];

  it("shows two inputs and one outcome figure, and no account or income switches", () => {
    render(<RunwayCalculator accountDetails={[]} accounts={mockAccounts} entries={mockEntries} />);
    expect(screen.getAllByRole("textbox").length).toBeLessThanOrEqual(2);
    expect(screen.getByLabelText("Redundancy pay or lump sum")).toBeDefined();
    expect(screen.getByLabelText("Spending reduction")).toBeDefined();
    expect(screen.queryByLabelText("Spending you would cut each month")).toBeNull();
    // E17 5A: exactly one result card in the zone, and it is labelled as an illustration.
    expect(
      screen.getAllByRole("group", { name: "Breathing room in this illustration" }),
    ).toHaveLength(1);
    // The saved figure is not in the zone: it has its own section (BreathingRoom).
    expect(document.querySelector('[data-figure="monthsOfCover"]')).toBeNull();
    // The estimate uses the saved figure's own accounts and income (owner, 20 Dec 2026).
    expect(screen.queryAllByRole("switch")).toHaveLength(0);
    expect(
      screen.queryByRole("button", { name: "Accounts and income in this illustration" }),
    ).toBeNull();
    // No bulk buttons, no progress bar, no link away to another page.
    expect(screen.queryByRole("button", { name: /Include all|Include none/ })).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.queryByRole("button", { name: /savings page/i })).toBeNull();
  });

  it("starts from the saved figure: current, savings and investments over essentials", () => {
    render(<RunwayCalculator accountDetails={[]} accounts={mockAccounts} entries={mockEntries} />);
    // £2,000 + £8,000 + £3,000 ISA = £13,000 over £1,500 essentials = 8.67, stored 8.7, shown to
    // the nearest half month as 8.5. The pension is left out.
    expect(outcomeFigure()).toBe("8.5 months");
    expect(supporting("Money to draw on")).toBe("£13,000");
    // 1,000 rent + 500 groceries, both essential.
    expect(supporting("Essential spending a month")).toBe("£1,500");
    // A saved budget shows no basis line: it would only restate the zone (UX-GUIDELINES S5,
    // owner, 18 December 2026).
    expect(screen.queryByTestId("runway-basis")).toBeNull();
  });

  it("uses the baseline the container passes, not a recomputation", () => {
    render(
      <RunwayCalculator
        accountDetails={[]}
        accounts={mockAccounts}
        baseline={{
          status: "known",
          provenance: "derived",
          value: {
            months: 6.3,
            liquidCash: 10_000,
            monthlyEssentials: 1600,
            keptIncome: 0,
            monthlyFromSavings: 1600,
            coveredByIncome: false,
            choices: { excludedAccountIds: [], keptIncomeIds: [] },
            commitments: {
              essentialsExcludingDebt: 1500,
              accountMinimums: 100,
              minimumsEstimated: false,
              budgetDebtPayments: 0,
              debtPaymentRowIds: [],
              countedMinimumIds: [],
              countedDebtRowIds: [],
              debtCommitment: 100,
              total: 1600,
              essentialSavings: 0,
            },
            workings: {
              months: {
                kind: "formula",
                figureLabel: "breathing room",
                sentence: "£10,000 savings ÷ £1,600 essentials = 6.3 months.",
              },
              liquidCash: {
                kind: "sum",
                figureLabel: "money to draw on",
                parts: [{ labelKey: "s1", label: "Savings", sign: "+", amount: 10_000 }],
                total: 10_000,
              },
              monthlyEssentials: {
                kind: "sum",
                figureLabel: "essential spending each month",
                parts: [{ labelKey: "e1", label: "Essentials", sign: "+", amount: 1600 }],
                total: 1600,
              },
            },
          },
        }}
        entries={mockEntries}
      />,
    );
    // The passed baseline's £100 of debt minimums outside the budget is counted: £10,000 over
    // £1,600 = 6.3 months, shown as 6.5. A recomputation from these props would have no debt and
    // give £13,000 over £1,500 = 8.7, shown as 8.5.
    expect(outcomeFigure()).toBe("6.5 months");
  });

  it("collapsible starts the zone closed, with a one-line summary and a button naming it", () => {
    render(
      <RunwayCalculator
        accountDetails={[]}
        accounts={mockAccounts}
        collapsible
        entries={mockEntries}
      />,
    );
    const toggle = screen.getByRole("button", {
      name: "Show estimate: redundancy pay, a spending cut",
    });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByTestId("runway-result")).toBeNull();
    expect(screen.getByText(/^Starting from your/)).toBeDefined();
    // The trigger repeats no figure: the saved one sits above it on the page.
    expect(toggle.textContent).not.toMatch(/\d/);
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("region", { name: "Estimate a change" })).toBeDefined();
    expect(screen.getByTestId("runway-result")).toBeDefined();
  });

  it("shows Not set when there is no essential spending", () => {
    render(<RunwayCalculator accountDetails={[]} accounts={mockAccounts} entries={[]} />);
    // An unknown figure is never shown as 0 months.
    expect(outcomeFigure()).toBe("Not set");
    expect(document.querySelector('[data-figure="monthsOfCover"]')).toBeNull();
  });

  it("keeps no income in the estimate: other income lines are not counted", () => {
    const entriesWithIncome = [
      ...mockEntries,
      {
        id: "inc-1",
        userId: "user-1",
        name: "Freelance Writing",
        category: "income" as const,
        amount: 300,
        frequency: "monthly" as const,
        isIncome: true,
        isPrimaryIncome: false,
        isEssential: true,
        notes: null,
        isDefault: false,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
    ];
    render(
      <RunwayCalculator accountDetails={[]} accounts={mockAccounts} entries={entriesWithIncome} />,
    );
    // £13,000 over £1,500 = 8.67, shown as 8.5: the £300 of income is not taken off spending.
    expect(outcomeFigure()).toBe("8.5 months");
    expect(supporting("Essential spending a month")).toBe("£1,500");
    expect(screen.queryByRole("switch", { name: "Freelance Writing" })).toBeNull();
  });

  it("starts from Breathing room's saved choices: an account left out and an income kept", () => {
    const entriesWithIncome = [
      ...mockEntries,
      {
        id: "inc-1",
        userId: "user-1",
        name: "Lodger",
        category: "income" as const,
        amount: 300,
        frequency: "monthly" as const,
        isIncome: true,
        isPrimaryIncome: false,
        isEssential: true,
        notes: null,
        isDefault: false,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
    ];
    const baseline = buildWorkspacePicture({
      userProfile: {
        breathingRoomExcludedAccountIds: ["acc-3"],
        breathingRoomKeptIncomeIds: ["inc-1"],
      },
      accounts: mockAccounts,
      accountDetails: [],
      budgetEntries: entriesWithIncome,
    }).monthsOfCover;
    render(
      <RunwayCalculator
        accountDetails={[]}
        accounts={mockAccounts}
        baseline={baseline}
        entries={entriesWithIncome}
      />,
    );
    // Without the ISA: £2,000 + £8,000 = £10,000. Drawn a month: £1,500 - £300 kept = £1,200.
    const terms = results()
      .getAllByRole("term")
      .map((t) => t.textContent);
    expect(terms).toEqual(["Money to draw on", "Drawn from savings a month"]);
    const values = () =>
      results()
        .getAllByRole("definition")
        .map((d) => d.textContent);
    expect(values()).toEqual(["£10,000", "£1,200"]);
    // A £200 reduction: £1,200 - £200 = £1,000 drawn; £10,000 / £1,000 = 10 months.
    fireEvent.change(screen.getByLabelText("Spending reduction"), { target: { value: "200" } });
    expect(values()).toEqual(["£10,000", "£1,000"]);
    expect(outcomeFigure()).toBe("10 months");
  });

  it("labels the calculator as an estimate zone, with no badge", () => {
    render(<RunwayCalculator accountDetails={[]} accounts={mockAccounts} entries={mockEntries} />);
    expect(screen.getByRole("region", { name: "Estimate a change" })).toBeDefined();
    expect(screen.queryByText("Illustration, not saved")).toBeNull();
    // The page's one notice sits in the zone footer, and no hero is drawn in the zone.
    expect(document.querySelectorAll('[data-notice="projection"]')).toHaveLength(1);
    expect(document.querySelector('[data-tone="hero"]')).toBeNull();
    expect(screen.queryByText(/Critical|Healthy|Caution/)).toBeNull();
  });

  it("scenario changes save nothing and send no request", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const onScenarioChange = vi.fn();
    render(
      <RunwayCalculator
        accountDetails={[]}
        accounts={mockAccounts}
        entries={mockEntries}
        onScenarioChange={onScenarioChange}
      />,
    );
    fireEvent.change(screen.getByLabelText("Redundancy pay or lump sum"), {
      target: { value: "5000" },
    });
    fireEvent.change(screen.getByLabelText("Spending reduction"), {
      target: { value: "250" },
    });
    expect(onScenarioChange).toHaveBeenLastCalledWith({
      severanceLump: 5000,
      extraMonthlyCut: 250,
    });
    // £18,000 over £1,250 = 14.4 months: 14 whole months = 1 year 2 months.
    expect(supporting("Money to draw on")).toBe("£18,000");
    // The spending line follows the reduction as it is typed: 1,500 - 250 = 1,250.
    expect(supporting("Essential spending a month")).toBe("£1,250");
    expect(outcomeFigure()).toBe("1 year 2 months");
    expect(localStorage.getItem("flump_runway_calculator_settings")).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("starts from the scenario held by the container and resets it", () => {
    const onScenarioChange = vi.fn();
    render(
      <RunwayCalculator
        accountDetails={[]}
        accounts={mockAccounts}
        entries={mockEntries}
        scenario={{ severanceLump: 6000, extraMonthlyCut: 0 }}
        onScenarioChange={onScenarioChange}
      />,
    );
    // £13,000 + £6,000 severance over £1,500 = 12.67, stored 12.7: 12 whole months = 1 year.
    expect(outcomeFigure()).toBe("1 year");
    expect(supporting("Money to draw on")).toBe("£19,000");

    fireEvent.click(screen.getByRole("button", { name: "Reset to saved figures" }));
    expect(onScenarioChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ severanceLump: 0, extraMonthlyCut: 0 }),
    );
    expect(outcomeFigure()).toBe("8.5 months");
    expect(supporting("Money to draw on")).toBe("£13,000");
  });

  it("adds debt minimums that are not budget lines, as the saved figure does", () => {
    render(
      <RunwayCalculator
        accountDetails={[]}
        accounts={[
          ...mockAccounts,
          {
            id: "card",
            name: "Card",
            type: "Credit Card",
            balance: 2000,
            currency: "GBP",
            interestRate: 20,
            monthlyContribution: 100,
          } as never,
        ]}
        entries={mockEntries}
      />,
    );
    // £13,000 over £1,500 + £100 = 8.125, stored 8.1, shown as 8 months, the same as the saved
    // figure.
    expect(outcomeFigure()).toBe("8 months");
  });
});

describe("RunwayCalculator untouched illustration equals the saved figure", () => {
  it("counts a non-essential debt row and a custom category as the saved figure does", () => {
    const row = (id: string, category: string, amount: number, isEssential: boolean) => ({
      id,
      userId: "u",
      name: id,
      category,
      amount,
      frequency: "monthly" as const,
      isIncome: false,
      isPrimaryIncome: false,
      isEssential,
      notes: null,
      isDefault: false,
      createdAt: "2026-01-01",
      updatedAt: "2026-01-01",
    });
    render(
      <RunwayCalculator
        accountDetails={[]}
        accounts={[{ id: "s", name: "Saver", type: "Saving", balance: 6000, currency: "GBP" }]}
        entries={[
          row("rent", "housing", 900, true),
          row("card", "debt", 100, false),
          row("pets", "pets", 50, true),
        ]}
      />,
    );
    // £6,000 over £1,050 (900 + 100 + 50) = 5.71, stored 5.7, shown as 5.5 months: the debt and
    // pets rows are counted, as in the saved figure.
    expect(outcomeFigure()).toBe("5.5 months");
    // Which spending counts is each entry's Essential flag, so the estimate has no switches.
    expect(screen.queryByRole("switch", { name: "pets" })).toBeNull();
  });

  it("covers an essential savings row, as the saved figure does (owner item 28)", () => {
    const row = (id: string, category: string, amount: number, isEssential: boolean) => ({
      id,
      userId: "u",
      name: id,
      category,
      amount,
      frequency: "monthly" as const,
      isIncome: false,
      isPrimaryIncome: false,
      isEssential,
      notes: null,
      isDefault: false,
      createdAt: "2026-01-01",
      updatedAt: "2026-01-01",
    });
    render(
      <RunwayCalculator
        accountDetails={[]}
        accounts={[{ id: "s", name: "Saver", type: "Saving", balance: 6000, currency: "GBP" }]}
        entries={[row("rent", "housing", 1000, true), row("isa", "savings", 200, true)]}
      />,
    );
    // £6,000 over £1,200 (rent 1,000 + essential saving 200) = 5 months.
    expect(outcomeFigure()).toBe("5 months");
  });
});
