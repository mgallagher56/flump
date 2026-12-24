import { checkMtdQualifyingIncome } from "@flump/finance-engine";
import { getCategoriesForSource } from "@flump/finance-engine/self-assessment";
import { describe, expect, it } from "vite-plus/test";
import {
  addableEstimateFact,
  allowanceLine,
  carriedForwardLine,
  CATEGORY_SHORT_LABEL,
  categoryHint,
  categoryShortLabel,
  deleteAllRecordsFor,
  deleteTitle,
  dueOn,
  mtdNoticeCopy,
  noRecordsFor,
  noticeLead,
  otherDatesHeading,
  paymentPlanLabel,
  paymentPlanReason,
  RECEIPT,
  receiptTitle,
  recordCount,
  recordDateRangeError,
  recordTypeCounts,
  rentalShareLine,
  repaymentLine,
  roundingLine,
  savedSalaryLine,
  sourceRecordsFor,
  taperSentence,
  untilDate,
  workingsTitle,
} from "./selfAssessment.js";

describe("Self Assessment words", () => {
  it("every category the engine offers has a short name, so none falls back to the long one", () => {
    for (const source of ["self-employed", "rental", "savings", "paye"] as const) {
      for (const category of getCategoriesForSource(source)) {
        expect(Object.keys(CATEGORY_SHORT_LABEL)).toContain(category.id);
      }
    }
  });

  it("a category id no list holds reads as the engine's own name", () => {
    expect(categoryShortLabel({ id: "office_costs", name: "Long HMRC name" })).toBe(
      "Office, phone and internet",
    );
    expect(categoryShortLabel({ id: "consulting", name: "Consulting" })).toBe("Consulting");
  });
});

const of = (income: number, expenses: number) => [
  ...Array.from({ length: income }, () => ({ type: "income" as const })),
  ...Array.from({ length: expenses }, () => ({ type: "expense" as const })),
];

describe("recordTypeCounts", () => {
  it("says what a group holds as web's heading does: income first, a type with none left out", () => {
    expect(recordTypeCounts(of(3, 1))).toBe("3 income, 1 expense");
    expect(recordTypeCounts(of(1, 5))).toBe("1 income, 5 expenses");
    expect(recordTypeCounts(of(2, 0))).toBe("2 income");
    expect(recordTypeCounts(of(0, 2))).toBe("2 expenses");
    expect(recordTypeCounts(of(1200, 0))).toBe("1,200 income");
  });
});

const UNVERIFIED =
  "Unverified estimate. These tax figures have not yet been checked and signed off. Check them with HMRC before you rely on them.";

