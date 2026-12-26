// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import type { BudgetEntryItem } from "./ai-context-pack.js";
import { takesBudgetPaymentDay } from "./budget-dates.js";
import { selectBudgetPayments } from "./budget-payments.js";
import { budgetEntryFromRow } from "./picture/budget-rows.js";

const line = (over: Partial<BudgetEntryItem> & { id: string }): BudgetEntryItem => ({
  category: "bills",
  name: over.id,
  amount: 10,
  frequency: "monthly",
  isIncome: false,
  isEssential: true,
  ownership: "sole",
  sharePercent: null,
  ...over,
});

const listed = (rows: Array<BudgetEntryItem>, month: `${number}-${number}`) =>
  selectBudgetPayments(rows, month).payments.map(({ id, day, amount }) => [id, day, amount]);

describe("takesBudgetPaymentDay", () => {
  it("fits a cost with a month to put the day in, and nothing else", () => {
    expect(takesBudgetPaymentDay({ frequency: "monthly" })).toBe(true);
    expect(takesBudgetPaymentDay({ frequency: "annual", dueMonths: [3] })).toBe(true);
    expect(takesBudgetPaymentDay({ frequency: "annual", oneOff: true })).toBe(true);
    expect(takesBudgetPaymentDay({ frequency: "annual", dueMonths: [] })).toBe(false);
    expect(takesBudgetPaymentDay({ frequency: "weekly" })).toBe(false);
    expect(takesBudgetPaymentDay({ frequency: "weekly", linkKind: "housing" })).toBe(true);
    expect(takesBudgetPaymentDay({ frequency: "monthly", isIncome: true })).toBe(false);
  });
});

describe("selectBudgetPayments", () => {
  it("lists costs in date order, and budget order within a day", () => {
    const rows = [
      line({ id: "gym", paymentDay: 28 }),
      line({ id: "rent", amount: 900, paymentDay: 1 }),
      line({ id: "water", paymentDay: 28 }),
    ];
    expect(listed(rows, "2027-01")).toEqual([
      ["rent", 1, 900],
      ["gym", 28, 10],
      ["water", 28, 10],
    ]);
  });

  it("puts the 31st on the last day of a shorter month", () => {
    const rows = [line({ id: "card", paymentDay: 31 }), line({ id: "loan", paymentDay: 30 })];
    // January 2027 has 31 days, February 28 and April 30. February 2028 has 29, a leap year.
    expect(listed(rows, "2027-01").map(([, day]) => day)).toEqual([30, 31]);
    expect(listed(rows, "2027-02").map(([, day]) => day)).toEqual([28, 28]);
    expect(listed(rows, "2027-04").map(([, day]) => day)).toEqual([30, 30]);
    expect(listed(rows, "2028-02").map(([, day]) => day)).toEqual([29, 29]);
  });

  it("shows the person's share, to the penny", () => {
    const joint = { ownership: "joint" as const, sharePercent: 50 };
    // 50% of 900 is 450, and 50% of 45.99 is 22.995, so 23.00.
    expect(
      listed(
        [
          line({ id: "rent", amount: 900, paymentDay: 1, ...joint }),
          line({ id: "broadband", amount: 45.99, paymentDay: 2, ...joint }),
        ],
        "2027-01",
      ),
    ).toEqual([
      ["rent", 1, 450],
      ["broadband", 2, 23],
    ]);
  });

  it("lists a yearly cost in the months it is paid, and a one-off in its month, in full", () => {
    const rows = [
      line({ id: "insurance", amount: 600, frequency: "annual", dueMonths: [3, 9], paymentDay: 5 }),
      line({
        id: "boiler",
        amount: 2400,
        frequency: "annual",
        oneOff: true,
        startMonth: "2027-01",
        endMonth: "2027-08",
        paymentDay: 20,
      }),
    ];
    expect(listed(rows, "2027-02")).toEqual([]);
    // 600 in two equal parts is 300 each time.
    expect(listed(rows, "2027-03")).toEqual([["insurance", 5, 300]]);
    expect(listed(rows, "2027-08")).toEqual([["boiler", 20, 2400]]);
  });

  it("leaves out costs outside their dates, and uses the amount of the month", () => {
    const rows = [
      line({ id: "ended", endMonth: "2026-12", paymentDay: 1 }),
      line({ id: "later", startMonth: "2027-02", paymentDay: 1 }),
      line({ id: "rent", amountChanges: [{ month: "2027-02", amount: 12 }], paymentDay: 2 }),
    ];
    expect(listed(rows, "2027-01")).toEqual([["rent", 2, 10]]);
    expect(listed(rows, "2027-02")).toEqual([
      ["later", 1, 10],
      ["rent", 2, 12],
    ]);
  });

  it("counts the costs that could have a date and have none", () => {
    const rows = [
      line({ id: "rent", paymentDay: 1 }),
      line({ id: "energy" }),
      line({ id: "food", frequency: "weekly" }),
      line({ id: "pay", isIncome: true }),
      line({ id: "nothing", amount: 0 }),
      line({ id: "unknown", notSet: true }),
      line({ id: "ended", endMonth: "2026-12" }),
    ];
    expect(selectBudgetPayments(rows, "2027-01").withoutDay).toBe(1);
  });
});

describe("a stored row", () => {
  const stored = { ...line({ id: "rent" }), title: null };

  it("keeps a real day and drops anything else", () => {
    expect(budgetEntryFromRow({ ...stored, paymentDay: 14 }).paymentDay).toBe(14);
    for (const paymentDay of [0, 32, 1.5, "14", null]) {
      expect(budgetEntryFromRow({ ...stored, paymentDay })).not.toHaveProperty("paymentDay");
    }
  });
});
