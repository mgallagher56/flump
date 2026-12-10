import { describe, expect, it } from "vite-plus/test";
import { recordTypeCounts } from "./tax-labels";

const of = (income: number, expenses: number) => [
  ...Array.from({ length: income }, () => ({ type: "income" as const })),
  ...Array.from({ length: expenses }, () => ({ type: "expense" as const })),
];

describe("recordTypeCounts", () => {
  it("counts each type, income first", () => {
    expect(recordTypeCounts(of(3, 1))).toBe("3 income, 1 expense");
    expect(recordTypeCounts(of(1, 5))).toBe("1 income, 5 expenses");
  });

  it("leaves out a type with no records", () => {
    expect(recordTypeCounts(of(2, 0))).toBe("2 income");
    expect(recordTypeCounts(of(0, 2))).toBe("2 expenses");
    expect(recordTypeCounts([])).toBe("");
  });

  it("writes large counts the en-GB way", () => {
    expect(recordTypeCounts(of(1200, 0))).toBe("1,200 income");
  });
});
