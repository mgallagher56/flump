import { EXCHANGE_RATE_CURRENCIES } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import {
  deletePaymentLabel,
  deletePaymentTitle,
  deleteTitle,
  editCostLabel,
  editPersonLabel,
  endAccessLabel,
  endAccessTitle,
  groupTotalLine,
  guestJoinLine,
  joinGroupTitle,
  leaveGroupTitle,
  lookingAsLine,
  markPaidLabel,
  originalLine,
  partLabel,
  percentageLabel,
  paymentRecordedLine,
  personFieldLabel,
  putBackLabel,
  rateLabel,
  removePersonLabel,
  removePersonTitle,
  splitShareText,
  yourCostLine,
  yourPartLine,
  readPrice,
  SPLIT_COST_FORM,
  joinRefusedLine,
  splitRefusedLine,
  SPLIT_JOIN,
  splitPersonName,
  SPLIT_REFUSED,
  SPLIT_PERSON_IN_USE,
  SPLIT_PAYMENT_RECORDED,
  SPLIT_GROUP_REFUSED,
  moneyIn,
  groupBalanceWord,
  amountProblem,
  activityLine,
  costCount,
  paidByLine,
  paidLine,
  paysLine,
  peopleCount,
  rateHint,
  rateNews,
  SPLIT_CURRENCIES,
  splitCurrencyOptions,
  splitProblemLine,
} from "./splitCosts.js";

const money = (amount: number) => `£${amount.toFixed(2)}`;

describe("the Group expenses words", () => {
  it("counts people and costs, one and many", () => {
    expect([peopleCount(1), peopleCount(4)]).toEqual(["1 person", "4 people"]);
    expect([costCount(0), costCount(1), costCount(1200)]).toEqual([
      "0 costs",
      "1 cost",
      "1,200 costs",
    ]);
  });

  it("speaks to the reader about their own payments", () => {
    expect(paidByLine("Sam", true)).toBe("paid by you");
    expect(paidByLine("Sam", false)).toBe("paid by Sam");
    expect(paysLine("Sam", "Priya", "from")).toBe("You pay Priya");
    expect(paysLine("Priya", "Sam", "to")).toBe("Priya pays you");
    expect(paysLine("Tom", "Priya", null)).toBe("Tom pays Priya");
    expect(paidLine("Sam", "Priya", "from")).toBe("You paid Priya");
    expect(paidLine("Priya", "Sam", "to")).toBe("Priya paid you");
    expect(paidLine("Tom", "Priya", null)).toBe("Tom paid Priya");
  });

  it("says why a cost cannot be split yet", () => {
    expect(splitProblemLine({ code: "total", left: 3 }, money)).toBe(
      "£3.00 is still to be shared out.",
    );
    expect(splitProblemLine({ code: "total", left: -1.5 }, money)).toBe(
      "That is £1.50 more than the cost.",
    );
    expect(splitProblemLine({ code: "percentages", total: 99 }, money)).toBe(
      "1% of the cost is still to be shared out.",
    );
    expect(splitProblemLine({ code: "percentages", total: 101 }, money)).toBe(
      "That adds up to 101%. It needs to be 100%.",
    );
    expect(splitProblemLine({ code: "nobody" }, money)).toBe("Choose at least one person.");
  });

  it("writes one line for each kind of activity", () => {
    const line = {
      by: "Sam",
      person: "Tom",
      what: "Dinner",
      money: "£50.00",
      changed: ["amount", "paidBy", "split"] as const,
    };
    const lines = (
      [
        "personAdded",
        "personLeft",
        "costAdded",
        "costChanged",
        "costDeleted",
        "costRestored",
        "paymentAdded",
        "paymentDeleted",
      ] as const
    ).map((kind) => activityLine({ ...line, kind }));
    expect(lines).toEqual([
      "Sam added Tom",
      "Tom left the group",
      "Sam added Dinner, £50.00",
      "Sam changed the amount, who paid and the split of Dinner. It was £50.00",
      "Sam deleted Dinner, £50.00",
      "Sam put back Dinner, £50.00",
      "Sam recorded a payment of £50.00",
      "Sam deleted a payment of £50.00",
    ]);
  });

  it("offers each currency once, and keeps one that is not on the list", () => {
    expect(new Set(SPLIT_CURRENCIES.map((c) => c.code)).size).toBe(SPLIT_CURRENCIES.length);
    // The server looks up a rate for exactly these.
    expect(new Set(SPLIT_CURRENCIES.map((c) => c.code))).toEqual(new Set(EXCHANGE_RATE_CURRENCIES));
    expect(splitCurrencyOptions("GBP")).toHaveLength(SPLIT_CURRENCIES.length);
    expect(splitCurrencyOptions("XOF")[0]).toEqual({ value: "XOF", label: "XOF" });
  });
});

