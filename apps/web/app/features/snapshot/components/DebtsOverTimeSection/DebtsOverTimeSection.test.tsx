import { selectDebtsOverTime, selectSavedNetWorthSeries } from "@flump/finance-engine";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { DebtsOverTimeSection } from "./DebtsOverTimeSection";

const accounts = [
  { id: "k", type: "Credit Card", balance: -700 },
  { id: "m", type: "Mortgage", balance: -99_000 },
  { id: "l", type: "Student Loan", balance: -20_000 },
];
const row = (accountId: string, month: number, value: number) => ({
  accountId,
  year: 2026,
  month,
  value,
});
const details = [
  row("k", 8, -1200),
  row("m", 8, -100_000),
  row("l", 8, -20_500),
  row("k", 10, -700),
  row("m", 10, -99_000),
  row("l", 10, -20_000),
];
const debtsFor = (countStudentLoan: boolean) =>
  selectDebtsOverTime(
    selectSavedNetWorthSeries(accounts, details, "2026-10", {
      countProperty: true,
      countStudentLoan,
      countPension: true,
    }),
    accounts,
  );

describe("DebtsOverTimeSection", () => {
  it("states the change and the latest total, naming the carried month in between", () => {
    render(<DebtsOverTimeSection currentMonth="2026-10" debts={debtsFor(true)} />);
    expect(screen.getByRole("heading", { name: "Debts over time" })).toBeDefined();
    // August: 1,200 + 100,000 + 20,500 = 121,700. October: 700 + 99,000 + 20,000 = 119,700.
    // The change: 121,700 - 119,700 = 2,000.
    expect(
      screen.getAllByText(
        "What you owe went down by £2,000 since August 2026. Filled dots mark months with a check-in.",
      ).length,
    ).toBeGreaterThan(0);
    expect(document.getElementById("debts-total")?.textContent).toBe("£119,700");
    // One panel for each kind, largest in October first.
    expect(
      [...screen.getByTestId("snapshot-debts-chart").children].map((panel) => panel.textContent),
    ).toEqual([
      "Mortgages£99,000from £100,000",
      "Student loans£20,000from £20,500",
      "Debts£700from £1,200",
    ]);
    expect(screen.getByRole("button", { name: "How what you owe is worked out" })).toBeDefined();
  });

  it("leaves student loans out when net worth does not count them", () => {
    render(<DebtsOverTimeSection currentMonth="2026-10" debts={debtsFor(false)} />);
    // August: 1,200 + 100,000 = 101,200. October: 700 + 99,000 = 99,700; change 1,500.
    expect(
      screen.getAllByText(
        "What you owe went down by £1,500 since August 2026. Filled dots mark months with a check-in.",
      ).length,
    ).toBeGreaterThan(0);
    expect(document.getElementById("debts-total")?.textContent).toBe("£99,700");
    fireEvent.click(screen.getByRole("button", { name: "Show data: what you owe by month" }));
    const table = screen.getByRole("table", { name: "What you owe by month" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((h) => h.textContent),
    ).toEqual(["Month", "Debts", "Mortgages", "What you owe", "Source"]);
    const sep = within(table).getByRole("rowheader", { name: "September 2026" }).closest("tr");
    expect(sep?.textContent).toBe("September 2026£1,200£100,000£101,200Carried forward");
  });
});
