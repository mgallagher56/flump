import { describe, expect, it } from "vite-plus/test";
import { selectMonthBars, selectPaidInvoiceBars, selectTaxYearBars } from "./bar-history.js";

const invoice = (status: string, issueDate: string, total: number, paidDate?: string) => ({
  status,
  issueDate,
  total,
  paidDate: paidDate ?? null,
});

describe("selectMonthBars", () => {
  it("adds up each month and keeps a month with nothing in it", () => {
    // October 0.10 + 0.20 = 0.30, November nothing, December 1,200.50.
    expect(
      selectMonthBars(
        [
          { date: "2026-12-01", amount: 1200.5 },
          { date: "2026-10-31", amount: 0.1 },
          { date: "2026-10-01", amount: 0.2 },
        ],
        "2026-12-24",
      ),
    ).toEqual([
      { id: "2026-10", value: 0.3, isCurrent: false },
      { id: "2026-11", value: 0, isCurrent: false },
      { id: "2026-12", value: 1200.5, isCurrent: true },
    ]);
  });

  it("starts early enough for three months, over the end of a year", () => {
    expect(
      selectMonthBars(
        [
          { date: "2026-12-31", amount: 5 },
          { date: "2027-01-01", amount: 7 },
        ],
        "2027-01-02",
      ).map((b) => [b.id, b.value]),
    ).toEqual([
      ["2026-11", 0],
      ["2026-12", 5],
      ["2027-01", 7],
    ]);
  });

  it("draws nothing when every month is the same, and does once one differs", () => {
    const same = ["2026-10", "2026-11", "2026-12"].map((m) => ({ date: `${m}-01`, amount: 500 }));
    expect(selectMonthBars(same, "2026-12-24")).toEqual([]);
    const more = [...same, { date: "2026-12-02", amount: 0.01 }];
    expect(selectMonthBars(more, "2026-12-24").map((b) => b.value)).toEqual([500, 500, 500.01]);
  });

  it("draws at most the last twelve months", () => {
    const bars = selectMonthBars(
      [
        { date: "2025-12-31", amount: 900 },
        { date: "2026-01-01", amount: 10 },
        { date: "2026-06-15", amount: 20 },
      ],
      "2026-12-24",
    );
    expect(bars).toHaveLength(12);
    expect([bars[0], bars[5]?.value]).toEqual([{ id: "2026-01", value: 10, isCurrent: false }, 20]);
  });

  it("draws nothing while fewer than two of those months hold an amount", () => {
    expect(selectMonthBars([], "2026-12-24")).toEqual([]);
    expect(
      selectMonthBars(
        [
          { date: "2026-12-01", amount: 5 },
          { date: "2026-12-02", amount: 5 },
          // Too old, and not here yet.
          { date: "2025-12-01", amount: 5 },
          // Nothing was paid on a free invoice.
          { date: "2026-11-01", amount: 0 },
          { date: "2027-01-01", amount: 5 },
        ],
        "2026-12-24",
      ),
    ).toEqual([]);
  });
});

describe("selectPaidInvoiceBars", () => {
  it("counts only paid invoices, by the day paid, or the day issued where that was not kept", () => {
    const bars = selectPaidInvoiceBars(
      [
        invoice("paid", "2026-10-28", 120, "2026-11-02"),
        invoice("paid", "2026-12-01", 80),
        invoice("issued", "2026-12-02", 1000),
        invoice("draft", "2026-12-03", 1000),
        invoice("void", "2026-12-04", 1000),
      ],
      "2026-12-24",
    );
    expect(bars.map((b) => b.value)).toEqual([0, 120, 80]);
  });
});

describe("selectTaxYearBars", () => {
  it("runs from the first year with a figure to the last, and marks the one not over", () => {
    expect(selectTaxYearBars({ "2026/27": 300, "2024/25": 0, "2025/26": 200 }, "2026/27")).toEqual([
      { id: "2024/25", value: 0, isCurrent: false },
      { id: "2025/26", value: 200, isCurrent: false },
      { id: "2026/27", value: 300, isCurrent: true },
    ]);
  });

  it("keeps a year with no figure in its place, without calling it zero", () => {
    expect(selectTaxYearBars({ "2023/24": 1, "2024/25": 2, "2026/27": 4 }, "2027/28")[2]).toEqual({
      id: "2025/26",
      value: null,
      isCurrent: false,
    });
  });

  it("draws nothing when every year is the same", () => {
    expect(selectTaxYearBars({ "2024/25": 9, "2025/26": 9, "2026/27": 9 }, "2026/27")).toEqual([]);
    // The year with no figure between them is not a change.
    expect(selectTaxYearBars({ "2023/24": 9, "2025/26": 9, "2026/27": 9 }, "2026/27")).toEqual([]);
  });

  it("needs three years with a figure", () => {
    expect(selectTaxYearBars({ "2024/25": 1, "2026/27": 2 }, "2026/27")).toEqual([]);
  });
});