describe("Self Assessment sentences", () => {
  it("which allowance replaced the recorded expenses", () => {
    expect(allowanceLine({ trading: true, property: true })).toBe(
      "The estimate uses the trading and property allowances, which are more than the expenses you recorded.",
    );
    expect(allowanceLine({ trading: true, property: false })).toBe(
      "The estimate uses the trading allowance, which is more than the expenses you recorded.",
    );
    expect(allowanceLine({ trading: false, property: true })).toBe(
      "The estimate uses the property allowance, which is more than the expenses you recorded.",
    );
    expect(allowanceLine({ trading: false, property: false })).toBeNull();
  });

  it("the first missing fact a person can add", () => {
    expect(addableEstimateFact(["taxRegion", "selfEmploymentRecords", "annualSalary"])).toBe(
      "selfEmploymentRecords",
    );
    expect(addableEstimateFact(["annualSalary"])).toBe("annualSalary");
    expect(addableEstimateFact(["taxRegion"])).toBeNull();
    expect(addableEstimateFact(null)).toBeNull();
  });

  it("the workings' lines", () => {
    expect(savedSalaryLine(null)).toBe(
      "The salary your employer pays through PAYE: not saved. The estimate reads it from your pay details.",
    );
    expect(savedSalaryLine(32_000)).toBe(
      "The salary your employer pays through PAYE: £32,000 a year before tax. The estimate reads it from your pay details.",
    );
    expect(workingsTitle("2026/27")).toBe("Workings for 2026/27");
    expect(roundingLine(1001, 1000)).toBe(
      "Each amount is rounded to the nearest pound, so the tax lines add up to £1,001 rather than £1,000.",
    );
    expect(repaymentLine(250)).toBe(
      "The mortgage interest credit is more than the tax on your rent, so this estimate expects £250 of PAYE tax to be repaid.",
    );
    expect(carriedForwardLine(1570)).toBe(
      "£1,570 of mortgage interest could not be used this year. It carries forward to next year.",
    );
    expect(rentalShareLine("Flat", 33.333)).toBe("Flat. Your share: 33.33%, from Accounts");
  });

  it("the Personal Allowance taper line, in the band, approaching it and with none", () => {
    expect(taperSentence({ kind: "in-band", totalIncome: 110_000 })).toBe(
      "Total income in this estimate is £110,000, in the £100,000 to £125,140 band where the Personal Allowance reduces.",
    );
    expect(taperSentence({ kind: "approaching", totalIncome: 130_000 })).toBe(
      "Total income in this estimate is £130,000. The Personal Allowance reduces above £100,000.",
    );
    expect(taperSentence(null)).toBeNull();
  });

  it("dates, and one that cannot be read", () => {
    expect(dueOn("2028-01-31")).toBe("Due 31 January 2028");
    expect(dueOn("2028-07-01")).toBe("Due 1 July 2028");
    expect(dueOn("31/01/2028")).toBe("Due Not set");
    expect(dueOn("2028-13-01")).toBe("Due Not set");
    expect(untilDate("5 Apr 2027")).toBe(", until 5 Apr 2027");
    expect(recordDateRangeError(2020, 2028)).toBe(
      "Enter a date between 6 April 2020 and 5 April 2028.",
    );
  });

  it("the headings and titles of records", () => {
    expect(recordCount(1)).toBe("1 record");
    expect(recordCount(0)).toBe("0 records");
    expect(recordCount(1200)).toBe("1,200 records");
    expect(otherDatesHeading(2)).toBe("Other dates (2)");
    expect(noRecordsFor("2026/27")).toBe("No records for 2026/27");
    expect(sourceRecordsFor("Self-employed", "2026/27")).toBe("Self-employed records for 2026/27");
    expect(receiptTitle("Printer ink")).toBe("Receipt for Printer ink");
    expect(deleteTitle("Flat rent")).toBe("Delete Flat rent?");
    expect(deleteTitle("")).toBe("Delete this record?");
    expect(deleteAllRecordsFor("2026/27")).toBe("Delete all records for 2026/27");
  });

  it("the foot notice's lead, with and without each extra sentence", () => {
    expect(noticeLead(false, null)).toBe(UNVERIFIED);
    expect(noticeLead(true, "shares-differ")).toBe(
      `${UNVERIFIED} Uses Scottish rates on salary, self-employed profit and rent. Savings and dividends use UK rates. Your rental properties have different shares. Link each rental record to its property so the right share is used.`,
    );
    expect(noticeLead(false, "no-rental-property")).toBe(
      `${UNVERIFIED} Rental records are counted in full. Add the property in Accounts to set your share.`,
    );
  });

  it("names the years when the share notice is about bills of other years", () => {
    expect(noticeLead(false, "no-rental-property", ["2025/26"])).toBe(
      `${UNVERIFIED} Rental records for the 2025 to 2026 tax year are counted in full. Add the property in Accounts to set your share.`,
    );
    expect(noticeLead(false, "shares-differ", ["2025/26", "2026/27"])).toBe(
      `${UNVERIFIED} Your rental properties have different shares. Link each rental record for the 2025 to 2026 and 2026 to 2027 tax years to its property so the right share is used.`,
    );
  });

  it("a category hint only where there is one", () => {
    expect(categoryHint("investment_fees")).toBe(
      "Kept for your records. Fees are not taken off savings interest or dividends for Income Tax.",
    );
    expect(categoryHint("rental_income")).toBeUndefined();
  });

  it("the phone's Plus note for receipts holds the free allowance", () => {
    expect(RECEIPT.plusNote).toBe(
      "We saved the record without the receipt. You have attached 20 receipts this tax year, the most on the free plan. Flump Plus has no limit.",
    );
  });
});

/** The notice over the threshold, for one annual self-employed record. */
const overNotice = (amount: number, date: string, taxYear: string) => {
  const check = checkMtdQualifyingIncome(
    [
      {
        id: "r1",
        type: "income",
        source: "self-employed",
        category: "self_employed_income",
        name: "Income",
        amount,
        frequency: "annual",
        date,
        endDate: null,
        notes: null,
        accountId: null,
      },
    ],
    taxYear,
    "2026-11-25",
  );
  if (!check) {
    throw new Error("fixture: measured year");
  }
  return mtdNoticeCopy({ kind: "over", check });
};

