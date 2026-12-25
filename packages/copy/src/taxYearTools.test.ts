import { selectSelfAssessmentPage } from "@flump/finance-engine/self-assessment";
import { describe, expect, it } from "vite-plus/test";
import {
  amountIn,
  copiedPart,
  finishCopying,
  copyRecordName,
  deletedPart,
  deleteTaxYearMessage,
  deleteTaxYearTitle,
  endEarlierRecords,
  newAmountFor,
  newNameFor,
  nothingToCopy,
  recordsCopied,
  restNotCopied,
  recordsDeleted,
  selectedToCopy,
  YEAR_BY_YEAR_GROUPS,
  yearByYearCell,
  yearByYearGroups,
  yearByYearNotes,
} from "./taxYearTools.js";

const lines = YEAR_BY_YEAR_GROUPS.flatMap((g) => g.lines);
const line = (field: string) => {
  const found = lines.find((l) => l.field === field);
  if (!found) {
    throw new Error(field);
  }
  return found;
};

describe("yearByYearCell", () => {
  it("says a year with no estimate in words, never as £0", () => {
    const year = { result: undefined, refused: false, salaryKnown: true };
    expect(yearByYearCell(line("seProfit"), year)).toEqual({ kind: "notSet" });
    expect(yearByYearCell(line("seProfit"), { ...year, refused: true })).toEqual({
      kind: "notAvailable",
    });
    expect(yearByYearCell(line("effectivePayeSalary"), year)).toEqual({ kind: "salaryNotSet" });
  });

  it("shows the year's amounts, the tax credit as an amount taken off", () => {
    const record = {
      source: "rental",
      frequency: "annual",
      date: "2026-04-06",
      endDate: null,
      notes: null,
    } as const;
    const page = selectSelfAssessmentPage({
      records: [
        {
          ...record,
          id: "a",
          name: "Rent",
          type: "income",
          category: "rental_income",
          amount: 12_000,
        },
        {
          ...record,
          id: "b",
          name: "Interest",
          type: "expense",
          category: "mortgage_interest",
          amount: 5000,
        },
      ],
      accounts: [],
      facts: {
        annualSalary: 30_000,
        employmentType: "employed",
        taxRegion: "ENGLAND",
        isSalarySacrifice: null,
      },
      chosenYear: null,
      currentTaxYear: "2026/27",
    });
    const year = {
      result: page.estimates.results["2026/27"],
      refused: false,
      salaryKnown: true,
    };
    expect(yearByYearCell(line("rentalMortgageInterest"), year)).toEqual({
      kind: "amount",
      value: 5000,
    });
    // 20% of £5,000.
    expect(yearByYearCell(line("rentalPropertyTaxCredit"), year)).toEqual({
      kind: "amount",
      value: -1000,
    });
    expect(yearByYearCell(line("effectivePayeSalary"), year)).toEqual({
      kind: "amount",
      value: 30_000,
    });
  });

  it("gives each different reason once", () => {
    expect(yearByYearNotes(["a", "b", "c"], { a: "No rates", c: "No rates" })).toEqual([
      "No rates",
    ]);
  });
});

describe("the sentences with counts", () => {
  it("groups thousands and keeps one record singular", () => {
    expect(selectedToCopy(1, 1200, "2026/27")).toBe(
      "1 of 1,200 records selected to copy into 2026/27.",
    );
    expect(recordsCopied(1, "2026/27")).toBe("1 record copied into 2026/27");
    expect(recordsCopied(2, "2026/27")).toBe("2 records copied into 2026/27");
  });

  it("says how far a part finished job got", () => {
    expect(copiedPart(200, 350)).toMatch(/^We copied 200 of 350 records\./);
    expect(finishCopying(500, 1100)).toMatch(/^We copied 500 of 1,100 records\. To finish/);
    expect(restNotCopied(500, 1100)).toMatch(/^We copied 500 of 1,100 records, but/);
    expect(deletedPart(3, 9)).toBe("We deleted 3 of 9 records. Try again to delete the rest.");
    expect(deleteTaxYearMessage(9, "2026/27")).toMatch(
      /^Deletes the 9 records dated in 2026\/27\./,
    );
  });
});

it("names each record's controls after the record", () => {
  expect([copyRecordName, newNameFor, newAmountFor].map((name) => name("Rent"))).toEqual([
    "Copy Rent",
    "New name for Rent",
    "New amount for Rent",
  ]);
  expect(amountIn("2025/26")).toBe("Amount in 2025/26");
});

it("names the year in what it asks and what it says after", () => {
  expect(nothingToCopy("2025/26")).toBe("No records in 2025/26 match these choices.");
  expect(endEarlierRecords("2026/27")).toBe(
    "End the earlier records on 31 March 2026, so nothing counts twice",
  );
  expect(deleteTaxYearTitle(1200, "2026/27")).toBe("Delete all 1,200 records for 2026/27?");
  expect(recordsDeleted("2026/27")).toBe("Records for 2026/27 deleted");
});

describe("the year by year lines with a pension payment", () => {
  it("take the relief off in one line, after the allowance the workings start from", () => {
    const record = { frequency: "annual", date: "2026-04-06", endDate: null, notes: null } as const;
    const { estimates } = selectSelfAssessmentPage({
      records: [
        {
          ...record,
          id: "work",
          name: "Work",
          source: "self-employed",
          type: "income",
          category: "self_employed_income",
          amount: 111_000,
        },
        {
          ...record,
          id: "sipp",
          name: "SIPP",
          source: "savings",
          type: "expense",
          category: "personal_pension",
          amount: 8000,
        },
      ],
      accounts: [],
      facts: {
        annualSalary: null,
        employmentType: "self-employed",
        taxRegion: "ENGLAND",
        isSalarySacrifice: null,
      },
      chosenYear: "2026/27",
      currentTaxYear: "2026/27",
    });
    const year = { result: estimates.results["2026/27"], refused: false, salaryKnown: false };
    // Profit 110,000 after the 1,000 trading allowance: the allowance falls by 5,000 to 7,570. The
    // 10,000 with the top-up restores it: 10,000 x 20% + 5,000 x 40% = 4,000.
    expect(yearByYearCell(line("personalAllowance"), year)).toEqual({
      kind: "amount",
      value: 7570,
    });
    expect(yearByYearCell(line("pensionRelief"), year)).toEqual({ kind: "amount", value: -4000 });
    const shown = (results: typeof estimates.results) =>
      yearByYearGroups(results).flatMap((g) => g.lines.map((l) => l.field));
    expect(shown(estimates.results)).toContain("pensionRelief");
    // No line of £0 for someone who has recorded no pension payment.
    expect(shown({})).not.toContain("pensionRelief");
  });
});
