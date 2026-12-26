import { INVOICE_INCOME_ROWS, INVOICE_STATUS_ROWS } from "@flump/finance-engine/imports-fixtures";
import { describe, expect, it } from "vite-plus/test";
import {
  backToDraftLines,
  IMPORT_STATUS_FILTER,
  importHoldsLine,
  importStatusName,
  INVOICE_STATUS_WARNING,
  invoiceStatusFootnotes,
  invoiceStatusLine,
  invoiceStatusNote,
  invoiceStatusTitle,
  listedInFile,
  newAccountDetailsLine,
  ownNumberNote,
} from "./imports.js";

describe("importHoldsLine", () => {
  const one = { accounts: ["Easy saver"], accountCount: 1, from: "2026-12", to: "2026-12" };

  it("names the account and the month", () => {
    expect(importHoldsLine(one)).toBe("Easy saver, December 2026");
  });

  it("names up to three accounts, counts the rest, and gives both ends of the months", () => {
    expect(
      importHoldsLine({
        ...one,
        accounts: ["Easy saver", "House ISA"],
        accountCount: 2,
        from: "2026-01",
      }),
    ).toBe("Easy saver and House ISA, January 2026 to December 2026");
    expect(
      importHoldsLine({
        ...one,
        accounts: ["Easy saver", "House ISA", "Everyday"],
        accountCount: 5,
      }),
    ).toBe("Easy saver, House ISA, Everyday and 2 more, December 2026");
  });

  it("says nothing when nothing is known", () => {
    expect(importHoldsLine(null)).toBeNull();
    expect(importHoldsLine(undefined)).toBeNull();
  });
});

it("says what an account was listed as in the file", () => {
  expect(listedInFile("Investment")).toBe("Listed as an investment in the file");
  expect(listedInFile("Credit Card")).toBe("Listed as a credit card in the file");
  expect(listedInFile("Bond")).toBe("Listed as Bond in the file");
});

it("says what a new account is saved with, and nothing when it brings nothing", () => {
  expect(
    newAccountDetailsLine("Mortgage", {
      interestRate: 4.5,
      monthlyContribution: 250.5,
      termMonths: 300,
      fixedRateEndDate: "2028-03-31",
      repaymentType: "interest-only",
    }),
  ).toBe(
    "Also saved: interest rate 4.5%, monthly payment £250.50, term left 300 months, fixed rate ends 31 Mar 2028, repayment type interest only",
  );
  expect(newAccountDetailsLine("Saving", { interestRate: 0, monthlyContribution: 50 })).toBe(
    "Also saved: interest rate 0%, monthly contribution £50",
  );
  expect(newAccountDetailsLine("Loan", { termMonths: 1 })).toBe("Also saved: term left 1 month");
  expect(
    newAccountDetailsLine("Credit Card", {
      creditLimit: 5000,
      promoZeroPercentUntil: "2027-06-30",
      heldBefore: false,
    }),
  ).toBe(
    "Also saved: credit limit £5,000, 0% interest period ends 30 Jun 2027, counted as new this month",
  );
  expect(newAccountDetailsLine("Student Loan", { studentLoanPlan: "PLAN_4" })).toBe(
    "Also saved: repayment plan Plan 4 (Scotland)",
  );
  expect(newAccountDetailsLine("Saving", { accountSubtype: "junior_isa", heldBefore: true })).toBe(
    "Also saved: kind Junior ISA, a child's money (not in your net worth), counted in your earlier months too",
  );
  expect(newAccountDetailsLine("Saving", { ownership: "joint" })).toBe(
    "Also saved: held jointly (your share 50%)",
  );
  expect(newAccountDetailsLine("Property", { ownership: "joint", sharePercent: 60 })).toBe(
    "Also saved: held jointly (your share 60%)",
  );
  expect(newAccountDetailsLine("Property", { ownership: "sole", childMoney: false })).toBeNull();
  expect(
    newAccountDetailsLine(
      "Mortgage",
      {
        propertyRef: "home",
        ratePeriods: [{ startDate: "2024-01-01", endDate: "2025-12-31", ratePct: 4.5 }],
      },
      "Our home",
    ),
  ).toBe("Also saved: past rates 4.5% from 1 Jan 2024 to 31 Dec 2025, on the property Our home");
  expect(newAccountDetailsLine("Loan", {})).toBeNull();
  expect(newAccountDetailsLine("Loan", undefined)).toBeNull();
});

