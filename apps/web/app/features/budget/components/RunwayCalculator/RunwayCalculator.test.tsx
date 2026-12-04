import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { RunwayCalculator } from "./RunwayCalculator";

const results = () => within(screen.getByTestId("runway-result"));
/** The illustrated figure in the zone's result card, or its prompt when there is none. */
const outcomeFigure = () =>
  screen.getByTestId("runway-result").querySelector('[data-slot="figure"], [data-slot="empty"]')
    ?.textContent;
/** The result card's one supporting row ("Money to draw on"). */
const supporting = (term: string) => {
  expect(results().getByRole("term").textContent).toBe(term);
  return results().getByRole("definition").textContent ?? "";
};
const openMoreOptions = () =>
  fireEvent.click(screen.getByRole("button", { name: "Accounts and income in this illustration" }));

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

  it("shows two inputs and one outcome figure before Accounts and income in this illustration is opened", () => {
    render(<RunwayCalculator accountDetails={[]} accounts={mockAccounts} entries={mockEntries} />);
    expect(screen.getAllByRole("textbox").length).toBeLessThanOrEqual(2);
    expect(screen.getByLabelText("Redundancy pay or lump sum")).toBeDefined();
    expect(screen.getByLabelText("Spending you would cut each month")).toBeDefined();
    // E17 5A: exactly one result card in the zone, and it is labelled as an illustration.
    expect(
      screen.getAllByRole("group", { name: "Breathing room in this illustration" }),
    ).toHaveLength(1);
    // The saved figure is not in the zone: it has its own section (BreathingRoom).
    expect(document.querySelector('[data-figure="monthsOfCover"]')).toBeNull();
    // The line-by-line switches wait behind "Accounts and income in this illustration".
    expect(screen.queryAllByRole("switch")).toHaveLength(0);
    const more = screen.getByRole("button", { name: "Accounts and income in this illustration" });
    expect(more.getAttribute("aria-expanded")).toBe("false");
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
    // One supporting figure: the essential spending line is gone. The basis line names what the
    // zone starts from, without repeating a figure (UX-GUIDELINES S5).
    expect(results().queryByText("Essential spending to cover each month")).toBeNull();
    expect(screen.getByTestId("runway-basis").textContent).toBe(
      "Starting from your saved budget and accounts.",
    );
    // Pension and mortgage accounts are never offered.
    openMoreOptions();
    expect(screen.getByRole("switch", { name: "Main Current" })).toBeDefined();
    expect(screen.queryByText("Workplace Pension")).toBeNull();
    expect(screen.queryByText("Home Mortgage")).toBeNull();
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
            commitments: {
              essentialsExcludingDebt: 1500,
              accountMinimums: 100,
              minimumsEstimated: false,
              budgetDebtPayments: 0,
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
      name: "Show what-if: redundancy pay, a spending cut",
    });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByTestId("runway-result")).toBeNull();
    expect(screen.getByText(/^Starts from your/)).toBeDefined();
    // The trigger repeats no figure: the saved one sits above it on the page.
    expect(toggle.textContent).not.toMatch(/\d/);
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("region", { name: "Model a change to your budget" })).toBeDefined();
    expect(screen.getByTestId("runway-result")).toBeDefined();
  });

  it("shows Not set when there is no essential spending", () => {
    render(<RunwayCalculator accountDetails={[]} accounts={mockAccounts} entries={[]} />);
    // An unknown figure is never shown as 0 months.
    expect(outcomeFigure()).toBe("Not set");
    expect(document.querySelector('[data-figure="monthsOfCover"]')).toBeNull();
  });

  it("switching investments off is an illustration: nothing is saved", () => {
    const onScenarioChange = vi.fn();
    render(
      <RunwayCalculator
        accountDetails={[]}
        accounts={mockAccounts}
        entries={mockEntries}
        onScenarioChange={onScenarioChange}
      />,
    );
    openMoreOptions();
    const isa = screen.getByRole("switch", { name: "Vanguard S&S ISA" }) as HTMLInputElement;
    // The saved figure counts investments (owner, 4 December 2026), so the switch starts on.
    expect(isa.checked).toBe(true);
    fireEvent.click(isa);
    expect(isa.checked).toBe(false);
    // £10,000 over £1,500 = 6.67, stored 6.7, shown to the nearest half month as 6.5.
    expect(outcomeFigure()).toBe("6.5 months");
    expect(supporting("Money to draw on")).toBe("£10,000");
    expect(onScenarioChange).toHaveBeenCalledWith(
      expect.objectContaining({ includedAccounts: expect.objectContaining({ "acc-3": false }) }),
    );
    expect(localStorage.getItem("flump_runway_calculator_settings")).toBeNull();
  });

  it("starts other income excluded, and keeping it is an illustration", () => {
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
    // Other income starts excluded, so the untouched illustration matches the saved figure.
    expect(outcomeFigure()).toBe("8.5 months");
    openMoreOptions();
    const toggle = screen.getByRole("switch", { name: "Freelance Writing" }) as HTMLInputElement;
    expect(toggle.checked).toBe(false);
    fireEvent.click(toggle);
    // £13,000 over £1,200 = 10.83, stored 10.8, shown as 11 months.
    expect(outcomeFigure()).toBe("11 months");
  });

  it("leaves out the linked take-home line, and reads no stored primary-income flag", () => {
    const row = {
      userId: "user-1",
      category: "income" as const,
      frequency: "monthly" as const,
      isIncome: true,
      isEssential: false,
      notes: null,
      isDefault: false,
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
    };
    const entriesWithIncome = [
      ...mockEntries,
      // The engine's linked take-home line: the pay that stops, so never offered as kept.
      { ...row, id: "th", name: "Take-home pay", amount: 2500, isPrimaryIncome: false },
      // An old row flagged primary income but linked to nothing (system audit leftovers, item 5):
      // the flag is no longer read, so it is offered like any other income line.
      { ...row, id: "old", name: "Salary", amount: 400, isPrimaryIncome: true },
    ].map((e) => (e.id === "th" ? { ...e, linked: "take_home" as const } : e));
    render(
      <RunwayCalculator accountDetails={[]} accounts={mockAccounts} entries={entriesWithIncome} />,
    );
    // Other income starts excluded, so the saved figure is unchanged: £13,000 over £1,500.
    expect(outcomeFigure()).toBe("8.5 months");
    openMoreOptions();
    expect(screen.queryByRole("switch", { name: "Take-home pay" })).toBeNull();
    expect(screen.getByRole("switch", { name: "Salary" })).toBeDefined();
  });

  it("labels the calculator as an illustration that is not saved", () => {
    render(<RunwayCalculator accountDetails={[]} accounts={mockAccounts} entries={mockEntries} />);
    expect(screen.getByRole("region", { name: "Model a change to your budget" })).toBeDefined();
    expect(screen.getByText("Illustration, not saved")).toBeDefined();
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
    fireEvent.change(screen.getByLabelText(/Spending you would cut each month/i), {
      target: { value: "250" },
    });
    expect(onScenarioChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ severanceLump: 5000, extraMonthlyCut: 250 }),
    );
    // £18,000 over £1,250 = 14.4 months: 14 whole months = 1 year 2 months.
    expect(supporting("Money to draw on")).toBe("£18,000");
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
        scenario={{ keptIncome: {}, keptExpenses: {}, severanceLump: 6000, extraMonthlyCut: 0 }}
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
    // Which spending counts is each entry's Essential flag, set beside the saved figure (item
    // 32b), so the illustration has no spending switches of its own.
    openMoreOptions();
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
