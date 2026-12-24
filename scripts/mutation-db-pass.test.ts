import { describe, expect, test } from "bun:test";
import { joinReports, missedRanges } from "./lib/mutation-db-pass";
import type { Mutant, MutantStatus } from "./lib/mutation-score";

const fault = (
  status: MutantStatus,
  [line, column, endLine, endColumn]: [number, number, number, number],
  more: Partial<Mutant> = {},
): Mutant => ({
  id: "1",
  mutatorName: "BlockStatement",
  replacement: "{}",
  status,
  location: { start: { line, column }, end: { line: endLine, column: endColumn } },
  ...more,
});

describe("missedRanges", () => {
  test("gives each missed fault as a range, with columns counted from 0", () => {
    expect(
      missedRanges({
        files: {
          "src/b.ts": {
            mutants: [
              fault("Timeout", [9, 1, 9, 4]),
              fault("Survived", [3, 5, 3, 12]),
              fault("Killed", [4, 1, 4, 9]),
              fault("RuntimeError", [5, 1, 5, 9]),
              fault("Ignored", [6, 1, 6, 9]),
            ],
          },
          "src/a.ts": { mutants: [fault("NoCoverage", [1, 2, 2, 3])] },
          "src/c.ts": { mutants: [fault("Killed", [1, 1, 1, 2])] },
        },
      }),
    ).toEqual(["src/b.ts:3:4-3:11", "src/b.ts:9:0-9:3", "src/a.ts:1:1-2:2"]);
  });

  test("folds a range inside another into it, and keeps ranges that only overlap or repeat a line", () => {
    const mutants = [
      fault("Survived", [2, 3, 2, 9]),
      fault("Survived", [1, 1, 5, 2]),
      fault("Survived", [1, 1, 5, 2], { replacement: "x" }),
      fault("Survived", [1, 1, 1, 8]),
      fault("Survived", [5, 1, 6, 2]),
    ];
    expect(missedRanges({ files: { "src/a.ts": { mutants } } })).toEqual([
      "src/a.ts:1:0-5:1",
      "src/a.ts:5:0-6:1",
    ]);
  });
});

const join = (unit: MutantStatus, db: MutantStatus | null, statusReason?: string) => {
  const at: [number, number, number, number] = [7, 1, 8, 2];
  const second = db ? [fault(db, at, { id: "99", statusReason })] : [];
  const joined = joinReports(
    { files: { "src/a.ts": { mutants: [fault(unit, at)] } } },
    { files: { "src/a.ts": { mutants: second } } },
  );
  return { ...joined, status: joined.report.files["src/a.ts"]?.mutants[0]?.status };
};

describe("joinReports", () => {
  test.each([
    ["Survived", "Killed", "Killed"],
    ["NoCoverage", "Killed", "Killed"],
    ["NoCoverage", "Survived", "Survived"],
    ["Timeout", "Killed", "Killed"],
    ["Survived", "Timeout", "Timeout"],
    ["Timeout", "Survived", "Survived"],
    ["Survived", "CompileError", "Survived"],
    ["Survived", "NoCoverage", "Survived"],
    ["Survived", "Ignored", "Survived"],
    ["Killed", "Survived", "Killed"],
    ["RuntimeError", "Killed", "RuntimeError"],
    ["Survived", null, "Survived"],
  ] as const)("unit %s, database %s: %s", (unit, db, status) => {
    expect(join(unit, db).status).toBe(status);
  });

  test("lists the faults that ended in an error, which keep the unit result", () => {
    expect(join("Survived", "RuntimeError")).toMatchObject({
      status: "Survived",
      errors: ["src/a.ts:7 BlockStatement"],
      doubtful: [],
    });
  });

  test("lists the catches that failed on a deadlock or a time limit", () => {
    expect(join("Survived", "Killed", "Error: deadlock detected").doubtful).toEqual([
      "src/a.ts:7 BlockStatement",
    ]);
    for (const reason of ["Error: Test timed out in 15000ms.", "Error: Hook timed out in 9ms."]) {
      expect(join("Survived", "Killed", reason).doubtful).toHaveLength(1);
    }
    expect(join("Survived", "Timeout").doubtful).toHaveLength(1);
    expect(join("Survived", "Killed", "expected 1 to be 2").doubtful).toEqual([]);
  });

  test("tells faults at one place apart by their replacement, and leaves other files as they were", () => {
    const at: [number, number, number, number] = [1, 1, 1, 5];
    const { report } = joinReports(
      {
        files: {
          "src/a.ts": {
            mutants: [
              fault("Survived", at, { replacement: "true" }),
              fault("Survived", at, { replacement: "false" }),
            ],
          },
          "src/b.ts": { mutants: [fault("Survived", at)] },
        },
      },
      { files: { "src/a.ts": { mutants: [fault("Killed", at, { replacement: "false" })] } } },
    );
    expect(report.files["src/a.ts"]?.mutants.map((m) => m.status)).toEqual(["Survived", "Killed"]);
    expect(report.files["src/b.ts"]?.mutants.map((m) => m.status)).toEqual(["Survived"]);
  });
});