describe("the lines worked out from a figure or an answer", () => {
  it("says what a cost comes to, and where a rate nobody typed came from", () => {
    const day = { from: "day", rate: 1.16, day: "2026-12-18" } as const;
    const last = { from: "last", rate: 1.16 } as const;
    const typed = { from: "typed", rate: 1.2 } as const;
    const looking = { from: "looking", rate: null } as const;
    const nowhere = { from: "nowhere", rate: null } as const;
    const source = "the rate for 18 Dec 2026 from frankfurter.dev";
    expect(rateHint(day, "£25.00")).toBe(`That is £25.00, at ${source}.`);
    expect(rateHint(day, null)).toBe(`This is ${source}.`);
    expect(rateHint(last, "£25.00")).toBe("That is £25.00, at the last rate used in this group.");
    expect(rateHint(typed, "£25.00")).toBe("That is £25.00.");
    expect(rateHint(typed, null)).toBeUndefined();
    expect(rateHint(looking, null)).toBe("Looking up the rate for that day.");
    expect(rateHint(nowhere, null)).toBe("Flump could not find a rate, so enter yours.");
    const label = "EUR for 1 GBP";
    expect(rateNews(day, label)).toBe(`EUR for 1 GBP: 1.16, ${source}.`);
    expect(rateNews(last, label)).toBe("EUR for 1 GBP: 1.16, the last rate used in this group.");
    expect(rateNews(nowhere, label)).toBe("Flump could not find a rate, so enter yours.");
    expect([typed, looking].map((o) => rateNews(o, label))).toEqual(["", ""]);
  });

  it("writes pennies in the group's own currency", () => {
    expect(moneyIn("GBP")(35)).toBe("£35.00");
    expect(moneyIn("EUR")(1234.5)).toBe("€1,234.50");
  });

  it("calls a person by their name, or a former member once it is gone", () => {
    expect(splitPersonName({ name: "Tom" })).toBe("Tom");
    expect(splitPersonName({ name: null })).toBe("Former member");
    expect(splitPersonName(undefined)).toBe("Former member");
  });

  it("puts a word to a group's figure", () => {
    expect(groupBalanceWord(35, 2)).toBe("You are owed");
    expect(groupBalanceWord(-5, 2)).toBe("You owe");
    expect(groupBalanceWord(0, 2)).toBe("Settled");
    expect(groupBalanceWord(0, 0)).toBe("No costs yet");
  });

  it("asks for a whole number of pennies above zero and below the limit", () => {
    expect(amountProblem(0.01)).toBeUndefined();
    expect(amountProblem(9_999_999_999.99)).toBeUndefined();
    for (const wrong of [null, 0, -1, 1.005]) {
      expect(amountProblem(wrong)).toBe("Enter an amount above zero, such as 12.50.");
    }
    expect(amountProblem(10_000_000_000)).toBe("Enter an amount below 10,000,000,000.");
  });

  it("says why a save was refused in words that fit it", () => {
    expect(splitRefusedLine("create-group", 409)).toBe(SPLIT_GROUP_REFUSED);
    expect(splitRefusedLine("remove-person", 409)).toBe(SPLIT_PERSON_IN_USE);
    expect(splitRefusedLine("add-payment", 409)).toBe(SPLIT_PAYMENT_RECORDED);
    // Any other answer, or any other change, has the plain line.
    expect(splitRefusedLine("remove-person", 404)).toBe(SPLIT_REFUSED);
    expect(splitRefusedLine("add-payment", 400)).toBe(SPLIT_REFUSED);
    expect(splitRefusedLine("add-cost", 409)).toBe(SPLIT_REFUSED);
    expect(splitRefusedLine(undefined, 400)).toBe(SPLIT_REFUSED);
  });

  it("says why joining a group was refused", () => {
    expect(joinRefusedLine(409, "split_group_limit")).toBe(SPLIT_JOIN.full);
    expect(joinRefusedLine(409, undefined)).toBe(SPLIT_JOIN.taken);
    expect(joinRefusedLine(429, undefined)).toBe(SPLIT_JOIN.busy);
    expect(joinRefusedLine(503, undefined)).toBe(SPLIT_JOIN.busy);
    expect(joinRefusedLine(404, undefined)).toBe(SPLIT_JOIN.refused);
  });
});