describe("the Making Tax Digital notice", () => {
  it("says nothing when there is nothing to say", () => {
    expect(mtdNoticeCopy({ kind: "none" })).toBeNull();
  });

  it("gives the general line with one link when the position is unknown", () => {
    const notice = mtdNoticeCopy({ kind: "unknown" });
    expect(notice?.lead).toEqual([
      "Making Tax Digital for Income Tax asks some self-employed people and landlords to keep digital records and send quarterly updates through software.",
      "Flump does not send anything to HMRC.",
    ]);
    expect(notice?.details).toEqual([]);
    expect(notice?.links.map((l) => l.label)).toEqual(["Check if you need to use it on GOV.UK"]);
  });

  it("names the year, the threshold and the start date when over it", () => {
    const notice = overNotice(52_000, "2024-06-01", "2024/25");
    expect(notice?.lead).toEqual([
      "The self-employed and property income you recorded for the 2024 to 2025 tax year, before expenses, is over £50,000.",
      "Making Tax Digital for Income Tax may apply to you from 6 April 2026.",
    ]);
    expect(notice?.details).toEqual([
      "Making Tax Digital for Income Tax is a set of HMRC rules for keeping records and reporting self-employed and property income through software.",
      "From 6 April 2026, HMRC expects people over its threshold to keep digital records and send quarterly updates using compatible software.",
      "HMRC works this out from your Self Assessment tax return, not from Flump. Some people are exempt.",
      "Flump does not send anything to HMRC and is not compatible software for this.",
    ]);
    expect(notice?.links.map((l) => l.label)).toEqual([
      "Check if you need to use it on GOV.UK",
      "Sign up on GOV.UK",
    ]);
  });

  it("states £30,000 and 6 April 2027 for the 2025 to 2026 tax year", () => {
    const notice = overNotice(31_000, "2025-06-01", "2025/26");
    expect(notice?.kind).toBe("over");
    expect(notice?.lead).toEqual([
      "The self-employed and property income you recorded for the 2025 to 2026 tax year, before expenses, is over £30,000.",
      "Making Tax Digital for Income Tax may apply to you from 6 April 2027.",
    ]);
    expect(notice?.details).toEqual([
      "Making Tax Digital for Income Tax is a set of HMRC rules for keeping records and reporting self-employed and property income through software.",
      "From 6 April 2027, HMRC expects people over its threshold to keep digital records and send quarterly updates using compatible software.",
      "HMRC works this out from your Self Assessment tax return, not from Flump. Some people are exempt.",
      "Flump does not send anything to HMRC and is not compatible software for this.",
    ]);
    expect(notice?.links.map((l) => l.label)).toEqual([
      "Check if you need to use it on GOV.UK",
      "Sign up on GOV.UK",
    ]);
  });

  it("states £20,000 and 6 April 2028 for the 2026 to 2027 tax year", () => {
    const notice = overNotice(21_000, "2026-06-01", "2026/27");
    expect(notice?.kind).toBe("over");
    expect(notice?.lead).toEqual([
      "The self-employed and property income you recorded for the 2026 to 2027 tax year, before expenses, is over £20,000.",
      "Making Tax Digital for Income Tax may apply to you from 6 April 2028.",
    ]);
    expect(notice?.details).toEqual([
      "Making Tax Digital for Income Tax is a set of HMRC rules for keeping records and reporting self-employed and property income through software.",
      "From 6 April 2028, HMRC expects people over its threshold to keep digital records and send quarterly updates using compatible software.",
      "HMRC works this out from your Self Assessment tax return, not from Flump. Some people are exempt.",
      "Flump does not send anything to HMRC and is not compatible software for this.",
    ]);
    expect(notice?.links.map((l) => l.label)).toEqual([
      "Check if you need to use it on GOV.UK",
      "Sign up on GOV.UK",
    ]);
  });
});

describe("the two ways to pay the bill", () => {
  const due = { expected: "paymentsOnAccount", reason: "due", threshold: 1000 } as const;
  const one = { expected: "allAtOnce", reason: "bill-under-threshold", threshold: 1000 } as const;

  it("marks the one the estimate expects", () => {
    expect(paymentPlanLabel("paymentsOnAccount", "paymentsOnAccount")).toBe(
      "Payments on account (expected)",
    );
    expect(paymentPlanLabel("allAtOnce", "paymentsOnAccount")).toBe("All at once");
  });

  it("says why, and under all at once when HMRC asks for payments on account", () => {
    expect(paymentPlanReason("paymentsOnAccount", due)).toMatch(/so this estimate expects them\.$/);
    expect(paymentPlanReason("allAtOnce", due)).toMatch(/^HMRC asks for payments on account when/);
    expect(paymentPlanReason("allAtOnce", one)).toMatch(
      /under £1,000, so this estimate expects one/,
    );
    expect(paymentPlanReason("paymentsOnAccount", one)).toMatch(/under £1,000/);
  });
});
