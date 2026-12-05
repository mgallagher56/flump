// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { btlPropertyYields, rentForPropertyInYear, selectBtlPropertyYields } from "./btl-yield.js";
import type { TaxRecord } from "./tax-calculator.js";

const rent = (over: Partial<TaxRecord>): TaxRecord => ({
  id: "r1",
  userId: "u",
  type: "income",
  source: "rental",
  category: "rental_income",
  name: "Flat rent",
  amount: 1150,
  frequency: "monthly",
  date: "2026-04-06",
  endDate: null,
  notes: null,
  receiptFilename: null,
  receiptMimeType: null,
  receiptData: null,
  accountId: "p1",
  createdAt: "2026-04-06T00:00:00.000Z",
  updatedAt: "2026-04-06T00:00:00.000Z",
  ...over,
});

describe("rentForPropertyInYear", () => {
  it("sums the rent linked to the property for the tax year", () => {
    // 1,150 a month from 6 April 2026, open-ended: 12 payments in 2026/27 = 13,800.
    expect(rentForPropertyInYear([rent({})], "p1", "2026/27")).toBe(13_800);
  });

  it("leaves out rent linked elsewhere or not linked, and costs", () => {
    const records = [
      rent({ id: "a", accountId: "p2" }),
      rent({ id: "b", accountId: null }),
      rent({ id: "c", type: "expense", category: "repairs_maintenance" }),
    ];
    expect(rentForPropertyInYear(records, "p1", "2026/27")).toBe(0);
  });
});

describe("rentForPropertyInYear: only rental income counts", () => {
  it.each([
    ["another source", { source: "self-employed" }],
    ["a cost with the rent category", { type: "expense" }],
    ["rental income under another category", { category: "other_rental_income" }],
  ] as const)("leaves out %s linked to the property", (_name, over) => {
    // Only the flat's own rent counts: 1,150 x 12 = 13,800, and the other record adds nothing.
    expect(rentForPropertyInYear([rent({}), rent({ id: "x", ...over })], "p1", "2026/27")).toBe(
      13_800,
    );
  });

  it("leaves out rent that ended before the tax year", () => {
    // Monthly from 6 April 2025 to 5 April 2026: none of it falls in 2026/27.
    expect(
      rentForPropertyInYear([rent({ date: "2025-04-06", endDate: "2026-04-05" })], "p1", "2026/27"),
    ).toBe(0);
  });
});

describe("btlPropertyYields", () => {
  it("gives a property's gross yield from its linked rent and its value", () => {
    // 13,800 / 230,000 = 0.06, so 6.0%.
    const [row] = btlPropertyYields(
      [{ id: "p1", name: "Flat 2", balance: 230_000 }],
      [rent({})],
      "2026/27",
    );
    expect(row).toEqual({ id: "p1", name: "Flat 2", yieldPct: 6 });
  });

  it("gives no yield without linked rent or a value", () => {
    expect(
      btlPropertyYields(
        [
          { id: "p1", name: "Flat 2", balance: 230_000 },
          { id: "p2", name: "Harbour Street", balance: null },
        ],
        [rent({ accountId: "p2" })],
        "2026/27",
      ).map((r) => r.yieldPct),
    ).toEqual([null, null]);
  });
});

describe("selectBtlPropertyYields", () => {
  it("names each rental row, falling back to Buy-to-let property, with its yield", () => {
    // p1: 13,800 / 230,000 = 6.0%. p2: no linked rent, so no yield. A blank name reads as none.
    expect(
      selectBtlPropertyYields(
        [
          { id: "p1", name: "Flat 2", balance: "230000" },
          { id: "p2", name: "  ", balance: 180_000 },
        ],
        [rent({})],
        "2026/27",
      ),
    ).toEqual([
      { id: "p1", name: "Flat 2", yieldPct: 6 },
      { id: "p2", name: "Buy-to-let property", yieldPct: null },
    ]);
  });

  it("a row with no name reads Buy-to-let property", () => {
    // 13,800 / 276,000 = 0.05, so 5.0%.
    expect(
      selectBtlPropertyYields([{ id: "p1", name: null, balance: 276_000 }], [rent({})], "2026/27"),
    ).toEqual([{ id: "p1", name: "Buy-to-let property", yieldPct: 5 }]);
  });

  it("no rental rows, no list", () => {
    expect(selectBtlPropertyYields([], [rent({})], "2026/27")).toEqual([]);
  });
});
