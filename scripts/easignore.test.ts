import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const repoRoot = resolve(import.meta.dir, "..");

const git = (...args: Array<string>) =>
  Bun.spawnSync(["git", ...args], { cwd: repoRoot })
    .stdout.toString()
    .split("\n")
    .filter(Boolean);

const rulesIn = (file: string) =>
  readFileSync(resolve(repoRoot, file), "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"));

const fromRoot = (folder: string, rule: string) => {
  if (folder === ".") {
    return rule;
  }
  const anchored = rule.replace(/\/$/, "").includes("/");
  return `/${folder}/${anchored ? rule.replace(/^\//, "") : `**/${rule}`}`;
};

describe("what a phone build uploads to Expo (.easignore)", () => {
  test("keeps every .gitignore rule, which Expo stops reading once .easignore exists", () => {
    const ignored = new Set(rulesIn(".easignore"));
    const files = git("ls-files", ".gitignore", "**/.gitignore");
    expect(files).toContain("apps/mobile/.gitignore");
    const negated = files.flatMap((file) => rulesIn(file).filter((rule) => rule.startsWith("!")));
    expect(negated).toEqual([]);
    const missing = files.flatMap((file) =>
      rulesIn(file)
        .map((rule) => fromRoot(dirname(file), rule))
        .filter((rule) => !ignored.has(rule)),
    );
    expect(missing).toEqual([]);
  });

  test("leaves out only the docs and the visual regression tests, and no package.json", () => {
    const left = git("ls-files", "--cached", "--ignored", "--exclude-from=.easignore");
    expect(left.length).toBeGreaterThan(0);
    expect(left.filter((file) => !/^(docs|apps\/e2e\/visual)\//.test(file))).toEqual([]);
    expect(left.filter((file) => file.endsWith("package.json"))).toEqual([]);
  });
});
