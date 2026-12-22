import { describe, expect, it } from "vite-plus/test";
import { selectBudgetChangesAhead } from "./budget-changes.js";
import { selectBudgetPageFromRows } from "./budget-page.js";
import { selectDebtPageFromRows } from "./debt-page.js";
import { selectHomeStripFromRows } from "./home-strip.js";
import type { BudgetRowLike } from "./picture/budget-rows.js";
import { buildFinancialPicture, financialPictureInputFromRows } from "./picture/build.js";
import { listedBudgetEntries } from "./picture/selectors/linked-budget-rows.js";

/**
 * Budget lines with dates across the pages that read a budget (22 Dec 2026). One household:
 *   pay        £2,000 a month
 *   food         £300 a month
 *   nursery      £650 a month, last month August 2027
 *   phone         £20 a month, £25 from April 2027
 *   club          £40 a month, from October 2027
 */
const row = (over: BudgetRowLike): BudgetRowLike => ({
  category: "expenses",
  frequency: "monthly",
  isIncome: false,
  isEssential: true,
  ...over,
});
const BUDGET = [
  row({ id: "pay", name: "Pay", category: "income", amount: 2000, isIncome: true }),
  row({ id: "food", name: "Food", amount: 300 }),
  row({ id: "nursery", name: "Nursery", amount: 650, endMonth: "2027-08" }),
  row({
    id: "phone",
    name: "Phone",
    amount: 20,
    amountChanges: [{ month: "2027-04", amount: 25 }],
  }),
  row({ id: "club", name: "Club", amount: 40, startMonth: "2027-10" }),
];
const on = (day: string, time = "12:00") => new Date(`${day}T${time}:00Z`);
const page = (day: string, budgetEntries: Array<BudgetRowLike> = BUDGET) =>
  selectBudgetPageFromRows({ budgetEntries, today: on(day) });
const leftOver = (day: string, time?: string) => {
  const { budget } = selectBudgetPageFromRows({ budgetEntries: BUDGET, today: on(day, time) });
  return budget.status === "known" ? budget.value.surplus : null;
};

describe("a budget with dates", () => {
  it("counts each month's own lines and amounts", () => {
    // 2000 - 300 - 650 - 20 = 1,030; from April the phone is 25: 1,025.
    expect(leftOver("2027-03-31")).toBe(1030);
    expect(leftOver("2027-04-01")).toBe(1025);
    // Nursery's last month is August; in September 2000 - 300 - 25 = 1,675.
    expect(leftOver("2027-08-31")).toBe(1025);
    expect(leftOver("2027-09-01")).toBe(1675);
    // Club starts in October: 1,675 - 40 = 1,635.
    expect(leftOver("2027-10-01")).toBe(1635);
  });

  it("turns the month at midnight in London, not in UTC", () => {
    // 23:30 UTC on 31 August is 00:30 on 1 September in London (BST).
    expect(leftOver("2027-08-31", "22:30")).toBe(1025);
    expect(leftOver("2027-08-31", "23:30")).toBe(1675);
  });

  it("gives Home, Debt and the picture the same left over as Budget", () => {
    const today = on("2027-09-15");
    const strip = selectHomeStripFromRows({ budgetEntries: BUDGET, today });
    expect(strip.first).toMatchObject({ figure: 1675 });
    expect(selectDebtPageFromRows({ budgetEntries: BUDGET, today }).monthlySurplus).toBe(1675);
    const picture = buildFinancialPicture(
      financialPictureInputFromRows({ budgetEntries: BUDGET }),
      {
        asOf: today,
      },
    );
    expect(picture.budget.status === "known" && picture.budget.value.surplus).toBe(1675);
  });

  it("lists running lines at this month's amount, and the others apart", () => {
    const march = page("2027-03-15");
    expect(march.rows.map((r) => [r.id, r.amount])).toEqual([
      ["pay", 2000],
      ["food", 300],
      ["nursery", 650],
      ["phone", 20],
    ]);
    expect(march.upcoming.map((r) => r.id)).toEqual(["club"]);
    expect(march.ended).toEqual([]);
    const november = page("2027-11-15");
    // At the month's amount, with no changes left to apply a second time.
    expect(november.rows.find((r) => r.id === "phone")).toMatchObject({
      amount: 25,
      amountChanges: [],
    });
    expect(november.upcoming).toEqual([]);
    expect(november.ended.map((r) => [r.id, r.amount])).toEqual([["nursery", 650]]);
  });

  it("lists the soonest to start first and the latest to end first, at first and last amounts", () => {
    const lines = page("2027-06-15", [
      row({ id: "far", name: "Far", amount: 1, startMonth: "2028-01" }),
      row({
        id: "near",
        name: "Near",
        amount: 2,
        startMonth: "2027-07",
        amountChanges: [{ month: "2027-08", amount: 9 }],
      }),
      row({ id: "old", name: "Old", amount: 3, endMonth: "2026-01" }),
      row({
        id: "recent",
        name: "Recent",
        amount: 4,
        endMonth: "2027-05",
        amountChanges: [{ month: "2027-02", amount: 5 }],
      }),
    ]);
    expect(lines.upcoming.map((r) => [r.id, r.amount])).toEqual([
      ["near", 2],
      ["far", 1],
    ]);
    expect(lines.ended.map((r) => [r.id, r.amount])).toEqual([
      ["recent", 5],
      ["old", 3],
    ]);
  });

  it("keeps the saved order of lines that start, or end, in the same month", () => {
    const lines = page("2027-06-15", [
      ...["b", "a", "c"].map((id) => row({ id, amount: 1, startMonth: "2027-07" })),
      ...["y", "x", "z"].map((id) => row({ id, amount: 1, endMonth: "2027-05" })),
    ]);
    expect(lines.upcoming.map((r) => r.id)).toEqual(["b", "a", "c"]);
    expect(lines.ended.map((r) => r.id)).toEqual(["y", "x", "z"]);
  });

  it("lists a changing line for the AI tools at the amount the figures count", () => {
    const { budget } = financialPictureInputFromRows({ budgetEntries: BUDGET });
    const picture = buildFinancialPicture(
      financialPictureInputFromRows({ budgetEntries: BUDGET }),
      { asOf: on("2027-04-15") },
    );
    const phone = listedBudgetEntries(budget, picture.budgetRows).find((r) => r.id === "phone");
    expect(phone).toMatchObject({ name: "Phone", amount: 25 });
    expect(phone).not.toHaveProperty("amountChanges");
  });

  it("gives a budget with no dates the same page in any month", () => {
    const plain = BUDGET.slice(0, 2);
    const { budget, rows, upcoming, ended, changesAhead } = page("2027-03-15", plain);
    const later = page("2027-10-15", plain);
    expect(later.budget).toEqual(budget);
    expect(later.rows).toEqual(rows);
    expect([upcoming, ended, changesAhead]).toEqual([[], [], []]);
  });
});

