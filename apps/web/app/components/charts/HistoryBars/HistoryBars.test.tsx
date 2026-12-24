import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";
import { HistoryBars } from "./HistoryBars";

const bar = (id: string, value: number | null, isCurrent = false) => ({ id, value, isCurrent });

const rowsUnderShowData = async () => {
  await userEvent.setup().click(screen.getByRole("button", { name: /Show data/ }));
  return within(screen.getByRole("table"))
    .getAllByRole("row")
    .map((row) => row.textContent);
};

describe("<HistoryBars />", () => {
  it("sums up the months in words, says what they count and lists each to the penny", async () => {
    render(
      <HistoryBars
        bars={[bar("2026-10", 1200.5), bar("2026-11", 0), bar("2026-12", 800, true)]}
        of="businessPayments"
        currency="EUR"
        id="b"
      />,
    );
    const chart = screen.getByRole("figure", { name: "Paid each month" });
    // 1,200.50 + 0 + 800 = 2,000.50.
    expect(chart.textContent).toContain(
      "€2,000.50 paid from October 2026 to December 2026. The largest month was October 2026, at €1,200.50.",
    );
    expect(screen.getByText("The business's part of each payment.")).toBeDefined();
    expect(await rowsUnderShowData()).toEqual([
      "MonthPaid",
      "October 2026€1,200.50",
      "November 2026€0.00",
      "December 2026 so far€800.00",
    ]);
  });

  it("says when a tax year has no figure, and which is not over", async () => {
    render(
      <HistoryBars
        bars={[bar("2024/25", 9000), bar("2025/26", null), bar("2026/27", 12_500, true)]}
        of="taxYears"
        headingLevel="h2"
        id="b"
      />,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Income by tax year" })).toBeDefined();
    expect(await rowsUnderShowData()).toEqual([
      "Tax yearIncome",
      "2024/25£9,000",
      "2025/26No figure",
      "2026/27, not over£12,500",
    ]);
  });

  it("sorts the table from its headers, a year with no figure last", async () => {
    render(
      <HistoryBars
        bars={[bar("2024/25", 9000), bar("2025/26", null), bar("2026/27", 12_500, true)]}
        id="b"
        of="taxYears"
      />,
    );
    await rowsUnderShowData();
    await userEvent.setup().click(screen.getByRole("button", { name: /^Income/ }));
    expect(
      within(screen.getByRole("table"))
        .getAllByRole("rowheader")
        .map((h) => h.textContent),
    ).toEqual(["2026/27, not over", "2024/25", "2025/26"]);
  });
});
