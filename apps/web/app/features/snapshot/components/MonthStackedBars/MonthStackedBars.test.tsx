import { ChartFigure } from "@repo/ui";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import {
  MonthStackedBars,
  MonthStackedTable,
  spreadLabels,
  stackMax,
  tooltipMonthTitle,
} from "./MonthStackedBars";

const gbp = (v: number) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(v);

const series = [
  { key: "cash", name: "Cash", color: "primary" as const },
  { key: "rest", name: "Everything else", color: "series8" as const },
];

describe("stackMax", () => {
  it("is the tallest month's stack of the drawn series, negatives counted as nothing", () => {
    // September 300 + 450 = 750; October 500 + 200 = 700; a stray key is not drawn.
    expect(
      stackMax(
        [
          { month: "2026-09", label: "Sep 26", carried: false, values: { cash: 300, rest: 450 } },
          {
            month: "2026-10",
            label: "Oct 26",
            carried: false,
            values: { cash: 500, rest: 200, other: 9999 },
          },
        ],
        series,
      ),
    ).toBe(750);
    expect(
      stackMax(
        [{ month: "2026-09", label: "Sep 26", carried: false, values: { cash: -5 } }],
        series,
      ),
    ).toBe(0);
    expect(stackMax([], series)).toBe(0);
  });
});

describe("spreadLabels", () => {
  it("keeps labels at their segment middles when they are far enough apart", () => {
    expect(spreadLabels([200, 100, 40], 14, 7, 293)).toEqual([200, 100, 40]);
  });

  it("pushes a crowded label down to the gap, keeping the input order", () => {
    // Sorted top first: 100, 105, 108. 105 moves to 100 + 14 = 114; 108 to 114 + 14 = 128.
    expect(spreadLabels([108, 100, 105], 14, 7, 293)).toEqual([128, 100, 114]);
  });

  it("pulls the run back up from the bottom edge, never above the top", () => {
    // 280, 290 crowd the bottom (293): 290 moves to 280 + 14 = 294, past 293, so it sits at 293
    // and 280 moves up to 293 - 14 = 279.
    expect(spreadLabels([280, 290], 14, 7, 293)).toEqual([279, 293]);
    // Three labels in a 20px plot: the top one is held at the top edge (5).
    expect(spreadLabels([10, 12, 14], 14, 5, 25)).toEqual([5, 11, 25]);
    expect(spreadLabels([], 14, 5, 25)).toEqual([]);
  });
});

describe("tooltipMonthTitle", () => {
  it("names a carried month as carried forward", () => {
    expect(tooltipMonthTitle({ month: "2026-09", carried: true })).toBe(
      "September 2026, carried forward",
    );
    expect(tooltipMonthTitle({ month: "2026-09", carried: false })).toBe("September 2026");
  });
});

describe("MonthStackedBars", () => {
  it("draws inside its figure under the given id", () => {
    render(
      <ChartFigure summary="What you own." title="What you own by month">
        <MonthStackedBars
          id="test-bars"
          rows={[{ month: "2026-09", label: "Sep 26", carried: false, values: { cash: 1 } }]}
          series={series}
        />
      </ChartFigure>,
    );
    expect(screen.getByTestId("test-bars").id).toBe("test-bars");
  });
});

describe("MonthStackedTable", () => {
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
      <MonthStackedTable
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
