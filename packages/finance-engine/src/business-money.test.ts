import { describe, expect, it } from "vite-plus/test";
import {
  businessBalanceToday,
  businessMonths,
  businessMonthsCovered,
  groupBusinessDates,
  keptDoneOn,
  suggestedNextBusinessDate,
} from "./business-money.js";
import type { BusinessDateInput } from "./business-money.js";

const TODAY = "2026-12-25";

describe("businessBalanceToday", () => {
  const typed = { amount: 1000, date: "2026-12-01" };
  const none = { payments: [], moneyIn: [] };

  it("is the balance as typed until something is recorded after its day", () => {
    expect(businessBalanceToday(typed, none, TODAY)).toEqual({ amount: 1000, changed: false });
    expect(
      businessBalanceToday(
        typed,
        {
          // On the day itself, so already in the balance. And one that has not happened yet.
          payments: [{ amount: 50, paidBy: "business", paidOn: "2026-12-01" }],
          moneyIn: [{ amount: 200, receivedOn: "2026-12-26", kind: "sales" }],
        },
        TODAY,
      ),
    ).toEqual({ amount: 1000, changed: false });
  });

  it("adds money in, and takes off what left the bank", () => {
    expect(
      businessBalanceToday(
        typed,
        {
          payments: [
            // The whole £40.10 left the bank, though 50% was for the business.
            { amount: 40.1, sharePercent: 50, paidBy: "business", paidOn: "2026-12-02" },
            // Paid by the owner and still owed: nothing left the bank.
            { amount: 80, paidBy: "owner", paidOn: "2026-12-03", repaidOn: null },
            // Paid by the owner before, and paid back since: 60% of £180.00 = £108.00.
            {
              amount: 180,
              sharePercent: 60,
              paidBy: "owner",
              paidOn: "2026-11-20",
              repaidOn: "2026-12-25",
            },
          ],
          moneyIn: [
            { amount: 200.2, receivedOn: "2026-12-10", kind: "sales" },
            { amount: 500, receivedOn: "2026-12-11", kind: "owner" },
          ],
        },
        TODAY,
      ),
      // 1,000.00 + 200.20 + 500.00 - 40.10 - 108.00 = 1,552.10.
    ).toEqual({ amount: 1552.1, changed: true });
  });

  it("can be below zero", () => {
    const payments = [{ amount: 30.01, paidBy: "business", paidOn: "2026-12-02" }] as const;
    expect(
      businessBalanceToday({ ...typed, amount: 10 }, { payments, moneyIn: [] }, TODAY).amount,
    ).toBe(-20.01);
  });
});

describe("businessMonthsCovered", () => {
  it.each([
    // 1,552.10 / (2,475.65 / 12 = 206.30) = 7.52, so 7.5.
    [1552.1, 2475.65, 7.5],
    // 1,199.99 / 100 = 11.9999, so 11.9 and not 12.
    [1199.99, 1200, 11.9],
    [1200, 1200, 12],
    [0, 1200, 0],
    [-5, 1200, 0],
    [500, 0, null],
  ])("a balance of %s with costs of %s a year covers %s", (balance, aYear, months) => {
    const cost = {
      id: "a",
      name: "Tools",
      status: "active",
      frequency: "yearly",
      amount: aYear,
    } as const;
    expect(businessMonthsCovered(balance, aYear === 0 ? [] : [cost])).toBe(months);
  });

  it("counts a shared cost in full, as the whole bill leaves the bank", () => {
    // 1,800 / 180 = 10. By the business's 60% alone it would say 16.6.
    const cost = {
      id: "a",
      name: "Tools",
      status: "active",
      frequency: "monthly",
      amount: 180,
      sharePercent: 60,
    } as const;
    expect(businessMonthsCovered(1800, [cost])).toBe(10);
  });
});

