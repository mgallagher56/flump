import { ChartFigure } from "@repo/ui";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { MonthPanels, MonthPanelsTable } from "./MonthPanels";

const gbp = (v: number) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(v);

const series = [
  { key: "cash", name: "Cash", color: "primary" as const },
  { key: "rest", name: "Everything else", color: "series8" as const },
];

describe("MonthPanels", () => {
  it("draws one panel for each series, naming it with its latest and first amounts", () => {
    render(
      <ChartFigure summary="What you own." title="What you own by month">
        <MonthPanels
          id="test-panels"
          rows={[
            { month: "2026-09", label: "Sep 26", carried: false, values: { cash: 1, rest: 3000 } },
            { month: "2026-10", label: "Oct 26", carried: true, values: { cash: 2, rest: 2900 } },
          ]}
          series={series}
        />
      </ChartFigure>,
    );
    const panels = screen.getByTestId("test-panels");
    expect(panels.id).toBe("test-panels");
    expect([...panels.children].map((p) => p.textContent)).toEqual([
      "Cash£2from £1",
      "Everything else£2,900from £3,000",
    ]);
  });

  it("draws nothing for a series with no months", () => {
    render(<MonthPanels id="no-months" rows={[]} series={series} />);
    expect(screen.getByTestId("no-months").children).toHaveLength(0);
  });
});

describe("MonthPanelsTable", () => {
  const rows = [
    {
      month: "2026-09",
      carried: false,
      total: 1000,
      cells: { cash: { amount: 400, share: 0.4 }, savings: { amount: 600, share: 0.6 } },
    },
    {
      month: "2026-10",
      carried: true,
      total: 1000,
      cells: { cash: { amount: 400, share: 0.4 }, savings: { amount: 600, share: 0.6 } },
    },
    {
      month: "2026-11",
      carried: false,
      total: 0,
      cells: { cash: { amount: 0, share: null }, savings: { amount: 0 } },
    },
  ];

  const renderTable = () =>
    render(
      <MonthPanelsTable
        caption="What you own by month and group"
        columns={[
          { key: "cash", label: "Cash" },
          { key: "savings", label: "Savings" },
        ]}
        formatCurrency={gbp}
        rows={rows}
        totalLabel="What you own"
      />,
    );

  it("shows each month's amounts, shares, total and source, oldest first", () => {
    renderTable();
    const table = screen.getByRole("table", { name: "What you own by month and group" });
    const names = within(table)
      .getAllByRole("columnheader")
      .map((h) => h.textContent);
    expect(names).toEqual(["Month", "Cash", "Savings", "What you own", "Source"]);
    const months = within(table)
      .getAllByRole("rowheader")
      .map((h) => h.textContent);
    expect(months).toEqual(["September 2026", "October 2026", "November 2026"]);
    const sep = screen.getByRole("rowheader", { name: "September 2026" }).closest("tr");
    expect(sep?.textContent).toBe("September 2026£400.00 (40%)£600.00 (60%)£1,000.00Recorded");
    const oct = screen.getByRole("rowheader", { name: "October 2026" }).closest("tr");
    expect(oct?.textContent).toContain("Carried forward");
    const nov = screen.getByRole("rowheader", { name: "November 2026" }).closest("tr");
    // A share of a £0 total reads 0%; a cell with no share shows the amount alone.
    expect(nov?.textContent).toBe("November 2026£0.00 (0%)£0.00£0.00Recorded");
  });

  it("filters to carried months", () => {
    renderTable();
    fireEvent.change(screen.getByLabelText("Source"), { target: { value: "Carried forward" } });
    expect(screen.getAllByRole("rowheader").map((h) => h.textContent)).toEqual(["October 2026"]);
  });

  it("sorts by a group's amount, largest first", () => {
    renderTable();
    fireEvent.click(screen.getByRole("button", { name: /^Cash/ }));
    // Largest first: September and October (400) keep their order, then November (0).
    expect(screen.getAllByRole("rowheader").map((h) => h.textContent)).toEqual([
      "September 2026",
      "October 2026",
      "November 2026",
    ]);
    fireEvent.click(screen.getByRole("button", { name: /^Cash/ }));
    expect(screen.getAllByRole("rowheader")[0]?.textContent).toBe("November 2026");
  });
});
