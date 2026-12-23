/**
 * Files that nearly every pull request edits keep a shape in which two branches can each add
 * something without clashing (docs/audit/plans/decisions/2026-12-23-files-that-clash.md).
 */
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

/** The lines out of place in a list that should be sorted, each with the line it should come before. */
function outOfOrder(lines: ReadonlyArray<string>): Array<string> {
  return lines.flatMap((line, i) => {
    const before = lines[i - 1];
    return before !== undefined && line < before ? [`${line} should come before ${before}`] : [];
  });
}

/** The keys of the list or record that starts on the line holding `start`, up to its closing line. */
function areaKeys(text: string, start: string): Array<string> {
  const lines = text.slice(text.indexOf(start)).split("\n").slice(1);
  const end = lines.findIndex((line) => /^[\]}]/.test(line));
  return lines.slice(0, end).flatMap((line) => /^ {2}"?(\w+)/.exec(line)?.[1] ?? []);
}

/** The areas from before the alphabetical rule. A new area never joins them. */
const MENU_ORDER = `pay budget budgetDates checkIn calculators savings savingsGoals accountsList
  netWorthHistory debt mortgage mortgageEstimates pension retirement selfAssessment workLog imports
  bankSync connectAi household`.split(/\s+/);

const CLOSING = [
  "## This file is closed",
  "",
  "Add nothing below this line. A new decision is a new file in [`decisions/`](./decisions/README.md).",
  "",
].join("\n");

describe("files that many pull requests edit", () => {
  test("outOfOrder names a line added at the end and passes a sorted list", () => {
    expect(outOfOrder(["./a", "./b", "./b-c"])).toEqual([]);
    expect(outOfOrder(["./a", "./c", "./b"])).toEqual(["./b should come before ./c"]);
  });

  test("the engine's exports are in alphabetical order, so a new one has its own place", () => {
    const lines = read("packages/finance-engine/src/index.ts").trimEnd().split("\n");
    const paths = lines.map((line) => /^export \* from "(.+)\.js";$/.exec(line)?.[1] ?? line);
    expect(paths).toContain("./account-balance");
    expect(outOfOrder(paths)).toEqual([]);
  });

  test.each([
    ["packages/api-contract/src/domains/features.ts", "export const FEATURE_KEYS = ["],
    ["packages/api-contract/src/domains/features.ts", "export const FEATURE_NAME:"],
    ["apps/backend/src/features/feature-flags.ts", "export const FEATURE_DEFAULTS:"],
    ["apps/backend/src/features/feature-flags.spec.ts", "const OFF_BY_DEFAULT:"],
    ["apps/backend/test/authz/authz.features.spec.ts", "const CLOSED_HERE:"],
  ])("the rollout areas in %s, %s are in alphabetical order", (path, start) => {
    const keys = areaKeys(read(path), start);
    // A list of every area starts with those in the order of the menus, up to household.
    const everyArea = keys[0] === "pay";
    if (everyArea) {
      expect(keys.slice(0, MENU_ORDER.length)).toEqual(MENU_ORDER);
    }
    const added = everyArea ? keys.slice(MENU_ORDER.length) : keys;
    expect(added).toContain("plusForTwo");
    expect(outOfOrder(added)).toEqual([]);
  });

  test("DECISIONS.md is closed: a new decision is a file in decisions/", () => {
    expect(read("docs/audit/plans/DECISIONS.md").endsWith(`\n\n${CLOSING}`)).toBe(true);
  });

  test("the maps' generated views are not in Git", () => {
    const run = spawnSync(
      "git",
      ["ls-files", "docs/system/generated", "docs/system/functionality-map/generated"],
      { cwd: root, encoding: "utf8" },
    );
    expect(run.status).toBe(0);
    expect(run.stdout).toBe("");
  });
});