describe("businessMonths", () => {
  it("splits what was earned, paid and put in by month, this one first", () => {
    const months = businessMonths(
      {
        payments: [
          { amount: 180, sharePercent: 60, paidBy: "owner", paidOn: TODAY },
          { amount: 4.6, paidBy: "business", paidOn: "2026-12-01" },
          { amount: 9, paidBy: "business", paidOn: "2026-09-30" },
          // Tomorrow has not happened yet.
          { amount: 7, paidBy: "business", paidOn: "2026-12-26" },
        ],
        moneyIn: [
          { amount: 10.1, receivedOn: "2026-12-05", kind: "sales" },
          { amount: 20.2, receivedOn: "2026-12-06", kind: "other" },
          { amount: 500, receivedOn: "2026-10-01", kind: "owner" },
          { amount: 7, receivedOn: "2026-12-26", kind: "sales" },
        ],
      },
      TODAY,
      3,
    );
    expect(months).toEqual([
      // 108.00 + 4.60 paid, 10.10 + 20.20 earned. September is before the three months.
      { month: "2026-12", earned: 30.3, paid: 112.6, putIn: 0 },
      { month: "2026-11", earned: 0, paid: 0, putIn: 0 },
      { month: "2026-10", earned: 0, paid: 0, putIn: 500 },
    ]);
  });

  it("goes back twelve months, over the end of a year", () => {
    const months = businessMonths({ payments: [], moneyIn: [] }, "2027-01-31");
    expect(months).toHaveLength(12);
    expect([months[0]?.month, months[1]?.month, months[11]?.month]).toEqual([
      "2027-01",
      "2026-12",
      "2026-02",
    ]);
  });
});

describe("suggestedNextBusinessDate", () => {
  it.each([
    ["2028-01-04", "yearly", "2029-01-04"],
    ["2027-02-07", "quarterly", "2027-05-07"],
    ["2027-12-22", "monthly", "2028-01-22"],
    // A shorter month has its last day, and from there on the day is early, never late.
    ["2027-01-31", "monthly", "2027-02-28"],
    ["2027-02-28", "monthly", "2027-03-28"],
    ["2027-09-30", "quarterly", "2027-12-30"],
    ["2028-02-29", "yearly", "2029-02-28"],
    ["2027-05-01", "never", null],
  ] as const)("after %s, %s, comes %s", (dueOn, repeats, next) => {
    expect(suggestedNextBusinessDate({ dueOn, repeats })).toBe(next);
  });
});

const date = (over: Partial<BusinessDateInput>): BusinessDateInput => ({
  id: "a",
  name: "Accounts",
  dueOn: TODAY,
  repeats: "never",
  doneOn: null,
  ...over,
});

describe("groupBusinessDates", () => {
  it("puts each where it stands today, soonest first, and what is over last", () => {
    const groups = groupBusinessDates(
      [
        date({ id: "later", dueOn: "2027-09-22" }),
        date({ id: "today-b", name: "Tax" }),
        date({ id: "today-a" }),
        date({ id: "missed", dueOn: "2026-12-24" }),
        date({ id: "over-old", dueOn: "2026-01-01", doneOn: "2025-12-30" }),
        date({ id: "over-new", dueOn: "2026-02-01", doneOn: "2026-01-30" }),
        // Done once and comes round again, so it is ahead.
        date({ id: "yearly", dueOn: "2028-01-04", repeats: "yearly", doneOn: "2026-12-20" }),
      ],
      TODAY,
    );
    expect(groups.passed.map((d) => d.id)).toEqual(["missed"]);
    expect(groups.ahead.map((d) => d.id)).toEqual(["today-a", "today-b", "later", "yearly"]);
    expect(groups.done.map((d) => d.id)).toEqual(["over-new", "over-old"]);
  });
});

describe("keptDoneOn", () => {
  it.each([
    ["never", "never", "2026-12-01"],
    ["monthly", "yearly", "2026-12-01"],
    // It was about the last time round, so the next one is not over.
    ["yearly", "never", null],
    ["never", "yearly", null],
  ] as const)("from %s to %s it is %s", (was, now, kept) => {
    expect(keptDoneOn({ repeats: was }, now, "2026-12-01")).toBe(kept);
  });

  it("is never set on a new date", () => {
    expect(keptDoneOn(null, "never", "2026-12-01")).toBeNull();
  });
});
