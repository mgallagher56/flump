import { describe, expect, it } from "vite-plus/test";
import {
  accountLinkNote,
  addSavedFigure,
  addToLabel,
  budgetChangeText,
  budgetDatesText,
  categoryLabel,
  deleteMessage,
  deleteTitle,
  entryCount,
  HOUSING_FORM,
  housingFormWords,
  housingTenureLabel,
  linkedSourceText,
  moneyLastsSummary,
  openPage,
  optionHint,
  perFrequency,
  runwayAnnouncement,
  runwayResultSpoken,
  runwaySummaryKept,
  runwaySummaryModified,
  runwaySummarySaved,
  savedFigureNote,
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
    expect(moneyLastsSummary("about 5 months")).toBe("Breathing room: about 5 months.");
    expect(runwaySummarySaved(4500, 1675)).toBe(
      "Starting from your savings of £4,500 and essentials of £1,675 a month.",
    );
    expect(runwaySummaryKept(4500, 475)).toBe(
      "Starting from your savings of £4,500 and £475 a month drawn from them.",
    );
    expect(runwaySummaryModified("about 2 months")).toBe(
      "Your illustration: Breathing room, about 2 months.",
    );
    expect(runwayAnnouncement("about 2 months")).toBe("Breathing room, about 2 months");
    expect(
      runwayResultSpoken("About 2 months", 4500, {
        label: "Essential spending a month",
        amount: 1675,
      }),
    ).toBe(
      "Breathing room in this illustration, About 2 months, Money to draw on £4,500, Essential spending a month £1,675",
    );
    expect(optionHint(8200, false)).toBe("£8,200");
    expect(optionHint(150, true)).toBe("£150 a month");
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

  it.each([
    [
      { link: "take_home", kind: null, paymentEstimated: false },
      "Your take-home pay of £950 from Profile is not in this budget yet.",
      "Add your take-home pay of £950",
    ],
    [
      { link: "housing", kind: "rent", paymentEstimated: false },
      "Your rent of £950 from your housing details is not in this budget yet.",
      "Add your rent of £950",
    ],
    [
      { link: "housing", kind: "mortgage", paymentEstimated: false },
      "Your mortgage payment of £950 from your saved details is not in this budget yet.",
      "Add your mortgage payment of £950",
    ],
    [
      { link: "housing", kind: "mortgage", paymentEstimated: true },
      "Your mortgage payment of about £950 is not in this budget yet.",
      "Add your mortgage payment of about £950",
    ],
    [
      { link: "housing", kind: "household", paymentEstimated: false },
      "Your household contribution of £950 from your housing details is not in this budget yet.",
      "Add your household contribution of £950",
    ],
  ] as const)("offers a saved figure that is not in the budget: %o", (offer, note, button) => {
    expect(savedFigureNote(offer).join("£950")).toBe(note);
    expect(addSavedFigure(offer, "£950")).toBe(button);
  });

  it("names the page that holds the person's pay on the phone", () => {
    const offer = { link: "take_home", kind: null, paymentEstimated: false } as const;
    expect(savedFigureNote(offer, "Income").join("£950")).toBe(
      "Your take-home pay of £950 from Income is not in this budget yet.",
    );
  });

  it("offers to link an entry to the account it matches", () => {
    expect(accountLinkNote({ accountName: "Car loan", link: "debt" }).join("£150")).toBe(
      "This matches the monthly payment of £150 a month on Car loan. Link it and it changes when the account does.",
    );
  });

  it("asks for the housing payment kept in the housing details, by how the person pays", () => {
    expect(housingFormWords("mortgage", true)).toBeNull();
    expect(housingFormWords("own_outright", false)).toBeNull();
    expect(housingFormWords("renting", false)).toMatchObject({
      action: "Edit your rent",
      field: "Rent each month",
      allowZero: false,
    });
    expect(housingFormWords(null, true)?.action).toBe("Edit your rent");
    expect(housingFormWords(null, false)?.action).toBe("Add your rent");
    expect(housingFormWords("living_with_family", false)).toMatchObject({
      action: "Edit what you pay",
      field: "What you pay each month",
      allowZero: true,
    });
    expect(HOUSING_FORM.amountProblem(true)).toBe("Enter an amount. £0 is fine.");
    expect(HOUSING_FORM.amountProblem(false)).toBe("Enter an amount more than £0.");
  });

  it("names the add button, the opened page and the frequency", () => {
    expect(addToLabel("bills")).toBe("Add to bills");
    expect(addToLabel("income")).toBe("Add income");
    expect(openPage("mortgage page")).toBe("open the mortgage page");
    expect(perFrequency("monthly")).toBe("a month");
    expect(perFrequency("annual")).toBe("a year");
    expect(perFrequency("weekly")).toBe("a week");
    expect(perFrequency("annual", true)).toBe("once");
  });

  it("asks before deleting and says what goes", () => {
    expect(deleteTitle("Rent")).toBe("Delete Rent?");
    expect(deleteMessage("Rent", 950, "monthly")).toBe(
      "Rent, £950 a month, will be deleted from your budget. This cannot be undone.",
    );
    expect(deleteMessage("Rent", null, "monthly")).toBe(
      "Rent will be deleted from your budget. This cannot be undone.",
    );
    expect(deleteMessage("Insurance", 360, "annual")).toBe(
      "Insurance, £360 a year, will be deleted from your budget. This cannot be undone.",
    );
    expect(deleteMessage("Boiler", 2400, "annual", true)).toBe(
      "Boiler, £2,400 once, will be deleted from your budget. This cannot be undone.",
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
      "Starts at £850 a month",
    );
    expect(budgetChangeText({ ...line, kind: "ends", monthlyBefore: 850, monthlyAfter: 0 })).toBe(
      "£850 a month is no longer counted",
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

  it("says the months a yearly line is paid in, before its dates", () => {
    const yearly = { frequency: "annual" };
    expect(budgetDatesText({ ...yearly, dueMonths: [] }, "2027-01")).toBeUndefined();
    expect(budgetDatesText({ ...yearly, dueMonths: [3] }, "2027-01")).toBe("Paid in March.");
    expect(
      budgetDatesText({ ...yearly, dueMonths: [3, 6, 9], endMonth: "2027-12" }, "2027-01"),
    ).toBe("Paid in March, June and September. Ends December 2027.");
  });

  it("says when a one-off is set aside from and due, and when money in arrives", () => {
    const boiler = {
      frequency: "annual",
      oneOff: true,
      startMonth: "2027-01",
      endMonth: "2027-08",
    };
    expect(budgetDatesText(boiler, "2026-12")).toBe(
      "Set aside from January 2027. Due August 2027.",
    );
    expect(budgetDatesText(boiler, "2027-08")).toBe(
      "Set aside from January 2027. Due August 2027.",
    );
    expect(budgetDatesText(boiler, "2027-09")).toBe(
      "Set aside from January 2027. Was due August 2027.",
    );
    const oneMonth = { ...boiler, startMonth: "2027-08" };
    expect(budgetDatesText(oneMonth, "2027-01")).toBe("Due August 2027.");
    expect(budgetDatesText({ ...oneMonth, isIncome: true }, "2027-08")).toBe(
      "Arrives August 2027.",
    );
    expect(budgetDatesText({ ...oneMonth, isIncome: true }, "2027-09")).toBe(
      "Arrived August 2027.",
    );
  });

  it("says what a one-off does in what changes next, in its own words", () => {
    const line = { id: "b", name: "Boiler", isIncome: false, notSet: false };
    const oneOff = { month: "2027-08", amount: 2400 };
    const starts = { ...line, oneOff, kind: "starts" as const, monthlyBefore: 0 };
    const ends = { ...line, oneOff, kind: "ends" as const, monthlyAfter: 0 };
    expect(budgetChangeText({ ...starts, monthlyAfter: 300 })).toBe(
      "£300 a month is set aside from this month",
    );
    expect(budgetChangeText({ ...ends, monthlyBefore: 300 })).toBe(
      "Due August 2027, so £300 a month is no longer set aside",
    );
    expect(budgetChangeText({ ...starts, monthlyAfter: 2400 })).toBe("£2,400 is due this month");
    expect(budgetChangeText({ ...starts, monthlyAfter: 2400, isIncome: true })).toBe(
      "£2,400 arrives this month",
    );
    expect(budgetChangeText({ ...ends, monthlyBefore: 2400 })).toBe("Only counted in August 2027");
  });

  it("counts entries", () => {
    expect([entryCount(1), entryCount(3)]).toEqual(["1 entry", "3 entries"]);
  });
});
