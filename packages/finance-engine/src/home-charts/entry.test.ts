// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { expect, it } from "vite-plus/test";

function reach(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) {
    return seen;
  }
  seen.add(file);
  const source = readFileSync(file, "utf8");
  for (const m of source.matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from\s+"(\.[^"]+)"/gms)) {
    reach(resolve(dirname(file), String(m[1]).replace(/\.js$/, ".ts")), seen);
  }
  return seen;
}

it("reaches the financial picture but no test vector and no sign-off check", () => {
  const files = [...reach(resolve(__dirname, "index.ts"))];
  expect(files.some((file) => file.endsWith("/picture/build.ts"))).toBe(true);
  expect(files.filter((file) => file.includes("test-vectors"))).toEqual([]);
  expect(files.some((file) => file.endsWith("tax-year-verification.ts"))).toBe(false);
});
