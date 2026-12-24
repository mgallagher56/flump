import { describe, expect, it } from "vite-plus/test";
import {
  copiedPart,
  deletedPart,
  deleteTaxYearMessage,
  recordsCopied,
  selectedToCopy,
  YEAR_BY_YEAR_GROUPS,
  yearByYearCell,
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
    expect(deletedPart(3, 9)).toBe("We deleted 3 of 9 records. Try again to delete the rest.");
    expect(deleteTaxYearMessage(9, "2026/27")).toMatch(
      /^Deletes the 9 records dated in 2026\/27\./,
    );
  });
});
