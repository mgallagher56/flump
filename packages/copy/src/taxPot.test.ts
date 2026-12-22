import type { TaxPot, TaxPotBill } from "@flump/finance-engine/self-assessment";
import { describe, expect, it } from "vite-plus/test";
import {
  TAX_POT,
  taxPotAbout,
  taxPotBillLabel,
  taxPotBillNote,
  taxPotCaption,
  taxPotNotes,
  taxPotOptions,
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
    const pot = { ...POT, bills: [LAST_YEAR], account: null };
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
