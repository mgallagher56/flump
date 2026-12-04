import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";
import { parseFirstRow, parseRows, RowShapeError } from "./parse-rows";

const schema = z.object({ id: z.string(), balance: z.string(), at: z.date() });

/** Runs `fn`, expecting a RowShapeError, and returns it so its fields can be asserted. */
function rowShapeError(fn: () => void): RowShapeError {
  try {
    fn();
  } catch (error) {
    if (error instanceof RowShapeError) {
      return error;
    }
    throw error;
  }
  throw new Error("expected a RowShapeError");
}

describe("parseRows", () => {
  it("returns SELECT rows unchanged, keeping the driver's values and their order", () => {
    const at = new Date("2026-12-01T09:30:00Z");
    const rows = [
      { id: "a", balance: "120.50", at },
      { id: "b", balance: "-3", at },
    ];
    const parsed = parseRows("test.select", schema, rows);
    expect(parsed).toEqual([
      { id: "a", balance: "120.50", at },
      { id: "b", balance: "-3", at },
    ]);
    expect(parsed[0]?.at).toBe(at);
  });

  it("returns an empty array for no rows", () => {
    expect(parseRows("test.empty", schema, [])).toEqual([]);
  });

  it("reads the rows of an UPDATE or DELETE ... RETURNING result, [rows, affectedCount]", () => {
    const at = new Date("2026-12-01T09:30:00Z");
    expect(parseRows("test.returning", schema, [[{ id: "c", balance: "7", at }], 1])).toEqual([
      { id: "c", balance: "7", at },
    ]);
    expect(parseRows("test.returning-none", schema, [[], 0])).toEqual([]);
  });

  it("treats a two-element array whose second element is not a count as rows", () => {
    const err = rowShapeError(() => parseRows("test.not-pair", z.object({}), [[], "x"]));
    expect(err.paths).toEqual(["[0]"]);
  });

  it("does not unwrap a [rows, count] lookalike of another length", () => {
    const err = rowShapeError(() => parseRows("test.three", z.object({}), [[], 1, 2]));
    expect(err.paths).toEqual(["[0]"]);
  });

  it("drops undeclared columns without checking them", () => {
    const parsed = parseRows("test.extra", z.object({ id: z.string() }), [{ id: "a", secret: 42 }]);
    expect(parsed).toEqual([{ id: "a" }]);
  });

  it("throws naming the label and failing columns, never the values", () => {
    const at = new Date("2026-12-01T09:30:00Z");
    const err = rowShapeError(() =>
      parseRows("household.members", schema, [
        { id: "a", balance: "1", at },
        { id: "jane.doe@example.com", balance: 98_765, at: "yesterday" },
      ]),
    );
    expect(err.name).toBe("RowShapeError");
    expect(err.label).toBe("household.members");
    expect(err.paths).toEqual(["[1].balance", "[1].at"]);
    expect(err.message).toBe(
      'Row shape mismatch in query "household.members": [1].balance, [1].at',
    );
    expect(err.message).not.toContain("98765");
    expect(err.message).not.toContain("yesterday");
    expect(err.cause).toBeUndefined();
  });

  it("names a missing column", () => {
    const err = rowShapeError(() => parseRows("test.missing", schema, [{ id: "a", balance: "1" }]));
    expect(err.paths).toEqual(["[0].at"]);
  });

  it("names nested json paths", () => {
    const json = z.object({ meta: z.object({ count: z.number() }) });
    const err = rowShapeError(() => parseRows("test.json", json, [{ meta: { count: "2" } }]));
    expect(err.paths).toEqual(["[0].meta.count"]);
  });

  it("lists a repeated path once", () => {
    const twice = z.object({ n: z.string().min(3).max(1) });
    const err = rowShapeError(() => parseRows("test.twice", twice, [{ n: "ab" }]));
    expect(err.paths).toEqual(["[0].n"]);
  });

  it("refuses a coercing schema, since the parsed value differs from the raw one", () => {
    const coerce = z.object({ n: z.coerce.number() });
    const err = rowShapeError(() => parseRows("test.coerce", coerce, [{ n: "12" }]));
    expect(err.paths).toEqual(["[0].n"]);
    expect(err.message).toBe('Row shape mismatch in query "test.coerce": [0].n');
  });

  it("refuses a default, since the raw row lacks the column", () => {
    const withDefault = z.object({ id: z.string(), n: z.string().default("0") });
    const err = rowShapeError(() => parseRows("test.default", withDefault, [{ id: "a" }]));
    expect(err.paths).toEqual(["[0].n"]);
  });

  it("refuses a nested object zod would strip, so json is never silently trimmed", () => {
    const json = z.object({ meta: z.object({ a: z.number() }) });
    const err = rowShapeError(() => parseRows("test.strip", json, [{ meta: { a: 1, b: 2 } }]));
    expect(err.paths).toEqual(["[0].meta"]);
  });

  it("accepts an optional column that is absent", () => {
    const optional = z.object({ id: z.string(), note: z.string().optional() });
    expect(parseRows("test.optional", optional, [{ id: "a" }])).toEqual([{ id: "a" }]);
  });

  it("refuses a result that is not an array", () => {
    const err = rowShapeError(() => parseRows("test.object", schema, { rows: [] }));
    expect(err.paths).toEqual(["(result)"]);
    expect(err.message).toBe('Row shape mismatch in query "test.object": (result)');
  });

  it.each([
    ["null", null],
    ["a string", "row"],
    ["an array", ["a"]],
  ])("refuses a row that is %s", (_name, row) => {
    const err = rowShapeError(() => parseRows("test.row", z.object({}), [{}, row]));
    expect(err.paths).toEqual(["[1]"]);
  });

  it("omits the colon when there are no paths", () => {
    expect(new RowShapeError("test.none", []).message).toBe(
      'Row shape mismatch in query "test.none"',
    );
  });
});

describe("parseFirstRow", () => {
  const counted = z.object({ kept: z.number() });

  it("returns the first parsed row of a SELECT", () => {
    expect(parseFirstRow("test.first", counted, [{ kept: 3 }, { kept: 5 }])).toEqual({ kept: 3 });
  });

  it("returns the first row of an UPDATE ... RETURNING result", () => {
    expect(parseFirstRow("test.first-returning", counted, [[{ kept: 4 }], 1])).toEqual({ kept: 4 });
  });

  it("throws naming [0] when there is no row", () => {
    const err = rowShapeError(() => parseFirstRow("test.none", counted, []));
    expect(err.label).toBe("test.none");
    expect(err.paths).toEqual(["[0]"]);
  });

  it("throws on a first row of the wrong shape", () => {
    const err = rowShapeError(() => parseFirstRow("test.bad", counted, [{ kept: "3" }]));
    expect(err.paths).toEqual(["[0].kept"]);
  });
});
