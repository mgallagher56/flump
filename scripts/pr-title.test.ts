import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { checkPrTitle } from "./lib/pr-title";

const TYPES = ["feat", "fix", "chore"];
const passes = (title: string) => checkPrTitle({ title }, TYPES).length === 0;

const run = (title: string) =>
  spawnSync("bun", [join(import.meta.dir, "check-pr-body.ts"), "-", "--diff", "/dev/null"], {
    input: JSON.stringify({ title, body: "Tests: x\nGuard changes: None\nReview: x" }),
    encoding: "utf8",
  });

describe("checkPrTitle", () => {
  test("commit format passes, with or without a scope or a breaking mark", () => {
    for (const title of [
      "feat: a",
      "fix(web): a",
      "fix(api,web): a",
      "feat!: a",
      "feat(api)!: a",
    ]) {
      expect([title, passes(title)]).toEqual([title, true]);
    }
  });

  test("a title release-please would skip fails", () => {
    for (const title of [
      "Fix intro tick alignment on the first line", // a real merged PR
      "Feat: a",
      "feat a",
      "feat:a",
      "feat: ",
      "feat(): a",
      "feat (web): a",
      " feat: a",
      "",
    ]) {
      expect([title, passes(title)]).toEqual([title, false]);
    }
  });

  test("a type with no section in the release notes fails and the message lists the ones that have", () => {
    expect(checkPrTitle({ title: "style: a" }, TYPES)).toEqual([
      expect.stringContaining("one of feat, fix, chore"),
    ]);
  });

  test("only Renovate and release-please's own branch are exempt", () => {
    const title = "Release";
    const errors = (who: { author?: string; headRef?: string }) =>
      checkPrTitle({ title, ...who }, TYPES).length;
    expect(errors({ author: "renovate[bot]" })).toBe(0);
    expect(errors({ author: "app/renovate" })).toBe(0);
    expect(errors({ headRef: "release-please--branches--main" })).toBe(0);
    expect(errors({ author: "dependabot[bot]" })).toBe(1);
    expect(errors({ author: "mgallagher56", headRef: "claude/release-please--x" })).toBe(1);
  });
});

test("the command checks the title with the types in release-please-config.json", () => {
  expect(run("perf(web): a").status).toBe(0);
  const bad = run("Make it quicker");
  expect(bad.status).toBe(1);
  expect(bad.stderr).toContain("not in commit format");
});
