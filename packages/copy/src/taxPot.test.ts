import type { TaxPot, TaxPotBill, TaxPotPayment } from "@flump/finance-engine/self-assessment";
import { describe, expect, it } from "vite-plus/test";
import {
  TAX_POT,
  taxPotAbout,
  taxPotBillLabel,
  taxPotBillNote,
  taxPotCaption,
  taxPotHeadings,
  taxPotNotes,
  taxPotOptions,
  taxPotPaymentLabel,
  taxPotPaymentLines,
  taxPotPaymentsLine,
} from "./taxPot.js";

const LAST_YEAR: TaxPotBill = {
  taxYear: "2025/26",
  bill: 3000,
  dueDate: "2027-01-31",
  counted: 1800,
  remaining: 1200,
  months: 1,
  monthly: 1200,
  paymentsOnAccount: {
    towards: "2026/27",
    amount: 1500,
    january: "2027-01-31",
    july: "2027-07-31",
  },
};
const THIS_YEAR: TaxPotBill = {
  taxYear: "2026/27",
  bill: 900,
  dueDate: "2028-01-31",
  counted: 0,
  remaining: 900,
  months: 13,
  monthly: 70,
  paymentsOnAccount: null,
};
const ACCOUNT = { id: "a", name: "Savings pot", counted: 1800 };

const POT: TaxPot = {
  bills: [LAST_YEAR, THIS_YEAR],
  payments: null,
  estimateYears: ["2025/26", "2026/27"],
  monthly: 1270,
  steps: [
    { monthly: 1270, until: "2027-01-31" },
    { monthly: 70, until: "2028-01-31" },
  ],
  account: ACCOUNT,
  covered: false,
  withoutEstimate: [],
  choices: [
    { id: "a", name: "Savings pot" },
    { id: "b", name: "Main" },
  ],
};

const PAYMENTS_LINE =
  "HMRC may also ask for £1,500 on 31 January 2027 and £1,500 on 31 July 2027. These are payments on account towards the 2026 to 2027 tax year. The monthly amount does not include them.";
const EARLIER_LINE =
  "HMRC may ask for £1,500 on 31 January 2027 and £1,500 on 31 July 2027. These are payments on account towards the 2026 to 2027 bill, before the due date shown for it. The monthly amount does not allow for these earlier dates.";
const PART_YEAR =
  "The estimate for the 2026 to 2027 tax year counts monthly records up to 5 April 2027 and other records only once entered. It changes as records are added.";
const WHOLE_BALANCE =
  "Flump counts the whole balance of Savings pot, at your share if it is joint. It cannot tell tax money from other money there.";

describe("the tax pot's words", () => {
  it("offers no account first, then each account", () => {
    expect(taxPotOptions(POT)).toEqual([
      { value: "", label: "No account chosen" },
      { value: "a", label: "Savings pot" },
      { value: "b", label: "Main" },
    ]);
  });

  it("says how the amount steps down as each bill falls due", () => {
    expect(taxPotCaption(POT)).toBe(
      "£1,270 a month until 31 January 2027, then £70 a month until 31 January 2028.",
    );
    expect(taxPotCaption({ ...POT, steps: [], monthly: 0 })).toBeNull();
  });

  it("states a covered pot as a fact, with no praise", () => {
    expect(taxPotCaption({ ...POT, steps: [], monthly: 0, covered: true })).toBe(
      "The counted balance of Savings pot is at or above the estimated bills shown here.",
    );
  });

  it("says what is counted towards a bill and what is left", () => {
    expect(taxPotBillLabel(LAST_YEAR)).toBe("2025/26 estimated bill");
    expect(taxPotBillNote(LAST_YEAR, ACCOUNT)).toBe(
      "Due 31 January 2027. £1,800 counted from Savings pot. £1,200 not yet in the pot, over 1 month.",
    );
  });

  it("names no account when none is chosen, and only the date for a £0 bill", () => {
    expect(taxPotBillNote(THIS_YEAR, null)).toBe(
      "Due 31 January 2028. £900 not yet in the pot, over 13 months.",
    );
    expect(taxPotBillNote({ ...THIS_YEAR, bill: 0, remaining: 0 }, ACCOUNT)).toBe(
      "Due 31 January 2028.",
    );
  });

  it("states payments on account only for a bill that expects them", () => {
    expect(taxPotPaymentsLine(LAST_YEAR, ["2025/26"])).toBe(PAYMENTS_LINE);
    expect(taxPotPaymentsLine(THIS_YEAR, ["2025/26", "2026/27"])).toBeNull();
  });

  it("says they come before the due date shown when the bill they are towards is listed too", () => {
    expect(taxPotPaymentsLine(LAST_YEAR, ["2025/26", "2026/27"])).toBe(EARLIER_LINE);
  });

  it("keeps in view what changes the amount, and the rest under About these figures", () => {
    expect(taxPotNotes(POT)).toEqual([EARLIER_LINE, TAX_POT.payments]);
    expect(taxPotAbout(POT, "2026/27")).toEqual([PART_YEAR, WHOLE_BALANCE]);
  });

  it("has nothing about the part year without its bill, or the balance without an account", () => {
    const pot = { ...POT, bills: [LAST_YEAR], estimateYears: ["2025/26"], account: null };
    expect(taxPotNotes(pot)).toEqual([PAYMENTS_LINE, TAX_POT.payments]);
    expect(taxPotAbout(pot, "2026/27")).toEqual([]);
  });

  it("says which years have no estimate, with the engine's own line for a refused one", () => {
    const withoutEstimate = [
      { taxYear: "2025/26", notice: null },
      { taxYear: "2026/27", notice: "No rates yet." },
    ];
    expect(
      taxPotNotes({ ...POT, bills: [], account: null, monthly: null, withoutEstimate }),
    ).toEqual(["There is no estimate for the 2025 to 2026 tax year yet.", "No rates yet."]);
    expect(
      taxPotNotes({
        ...POT,
        bills: [LAST_YEAR],
        account: null,
        withoutEstimate: withoutEstimate.slice(1),
      }).slice(0, 2),
    ).toEqual([
      "No rates yet.",
      "There is no estimate for the 2026 to 2027 tax year yet, so the monthly amount leaves that year out.",
    ]);
  });
});

