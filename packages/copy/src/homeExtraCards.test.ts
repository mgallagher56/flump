import { HOME_EXTRA_CARDS } from "@flump/api-contract";
import type { HomeExtraCard } from "@flump/api-contract";
import type { HomeExtraCardFigures } from "@flump/finance-engine/home-extra-cards";
import { describe, expect, it } from "vite-plus/test";
import { HOME_AREA_NAMES } from "./homeArrange.js";
import { HOME_EXTRA_CARD, homeAccountCardWords, homeExtraCardWords } from "./homeExtraCards.js";

const CARDS: Array<HomeExtraCardFigures> = [
  { key: "income", monthly: 2469, salary: 38_400, kept: 0.77 },
  { key: "leftOver", income: 2469, goingOut: 1997, saved: 300, leftOver: 172 },
  {
    key: "billsAhead",
    name: "Car insurance",
    amount: 612,
    month: "2027-02",
    isOneOff: false,
    others: 1,
    opensYearPlan: true,
    months: [
      { month: "2027-01", amount: 0 },
      { month: "2027-02", amount: 612 },
      { month: "2027-03", amount: 153 },
    ],
  },
  {
    key: "goals",
    name: "House deposit",
    saved: 8200,
    target: 12_000,
    percent: 68,
    others: [{ name: "Holiday", percent: 40 }],
  },
  {
    key: "nextDates",
    next: { kind: "selfAssessment", date: "2027-01-31", name: null, change: null, at: 0.1 },
    others: [{ kind: "budgetLine", date: "2027-06", name: "Phone", change: "ends", at: 0.5 }],
  },
  { key: "breathingRoom", months: 2.9, target: 4, covered: 0.72 },
  { key: "retirementIncome", age: 67, yearly: 23_400, target: 26_000, isAfterTax: true },
  { key: "workLog", waiting: 1180, unpaidInvoices: 2, notBilled: 420.5, hoursThisMonth: 31.5 },
  { key: "taxPot", bill: 840, dueDate: "2027-01-31", setAside: 520 },
  {
    key: "groupExpenses",
    currency: "GBP",
    owed: 64.5,
    owes: 0,
    groups: [
      { name: "Lisbon trip", balance: 52 },
      { name: "Flat 4", balance: 12.5 },
    ],
    leavesOutCurrency: false,
  },
  { key: "allowances", used: 2580, allowance: 20_000, taxYear: "2026/27" },
  { key: "savedPlan", id: "p", name: "four-day week", withPlan: 41, yours: 172 },
  { key: "business", name: "Acme", aYear: 180, aMonth: 15, costs: 2, owedBack: 25 },
];

const wordsOf = <Key extends HomeExtraCard>(
  key: Key,
  more: Partial<Extract<HomeExtraCardFigures, { key: Key }>> = {},
) => {
  const card = CARDS.find(
    (each): each is Extract<HomeExtraCardFigures, { key: Key }> => each.key === key,
  );
  if (!card) {
    throw new Error(`No example of ${key}`);
  }
  return homeExtraCardWords(Object.assign({}, card, more));
};

