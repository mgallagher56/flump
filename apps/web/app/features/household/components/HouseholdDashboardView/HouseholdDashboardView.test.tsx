import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vite-plus/test";
import type { HouseholdPageViewData } from "../../household";
import { HouseholdDashboardView } from "./HouseholdDashboardView";

const renderView = (data: HouseholdPageViewData) =>
  render(
    <MemoryRouter>
      <HouseholdDashboardView data={data} />
    </MemoryRouter>,
  );

describe("<HouseholdDashboardView />", () => {
  it("shows an error alert when the household view could not be loaded", () => {
    renderView({ withName: "Sam", view: null });
    expect(screen.getByRole("alert").textContent).toContain("We could not load the household view");
  });

  it("shows a neutral empty state when no accounts are shared, without hinting at unshared items (G3)", () => {
    renderView({
      withName: "Sam",
      view: {
        accounts: [],
        netWorth: { netWorth: 0, totalAssets: 0, totalLiabilities: 0 },
        netWorthHistory: [],
      },
    });
    expect(screen.getByText("No shared accounts yet")).toBeDefined();
    expect(screen.queryByText(/Sam/)).toBeNull();
  });

  it("shows household net worth, owned/owed totals, shared accounts and side-by-side pensions", () => {
    renderView({
      withName: "Sam",
      view: {
        accounts: [
          {
            accountId: "11111111-1111-4111-8111-111111111111",
            name: "Bills account",
            type: "Current",
            accountSubtype: null,
            childMoney: false,
            ownership: "joint",
            wholeBalance: 2400,
            myShare: 1200,
            addedBy: "you",
            history: [],
          },
          {
            accountId: null,
            name: "Sam SIPP",
            type: "Pension",
            accountSubtype: null,
            childMoney: false,
            ownership: "sole",
            wholeBalance: 38_000,
            myShare: null,
            addedBy: "other",
            history: [],
          },
        ],
        netWorth: { netWorth: 40_400, totalAssets: 40_400, totalLiabilities: 0 },
        netWorthHistory: [],
      },
    });
    expect(screen.getByText("Household net worth")).toBeDefined();
    expect(screen.getByText("Bills account")).toBeDefined();
    expect(screen.getByText(/Your share:/)).toBeDefined();
    expect(screen.getByText("Sam's pensions")).toBeDefined();
  });

  it("says a shared child's account is not counted", () => {
    const shared = {
      accountId: null,
      accountSubtype: null,
      ownership: "sole" as const,
      myShare: null,
      addedBy: "other" as const,
      history: [],
    };
    renderView({
      withName: "Sam",
      view: {
        accounts: [
          { ...shared, name: "For Ali", type: "Saving", childMoney: true, wholeBalance: 900 },
          { ...shared, name: "Rainy day", type: "Saving", childMoney: false, wholeBalance: 500 },
        ],
        netWorth: { netWorth: 500, totalAssets: 500, totalLiabilities: 0 },
        netWorthHistory: [],
      },
    });
    const rows = screen.getAllByRole("listitem").map((row) => row.textContent);
    expect(rows[0]).toContain("a child's money, not counted");
    expect(rows[1]).not.toContain("child's money");
  });

  it("says why no figures show when the two people use different currencies, not that a load failed", () => {
    renderView({ withName: "Sam", view: null, currenciesDiffer: true });
    expect(screen.getAllByRole("heading").map((h) => h.textContent)).toEqual([
      "Household figures are not shown",
    ]);
    expect(
      screen.getAllByText(/You and Sam use different currencies, so your amounts cannot be added/),
    ).toHaveLength(1);
    expect(screen.getAllByText("Manage your household")).toHaveLength(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
