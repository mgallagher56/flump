import type { HomeChartTable as TableWords } from "@flump/copy/homeCharts";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";
import { HomeChartTable } from "./HomeChartTable";

const table: TableWords = {
  columns: [
    { label: "Month", figure: false },
    { label: "Amount", figure: true },
  ],
  rows: Array.from({ length: 10 }, (_, i) => ({
    id: `${i}`,
    cells: [
      { text: `Month ${i}`, sort: i },
      { text: `£${i}`, sort: i },
    ],
  })),
};

const names = () => screen.getAllByRole("rowheader").map(({ textContent }) => textContent);

describe("HomeChartTable", () => {
  it("sorts from a header, highest amount first", async () => {
    render(<HomeChartTable caption="Pay" id="t" table={table} />);
    expect(names()).toHaveLength(10);
    await userEvent.setup().click(screen.getByRole("button", { name: /Amount/ }));
    expect(names()[0]).toBe("Month 9");
  });

  it("shows the first rows, and the rest when asked", async () => {
    const user = userEvent.setup();
    render(<HomeChartTable caption="Pay" id="t" limit={8} table={table} />);
    expect(names()).toHaveLength(8);
    await user.click(screen.getByRole("button", { name: "Show all 10 rows" }));
    expect(names()).toHaveLength(10);
    await user.click(screen.getByRole("button", { name: "Show fewer rows" }));
    expect(names()).toHaveLength(8);
  });

  it("has no button when every row fits", () => {
    render(<HomeChartTable caption="Pay" id="t" limit={10} table={table} />);
    expect(screen.queryByRole("button", { name: /^Show/ })).toBeNull();
  });
});
