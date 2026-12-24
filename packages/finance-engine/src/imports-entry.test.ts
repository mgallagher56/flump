// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";

/** Every module a file reaches through value imports and re-exports (type-only ones are erased). */
function reach(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) {
    return seen;
  }
  seen.add(file);
  const source = readFileSync(file, "utf8");
  for (const m of source.matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from\s+"(\.[^"]+)"/gms)) {
    reach(resolve(dirname(file), (m[1] ?? "").replace(/\.js$/, ".ts")), seen);
  }
  return seen;
}

describe("the imports entry", () => {
  it("reaches the review modules and the UK calendar module formatImportDate reads", () => {
    const files = [...reach(resolve(__dirname, "imports-entry.ts"))];
    const relative = files.map((f) => f.slice(resolve(__dirname).length + 1)).sort();
    expect(relative).toEqual([
      "imports-entry.ts",
      "imports/import-choices.ts",
      "imports/open-review.ts",
      "imports/review-groups.ts",
      "imports/review.ts",
      "types.ts",
      "uk-tax-year-calendar.ts",
    ]);
  });

  it("is never exported from the package root", () => {
    const root = readFileSync(resolve(__dirname, "index.ts"), "utf8");
    expect(root).not.toContain("imports-entry");
    expect(root).not.toContain("imports/review");
    expect(root).not.toContain("imports/fixtures");
  });

  it("exports every value the review model exports, as the same function", async () => {
    const entry = await import("./imports-entry.js");
    const review = await import("./imports/review.js");
    const groups = await import("./imports/review-groups.js");
    const choices = await import("./imports/import-choices.js");
    const open = await import("./imports/open-review.js");
    // toEqual compares functions by reference, so each name must be the review model's own.
    expect({ ...entry }).toEqual({ ...review, ...groups, ...choices, ...open });
  });
});
