import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import cloudflare from "@cloudflare/oxlint-config";
import {
  compareRatchet,
  countRatchet,
  coveredFiles,
  isTestFile,
  RATCHET_RULES,
  ratchetOverride,
  TYPECHECKED_PROJECTS,
} from "./lib/lint-ratchet";

const repoRoot = resolve(import.meta.dir, "..");

const report = {
  diagnostics: [
    { code: "typescript(no-unsafe-call)", filename: "apps/web/app/a.ts" },
    { code: "typescript(no-unsafe-call)", filename: "apps/web/app/a.ts" },
    { code: "typescript(no-unsafe-call)", filename: "scripts/untyped.ts" },
    { code: "unicorn(prefer-at)", filename: "scripts/untyped.ts" },
    { code: "eslint(curly)", filename: "apps/web/app/a.ts" },
  ],
};

describe("countRatchet", () => {
  test("counts each ratcheted rule per file; type-aware rules only on covered files", () => {
    expect(countRatchet(report, new Set(["apps/web/app/a.ts"]))).toEqual({
      "typescript/no-unsafe-call": { "apps/web/app/a.ts": 2 },
      "unicorn/prefer-at": { "scripts/untyped.ts": 1 },
    });
  });

  test("ignores rules the ratchet does not own", () => {
    const counts = countRatchet(report, new Set());
    expect(Object.keys(counts)).toEqual(["unicorn/prefer-at"]);
  });
});

describe("compareRatchet", () => {
  const counts = { "unicorn/prefer-at": { "a.ts": 2, "b.ts": 1 } };

  test("a file over its allowance fails, a new file counts from zero", () => {
    const result = compareRatchet(counts, { "unicorn/prefer-at": { "a.ts": 1 } });
    expect(result.increases).toEqual([
      "a.ts: 2 unicorn/prefer-at, baseline allows 1",
      "b.ts: 1 unicorn/prefer-at, baseline allows 0",
    ]);
  });

  test("a file under its allowance is stale", () => {
    const result = compareRatchet(counts, {
      "unicorn/prefer-at": { "a.ts": 3, "b.ts": 1, "c.ts": 1 },
    });
    expect(result.decreases).toEqual([
      "a.ts: unicorn/prefer-at baseline 3, now 2",
      "c.ts: unicorn/prefer-at baseline 1, now 0",
    ]);
    expect(result.increases).toEqual([]);
  });

  test("equal counts pass", () => {
    expect(compareRatchet(counts, counts)).toEqual({
      increases: [],
      decreases: [],
      sourceEntries: [],
    });
  });

  test("the promise rules may sit in the baseline only in tests", () => {
    const baseline = {
      "typescript/no-floating-promises": { "apps/web/app/a.ts": 1, "apps/web/app/a.test.ts": 1 },
    };
    expect(compareRatchet(baseline, baseline).sourceEntries).toEqual([
      "apps/web/app/a.ts: typescript/no-floating-promises",
    ]);
  });
});

test("coveredFiles keeps the project's own source and drops imports, declarations and node_modules", () => {
  const listing = [
    "/repo/apps/web/app/a.ts",
    "/repo/apps/web/node_modules/x/index.ts",
    "/repo/packages/ui/src/b.tsx",
    "/repo/apps/web/types.d.ts",
    "/elsewhere/c.ts",
  ].join("\n");
  expect(coveredFiles(listing, "apps/web", "/repo")).toEqual(["apps/web/app/a.ts"]);
});

test("coveredFiles for the root project keeps every repo file outside node_modules", () => {
  const listing = [
    "/repo/vite.config.ts",
    "/repo/scripts/lib/x.ts",
    "/repo/node_modules/y.ts",
  ].join("\n");
  expect(coveredFiles(listing, ".", "/repo")).toEqual(["vite.config.ts", "scripts/lib/x.ts"]);
});

test("isTestFile: tests, stories, states and test folders", () => {
  for (const path of [
    "a.test.ts",
    "a.spec.tsx",
    "a.stories.tsx",
    "a.states.ts",
    "apps/web/test/setup.ts",
  ]) {
    expect(isTestFile(path)).toBe(true);
  }
  expect(isTestFile("apps/web/app/features/x/x.ts")).toBe(false);
});

test("ratchetOverride turns every ratcheted rule off, and leaves the base's settings for the ratchet", () => {
  const off = ratchetOverride(false);
  expect(Object.keys(off.rules)).toHaveLength(RATCHET_RULES.length);
  expect(new Set(Object.values(off.rules))).toEqual(new Set(["off"]));
  expect(ratchetOverride(true).rules).toEqual({
    "import-x/no-namespace": ["error", { ignore: ["@radix-ui/*", "@sentry/*", "expo-*", "three"] }],
    // R1 (coordinator signature, 3 Dec 2026): React Router's thrown Response and data() only.
    "typescript/only-throw-error": [
      "error",
      {
        allow: [
          { from: "lib", name: "Response" },
          { from: "package", package: "react-router", name: "DataWithResponseInit" },
        ],
      },
    ],
  });
});

test.each([
  "no-promise-executor-return",
  "react/immutability",
  "react/preserve-manual-memoization",
  "react/static-components",
  "unicorn/catch-error-name",
  "unicorn/prefer-dom-node-append",
  "unicorn/prefer-set-has",
  "unicorn/prefer-single-call",
])("%s is cleared: refused by the everyday lint, not counted here", (rule) => {
  expect(JSON.stringify(cloudflare.rules?.[rule])).toMatch(/^"error"|^\["error"/);
  expect(RATCHET_RULES.map((r) => r.rule)).not.toContain(rule);
});

test("each rule's code is its config key in Oxlint's report form", () => {
  for (const { rule, code } of RATCHET_RULES) {
    const name = rule.split("/").pop();
    expect(code.endsWith(`(${name})`)).toBe(true);
  }
  expect(new Set(RATCHET_RULES.map((r) => r.rule)).size).toBe(RATCHET_RULES.length);
});

test("TYPECHECKED_PROJECTS names every workspace check-types checks, and each file exists", () => {
  for (const project of TYPECHECKED_PROJECTS) {
    expect(existsSync(join(repoRoot, project))).toBe(true);
  }
  for (const group of ["apps", "packages"]) {
    for (const name of readdirSync(join(repoRoot, group))) {
      const pkgPath = join(repoRoot, group, name, "package.json");
      if (!existsSync(pkgPath)) {
        continue;
      }
      const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as { scripts?: Record<string, string> };
      if (!pkg.scripts?.["check-types"]) {
        continue;
      }
      const listed = TYPECHECKED_PROJECTS.filter((p) => p.startsWith(`${group}/${name}/`));
      expect({ workspace: `${group}/${name}`, listed: listed.length > 0 }).toEqual({
        workspace: `${group}/${name}`,
        listed: true,
      });
    }
  }
});
