import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vite-plus/test";
import type { HouseholdPageViewData } from "../../household";
import { HouseholdAccountsView } from "./HouseholdAccountsView";

const renderView = (data: HouseholdPageViewData) =>
  render(
    <MemoryRouter>
      <HouseholdAccountsView data={data} />
    </MemoryRouter>,
  );

describe("<HouseholdAccountsView />", () => {
  it("shows an error alert when household accounts could not be loaded", () => {
    renderView({ withName: "Sam", view: null });
    expect(screen.getByRole("alert").textContent).toContain(
      "We could not load the household accounts",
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

  it("splits shared accounts into What is owned, What is owed, and side-by-side pensions", () => {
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
            original: null,
            history: [],
          },
          {
            accountId: null,
            name: "Store card",
            type: "Credit Card",
            accountSubtype: null,
            childMoney: false,
            ownership: "sole",
            wholeBalance: -500,
            myShare: null,
            addedBy: "other",
            original: null,
            history: [],
          },
          {
            accountId: "22222222-2222-4222-8222-222222222222",
            name: "Workplace pension",
            type: "Pension",
            accountSubtype: null,
            childMoney: false,
            ownership: "sole",
            wholeBalance: 30_000,
            myShare: null,
            addedBy: "you",
            original: null,
            history: [],
          },
        ],
        netWorth: { netWorth: 31_900, totalAssets: 32_400, totalLiabilities: 500 },
        netWorthHistory: [],
        conversion: null,
      },
    });
    expect(screen.getByText("What is owned")).toBeDefined();
    expect(screen.getByText("What is owed")).toBeDefined();
    expect(screen.getByText("Bills account")).toBeDefined();
    expect(screen.getByText("Store card")).toBeDefined();
    expect(screen.getByText("Your pensions")).toBeDefined();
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

  it("keeps a shared child's account out of what is owned", () => {
    const childs = {
      accountId: null,
      name: "Junior ISA for Ali",
      type: "Saving" as const,
      accountSubtype: "junior_isa" as const,
      childMoney: true,
      ownership: "sole" as const,
      wholeBalance: 900,
      myShare: null,
      addedBy: "other" as const,
      original: null,
      history: [],
    };
    renderView({
      withName: "Sam",
      view: {
        accounts: [childs],
        netWorth: { netWorth: 0, totalAssets: 0, totalLiabilities: 0 },
        netWorthHistory: [],
        conversion: null,
      },
    });
    expect(screen.getByRole("list", { name: "Children's savings" }).textContent).toContain(
      "Junior ISA for Ali",
    );
    expect(screen.queryByText("What is owned")).toBeNull();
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
        netWorthHistory: [],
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
    expect(screen.getAllByText("Converted from", { exact: false }).at(-1)?.textContent).toBe(
      "Converted from €1,000.00",
    );
  });
});