describe("what changes next", () => {
  it("lists the next 12 months in which something changes, with what is left over then", () => {
    expect(page("2027-03-15").changesAhead).toEqual([
      {
        month: "2027-04",
        // 2000 - 300 - 650 - 25.
        leftOver: 1025,
        changes: [
          {
            id: "phone",
            name: "Phone",
            isIncome: false,
            kind: "changes",
            monthlyBefore: 20,
            monthlyAfter: 25,
            notSet: false,
          },
        ],
      },
      {
        month: "2027-09",
        // 2000 - 300 - 25.
        leftOver: 1675,
        changes: [
          {
            id: "nursery",
            name: "Nursery",
            isIncome: false,
            kind: "ends",
            monthlyBefore: 650,
            monthlyAfter: 0,
            notSet: false,
          },
        ],
      },
      {
        month: "2027-10",
        // 1,675 - 40.
        leftOver: 1635,
        changes: [
          {
            id: "club",
            name: "Club",
            isIncome: false,
            kind: "starts",
            monthlyBefore: 0,
            monthlyAfter: 40,
            notSet: false,
          },
        ],
      },
    ]);
  });

  it("looks 12 months ahead and no further, and leaves out this month's changes", () => {
    // From October 2026, October 2027 is the 12th month; from September it is the 13th.
    expect(page("2026-10-15").changesAhead.map((c) => c.month)).toEqual([
      "2027-04",
      "2027-09",
      "2027-10",
    ]);
    expect(page("2026-09-15").changesAhead.map((c) => c.month)).toEqual(["2027-04", "2027-09"]);
    expect(page("2027-10-15").changesAhead).toEqual([]);
  });

  it("marks a linked line whose saved figure is not set, and states no left over", () => {
    const { changesAhead } = page("2027-03-15", [
      row({ id: "pay", name: "Pay", category: "income", amount: 2000, isIncome: true }),
      row({ id: "rent", category: "housing", linkKind: "housing", startMonth: "2027-05" }),
    ]);
    expect(changesAhead).toMatchObject([
      { month: "2027-05", leftOver: null, changes: [{ kind: "starts", notSet: true }] },
    ]);
  });

  it("says nothing is left over to state when the last income has ended", () => {
    const [change] = page("2027-01-15", [
      row({
        id: "pay",
        name: "Pay",
        category: "income",
        amount: 1500,
        isIncome: true,
        endMonth: "2027-01",
      }),
      row({ id: "food", name: "Food", amount: 300 }),
    ]).changesAhead;
    expect(change?.month).toBe("2027-02");
    expect(change?.leftOver).toBeNull();
  });
});

