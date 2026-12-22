import { describe, expect, it } from "vite-plus/test";
import { businessCostLine, businessMonthLine, businessRefusedLine } from "./business.js";

const write = {
  money: (amount: number, currency = "GBP") => `${currency} ${amount.toFixed(2)}`,
  date: (date: string) => date,
};
const cost = {
  id: "a",
  name: "Claude",
  amount: 180,
  frequency: "monthly",
  status: "active",
  dueDate: "2026-12-13",
  sharePercent: null,
} as const;

describe("the Business words", () => {
  it("counts the costs in the total, one and many", () => {
    expect(businessMonthLine("£5.00", 1)).toBe("£5.00 a month, from 1 cost");
    expect(businessMonthLine("£206.30", 6)).toBe("£206.30 a month, from 6 costs");
  });

  it("says who a cost is paid to, when, and how its amount came about", () => {
    expect(
      businessCostLine(
        {
          cost: {
            ...cost,
            paidTo: "Anthropic",
            sharePercent: 60,
            original: { amount: 200, currency: "USD" },
          },
          amount: 108,
          nextDate: "2027-01-13",
        },
        write,
      ),
    ).toBe("Paid to Anthropic, next due 2027-01-13, priced at USD 200.00, 60% of GBP 180.00");
  });

  it("gives a cost paid once its own date, and one with nothing to add no line", () => {
    const once = { ...cost, frequency: "once" as const };
    expect(businessCostLine({ cost: once, amount: 180, nextDate: "2026-12-03" }, write)).toBe(
      "Due 2026-12-03",
    );
    expect(businessCostLine({ cost, amount: 180, nextDate: null }, write)).toBe("");
  });

  it("sends a refused add to the list, as an earlier try may have been saved", () => {
    expect(businessRefusedLine("add-cost", 422)).toContain("may already be in your costs");
    expect(businessRefusedLine("add-cost", 409)).toContain("may already be in your costs");
    expect(businessRefusedLine("add-cost", 400)).toContain("latest details");
    expect(businessRefusedLine("update-cost")).toContain("latest details");
    expect(businessRefusedLine(undefined)).toContain("latest details");
  });
});
