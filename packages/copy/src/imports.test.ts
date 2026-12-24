import { describe, expect, it } from "vite-plus/test";
import {
  IMPORT_STATUS_FILTER,
  importHoldsLine,
  importStatusName,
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