describe("the cards a person can add to Home", () => {
  it("has a name, a description and an area for each", () => {
    for (const key of HOME_EXTRA_CARDS) {
      expect(HOME_EXTRA_CARD[key].title).toBeTruthy();
      expect(HOME_AREA_NAMES[HOME_EXTRA_CARD[key].area]).toBeTruthy();
    }
    expect(CARDS.map(({ key }) => key)).toEqual([...HOME_EXTRA_CARDS]);
  });

  it("words every card", () => {
    expect(
      CARDS.map((card) => {
        const { label, figure, line } = homeExtraCardWords(card);
        return [label, figure, line];
      }),
    ).toEqual([
      ["Take-home pay each month", "£2,469", "From your £38,400 a year before tax."],
      ["Left over each month", "£172", "£2,469 comes in and £2,297 goes out or is saved."],
      [
        "Next yearly bill",
        "£612",
        "Car insurance is due in February 2027. 1 more bill is due that month.",
      ],
      ["House deposit", "£8,200", "Your goal is £12,000."],
      ["Next date", "31 Jan 2027", "Self Assessment payment date."],
      ["Your savings would cover", "3 months", "Your target is 4 months."],
      [
        "Yearly income at 67",
        "£23,400",
        "This is after income tax. Your target is £26,000 a year.",
      ],
      ["Waiting to be paid", "£1,180", "2 invoices are unpaid."],
      ["Set aside for 31 Jan 2027", "£520", "The estimated bill is £840."],
      ["You are owed", "£64.50", "This is across 2 groups."],
      ["ISA allowance used", "£2,580", "The limit is £20,000 for the 2026/27 tax year."],
      [
        "Left over each month with four-day week",
        "£41",
        "Without the plan you would have £172. Both are averages for the next 12 months.",
      ],
      ["Regular costs each year", "£180", "This is 2 costs for Acme."],
    ]);
  });

  it("marks tax and take-home pay as unverified, and what Flump works out ahead as an estimate", () => {
    const badges = Object.fromEntries(
      CARDS.flatMap((card) => {
        const { badge } = homeExtraCardWords(card);
        return badge ? [[card.key, badge]] : [];
      }),
    );
    expect(badges).toEqual({
      income: "unverified",
      breathingRoom: "estimate",
      retirementIncome: "estimate",
      taxPot: "unverified",
      allowances: "unverified",
      savedPlan: "estimate",
    });
  });

  it("says a shortfall as an amount, never with a minus", () => {
    expect(wordsOf("leftOver", { leftOver: -100 })).toMatchObject({
      label: "Short each month",
      figure: "£100",
    });
    expect(wordsOf("savedPlan", { withPlan: -30, yours: -5 })).toMatchObject({
      label: "Short each month with four-day week",
      figure: "£30",
      line: "Without the plan you would be short by £5. Both are averages for the next 12 months.",
    });
  });

  it("says what is owed both ways across groups", () => {
    expect(
      wordsOf("groupExpenses", {
        owes: 10.1,
        groups: [
          { name: "Lisbon", balance: 64.5 },
          { name: "Porto", balance: -10.1 },
        ],
      }),
    ).toMatchObject({
      line: "This is across 1 group. You owe £10.10 in others.",
      rows: [
        { label: "Lisbon", value: "£64.50" },
        { label: "Porto", value: "You owe £10.10" },
      ],
    });
    expect(wordsOf("groupExpenses", { owed: 0, owes: 5 })).toMatchObject({
      label: "You owe",
      figure: "£5",
    });
    expect(wordsOf("groupExpenses", { leavesOutCurrency: true }).line).toBe(
      "This is across 2 groups. Groups in another currency are not counted.",
    );
  });

  it("asks for the tax pot's account, and links bills to Budget while the year plan is closed", () => {
    expect(wordsOf("taxPot", { setAside: null })).toMatchObject({
      label: "Estimated bill for 31 Jan 2027",
      figure: "£840",
      line: "Choose the account you keep it in on Self Assessment.",
      drawing: null,
    });
    expect(wordsOf("billsAhead", { opensYearPlan: false }).link.page).toBe("budget");
  });

  it("draws the bill's month against the tallest month", () => {
    expect(wordsOf("billsAhead").drawing).toEqual({
      kind: "months",
      bars: [0, 1, 0.25],
      marked: 1,
      summary:
        "Yearly and one-off bills in the next 12 months: £612 in February 2027; £153 in March 2027.",
    });
  });
});

describe("a card for one account", () => {
  const account = {
    key: "account" as const,
    accountId: "a",
    name: "Easy access",
    balance: 4280,
    owed: false,
    months: [
      { month: "2026-10", value: 4000 },
      { month: "2026-11", value: 4160 },
      { month: "2026-12", value: 4280 },
    ],
    hasHistory: true,
  };

  it("says how it has changed since the month before", () => {
    expect(homeAccountCardWords(account)).toMatchObject({
      title: "Easy access",
      label: "Balance",
      figure: "£4,280",
      line: "£120 more than in November 2026.",
    });
    expect(homeAccountCardWords({ ...account, owed: true, balance: 4000 })).toMatchObject({
      label: "Owed",
      line: "£160 less than in November 2026.",
    });
  });

  it("says what its line shows, and that the scale is fitted to it", () => {
    const { drawing } = homeAccountCardWords(account);
    expect(drawing).toMatchObject({
      kind: "line",
      summary:
        "Easy access from £4,000 in October 2026 to £4,280 now. The scale does not start at zero.",
      months: { first: "Oct 2026", last: "Now" },
    });
    expect(drawing?.kind === "line" && drawing.points.at(0)).toBe(0);
  });

  it("draws no line from a single month", () => {
    expect(homeAccountCardWords({ ...account, months: [] }).drawing).toBeNull();
    expect(homeAccountCardWords({ ...account, months: [], hasHistory: false }).line).toBe(
      "This is the balance you last saved.",
    );
  });
});
