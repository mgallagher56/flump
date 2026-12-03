import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import cloudflare from "@cloudflare/oxlint-config";
import { repoRoot, trackedFiles } from "./lib/scan";
import { SAFE_FIX_RULES, safeFixConfig } from "./lint-fix";

/** A lint or check run that applies fixes itself, rather than through scripts/lint-fix.ts. */
export const RAW_FIX =
  /\b(?:vp|vite-plus|oxlint)\b[^\n"]*\b(?:lint|check)?\b[^\n"]*--fix\b|\boxlint\b[^\n"]*--fix/;

describe("lint:fix config", () => {
  test("holds only the group A rules, at the base's settings", () => {
    const config = safeFixConfig(cloudflare);
    expect(Object.keys(config.rules).sort()).toEqual([...SAFE_FIX_RULES].sort());
    expect(config.rules["@typescript-eslint/array-type"]).toEqual(
      cloudflare.rules?.["@typescript-eslint/array-type"],
    );
  });

  test("turns every category off, so no other rule's fix applies", () => {
    expect(new Set(Object.values(safeFixConfig(cloudflare).categories))).toEqual(new Set(["off"]));
  });

  test("leaves out the two rules whose fixes are unsafe", () => {
    const rules = SAFE_FIX_RULES as ReadonlyArray<string>;
    expect(rules).not.toContain("unicorn/catch-error-name");
    expect(rules).not.toContain("unicorn/prefer-dom-node-append");
  });

  test("a rule the base stops setting fails loudly", () => {
    expect(() => safeFixConfig({ rules: {} })).toThrow(/no longer sets curly/);
  });
});

describe("no raw lint fix runs automatically", () => {
  test("the pattern catches the raw forms and passes the safe one", () => {
    for (const raw of [
      "vp check --fix --no-error-on-unmatched-pattern",
      "bunx vp lint --fix src",
      "oxlint --fix .",
      "vite-plus check --fix",
    ]) {
      expect(RAW_FIX.test(raw)).toBe(true);
    }
    expect(RAW_FIX.test("bun scripts/lint-fix.ts")).toBe(false);
    expect(RAW_FIX.test("vp check")).toBe(false);
  });

  test("no package script, lint-staged entry, git hook, Claude hook or workflow holds one", () => {
    const hits: Array<string> = [];
    for (const rel of trackedFiles(repoRoot)) {
      if (rel.includes("node_modules/")) {
        continue;
      }
      if (rel.endsWith("package.json")) {
        const pkg = JSON.parse(readFileSync(join(repoRoot, rel), "utf8")) as {
          scripts?: Record<string, string>;
          "lint-staged"?: Record<string, string | Array<string>>;
        };
        const commands = [
          ...Object.values(pkg.scripts ?? {}),
          ...Object.values(pkg["lint-staged"] ?? {}).flat(),
        ];
        for (const command of commands) {
          if (RAW_FIX.test(command)) {
            hits.push(`${rel}: ${command}`);
          }
        }
      } else if (/^(?:\.husky\/[^_]|\.claude\/hooks\/|\.github\/workflows\/)/.test(rel)) {
        for (const line of readFileSync(join(repoRoot, rel), "utf8").split("\n")) {
          if (!line.trimStart().startsWith("#") && RAW_FIX.test(line)) {
            hits.push(`${rel}: ${line.trim()}`);
          }
        }
      }
    }
    expect(hits).toEqual([]);
  });
});
