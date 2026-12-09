import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { BudgetEntry } from "~/types/budget";
import { BreathingRoomBasis } from "./BreathingRoomBasis";

const entry = (overrides: Partial<BudgetEntry>): BudgetEntry => ({
  id: "e1",
  userId: "u1",
  category: "bills",
  name: "Energy",
  amount: 100,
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

const accounts = [
  { id: "cur", name: "Current account", type: "Current" as const, balance: 1200 },
  { id: "sav", name: "Easy saver", type: "Saving" as const, balance: 3000 },
  { id: "isa", name: "Stocks ISA", type: "Investment" as const, balance: 9000 },
  { id: "pen", name: "Workplace pension", type: "Pension" as const, balance: 40_000 },
];

const row = (id: string) => within(screen.getByTestId(`breathing-basis-entry-${id}`));

const open = () =>
  fireEvent.click(screen.getByRole("button", { name: /What Breathing room counts/ }));

describe("BreathingRoomBasis", () => {
  it("is collapsed by default and says what it holds without a figure in its trigger", () => {
    render(
      <BreathingRoomBasis
        accountDetails={[]}
        accounts={accounts}
        entries={[entry({})]}
        onEditEssentials={vi.fn()}
      />,
    );
    const trigger = screen.getByRole("button", { name: /What Breathing room counts/ });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.textContent).not.toContain("£");
  });

  it("separates accounts and spending into two headed cards, with a sentence on what it is", () => {
    render(
      <BreathingRoomBasis
        accountDetails={[]}
        accounts={accounts}
        entries={[entry({})]}
        onEditEssentials={vi.fn()}
      />,
    );
    open();
    expect(
      screen.getByText(/money in these accounts over the spending marked essential in your budget/),
    ).toBeDefined();
    const accountsCard = screen.getByRole("region", { name: "Accounts it draws on" });
    expect(within(accountsCard).getByText("Current account")).toBeDefined();
    expect(within(accountsCard).getByText("Easy saver")).toBeDefined();
    // The engine counts current, savings and investment accounts (owner, 4 December 2026).
    expect(within(accountsCard).getByText("Stocks ISA")).toBeDefined();
    expect(within(accountsCard).queryByText("Workplace pension")).toBeNull();
    expect(within(accountsCard).getByText("Pensions are not counted.")).toBeDefined();
    expect(within(accountsCard).getByText("View or update your savings accounts")).toBeDefined();
    expect(screen.getByRole("region", { name: "Spending it covers" })).toBeDefined();
  });

  it("shows each entry's Essential flag without a switch, and opens Edit budget to change it", () => {
    const onEditEssentials = vi.fn();
    const { rerender } = render(
      <BreathingRoomBasis
        accountDetails={[]}
        accounts={accounts}
        entries={[entry({ id: "gym", name: "Gym", category: "expenses", isEssential: false })]}
        onEditEssentials={onEditEssentials}
      />,
    );
    open();
    // The Essential switch lives in Edit budget only (collapsible sections spec, choice D).
    expect(screen.queryByRole("switch")).toBeNull();
    expect(
      within(screen.getByTestId("breathing-basis-entry-gym")).getByText("Not counted"),
    ).toBeDefined();
    fireEvent.click(
      screen.getByRole("button", { name: "Change what is essential in Edit budget" }),
    );
    expect(onEditEssentials).toHaveBeenCalledTimes(1);
    // The editor changing the flag shows here: one stored value.
    rerender(
      <BreathingRoomBasis
        accountDetails={[]}
        accounts={accounts}
        entries={[entry({ id: "gym", name: "Gym", category: "expenses", isEssential: true })]}
        onEditEssentials={onEditEssentials}
      />,
    );
    expect(
      within(screen.getByTestId("breathing-basis-entry-gym")).getByText("Essential, counted"),
    ).toBeDefined();
  });

  it("lists savings rows too, and holds debt and linked housing rows on", () => {
    render(
      <BreathingRoomBasis
        accountDetails={[]}
        accounts={accounts}
        entries={[
          entry({ id: "s", name: "Holiday fund", category: "savings", isEssential: false }),
          entry({ id: "d", name: "Card payment", category: "debt", isEssential: false }),
          entry({ id: "linked:housing", name: "Rent", category: "housing", linked: "housing" }),
        ]}
        onEditEssentials={vi.fn()}
      />,
    );
    open();
    expect(row("s").getByText("Not counted")).toBeDefined();
    // Debt and linked housing always count, and say why.
    expect(row("d").getByText("Essential, counted")).toBeDefined();
    expect(row("d").getByText(/Debt payments are always counted/)).toBeDefined();
    expect(row("linked-housing").getByText("Essential, counted")).toBeDefined();
    expect(
      row("linked-housing").getByText(/From your housing details, always counted/),
    ).toBeDefined();
  });

  it("shows a joint account at the person's share once, from the saved whole balance (JO-2)", () => {
    // Saved whole balance £7,600 at a 40% share: 7,600 × 0.40 = £3,040. Rows already at the share
    // would show 3,040 × 0.40 = £1,216.
    render(
      <BreathingRoomBasis
        accountDetails={[]}
        accounts={[
          {
            id: "joint",
            name: "Joint saver",
            type: "Saving" as const,
            balance: 7600,
            ownership: "joint",
            sharePercent: 40,
          },
        ]}
        entries={[entry({})]}
        onEditEssentials={vi.fn()}
      />,
    );
    open();
    const accountsCard = screen.getByRole("region", { name: "Accounts it draws on" });
    expect(accountsCard.textContent).toContain("£3,040");
    expect(accountsCard.textContent).not.toContain("£1,216");
  });
});
