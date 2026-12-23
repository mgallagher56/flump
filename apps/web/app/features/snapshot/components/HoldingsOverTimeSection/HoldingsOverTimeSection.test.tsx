import {
  NET_WORTH_BASIS_WITH_PENSION,
  selectHoldingsOverTime,
  selectSavedNetWorthSeries,
} from "@flump/finance-engine";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { HoldingsOverTimeSection } from "./HoldingsOverTimeSection";

const accounts = [
  { id: "c", type: "Current", balance: 1000 },
  { id: "s", type: "Savings", balance: 3000 },
  { id: "i", type: "ISA", balance: 2000 },
  { id: "p", type: "Pension", balance: 4000 },
  { id: "o", type: "Owed", balance: 500 },
];
const row = (accountId: string, month: number, value: number) => ({
  accountId,
  year: 2026,
  month,
  value,
});
// September and October recorded; November (the current month) is carried, from saved balances.
const details = [9, 10].flatMap((m) => [
  row("c", m, 800),
  row("s", m, 2800),
  row("i", m, 1900),
  row("p", m, 3800),
  row("o", m, 500),
]);
const holdings = selectHoldingsOverTime(
  // The pension choice on, so the pension is one of the holdings drawn.
  selectSavedNetWorthSeries(accounts, details, "2026-11", NET_WORTH_BASIS_WITH_PENSION),
  accounts,
);

describe("HoldingsOverTimeSection", () => {
  it("states the latest total and largest share, and the carried end", () => {
    render(<HoldingsOverTimeSection currentMonth="2026-11" holdings={holdings} />);
    expect(
      screen.getByRole("heading", { name: "Where your money is held over time" }),
    ).toBeDefined();
    // November saved balances: 1,000 + 3,000 + 2,000 + 4,000 + 500 = 10,500; pensions
    // 4,000 / 10,500 = 38.1%, shown as 38%.
    expect(
      screen.getAllByText(
        "The largest share is in pensions (38%). The open dot is this month's saved balances, not yet recorded.",
      ).length,
    ).toBeGreaterThan(0);
    expect(document.getElementById("holdings-total")?.textContent).toBe("£10,500");
  });

  it("draws at most four panels on a wide screen, largest first, folding the smallest into Everything else", () => {
    render(<HoldingsOverTimeSection currentMonth="2026-11" holdings={holdings} />);
    const chart = screen.getByTestId("snapshot-holdings-chart");
    // Named groups by November size: pensions 4,000, savings 3,000, investments 2,000, cash
    // 1,000. Three kept, cash and other folded: 1,000 + 500 = 1,500 now, 800 + 500 = 1,300 at first.
    expect([...chart.children].map((panel) => panel.textContent)).toEqual([
      "Pensions£4,000from £3,800",
      "Savings£3,000from £2,800",
      "Investments£2,000from £1,900",
      "Everything else£1,500from £1,300",
    ]);
  });

  it("lists every group in the data table, and explains the total", () => {
    render(<HoldingsOverTimeSection currentMonth="2026-11" holdings={holdings} />);
    fireEvent.click(screen.getByRole("button", { name: "Show data: what you own by month" }));
    const table = screen.getByRole("table", { name: "What you own by month and group" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((h) => h.textContent),
    ).toEqual([
      "Month",
      "Cash",
      "Savings",
      "Investments",
      "Pensions",
      "Other",
      "What you own",
      "Source",
    ]);
    const nov = within(table).getByRole("rowheader", { name: "November 2026" }).closest("tr");
    expect(nov?.textContent).toContain("Carried forward");
    expect(screen.getByRole("button", { name: "How what you own is worked out" })).toBeDefined();
  });
});
