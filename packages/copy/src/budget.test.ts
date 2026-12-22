import { describe, expect, it } from "vite-plus/test";
import {
  addToLabel,
  basisSubtitle,
  breathingRoomSource,
  budgetChangeText,
  budgetDatesText,
  categoryLabel,
  deleteMessage,
  deleteTitle,
  entryCount,
  housingTenureLabel,
  linkedSourceText,
  moneyLastsSummary,
  openPage,
  optionHint,
  perFrequency,
  runwayAnnouncement,
  runwayResultSpoken,
  runwaySummaryModified,
  runwaySummarySaved,
  safeToSpendLine,
  spendingHint,
} from "./budget.js";

describe("the Budget page's words", () => {
  it("names the standard categories and capitalises the others", () => {
    expect(categoryLabel("bills")).toBe("Bills");
    expect(categoryLabel("income")).toBe("Income");
    expect(categoryLabel("pets")).toBe("Pets");
  });

  it.each([
    ["renting", "Renting"],
    ["mortgage", "Mortgage"],
    ["own_outright", "Own outright"],
    ["living_with_family", "Living with family or friends"],
    [null, undefined],
  ])("housing tenure %s", (status, words) => {
    expect(housingTenureLabel(status)).toBe(words);
  });

  it("says where a linked line's figure comes from, or why it has none", () => {
    expect(linkedSourceText(null)).toBeUndefined();
    expect(linkedSourceText({ kind: "housingNotSet" })).toBe(
      "Linked to your saved housing payment, which is not set",
    );
    expect(linkedSourceText({ kind: "accountGone" })).toBe(
      "The account this line used was removed or changed",
    );
    expect(
      linkedSourceText({ kind: "fromAccount", link: "savings", accountName: "Stocks ISA" }),
    ).toBe("From Stocks ISA");
    expect(
      linkedSourceText({ kind: "accountNotSet", link: "savings", accountName: "Stocks ISA" }),
    ).toBe("Linked to Stocks ISA, which has no monthly saving saved");
    expect(
      linkedSourceText({ kind: "accountNotSet", link: "debt", accountName: "Credit card" }),
    ).toBe("Linked to Credit card, which has no monthly payment saved");
  });

  it("writes the sentences with figures in them", () => {
    expect(safeToSpendLine(320)).toBe(
      "Safe to spend before flexible spending: £320 a month, after essential spending, debt payments and savings.",
    );
    expect(moneyLastsSummary("about 5 months")).toBe("Breathing room: about 5 months.");
    expect(breathingRoomSource(4500, 1675)).toBe(
      "From your savings of £4,500 and essentials of £1,675 a month.",
    );
    expect(runwaySummarySaved(4500, 1675)).toBe(
      "Starting from your savings of £4,500 and essentials of £1,675 a month.",
    );
    expect(runwaySummaryModified("about 2 months")).toBe(
      "Your illustration: Breathing room, about 2 months.",
    );
    expect(runwayAnnouncement("about 2 months")).toBe("Breathing room, about 2 months");
    expect(runwayResultSpoken("About 2 months", 4500)).toBe(
      "Breathing room in this illustration, About 2 months, Money to draw on £4,500",
    );
    expect(optionHint(8200, false)).toBe("£8,200");
    expect(optionHint(150, true)).toBe("£150 a month");
  });

  it("counts accounts and entries, one and several", () => {
    expect(basisSubtitle(1, 3, 4)).toBe("1 account, 3 of 4 spending entries");
    expect(basisSubtitle(2, 7, 11)).toBe("2 accounts, 7 of 11 spending entries");
  });

  it("says why a row always counts", () => {
    expect(spendingHint("bills", 115, null)).toBe("Bills, £115 a month");
    expect(spendingHint("housing", 950, "housing")).toBe(
      "Housing, £950 a month. From your housing details, always counted",
    );
    expect(spendingHint("debt", 50, "debt")).toBe(
      "Debt, £50 a month. Debt payments are always counted",
    );
  });

  it("names the add button, the opened page and the frequency", () => {
    expect(addToLabel("bills")).toBe("Add to bills");
    expect(addToLabel("income")).toBe("Add income");
    expect(openPage("mortgage page")).toBe("open the mortgage page");
    expect(perFrequency("monthly")).toBe("a month");
    expect(perFrequency("annual")).toBe("a year");
    expect(perFrequency("weekly")).toBe("a week");
  });

  it("asks before deleting and says what goes", () => {
    expect(deleteTitle("Rent")).toBe("Delete Rent?");
    expect(deleteMessage("Rent", 950, "monthly")).toBe(
      "Rent, £950 a month, will be deleted from your budget. This cannot be undone.",
    );
    expect(deleteMessage("Insurance", 360, "annual")).toBe(
      "Insurance, £360 a year, will be deleted from your budget. This cannot be undone.",
    );
  });
});

describe("the dates of a budget line", () => {
  const monthly = { frequency: "monthly" };

  it("says when a line starts, ends and changes, in the right tense for the month", () => {
    expect(budgetDatesText(monthly, "2027-06")).toBeUndefined();
    expect(budgetDatesText({ ...monthly, startMonth: null, amountChanges: [] }, "2027-06")).toBe(
      undefined,
    );
    const nursery = { ...monthly, startMonth: "2027-06", endMonth: "2027-08" };
    expect(budgetDatesText(nursery, "2027-05")).toBe("Starts June 2027. Ends August 2027.");
    expect(budgetDatesText(nursery, "2027-06")).toBe("Started June 2027. Ends August 2027.");
    expect(budgetDatesText(nursery, "2027-08")).toBe("Started June 2027. Ends August 2027.");
    expect(budgetDatesText(nursery, "2027-09")).toBe("Started June 2027. Ended August 2027.");
  });

  it("says each new amount in the line's own frequency, earliest first, with pence when typed", () => {
    expect(
      budgetDatesText(
        {
          frequency: "weekly",
          amountChanges: [
            { month: "2028-01", amount: 14 },
            { month: "2027-04", amount: 12.5 },
          ],
        },
        "2027-01",
      ),
    ).toBe("£12.50 a week from April 2027. £14 a week from January 2028.");
  });

  it("says a line Flump adds from a saved figure gives way to the person's own", () => {
    expect(
      budgetDatesText({ ...monthly, endMonth: "2027-05", madeFromSavedFigure: true }, "2027-01"),
    ).toBe("Counts until May 2027, then your own entry takes over.");
  });

  it("says what happens to a line in a month, without a figure when none is set", () => {
    const line = { id: "a", name: "Rent", isIncome: false, notSet: false };
    expect(budgetChangeText({ ...line, kind: "starts", monthlyBefore: 0, monthlyAfter: 850 })).toBe(
      "Starts, £850 a month",
    );
    expect(budgetChangeText({ ...line, kind: "ends", monthlyBefore: 850, monthlyAfter: 0 })).toBe(
      "No longer counted, £850 a month",
    );
    expect(
      budgetChangeText({ ...line, kind: "changes", monthlyBefore: 900, monthlyAfter: 950 }),
    ).toBe("£900 to £950 a month");
    expect(
      budgetChangeText({
        ...line,
        kind: "starts",
        monthlyBefore: 0,
        monthlyAfter: 0,
        notSet: true,
      }),
    ).toBe("Starts");
  });

  it("counts entries", () => {
    expect([entryCount(1), entryCount(3)]).toEqual(["1 entry", "3 entries"]);
  });
});