it("offers every status in the filter by the name its badge gives, a discarded import's included", () => {
  const names = [
    ...(["staged", "committed", "reverted", "expired"] as const).map((status) =>
      importStatusName({ status }),
    ),
    importStatusName({ status: "expired", discardedAt: "2026-12-24T10:00:00.000Z" }),
  ];
  expect(names).toEqual(["Ready to review", "Saved", "Undone", "Expired", "Discarded"]);
  expect(IMPORT_STATUS_FILTER.options.map((o) => o.value)).toEqual(names);
});

const number = (before: string | null, after: string) => [
  { name: "invoiceNumber", before, after, format: "text" as const },
];

describe("ownNumberNote", () => {
  it("says a new draft keeps its own number, and an edit both numbers", () => {
    expect(ownNumberNote({ kind: "invoice", action: "add", fields: number(null, "OLD-1") })).toBe(
      "This draft keeps its own number, OLD-1. Use this only for an invoice you already sent with that number. New invoices carry on with your usual numbering.",
    );
    expect(
      ownNumberNote({ kind: "invoice", action: "edit", fields: number("INV-1", "OLD-1") }),
    ).toContain("This changes the draft's number from INV-1 to OLD-1.");
  });

  it("says nothing without a number, or when it stays the same", () => {
    expect(ownNumberNote({ kind: "invoice", action: "add", fields: [] })).toBeNull();
    expect(
      ownNumberNote({ kind: "invoice", action: "edit", fields: number("INV-1", "INV-1") }),
    ).toBeNull();
  });
});

