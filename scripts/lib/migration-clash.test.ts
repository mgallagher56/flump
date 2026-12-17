import { describe, expect, test } from "bun:test";
import { findClashes, migrationStamps } from "./migration-clash";

const dir = "apps/backend/src/migrations/";

describe("migrationStamps", () => {
  test("keeps only migration files with a 13-digit timestamp", () => {
    expect([
      ...migrationStamps([
        `${dir}AddThing1795800000000.ts`,
        `${dir}migration-files.spec.ts`,
        `${dir}Odd1795800000001.spec.ts`,
        "apps/backend/src/other/Thing1795800000002.ts",
      ]),
    ]).toEqual([["1795800000000", "AddThing1795800000000.ts"]]);
  });
});

describe("findClashes", () => {
  const own = [`${dir}AddThing1795800000000.ts`];

  test("names the other PR when a timestamp is shared by two different files", () => {
    const errors = findClashes(own, [{ number: 7, paths: [`${dir}OtherThing1795800000000.ts`] }]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("PR #7");
    expect(errors[0]).toContain("1795800000000");
  });

  test("passes when every timestamp differs", () => {
    expect(findClashes(own, [{ number: 7, paths: [`${dir}OtherThing1795800000001.ts`] }])).toEqual(
      [],
    );
  });

  test("ignores the same file appearing in both (a stacked branch)", () => {
    expect(findClashes(own, [{ number: 7, paths: own }])).toEqual([]);
  });
});