const rentLine = row({
  id: "rent",
  name: "Rent",
  category: "housing",
  amount: 0,
  linkKind: "housing",
  endMonth: "2027-05",
});
const rentingPicture = (budgetEntries: Array<BudgetRowLike>, day: string) =>
  buildFinancialPicture(
    financialPictureInputFromRows({
      profile: { housingStatus: "renting", monthlyHousingCost: 800 },
      budgetEntries,
    }),
    { asOf: on(day) },
  );
const typedRent = (id: string, dates: BudgetRowLike) =>
  row({ id, name: id, category: "housing", amount: 700, ...dates });

/** What the picture offers for a £200 budget line that matches a car loan's monthly payment. */
const carLoanOffers = (amountChanges: Array<{ month: string; amount: number }>) =>
  buildFinancialPicture(
    financialPictureInputFromRows({
      accounts: [
        { id: "car", name: "Car loan", type: "Loan", balance: -5000, monthlyContribution: 200 },
      ],
      budgetEntries: [
        row({ id: "car-row", name: "Car loan", category: "debt", amount: 200, amountChanges }),
      ],
    }),
    { asOf: on("2027-06-01") },
  ).budgetAccountLinkOffers;

describe("linked lines with dates", () => {
  it("counts a linked line up to its last month, and does not add it back afterwards", () => {
    const budget = [row({ id: "food", name: "Food", amount: 300 }), rentLine];
    const outgoings = (day: string) => {
      const picture = rentingPicture(budget, day);
      return picture.budget.status === "known" ? picture.budget.value.outgoings : null;
    };
    expect(outgoings("2027-05-31")).toBe(1100);
    expect(outgoings("2027-06-01")).toBe(300);
    const june = rentingPicture(budget, "2027-06-01");
    expect(june.budgetLinkOffers).toEqual([]);
    expect(june.budgetRowsEveryMonth.map((r) => [r.id, r.amount, r.endMonth])).toEqual([
      ["food", 300, undefined],
      ["linked:housing", 800, "2027-05"],
    ]);
  });

  it("counts a saved figure until the first of the person's own lines of that kind starts", () => {
    const food = row({ id: "food", name: "Food", amount: 300 });
    const budget = [
      food,
      typedRent("later flat", { startMonth: "2028-01" }),
      typedRent("new flat", { startMonth: "2027-04", endMonth: "2027-12" }),
    ];
    const outgoings = (picture: ReturnType<typeof rentingPicture>) =>
      picture.budget.status === "known" ? picture.budget.value.outgoings : null;
    // The saved £800 rent counts up to March: 300 + 800. The new flat is £700 from April.
    const march = rentingPicture(budget, "2027-03-31");
    expect(outgoings(march)).toBe(1100);
    expect(march.budgetLinkOffers).toEqual([]);
    expect(selectBudgetChangesAhead(march.budgetRowsEveryMonth, "2027-03", 1)).toMatchObject([
      {
        month: "2027-04",
        changes: [
          { name: "new flat", kind: "starts" },
          { id: "linked:housing", kind: "ends", monthlyBefore: 800 },
        ],
      },
    ]);
    expect(outgoings(rentingPicture(budget, "2027-04-01"))).toBe(1000);
  });

  it("does not add a saved figure back once the person's own line has ended", () => {
    const ended = [
      typedRent("old", { endMonth: "2027-03" }),
      typedRent("next", { startMonth: "2027-06" }),
    ];
    const picture = rentingPicture(ended, "2027-04-15");
    expect(picture.budgetRows).toEqual([]);
    expect(picture.budgetLinkOffers).toMatchObject([{ link: "housing", rowIds: ["next"] }]);
  });

  it("never offers to replace a line that has ended with a saved figure", () => {
    const picture = rentingPicture(
      [typedRent("old", { endMonth: "2027-04" }), typedRent("now", {})],
      "2027-06-01",
    );
    expect(picture.budgetLinkOffers).toMatchObject([{ link: "housing", rowIds: ["now"] }]);
  });

  it("never offers a saved figure for a line with later amounts, which a linked line cannot hold", () => {
    const picture = rentingPicture(
      [
        typedRent("rising", { amountChanges: [{ month: "2027-09", amount: 750 }] }),
        typedRent("flat", {}),
      ],
      "2027-06-01",
    );
    expect(picture.budgetLinkOffers).toMatchObject([{ link: "housing", rowIds: ["flat"] }]);

    expect(carLoanOffers([])).toMatchObject([{ rowId: "car-row", accountId: "car" }]);
    expect(carLoanOffers([{ month: "2027-09", amount: 220 }])).toEqual([]);
  });
});
