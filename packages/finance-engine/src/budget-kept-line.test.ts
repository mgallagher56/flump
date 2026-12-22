import { describe, expect, it } from "vite-plus/test";
import { linkedLineToKeep } from "./budget-kept-line.js";
import { selectBudgetPageFromRows } from "./budget-page.js";
import type { BudgetRowLike } from "./picture/budget-rows.js";

const MONTH = "2026-12";
const PROFILE = {
  monthlyTakeHome: 2100,
  country: "IE",
  housingStatus: "renting" as const,
  monthlyHousingCost: 900,
};
const food = { id: "food", category: "expenses", name: "Food", amount: 300, isIncome: false };
const benefit = { category: "income", isIncome: true };
const rent = { category: "housing", isIncome: false };

type Row = BudgetRowLike & { category: string; isIncome: boolean };
const keep = (entry: Parameters<typeof linkedLineToKeep>[0], saved: Array<Row> = [food]) => {
  const page = selectBudgetPageFromRows({
    budgetEntries: saved.map((row) => ({ frequency: "monthly", ...row })),
    profile: PROFILE,
    today: new Date("2026-12-22T12:00:00Z"),
  });
  return linkedLineToKeep(
    entry,
    saved.map(({ linkKind, startMonth, endMonth, category, isIncome }) => ({
      linkKind: linkKind == null ? null : String(linkKind),
      startMonth: startMonth == null ? null : String(startMonth),
      endMonth: endMonth == null ? null : String(endMonth),
      category,
      isIncome,
    })),
    {
      takeHome: page.takeHome,
      housingPayment: page.housingPayment,
      everyMonth: page.budgetRowsEveryMonth,
    },
    MONTH,
  );
};

describe("linkedLineToKeep", () => {
  it("keeps the saved take-home or rent beside an entry of the kind that counts now", () => {
    expect(keep(benefit)).toMatchObject({ linkKind: "take_home", amount: 0, isIncome: true });
    expect(keep(rent)).toMatchObject({ linkKind: "housing", name: "Rent", isIncome: false });
    expect(keep(benefit)).not.toHaveProperty("endMonth");
  });

  it("keeps it only up to the month before a row of theirs that starts later", () => {
    const job = { ...benefit, id: "job", name: "Job", amount: 2600, startMonth: "2027-03" };
    expect(keep(benefit, [food, job])).toMatchObject({ endMonth: "2027-02" });
  });

  it("keeps nothing for an entry that starts later, a linked one, or spending", () => {
    expect(keep({ ...benefit, startMonth: "2027-03" })).toBeNull();
    expect(keep({ ...benefit, linkKind: "take_home" })).toBeNull();
    expect(keep({ category: "bills", isIncome: false })).toBeNull();
  });

  it("keeps nothing in an empty budget, or where a row of the kind already counts or has ended", () => {
    expect(keep(benefit, [])).toBeNull();
    const pay = { ...benefit, id: "pay", name: "Pay", amount: 2000 };
    expect(keep(benefit, [food, pay])).toBeNull();
    expect(keep(benefit, [food, { ...pay, endMonth: "2026-10" }])).toBeNull();
  });
});
