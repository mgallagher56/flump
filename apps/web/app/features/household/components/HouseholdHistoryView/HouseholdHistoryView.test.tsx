import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vite-plus/test";
import type { HouseholdPageViewData } from "../../household";
import { HouseholdHistoryView } from "./HouseholdHistoryView";

const renderView = (data: HouseholdPageViewData) =>
  render(
    <MemoryRouter>
      <HouseholdHistoryView data={data} />
    </MemoryRouter>,
  );

describe("<HouseholdHistoryView />", () => {
  it("shows an error alert when household history could not be loaded", () => {
    renderView({ withName: "Sam", view: null });
    expect(screen.getByRole("alert").textContent).toContain(
      "We could not load the household history",
    );
  });

  it("shows a neutral empty state when no accounts are shared (G3)", () => {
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

  it("shows a no-monthly-balances empty state when shared accounts have no recorded months", () => {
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
            ownership: "sole",
            wholeBalance: 1000,
            myShare: null,
            addedBy: "you",
            history: [],
          },
        ],
        netWorth: { netWorth: 1000, totalAssets: 1000, totalLiabilities: 0 },
        netWorthHistory: [],
      },
    });
    expect(screen.getByText("No monthly balances yet")).toBeDefined();
  });

  it("shows household net worth over time from the view's monthly household net worth", () => {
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
            ownership: "sole",
            wholeBalance: 1500,
            myShare: null,
            addedBy: "you",
            history: [
              { year: 2026, month: 8, value: 1000 },
              { year: 2026, month: 9, value: 1200 },
              { year: 2026, month: 10, value: 1500 },
            ],
          },
        ],
        netWorth: { netWorth: 1500, totalAssets: 1500, totalLiabilities: 0 },
        netWorthHistory: [
          {
            month: "2026-08",
            netWorth: 1000,
            totalAssets: 1000,
            totalLiabilities: 0,
            allCarried: false,
          },
          {
            month: "2026-09",
            netWorth: 1200,
            totalAssets: 1200,
            totalLiabilities: 0,
            allCarried: false,
          },
          {
            month: "2026-10",
            netWorth: 1500,
            totalAssets: 1500,
            totalLiabilities: 0,
            allCarried: false,
          },
          {
            month: "2026-11",
            netWorth: 1500,
            totalAssets: 1500,
            totalLiabilities: 0,
            allCarried: true,
          },
        ],
      },
    });
    expect(screen.getByText("Household net worth")).toBeDefined();
    expect(screen.getByText("Household net worth over time")).toBeDefined();
    expect(screen.getByText("£1,500")).toBeDefined();
    // November has no check-in, so the summary says what its open dot is.
    expect(screen.getByText(/The open dot is a month with no check-in\.$/)).toBeDefined();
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
