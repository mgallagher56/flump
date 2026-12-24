import { describe, expect, it } from "vite-plus/test";
import {
  businessPaidAmounts,
  businessCostTotals,
  businessPaymentTotals,
  businessShare,
  groupBusinessCosts,
  nextBusinessCostDate,
} from "./business-costs.js";
import type { BusinessCostInput } from "./business-costs.js";

const cost = (over: Partial<BusinessCostInput> = {}): BusinessCostInput => ({
  id: "a",
  name: "Hosting",
  amount: 10,
  frequency: "monthly",
  status: "active",
  dueDate: null,
  sharePercent: null,
  ...over,
});

describe("businessShare", () => {
  it("is the whole amount when all of it is for the business", () => {
    expect(businessShare(4.6, null)).toBe(4.6);
  });

  it("takes the share to the penny, half a penny up", () => {
    // 60% of £180.00 = £108.00.
    expect(businessShare(180, 60)).toBe(108);
    // 50% of £0.05 = 2.5p, so 3p. 49% of £0.05 = 2.45p, so 2p.
    expect(businessShare(0.05, 50)).toBe(0.03);
    expect(businessShare(0.05, 49)).toBe(0.02);
  });
});

describe("businessCostTotals", () => {
  it("adds twelve months of monthly costs to the yearly ones", () => {
    const totals = businessCostTotals([
      cost({ amount: 180 }),
      cost({ amount: 4.6 }),
      cost({ amount: 103.46, frequency: "yearly" }),
      cost({ amount: 59.99, frequency: "yearly" }),
      cost({ amount: 47, frequency: "yearly" }),
      cost({ amount: 50, frequency: "yearly" }),
    ]);
    // (180 + 4.60) x 12 = 2,215.20; 103.46 + 59.99 + 47 + 50 = 260.45; together 2,475.65.
    // 2,475.65 / 12 = 206.304...
    expect(totals).toEqual({ aYear: 2475.65, aMonth: 206.3, regular: 6 });
  });

  it("leaves out planned, ended, one-off and pay as you go costs", () => {
    expect(
      businessCostTotals([
        cost({ status: "planned" }),
        cost({ status: "ended" }),
        cost({ frequency: "once" }),
        cost({ frequency: "as-you-go", amount: null }),
        cost({ frequency: "as-you-go", amount: 5 }),
      ]),
    ).toEqual({ aYear: 0, aMonth: 0, regular: 0 });
  });

  it("counts only the business's share, rounded before it is multiplied", () => {
    // 33% of £9.99 = £3.2967, so £3.30 a month: £39.60 a year (not £39.56).
    expect(businessCostTotals([cost({ amount: 9.99, sharePercent: 33 })])).toEqual({
      aYear: 39.6,
      aMonth: 3.3,
      regular: 1,
    });
  });
});

const next = (over: Partial<BusinessCostInput>, today: string) =>
  nextBusinessCostDate(cost(over), today);

describe("nextBusinessCostDate", () => {
  it("keeps a date still to come, and today itself", () => {
    expect(next({ dueDate: "2027-01-03" }, "2026-12-22")).toBe("2027-01-03");
    expect(next({ dueDate: "2026-12-22" }, "2026-12-22")).toBe("2026-12-22");
  });

  it("moves a monthly cost on to the first due day from today", () => {
    expect(next({ dueDate: "2026-11-03" }, "2026-12-03")).toBe("2026-12-03");
    expect(next({ dueDate: "2026-11-03" }, "2026-12-04")).toBe("2027-01-03");
    expect(next({ dueDate: "2024-02-10" }, "2026-12-01")).toBe("2026-12-10");
  });

  it("uses the last day of a short month, then goes back to the 31st", () => {
    expect(next({ dueDate: "2027-01-31" }, "2027-02-01")).toBe("2027-02-28");
    expect(next({ dueDate: "2027-01-31" }, "2027-03-01")).toBe("2027-03-31");
    expect(next({ dueDate: "2027-01-31" }, "2028-02-29")).toBe("2028-02-29");
  });

  it("moves a yearly cost on by whole years", () => {
    expect(next({ dueDate: "2026-12-17", frequency: "yearly" }, "2026-12-18")).toBe("2027-12-17");
    expect(next({ dueDate: "2024-12-17", frequency: "yearly" }, "2026-12-17")).toBe("2026-12-17");
    // Eleven months on: the first renewal has not come round yet.
    expect(next({ dueDate: "2026-03-10", frequency: "yearly" }, "2027-02-01")).toBe("2027-03-10");
    expect(next({ dueDate: "2024-02-29", frequency: "yearly" }, "2025-01-01")).toBe("2025-02-28");
  });

  it("never moves a cost paid once or as you go", () => {
    expect(next({ dueDate: "2026-11-03", frequency: "once" }, "2026-12-22")).toBe("2026-11-03");
    expect(next({ dueDate: "2026-11-03", frequency: "as-you-go" }, "2026-12-22")).toBe(
      "2026-11-03",
    );
  });

  it("is null with no date or once the cost has ended, but not while it is planned", () => {
    expect(next({}, "2026-12-22")).toBeNull();
    expect(next({ dueDate: "2027-01-03", status: "ended" }, "2026-12-22")).toBeNull();
    expect(next({ dueDate: "2027-01-03", status: "planned" }, "2026-12-22")).toBe("2027-01-03");
  });
});

