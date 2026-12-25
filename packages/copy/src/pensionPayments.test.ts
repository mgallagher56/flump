import type { PensionPaymentsNote } from "@flump/finance-engine/self-assessment";
import { describe, expect, it } from "vite-plus/test";
import { pensionPaymentLines, pensionTopUpLine } from "./pensionPayments.js";
import { repaymentLine, taperSentence } from "./selfAssessment.js";

const note = (over: Partial<PensionPaymentsNote> = {}): PensionPaymentsNote => ({
  paid: 8000,
  withTopUp: 10_000,
  limit: 60_000,
  relieved: 10_000,
  topUp: 2000,
  extraRelief: 1946,
  allowanceWithout: 12_570,
  allowanceAfter: null,
  overLimit: false,
  basicAmount: 3600,
  annualAllowance: null,
  towardsAllowance: 10_000,
  ...over,
});

describe("pension payment words", () => {
  it("say what the provider adds, with pence only when there are some", () => {
    expect(pensionTopUpLine(8000, 10_000)).toBe(
      "If this payment gets tax relief, your provider adds £2,000, so £10,000 goes into your pension.",
    );
    expect(pensionTopUpLine(125.5, 156.88)).toBe(
      "If this payment gets tax relief, your provider adds £31.38, so £156.88 goes into your pension.",
    );
  });

  it("say what was paid in the workings, and leave it to the figures on the page", () => {
    expect(pensionPaymentLines(note())).toEqual([
      "You paid £8,000 into your pension and the provider added £2,000 in tax relief.",
    ]);
    expect(pensionPaymentLines(note(), "page")).toEqual([]);
  });

  it("say when the Personal Allowance changes, and when there is no extra relief", () => {
    expect(pensionPaymentLines(note({ allowanceWithout: 7570, allowanceAfter: 12_570 }))).toContain(
      "After this relief the Personal Allowance is £12,570 rather than £7,570.",
    );
    expect(pensionPaymentLines(note({ extraRelief: 0 }), "page")).toEqual([
      "This estimate has no extra relief, because none of your income is taxed at the higher rate or above.",
    ]);
  });

  it("say what is counted over the limit, in place of what was paid", () => {
    expect(
      pensionPaymentLines(
        note({ paid: 24_000, withTopUp: 30_000, relieved: 20_000, overLimit: true }),
      ),
    ).toEqual([
      "Tax relief is given on pension payments up to your earnings for the year, or £3,600 if that is more. Your payments come to £30,000 with the top-up, and this estimate counts £20,000. Earnings are pay and self-employed profit, not rent, interest or dividends.",
    ]);
  });

  it("say when the payments pass the standard annual allowance", () => {
    expect(
      pensionPaymentLines(note({ annualAllowance: 60_000, towardsAllowance: 75_000 }), "page"),
    ).toEqual([
      "Pension payments in this estimate come to £75,000 with the top-up. The standard annual allowance is £60,000. This estimate does not work out an annual allowance charge.",
    ]);
  });

  it("name what a repayment comes from", () => {
    expect(repaymentLine(1810, "pensionRelief")).toBe(
      "The extra tax relief on your pension payments is more than the rest of the bill. This estimate expects £1,810 of PAYE tax to be repaid.",
    );
    expect(repaymentLine(50)).toContain("The mortgage interest credit");
  });

  it("say the taper reads income after pension payments", () => {
    expect(
      taperSentence({ kind: "approaching", totalIncome: 95_000, afterPensionPayments: true }),
    ).toBe(
      "Total income less pension payments and their top-up in this estimate is £95,000. The Personal Allowance reduces above £100,000.",
    );
  });
});