describe("the name on each control and question", () => {
  it.each([
    ["personFieldLabel", personFieldLabel(2), "Name of person 2"],
    ["removePersonLabel", removePersonLabel(2), "Remove person 2"],
    ["percentageLabel", percentageLabel("Priya"), "Percentage for Priya"],
    ["partLabel", partLabel("Priya"), "Amount for Priya"],
    ["editPersonLabel", editPersonLabel("Priya"), "Edit Priya"],
    ["editCostLabel", editCostLabel("Dinner"), "Edit Dinner"],
    ["markPaidLabel", markPaidLabel("Tom pays Priya"), "Mark as paid: Tom pays Priya"],
    ["putBackLabel", putBackLabel("Dinner"), "Put it back: Dinner"],
    ["endAccessLabel", endAccessLabel("Priya"), "End access: Priya"],
    ["deletePaymentLabel", deletePaymentLabel("Tom paid you"), "Delete payment: Tom paid you"],
    ["rateLabel", rateLabel("EUR", "GBP"), "EUR for 1 GBP"],
    ["endAccessTitle", endAccessTitle("Priya"), "End Priya's access?"],
    ["joinGroupTitle", joinGroupTitle("Lisbon", "Priya"), "Join Lisbon as Priya?"],
    ["leaveGroupTitle", leaveGroupTitle("Lisbon"), "Leave Lisbon?"],
    ["deleteTitle", deleteTitle("Dinner"), "Delete Dinner?"],
    ["deletePaymentTitle", deletePaymentTitle("£5.00"), "Delete this payment of £5.00?"],
    ["removePersonTitle", removePersonTitle("Priya"), "Remove Priya?"],
  ])("%s says which one it is", (_name, said, expected) => {
    expect(said).toBe(expected);
  });

  it("writes each money line with the amount it is given", () => {
    expect(yourCostLine("£152.73")).toBe("Your cost is £152.73.");
    expect(groupTotalLine("£600.00")).toBe("£600.00 in all");
    expect(yourPartLine("£20.00")).toBe("Your part £20.00");
    expect(originalLine("€58.00")).toBe("paid as €58.00");
    expect(paymentRecordedLine("£5.00")).toBe("Payment of £5.00 recorded");
  });

  it("speaks to someone who opened the link", () => {
    expect(lookingAsLine("Priya")).toBe("You are looking at this as Priya.");
    expect(guestJoinLine("Priya")).toBe(
      "Join as Priya with a free Flump account, and add or change costs yourself.",
    );
    expect(splitShareText("Lisbon")).toBe("Our shared costs for Lisbon");
  });
});

describe("reading a typed price", () => {
  const typed = {
    ownCurrency: "GBP",
    currency: "GBP",
    asked: 58,
    byRate: true,
    rate: null,
    charged: null,
  };

  it("takes an amount in your own currency as it is", () => {
    expect(readPrice(typed)).toMatchObject({
      abroad: false,
      amount: 58,
      original: null,
      ready: true,
    });
  });

  it("asks for a rate once there is an amount to convert, and not while it looks one up", () => {
    const abroad = { ...typed, currency: "EUR" };
    expect(readPrice(abroad)).toMatchObject({
      ready: false,
      lines: { rate: SPLIT_COST_FORM.rateMissing },
    });
    expect(readPrice({ ...abroad, isLooking: true })).toMatchObject({
      ready: false,
      isLooking: true,
      lines: { rate: undefined },
    });
    expect(readPrice({ ...abroad, asked: null }).lines).toEqual({
      asked: SPLIT_COST_FORM.amountMissing,
      rate: undefined,
      charged: undefined,
    });
  });

  it("keeps what was paid beside what the bank took", () => {
    const charged = { ...typed, currency: "EUR", byRate: false, charged: 50.25 };
    expect(readPrice(charged)).toMatchObject({
      amount: 50.25,
      original: { amount: 58, currency: "EUR", rate: null },
      ready: true,
    });
    expect(readPrice({ ...charged, charged: null }).lines.charged).toBe(
      SPLIT_COST_FORM.amountMissing,
    );
  });

  it("lets an amount that can be left out be empty", () => {
    expect(readPrice({ ...typed, asked: null, optional: true })).toMatchObject({
      amount: null,
      ready: true,
    });
  });
});
