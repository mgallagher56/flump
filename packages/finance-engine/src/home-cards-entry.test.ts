// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { breathingRoomPhrase, selectHomeCardsFromRows } from "./home-cards-entry.js";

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

describe("the home cards entry", () => {
  it("reaches the financial picture but no vector and no sign-off check", () => {
    const files = [...reach(resolve(__dirname, "home-cards-entry.ts"))];
    expect(files.some((f) => f.endsWith("/picture/build.ts"))).toBe(true);
    expect(files.filter((f) => f.includes("test-vectors"))).toEqual([]);
    expect(files.some((f) => f.endsWith("tax-year-verification.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/uk-take-home.ts"))).toBe(false);
  });

  it("exports what the phone's Home cards use", () => {
    expect(typeof selectHomeCardsFromRows).toBe("function");
    expect(typeof breathingRoomPhrase).toBe("function");
  });
});
