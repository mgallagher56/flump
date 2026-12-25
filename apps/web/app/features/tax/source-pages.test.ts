// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { isSourcePageSource } from "./source-pages";

describe("source pages", () => {
  it("knows the four sources with a page and nothing else", () => {
    expect(["self-employed", "rental", "savings", "paye"].every(isSourcePageSource)).toBe(true);
    expect(isSourcePageSource("pension")).toBe(false);
    expect(isSourcePageSource(undefined)).toBe(false);
  });
});
