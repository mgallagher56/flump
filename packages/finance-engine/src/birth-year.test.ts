// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { parseBirthYear, ukCalendarYear } from "./birth-year.js";

describe("parseBirthYear", () => {
  it.each([
    ["1900", 1900],
    ["2026", 2026],
    [" 1984 ", 1984],
    ["", null],
    [" ", null],
    ["1899", "invalid"],
    ["2027", "invalid"],
    ["86", "invalid"],
    ["19850", "invalid"],
    ["01985", "invalid"],
    ["1985.5", "invalid"],
    ["19a0", "invalid"],
  ])("reads %j in 2026 as %j", (text, expected) => {
    expect(parseBirthYear(text, 2026)).toBe(expected);
  });
});

describe("ukCalendarYear", () => {
  it("turns at midnight in the UK", () => {
    expect(ukCalendarYear(new Date("2026-12-31T23:59:59Z"))).toBe(2026);
    expect(ukCalendarYear(new Date("2027-01-01T00:00:00Z"))).toBe(2027);
  });
});
