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
        conversion: null,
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
            original: null,
            history: [],
          },
        ],
        netWorth: { netWorth: 1000, totalAssets: 1000, totalLiabilities: 0 },
        netWorthHistory: [],
        conversion: null,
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
            original: null,
            history: [
              { year: 2026, month: 8, value: 1000 },
              { year: 2026, month: 9, value: 1200 },
              { year: 2026, month: 10, value: 1500 },
            ],
          },
        ],
        netWorth: { netWorth: 1500, totalAssets: 1500, totalLiabilities: 0 },
        conversion: null,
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

  it("says why no figures show when there is no exchange rate to convert with, not that a load failed", () => {
    renderView({ withName: "Sam", view: null, ratesUnavailable: true });
    expect(screen.getAllByRole("heading").map((h) => h.textContent)).toEqual([
      "Exchange rates are not available",
    ]);
    expect(
      screen.getAllByText(
        /Some shared accounts are in another currency, and there is no recent exchange rate/,
      ),
    ).toHaveLength(1);
    expect(screen.getAllByText("Manage your household")).toHaveLength(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says converted figures are approximate, with the rate and its day", () => {
    renderView({
      withName: "Sam",
      view: {
        accounts: [
          {
            accountId: null,
            name: "Sam's current",
            type: "Current",
            accountSubtype: null,
            childMoney: false,
            ownership: "joint",
            wholeBalance: 870,
            myShare: null,
            addedBy: "other",
            history: [],
            original: { amount: 1000, currency: "EUR" },
          },
        ],
        // 1,000 euros at 0.87.
        netWorth: { netWorth: 870, totalAssets: 870, totalLiabilities: 0 },
        netWorthHistory: [
          {
            month: "2026-12",
            netWorth: 870,
            totalAssets: 870,
            totalLiabilities: 0,
            allCarried: false,
          },
        ],
        conversion: {
          currency: "GBP",
          rateDate: "2026-12-22",
          rates: [{ currency: "EUR", rate: 0.87 }],
        },
      },
    });
    const note = screen.getByTestId("household-conversion-note").textContent;
    expect(note).toMatch(
      /^Converted amounts are approximate\. €1 is £0\.87, the rate for 22 Dec 2026\./,
    );
    expect(note).toMatch(/Every month uses the same day's rates/);
  });
});
