import type { HouseholdOwnBudgetLine } from "@flump/api-contract";
import { HOUSEHOLD_BUDGET_SHARING } from "@flump/copy/householdBudget";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { BudgetLineSwitches } from "./BudgetLineSwitches";

const LINES: Array<HouseholdOwnBudgetLine> = [
  {
    line: "housing",
    name: "Rent",
    category: "housing",
    joint: true,
    monthly: 600,
    currency: "GBP",
    severalCurrencies: false,
    shared: true,
  },
  {
    line: "gym",
    name: "Gym",
    category: "expenses",
    joint: false,
    monthly: 40,
    currency: "GBP",
    severalCurrencies: false,
    shared: false,
  },
  {
    line: "course",
    name: "Course",
    category: "bills",
    joint: false,
    monthly: null,
    currency: "GBP",
    severalCurrencies: false,
    shared: false,
  },
];

describe("<BudgetLineSwitches />", () => {
  it("says what sharing gives away, then one switch a line with its amount", () => {
    const onChange = vi.fn();
    render(<BudgetLineSwitches lines={LINES} onChange={onChange} />);
    expect(screen.getByText(HOUSEHOLD_BUDGET_SHARING.hint)).toBeDefined();
    const items = within(
      screen.getByRole("list", { name: HOUSEHOLD_BUDGET_SHARING.listLabel }),
    ).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]?.textContent).toContain("Housing, joint");
    expect(items[0]?.textContent).toContain("£600.00 a month");
    expect(items[2]?.textContent).toContain("Not counted this month");
    expect(screen.getByRole<HTMLInputElement>("switch", { name: "Share Rent" }).checked).toBe(true);
    const gym = screen.getByRole<HTMLInputElement>("switch", { name: "Share Gym" });
    expect(gym.checked).toBe(false);
    fireEvent.click(gym);
    expect(onChange.mock.calls).toEqual([["gym", true]]);
  });

  it("says that housing is in more than one currency, not that it is not counted", () => {
    const housing = LINES.slice(0, 1).map((l) => ({
      ...l,
      monthly: null,
      severalCurrencies: true,
    }));
    render(<BudgetLineSwitches lines={housing} onChange={vi.fn()} />);
    const item = screen.getByRole("listitem");
    expect(item.textContent).toContain("In more than one currency");
    expect(item.textContent).not.toContain("Not counted");
  });

  it("cannot be pressed while a change is being saved", () => {
    render(<BudgetLineSwitches lines={LINES} pending onChange={vi.fn()} />);
    for (const toggle of screen.getAllByRole<HTMLInputElement>("switch")) {
      expect(toggle.disabled).toBe(true);
    }
  });

  it("says when there are none, and when they could not be read, which are not the same", () => {
    const { rerender } = render(<BudgetLineSwitches lines={[]} />);
    expect(screen.getByText(HOUSEHOLD_BUDGET_SHARING.empty)).toBeDefined();
    rerender(<BudgetLineSwitches lines={null} />);
    expect(screen.getByRole("status").textContent).toBe(HOUSEHOLD_BUDGET_SHARING.loadError);
    expect(screen.queryByText(HOUSEHOLD_BUDGET_SHARING.empty)).toBeNull();
  });
});