describe("the tax pot's words with payments on account included", () => {
  const JANUARY: TaxPotPayment = {
    dueDate: "2028-01-31",
    amount: 2236,
    bill: { taxYear: "2026/27", amount: 3492, takenOff: 3002 },
    onAccount: { towards: "2027/28", amount: 1746, part: "first" },
    counted: 1800,
    remaining: 436,
    months: 13,
    monthly: 34,
  };
  const JULY: TaxPotPayment = {
    dueDate: "2028-07-31",
    amount: 1746,
    bill: null,
    onAccount: { towards: "2027/28", amount: 1746, part: "second" },
    counted: 0,
    remaining: 1746,
    months: 19,
    monthly: 92,
  };
  const payments: NonNullable<TaxPot["payments"]> = {
    list: [JANUARY, JULY],
    nothingTakenOff: [],
    notExpected: [],
    over: [],
    ahead: [],
    threshold: 1000,
  };
  const WITH: TaxPot = { ...POT, bills: [], payments, estimateYears: ["2025/26", "2026/27"] };
  const HALF =
    "Each payment on account is half of the estimated bill for the tax year before, to the nearest pound. HMRC works them out from your tax return, so its figures can differ.";
  const NOT_RECORDED =
    "Flump does not record payments to HMRC. Payments on account with a date that has passed are counted as paid at the amounts estimated here. Nothing else already paid is taken off.";

  it("names what the amount counts towards", () => {
    expect(taxPotHeadings(POT)).toEqual({
      intro: TAX_POT.intro,
      monthly: "Monthly amount to reach the bills",
      rows: "Bills still to come",
    });
    expect(taxPotHeadings(WITH)).toEqual({
      intro:
        "An estimate of the monthly amount that would bring one account up to your estimated Self Assessment payments by their due dates.",
      monthly: "Monthly amount to reach the payments",
      rows: "Payments still to come",
    });
    expect(taxPotCaption({ ...WITH, covered: true })).toBe(
      "The counted balance of Savings pot is at or above the estimated payments shown here.",
    );
  });

  it("says what each payment is made of, then what is counted", () => {
    expect(taxPotPaymentLabel(JANUARY)).toBe("Payment due 31 January 2028");
    expect(taxPotPaymentLines(JANUARY, ACCOUNT)).toEqual([
      "2026/27 estimated bill: £3,492",
      "Less payments on account towards 2026/27: £3,002",
      "First payment on account towards 2027/28: £1,746",
      "£1,800 counted from Savings pot. £436 not yet in the pot, over 13 months.",
    ]);
    expect(taxPotPaymentLines(JULY, null)).toEqual([
      "Second payment on account towards 2027/28: £1,746",
      "£1,746 not yet in the pot, over 19 months.",
    ]);
  });

  it("has no line for a £0 payment, and none that would be blank", () => {
    const none = { taxYear: "2026/27", amount: 0, takenOff: 0 };
    const zero = { ...JANUARY, amount: 0, bill: none, onAccount: null, counted: 0, remaining: 0 };
    expect(taxPotPaymentLines(zero, ACCOUNT)).toEqual([]);
  });

  it("states what is assumed, and nothing that does not apply", () => {
    expect(taxPotNotes(WITH)).toEqual([HALF, NOT_RECORDED]);
    expect(taxPotAbout(WITH, "2026/27")).toEqual([
      PART_YEAR,
      "HMRC does not usually ask for payments on account when the bill is under £1,000, or when more than 80% of the year's tax was taken at source.",
      WHOLE_BALANCE,
    ]);
  });

  it("says what is in the amount and what is not taken off, year by year", () => {
    const pot = {
      ...WITH,
      payments: {
        ...payments,
        ahead: ["2027/28"],
        nothingTakenOff: ["2025/26"],
        over: [{ taxYear: "2026/27", amount: 400 }],
      },
      withoutEstimate: [{ taxYear: "2027/28", notice: null }],
    };
    expect(taxPotNotes(pot)).toEqual([
      "There is no estimate for the 2027 to 2028 tax year yet, so the monthly amount leaves that year's bill out.",
      "The monthly amount counts the payments on account towards the 2027 to 2028 tax year that are still to come. That year's bill has no estimate yet and is not counted.",
      "There is no estimate for the 2024 to 2025 tax year, so no payments on account are taken off the 2025 to 2026 bill.",
      "Payments on account towards the 2026 to 2027 tax year are £400 more than its estimated bill. The £400 is not taken off any other payment here.",
      HALF,
      NOT_RECORDED,
    ]);
  });

  it("says when an estimate does not expect them, and nothing at all with no payment listed", () => {
    const bill = { taxYear: "2026/27", amount: 900, takenOff: 0 };
    const alone = { ...JANUARY, bill, onAccount: null };
    const pot = { ...WITH, payments: { ...payments, list: [alone], notExpected: ["2026/27"] } };
    expect(taxPotNotes(pot)).toEqual([
      "The estimate for the 2026 to 2027 tax year does not expect payments on account, so none are added towards the 2027 to 2028 tax year.",
      NOT_RECORDED,
    ]);
    expect(taxPotNotes({ ...WITH, monthly: null, payments: { ...payments, list: [] } })).toEqual(
      [],
    );
  });
});
