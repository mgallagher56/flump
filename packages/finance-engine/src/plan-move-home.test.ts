import { describe, expect, it } from "vite-plus/test";
import { selectPayPage } from "./pay-page.js";
import { isHomeLine } from "./plan-draft-parts.js";
import { emptyPlanDraft, withHomeWay } from "./plan-drafts.js";
import {
  moveHomeChanges,
  moveHomeLoan,
  moveHomePayment,
  moveHomeTax,
  moveHomeUpFront,
} from "./plan-move-home.js";
import type { MoveHomeDraft } from "./plan-move-home.js";
import { planDraftProblems } from "./plan-starters.js";
import { MOVE_WORDS } from "./testing/moveWords.js";

const uk = selectPayPage({ profile: null, annualSalary: null, taxYear: "2026/27" });
const RENT = { ref: { entryId: "rent" }, name: "Rent" };

const opened = (over: Partial<MoveHomeDraft> = {}): MoveHomeDraft => {
  const draft = emptyPlanDraft("moveHome", uk);
  if (draft.starter !== "moveHome") {
    throw new Error("The wrong form opened.");
  }
  return { ...draft, ...over };
};
const buying = (over: Partial<MoveHomeDraft> = {}) =>
  opened({
    way: "buy",
    month: "2027-04",
    price: 300_000,
    deposit: 30_000,
    place: "ENGLAND_NI",
    firstTime: false,
    payBy: "rate",
    rate: 4.5,
    years: 25,
    costs: 3000,
    ...over,
  });
const problems = (draft: MoveHomeDraft) => planDraftProblems(draft, "2027-01");
const linesOf = (draft: MoveHomeDraft) => {
  let next = 0;
  return moveHomeChanges({ ...draft, month: "2027-04" }, () => `id${++next}`, MOVE_WORDS);
};

const homeLine = (category: string, isIncome = false) => isHomeLine({ category, isIncome });

describe("moving home", () => {
  it("can stop the home and its bills, and nothing else", () => {
    expect([homeLine("housing"), homeLine("bills")]).toEqual([true, true]);
    expect([homeLine("expenses"), homeLine("savings"), homeLine("housing", true)]).toEqual([
      false,
      false,
      false,
    ]);
  });

  it("opens with nothing picked or typed", () => {
    const { starter, lines, ukTax, ...rest } = opened();
    expect([starter, lines, ukTax]).toEqual(["moveHome", [], true]);
    expect(Object.values(rest).every((value) => value === null)).toBe(true);
    expect(problems(opened())).toEqual(["from", "homeWay"]);
  });

  it("to buy, works out the tax, the payment and what is paid up front", () => {
    const draft = buying();
    expect(moveHomeLoan(draft)).toBe(270_000);
    // 125,000 to 250,000 at 2% = 2,500; 250,000 to 300,000 at 5% = 2,500.
    expect(moveHomeTax(draft)?.taxGbp).toBe(5000);
    // r = 4.5% / 12 = 0.00375; 270,000 x r / (1 - (1 + r)^-300) = 1,500.75.
    expect(moveHomePayment(draft)).toBe(1500.75);
    // 30,000 + 5,000 + 3,000 = 38,000.
    expect(moveHomeUpFront(draft)).toBe(38_000);
    expect(problems(draft)).toEqual([]);
  });

  it("to buy, adds what stops, what is paid once and what starts", () => {
    const line = { kind: "add", frequency: "monthly", isIncome: false, startMonth: "2027-04" };
    const once = { ...line, endMonth: "2027-04", category: "expenses", isEssential: false };
    const onwards = { ...line, endMonth: null, isEssential: true };
    expect(linesOf(buying({ lines: [RENT], sale: 10_000, councilTax: 180, energy: 0 }))).toEqual([
      {
        id: "id1",
        kind: "stop",
        line: RENT.ref,
        lineName: "Rent",
        fromMonth: "2027-04",
        toMonth: null,
      },
      { ...once, id: "id2", name: "Deposit", amount: 30_000 },
      { ...once, id: "id3", name: "Tax ENGLAND_NI", amount: 5000 },
      { ...once, id: "id4", name: "Moving costs", amount: 3000 },
      {
        ...once,
        id: "id5",
        name: "Sale",
        amount: 10_000,
        category: "income",
        isIncome: true,
        isEssential: true,
      },
      { ...onwards, id: "id6", name: "Mortgage", amount: 1500.75, category: "housing" },
      { ...onwards, id: "id7", name: "Council tax", amount: 180, category: "bills" },
    ]);
  });

  it("asks about first-time buying only where the answer changes the tax", () => {
    expect(problems(buying({ firstTime: null }))).toEqual(["firstTime"]);
    expect(moveHomeTax(buying({ firstTime: null }))).toBeNull();
    expect(moveHomeUpFront(buying({ firstTime: null }))).toBeNull();
    // https://www.gov.uk/stamp-duty-land-tax/residential-property-rates: 0% to 300,000 for first-time buyers.
    expect(moveHomeTax(buying({ firstTime: true }))?.taxGbp).toBe(0);
    const wales = buying({ place: "WALES", firstTime: null });
    expect(problems(wales)).toEqual([]);
    // Wales: 225,000 to 300,000 at 6% = 4,500.
    expect(moveHomeTax(wales)?.taxGbp).toBe(4500);
  });

  it("takes a typed payment, and needs none when the deposit is the whole price", () => {
    expect(moveHomePayment(buying({ payBy: "payment", payment: 1400 }))).toBe(1400);
    expect(problems(buying({ payBy: "payment" }))).toEqual(["payment"]);
    const cash = buying({ deposit: 300_000, payBy: null });
    expect(problems(cash)).toEqual([]);
    expect(linesOf(cash).some((change) => "name" in change && change.name === "Mortgage")).toBe(
      false,
    );
  });

  it("names what is missing or wrong", () => {
    expect(problems(buying({ deposit: 300_001 }))).toEqual(["deposit"]);
    expect(problems(buying({ rate: 31, years: 2.5 }))).toEqual(["rate", "years"]);
    expect(problems(buying({ payBy: null }))).toEqual(["payBy"]);
    expect(problems(buying({ costs: -1, month: "2029-01" }))).toEqual(["from", "costs"]);
    expect(moveHomePayment(buying({ rate: 0, years: 25 }))).toBe(900);
  });

  it("outside the UK, takes the tax as typed and estimates none", () => {
    const abroad = buying({ ukTax: false, place: null, firstTime: null, tax: 7000 });
    expect(problems(abroad)).toEqual([]);
    expect(moveHomeTax(abroad)).toBeNull();
    expect(moveHomeUpFront(abroad)).toBe(40_000);
    expect(linesOf(abroad)).toContainEqual(
      expect.objectContaining({ name: "Tax typed", amount: 7000 }),
    );
    const noTax = buying({ ukTax: false, place: null });
    expect(moveHomeUpFront(noTax)).toBe(33_000);
    const draft = emptyPlanDraft("moveHome", null);
    expect(draft.starter === "moveHome" && draft.ukTax).toBe(false);
  });

  it("to rent, adds the rent and the deposit alone", () => {
    const renting = { ...withHomeWay(buying(), "rent"), rent: 1200, deposit: 1400 };
    expect(problems(renting)).toEqual([]);
    expect(moveHomeUpFront(renting)).toBe(4400);
    expect(linesOf(renting).map((change) => "name" in change && change.name)).toEqual([
      "Deposit",
      "Moving costs",
      "Rent",
    ]);
    expect(problems(withHomeWay(buying(), "rent"))).toEqual(["rent", "deposit"]);
  });
});
