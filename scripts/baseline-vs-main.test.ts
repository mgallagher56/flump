import { describe, expect, test } from "bun:test";
import { compareBaselines, parseRenames } from "./lib/baseline-vs-main";

describe("compareBaselines (a ratchet baseline may only shrink)", () => {
  test("a higher allowance and a new file are raises", () => {
    expect(compareBaselines({ "a.md": 2 }, { "a.md": 3, "b.md": 1 })).toEqual([
      "a.md: 2 on main, 3 here",
      "b.md: 0 on main, 1 here",
    ]);
  });

  test("an equal or lower allowance and a removed file pass", () => {
    expect(compareBaselines({ "a.md": 2, "b.md": 4 }, { "a.md": 2, "b.md": 1 })).toEqual([]);
  });
});

describe("compareBaselines follows a moved file", () => {
  test("a file moved with its allowance unchanged passes", () => {
    expect(
      compareBaselines({ "old/a.ts": 7 }, { "new/a.ts": 7 }, { "new/a.ts": "old/a.ts" }),
    ).toEqual([]);
  });

  test("a moved file whose allowance grows is a raise, measured against the old allowance", () => {
    expect(
      compareBaselines({ "old/a.ts": 7 }, { "new/a.ts": 8 }, { "new/a.ts": "old/a.ts" }),
    ).toEqual(["new/a.ts: 7 on main (moved from old/a.ts), 8 here"]);
  });

  test("the old allowance moves once: if the old path keeps its entry, the new path gets none", () => {
    expect(
      compareBaselines(
        { "old/a.ts": 7 },
        { "old/a.ts": 7, "new/a.ts": 1 },
        { "new/a.ts": "old/a.ts" },
      ),
    ).toEqual(["new/a.ts: 0 on main, 1 here"]);
  });

  test("a new file that was not moved still counts as a raise", () => {
    expect(compareBaselines({ "old/a.ts": 7 }, { "new/b.ts": 1 }, {})).toEqual([
      "new/b.ts: 0 on main, 1 here",
    ]);
  });
});

describe("parseRenames", () => {
  test("maps each renamed path to where it came from and ignores other changes", () => {
    expect(
      parseRenames(
        "M\tscripts/x.ts\nR065\tapps/mobile/src/copy/selfAssessment.ts\tpackages/copy/src/selfAssessment.ts\nA\tnew.ts\nD\told.ts\n",
      ),
    ).toEqual({ "packages/copy/src/selfAssessment.ts": "apps/mobile/src/copy/selfAssessment.ts" });
  });
});
