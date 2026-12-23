import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  BASELINES,
  COMPARED_BY_THEIR_OWN_CHECK,
  raisedLimits,
  signedRaises,
} from "./lib/baseline-raises";
import { repoRoot, trackedFiles } from "./lib/scan";

const text = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v));

function raises(file: string, onMain: unknown, here: unknown, renames = {}): Array<string> {
  const spec = BASELINES.find((b) => b.path === `scripts/${file}`);
  if (!spec) {
    throw new Error(`${file} is not in BASELINES`);
  }
  return raisedLimits(spec, text(onMain), text(here), renames);
}

const floors = (a: number, b: number) => ({ packages: { a: { floor: a }, b: { floor: b } } });
const valueMap = (problems: Array<string>, sums: number) => ({
  problems: Object.fromEntries(problems.map((p) => [p, { findings: ["SD-1"] }])),
  secondFormulas: { "a.ts": { counts: { sum: sums }, findings: ["SD-1"] } },
});

describe("raisedLimits reads each baseline's shape", () => {
  test("counts by file: a higher count and a new file are raises, a fall is not", () => {
    expect(
      raises("judgement-baseline.json", { "a.ts": 2, "b.ts": 4 }, { "a.ts": 3, "b.ts": 1, c: 1 }),
    ).toEqual(["a.ts: 2 on main, 3 here", "c: 0 on main, 1 here"]);
  });

  test("counts by rule: judged a rule at a time, and a moved file keeps its allowance", () => {
    const main = { "r/one": { "old.ts": 5 }, "r/two": { "a.ts": 1 } };
    const here = { "r/one": { "new.ts": 5 }, "r/two": { "a.ts": 1, "new.ts": 1 } };
    expect(raises("lint-ratchet-baseline.json", main, here, { "new.ts": "old.ts" })).toEqual([
      "r/two, new.ts: 0 on main (moved from old.ts), 1 here",
    ]);
  });

  test("lists: a name main does not have is a raise", () => {
    expect(raises("tabular-baseline.txt", "a.tsx\n", "a.tsx\nb.tsx\n")).toEqual([
      "b.tsx: 0 on main, 1 here",
    ]);
    expect(raises("tax-signoff-baseline.json", ["v1", "v2"], ["v3"])).toEqual([
      "v3: 0 on main, 1 here",
    ]);
  });

  test("page weights: a higher baseline or budget is a raise, a new page is not", () => {
    const main = { $comment: "x", routes: { home: { baseline: { cssGzip: 10 } } } };
    const here = {
      routes: {
        home: { baseline: { cssGzip: 11 }, budgetFloor: { cssGzip: 5 } },
        added: { baseline: { cssGzip: 99 } },
      },
    };
    expect(raises("web-weight-baseline.json", main, here)).toEqual([
      "baseline.cssGzip, home: 10 on main, 11 here",
      "budgetFloor.cssGzip, home: 0 on main, 5 here",
    ]);
  });

  test("mutation floors: a lower floor is a raise of what may survive, a higher one is not", () => {
    expect(raises("mutation-baseline.json", floors(92, 90), floors(91, 95))).toEqual([
      "faults allowed to survive (%), a: 8 on main, 9 here",
    ]);
  });

  test("mutation floors: taking a floor away is a raise, a package's first floor is not", () => {
    const main = { packages: { a: { floor: 90 } } };
    const here = { packages: { b: { floor: 90 } } };
    expect(raises("mutation-baseline.json", main, here)).toEqual(["a: removed here"]);
  });

  test("value map: a new known problem and a second formula more are raises", () => {
    expect(raises("value-map-baseline.json", valueMap(["p"], 2), valueMap(["p", "q"], 3))).toEqual([
      "problems, q: 0 on main, 1 here",
      "sum, a.ts: 2 on main, 3 here",
    ]);
  });
});

describe("the list of baselines", () => {
  test("every baseline under scripts/ is compared with main", () => {
    const files = trackedFiles(repoRoot, ["scripts"]).filter((f) =>
      /-baseline\.(?:json|txt)$/.test(f),
    );
    const known = [...BASELINES.map((b) => b.path), ...Object.keys(COMPARED_BY_THEIR_OWN_CHECK)];
    expect(files.sort()).toEqual(known.sort());
  });

  test("a baseline left to its own check is one that check compares with main", () => {
    for (const [path, check] of Object.entries(COMPARED_BY_THEIR_OWN_CHECK)) {
      const source = readFileSync(join(repoRoot, check), "utf8");
      expect(source).toContain(path);
      expect(source).toContain("vsMain.raises.length");
    }
  });

  test("every committed baseline reads without an error, and is no raise on itself", () => {
    for (const spec of BASELINES) {
      const text = readFileSync(join(repoRoot, spec.path), "utf8");
      expect(raisedLimits(spec, text, text)).toEqual([]);
    }
  });
});

describe("signedRaises", () => {
  test("reads the file, the signer and the reason from a commit message", () => {
    const message = [
      "feat: a page",
      "",
      "Baseline-raise: scripts/web-weight-baseline.json (signed by coordinator): the new chart",
    ].join("\n");
    expect(signedRaises(message)).toEqual([
      {
        path: "scripts/web-weight-baseline.json",
        signer: "coordinator",
        reason: "the new chart",
      },
    ]);
  });

  test("a line with no signer or no reason signs nothing", () => {
    expect(signedRaises("Baseline-raise: scripts/a.json: because")).toEqual([]);
    expect(signedRaises("Baseline-raise: scripts/a.json (signed by coordinator):")).toEqual([]);
  });
});