describe("groupBusinessCosts", () => {
  it("groups by status, soonest first, then no date by name", () => {
    const groups = groupBusinessCosts(
      [
        cost({ id: "1", name: "Zed" }),
        cost({ id: "2", name: "Claude", dueDate: "2026-12-13" }),
        cost({ id: "3", name: "Railway", dueDate: "2026-12-03" }),
        cost({ id: "4", name: "Apple" }),
        cost({ id: "5", name: "Pro", status: "planned" }),
        cost({ id: "6", name: "Old", status: "ended", dueDate: "2026-12-30" }),
        cost({ id: "7", name: "Bank", dueDate: "2027-01-03", amount: 9, sharePercent: 50 }),
      ],
      "2026-12-22",
    );
    // Railway and Bank are both next due on 3 January, so they go by name. Claude is on the 13th.
    expect(groups.active.map((row) => [row.cost.name, row.nextDate, row.amount])).toEqual([
      ["Bank", "2027-01-03", 4.5],
      ["Railway", "2027-01-03", 10],
      ["Claude", "2027-01-13", 10],
      ["Apple", null, 10],
      ["Zed", null, 10],
    ]);
    expect(groups.planned.map((row) => row.cost.name)).toEqual(["Pro"]);
    expect(groups.ended.map((row) => [row.cost.name, row.nextDate])).toEqual([["Old", null]]);
  });

  it("orders costs alike in every other way by id, and gives no amount to one with none", () => {
    const rows = groupBusinessCosts(
      [cost({ id: "b", amount: null, frequency: "as-you-go" }), cost({ id: "a" })],
      "2026-12-22",
    ).active;
    expect(rows.map((row) => [row.cost.id, row.amount])).toEqual([
      ["a", 10],
      ["b", null],
    ]);
  });
});

describe("businessPaymentTotals", () => {
  it("owes the owner only for what they paid and have not had back", () => {
    expect(
      businessPaymentTotals([
        { amount: 180, paidBy: "owner", sharePercent: 60, repaidOn: null },
        { amount: 4.6, paidBy: "owner" },
        { amount: 50, paidBy: "owner", repaidOn: "2026-12-22" },
        { amount: 59.99, paidBy: "business" },
      ]),
      // Paid: 60% of 180.00 = 108.00, + 4.60 + 50.00 + 59.99 = 222.59. Owed: 108.00 + 4.60.
    ).toEqual({ paid: 222.59, owedBack: 112.6, owedCount: 2 });
  });

  it("rounds each payment before it adds them", () => {
    // 33% of £9.99 = £3.2967, so £3.30 each: £9.90 (not £9.89).
    const payment = { amount: 9.99, paidBy: "owner", sharePercent: 33 } as const;
    expect(businessPaymentTotals([payment, payment, payment]).owedBack).toBe(9.9);
    expect(businessPaymentTotals([])).toEqual({ paid: 0, owedBack: 0, owedCount: 0 });
  });
});

describe("businessPaidAmounts", () => {
  it("dates the business's part of each payment", () => {
    // 60% of 180.00 = 108.00.
    expect(
      businessPaidAmounts([
        { amount: 180, sharePercent: 60, paidBy: "owner", paidOn: "2026-11-05" },
        { amount: 4.6, paidBy: "business", paidOn: "2026-12-01" },
      ]),
    ).toEqual([
      { date: "2026-11-05", amount: 108 },
      { date: "2026-12-01", amount: 4.6 },
    ]);
  });
});
