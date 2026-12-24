import type { HouseholdBudgetResponse } from "@flump/api-contract";
import { HOUSEHOLD_BUDGET } from "@flump/copy/householdBudget";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import type { HouseholdBudgetViewData } from "../../household";
import { HouseholdBudgetView } from "./HouseholdBudgetView";
import {
  CONVERTED_EXAMPLE,
  NO_RATES_EXAMPLE,
  SIGNED_EXAMPLE,
} from "./HouseholdBudgetView.fixtures";

// The global test setup stubs parts of react-router; the way to Settings needs the real `Link`.
vi.mock("react-router", async () => await vi.importActual("react-router"));

const renderView = (over: Partial<HouseholdBudgetViewData> = {}) =>
  render(
    <MemoryRouter>
      <HouseholdBudgetView data={{ withName: "Sam", budget: SIGNED_EXAMPLE, ...over }} />
    </MemoryRouter>,
  );
const budget = (over: Partial<HouseholdBudgetResponse>) => ({
  budget: { ...SIGNED_EXAMPLE, ...over },
});

describe("<HouseholdBudgetView />", () => {
  it("shows the signed example: the total, each category with its lines, and who added them", () => {
    renderView();
    const view = screen.getByTestId("household-budget-view");
    expect(within(view).getByText("£1,970")).toBeDefined();
    const housing = screen.getByRole("list", { name: "Housing" });
    expect(
      within(housing)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(["RentJoint · Added by you£600.00", "RentJoint · Added by Sam£600.00"]);
    expect(screen.getByTestId("household-budget-category-housing").textContent).toBe(
      "Housing£1,200.00",
    );
    expect(screen.getByTestId("household-budget-category-expenses").textContent).toBe(
      "Expenses£430.00",
    );
    // Every shared line once, whatever its category.
    expect(screen.getAllByText(/Added by (you|Sam)$/)).toHaveLength(7);
  });

  it("shows shared breathing room with what it counts, and the joint note in both places", () => {
    renderView();
    const section = screen.getByTestId("household-budget-view");
    // 11,000 / 2,050 = 5.37, stored as 5.4 and read to the nearest half: 5.5 months.
    expect(within(section).getByText("5.5 months")).toBeDefined();
    expect(within(section).getByText("£11,000.00")).toBeDefined();
    expect(within(section).getByText("£2,050.00")).toBeDefined();
    expect(within(section).getByText(HOUSEHOLD_BUDGET.totalJointNote)).toBeDefined();
    expect(section.textContent).toContain(HOUSEHOLD_BUDGET.breathingJointNote);
    expect(section.textContent).toContain("No income is counted.");
    expect(section.textContent).not.toContain(HOUSEHOLD_BUDGET.breathingEstimateNote);
  });

  it("leaves the joint notes out when nothing joint is counted, and says when a minimum is estimated", () => {
    const { breathingRoom } = SIGNED_EXAMPLE;
    renderView(
      budget({
        countsJointLines: false,
        breathingRoom: breathingRoom && {
          ...breathingRoom,
          countsJointItems: false,
          usesEstimatedMinimums: true,
        },
      }),
    );
    const { textContent } = screen.getByTestId("household-budget-view");
    expect(textContent).not.toMatch(/at the share of the person/);
    expect(textContent).toContain(HOUSEHOLD_BUDGET.breathingEstimateNote);
  });

  it.each(["essentials", "savings", "both"] as const)(
    "with no figure, states the kind that is not among the shared items (%s), never whose",
    (missing) => {
      renderView(budget({ breathingRoom: null, breathingRoomMissing: missing }));
      expect(screen.getByText(HOUSEHOLD_BUDGET.breathingMissing[missing])).toBeDefined();
      expect(screen.queryByText(HOUSEHOLD_BUDGET.moneyToDrawOn)).toBeNull();
    },
  );

  it("with nothing shared, says so with a way to Settings and no figure", () => {
    renderView(budget({ lines: [], categories: [], totalMonthly: 0, breathingRoom: null }));
    expect(screen.getByText(HOUSEHOLD_BUDGET.emptyTitle)).toBeDefined();
    expect(screen.getByRole("link").getAttribute("href")).toBe("/app/settings?tab=household");
    expect(screen.getByTestId("household-budget-view").textContent).not.toContain("£");
    expect(screen.queryByText(/Sam/)).toBeNull();
  });

  it("a failed read is an error, never an empty budget", () => {
    renderView({ budget: null });
    expect(screen.getByRole("alert").textContent).toContain(HOUSEHOLD_BUDGET.loadErrorWeb);
    expect(screen.queryByText(HOUSEHOLD_BUDGET.emptyTitle)).toBeNull();
  });

  it("two currencies: a converted cost shows its original amount, the rate and its day", () => {
    renderView({ budget: CONVERTED_EXAMPLE });
    expect(screen.getByTestId("household-conversion-note").textContent).toBe(
      "Converted amounts are approximate. €1 is £0.80, the rate for 23 Dec 2026.",
    );
    const rent = screen.getByText("Rent").closest("li");
    expect(rent?.textContent).toContain("£720.00");
    expect(rent?.textContent).toContain("Converted from €900.00");
    expect(screen.getByText("Water").closest("li")?.textContent).not.toContain("Converted");
  });

  it("with no exchange rate, says so and shows no figure, not a total of nothing", () => {
    renderView({ budget: NO_RATES_EXAMPLE });
    expect(screen.getByText("Exchange rates are not available")).toBeDefined();
    expect(screen.queryByText(HOUSEHOLD_BUDGET.totalLabel)).toBeNull();
    expect(screen.queryByText(HOUSEHOLD_BUDGET.emptyTitle)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