describe("the invoice warning", () => {
  const [issue, paid, both] = INVOICE_STATUS_ROWS;
  const rows = (...picked: Array<typeof issue>) => picked.filter((row) => row !== undefined);

  it("asks about what the ticked rows do", () => {
    expect(invoiceStatusTitle(rows(issue))).toBe("Issue 1 invoice?");
    expect(invoiceStatusTitle(rows(paid, paid))).toBe("Mark 2 invoices as paid?");
    expect(invoiceStatusTitle(rows(both))).toBe("Issue 1 invoice and mark it as paid?");
    expect(invoiceStatusTitle(rows(issue, paid))).toBe("Issue or mark 2 invoices as paid?");
  });

  it("gives the total, both dates and the tax year, which turns on 6 April", () => {
    expect(rows(issue, paid, both).map((row) => invoiceStatusLine(row, true))).toEqual([
      "This draft for £144.00, dated 1 Mar 2026, will be issued.",
      "This invoice for £144.00, dated 1 Mar 2026, will be marked as paid on 5 Apr 2026. It will count as paid in the 2025/26 tax year.",
      "This draft for £144.00, dated 1 Mar 2026, will be issued and marked as paid on 6 Apr 2026. It will count as paid in the 2026/27 tax year.",
    ]);
  });

  it("says a row starts unticked, and nothing about any other row", () => {
    expect(rows(issue).map(invoiceStatusNote)).toEqual([
      "This issues the draft. It starts unticked, so it is saved only if you tick it. You confirm a warning before it is saved.",
    ]);
    expect(rows(both).map(invoiceStatusNote)[0]).toContain(
      "This issues the draft and marks it as paid.",
    );
    expect(invoiceStatusNote({ fields: [] })).toBeNull();
  });

  it("leaves out the tax year for a person who is not on UK rules", () => {
    expect(rows(paid).map((row) => invoiceStatusLine(row, false))).toEqual([
      "This invoice for £144.00, dated 1 Mar 2026, will be marked as paid on 5 Apr 2026.",
    ]);
  });

  it("speaks of Self Assessment only for a payment, and of issuing only for a draft", () => {
    const { issued, notInTax, addToTax, countedAlready, undo } = INVOICE_STATUS_WARNING;
    const on = { selfAssessmentOn: true, taxRecordsToo: false };
    expect(invoiceStatusFootnotes(rows(issue), on)).toEqual([issued, undo]);
    expect(invoiceStatusFootnotes(rows(paid), on)).toEqual([
      notInTax,
      addToTax,
      countedAlready,
      undo,
    ]);
    expect(invoiceStatusFootnotes(rows(both), on)).toEqual([
      issued,
      notInTax,
      addToTax,
      countedAlready,
      undo,
    ]);
    expect(
      invoiceStatusFootnotes(rows(paid), { selfAssessmentOn: false, taxRecordsToo: false }),
    ).toEqual([undo]);
  });

  it("says so when the same save changes Self Assessment records, and gives no advice to add", () => {
    const { notInTax, taxRecordsToo, countedAlready, undo } = INVOICE_STATUS_WARNING;
    expect(
      invoiceStatusFootnotes(rows(paid), { selfAssessmentOn: true, taxRecordsToo: true }),
    ).toEqual([notInTax, taxRecordsToo, countedAlready, undo]);
  });

  it("says which invoices are added to Self Assessment, and what of each", () => {
    const [payAndAdd, addOnly] = INVOICE_INCOME_ROWS;
    const income = rows(payAndAdd, addOnly);
    expect(income.map((row) => invoiceStatusLine(row, true))).toEqual([
      "This invoice for £144.00, dated 1 Mar 2026, will be marked as paid on 5 Apr 2026. It will count as paid in the 2025/26 tax year. Its income of £120.00 will be added to Self Assessment.",
      "This invoice for £144.00, dated 1 Mar 2026, was paid on 6 Apr 2026. Its income of £120.00 will be added to Self Assessment. It will count as paid in the 2026/27 tax year.",
    ]);
    expect(income.map((row) => invoiceStatusNote(row)?.split(". ")[0])).toEqual([
      "This marks the invoice as paid and adds its income to Self Assessment",
      "This adds its income to Self Assessment",
    ]);
    expect(invoiceStatusTitle(rows(addOnly))).toBe("Add 1 invoice to Self Assessment?");
    expect(invoiceStatusTitle(rows(payAndAdd))).toBe("Mark 1 invoice as paid?");
    expect(invoiceStatusTitle(income)).toBe("Save changes to 2 invoices?");

    const { someInTax, addToTax, countedTwice, taxRecordsToo, undo } = INVOICE_STATUS_WARNING;
    const on = { selfAssessmentOn: true, taxRecordsToo: false };
    expect(invoiceStatusFootnotes(income, on)).toEqual([countedTwice, undo]);
    expect(invoiceStatusFootnotes(income, { ...on, taxRecordsToo: true })).toEqual([
      taxRecordsToo,
      countedTwice,
      undo,
    ]);
    expect(invoiceStatusFootnotes(rows(paid, addOnly), on)).toEqual([
      someInTax,
      addToTax,
      countedTwice,
      undo,
    ]);
  });

  it("names the invoices an undo puts back to draft", () => {
    expect(backToDraftLines([])).toEqual([]);
    expect(backToDraftLines(["INV-1"])).toEqual([
      "INV-1 will go back to draft. If you have sent it to a client, keep it issued instead.",
    ]);
    expect(backToDraftLines(["INV-1", "INV-2", "INV-3"])).toEqual([
      "3 invoices will go back to draft. If you have sent any of them to a client, keep them issued instead.",
      "INV-1, INV-2, INV-3",
    ]);
  });

  it("keeps every sentence to 25 words", () => {
    const sentences = [
      ...Object.values(INVOICE_STATUS_WARNING),
      ...[...INVOICE_STATUS_ROWS, ...INVOICE_INCOME_ROWS].flatMap((row) => [
        invoiceStatusLine(row, true),
        invoiceStatusNote(row) ?? "",
      ]),
    ].flatMap((text) => text.split(/(?<=\.) /));
    expect(sentences.filter((one) => one.split(" ").length > 25)).toEqual([]);
  });
});
