import { describe, expect, it } from "vite-plus/test";
import {
  bulkTaxRecordRequests,
  copiedAmountAt,
  copyTaxYearCandidates,
  copyTaxYearOptions,
  copyTaxYearRequest,
  copyTaxYearRows,
} from "./copy-tax-year.js";
import type { TaxRecordFields } from "./tax-calculator.js";

const rent: TaxRecordFields = {
  id: "rent",
  type: "income",
  source: "rental",
  category: "rental_income",
  name: "Flat rent (2025/26)",
  amount: "1200.00",
  frequency: "monthly",
  date: "2025-04-06",
  endDate: null,
  notes: null,
};
const boiler: TaxRecordFields = {
  ...rent,
  id: "boiler",
  type: "expense",
  category: "repairs_maintenance",
  name: "Boiler",
  amount: 300,
  frequency: "one-off",
  date: "2025-11-02",
};
const salary: TaxRecordFields = {
  ...rent,
  id: "salary",
  source: "paye",
  category: "paye_salary",
  name: "Salary",
};
const unlisted: TaxRecordFields = { ...rent, id: "unlisted", category: "old_kind" };
const work: TaxRecordFields = {
  ...rent,
  id: "work",
  source: "self-employed",
  category: "self_employed_income",
  name: "Design work",
};
const all = [rent, boiler, salary, unlisted, work];
const ids = (rows: ReadonlyArray<{ id: string }>) => rows.map((r) => r.id);

describe("copyTaxYearCandidates", () => {
  it("offers the year's regular records, and counts salary and unlisted ones it leaves out", () => {
    const found = copyTaxYearCandidates(all, {
      sourceYear: "2025/26",
      targetYear: "2026/27",
      source: "all",
      regularOnly: true,
    });
    expect(ids(found.records)).toEqual(["rent", "work"]);
    expect([found.skippedSalaryCount, found.skippedUnlistedCount]).toEqual([1, 1]);
  });

  it("adds one-off records when asked, and keeps to one income source", () => {
    const found = copyTaxYearCandidates(all, {
      sourceYear: "2025/26",
      targetYear: "2026/27",
      source: "rental",
      regularOnly: false,
    });
    expect(ids(found.records)).toEqual(["rent", "boiler"]);
    expect(found.skippedSalaryCount).toBe(0);
  });

  it("offers nothing for a year with no records in it", () => {
    const found = copyTaxYearCandidates(all, {
      sourceYear: "2024/25",
      targetYear: "2025/26",
      source: "all",
      regularOnly: false,
    });
    expect(found.records).toEqual([]);
  });
});

describe("copying to an earlier year", () => {
  const years = { sourceYear: "2025/26", targetYear: "2024/25" };
  const newer = { ...rent, id: "newer", date: "2025-06-10" };
  const older = { ...rent, id: "older", date: "2023-06-10" };

  it("leaves out a record that already counts there", () => {
    const found = copyTaxYearCandidates([newer, older], {
      ...years,
      source: "all",
      regularOnly: true,
    });
    expect(ids(found.records)).toEqual(["newer"]);
  });

  it("ends the copy where the original begins, and leaves the original alone", () => {
    const request = copyTaxYearRequest({
      records: [newer],
      rows: copyTaxYearRows([newer], years.sourceYear, years.targetYear),
      ...years,
      endEarlier: true,
    });
    expect(request.records[0]).toMatchObject({ date: "2024-06-10", endDate: "2025-03-31" });
    expect(request.capPreviousRecordIds).toEqual([]);
  });
});

describe("the rows to copy", () => {
  it("start ticked, with the year in the name moved on and the saved amount", () => {
    expect(copyTaxYearRows([rent], "2025/26", "2026/27")).toEqual({
      rent: { selected: true, name: "Flat rent (2026/27)", amount: 1200 },
    });
  });

  it("change by a percentage of the saved amount, to the penny", () => {
    // 1,200 x 1.05 = 1,260. 333.33 x 1.02 = 339.9966, so 340.00.
    expect(copiedAmountAt(rent, 5)).toBe(1260);
    expect(copiedAmountAt({ amount: 333.33 }, 2)).toBe(340);
    expect(copiedAmountAt(rent, 0)).toBe(1200);
  });
});

describe("copyTaxYearOptions", () => {
  it("lists the years shown, those with records, one before to two after today's, and those picked", () => {
    expect(
      copyTaxYearOptions({
        years: ["2026/27"],
        records: [{ date: "2022-05-01" }],
        currentTaxYear: "2026/27",
        chosen: ["2023/24"],
      }),
    ).toEqual(["2022/23", "2023/24", "2025/26", "2026/27", "2027/28", "2028/29"]);
  });
});

describe("copyTaxYearRequest", () => {
  const rows = {
    ...copyTaxYearRows([rent, work], "2025/26", "2026/27"),
    work: { selected: false, name: "Design work", amount: 1200 },
  };
  const base = {
    records: [rent, work],
    rows,
    sourceYear: "2025/26",
    targetYear: "2026/27",
  };

  it("copies the ticked records a year on and ends the earlier ones on 31 March", () => {
    const request = copyTaxYearRequest({ ...base, endEarlier: true });
    expect(request.records).toHaveLength(1);
    expect(request.records[0]).toMatchObject({
      name: "Flat rent (2026/27)",
      amount: 1200,
      date: "2026-04-06",
      endDate: null,
      notes: "Copied from 2025/26",
    });
    expect(request.capPreviousRecordIds).toEqual([{ id: "rent", endDate: "2026-03-31" }]);
  });

  it.each([
    ["2026/27", "2026-04-06", "2026-03-31"],
    // Two years on: the earlier record keeps counting in the year between.
    ["2027/28", "2027-04-06", "2027-03-31"],
  ])("copies a running record to %s with no month uncounted", (targetYear, date, endDate) => {
    const running = { ...rent, date: "2026-02-10" };
    const request = copyTaxYearRequest({
      ...base,
      records: [running],
      targetYear,
      endEarlier: true,
    });
    expect(request.records[0]).toMatchObject({ date, endDate: null });
    expect(request.capPreviousRecordIds).toEqual([{ id: "rent", endDate }]);
  });

  it("leaves a record that already ended in time, and ends nothing when not asked", () => {
    const ended = { ...rent, endDate: "2026-03-31" };
    expect(
      copyTaxYearRequest({ ...base, records: [ended], endEarlier: true }).capPreviousRecordIds,
    ).toEqual([]);
    expect(copyTaxYearRequest({ ...base, endEarlier: false }).capPreviousRecordIds).toEqual([]);
  });
});

describe("bulkTaxRecordRequests", () => {
  it("is one request when it fits", () => {
    expect(bulkTaxRecordRequests({ records: [1, 2], capPreviousRecordIds: ["a"] }, 2)).toEqual([
      { records: [1, 2], capPreviousRecordIds: ["a"] },
    ]);
  });

  it("adds every record before it ends any, when it does not", () => {
    expect(
      bulkTaxRecordRequests({ records: [1, 2, 3], capPreviousRecordIds: ["a", "b", "c"] }, 2),
    ).toEqual([
      { records: [1, 2], capPreviousRecordIds: [] },
      { records: [3], capPreviousRecordIds: [] },
      { records: [], capPreviousRecordIds: ["a", "b"] },
      { records: [], capPreviousRecordIds: ["c"] },
    ]);
  });
});
