import { describe, expect, it } from "vite-plus/test";
import { sanitizeCsvFormula } from "./csv.js";

describe("sanitizeCsvFormula", () => {
  it.each([
    ["=SUM(A1:A2)", "'=SUM(A1:A2)"],
    ["+1+1", "'+1+1"],
    ["-cmd|' /C calc'!A0", "'-cmd|' /C calc'!A0"],
    ["@SUM(1,1)", "'@SUM(1,1)"],
    ["\t=1", "'\t=1"],
    ["\r=1", "'\r=1"],
    ["\tplain", "'\tplain"],
    ["  =1+1", "'  =1+1"],
    ["\n@SUM(1,1)", "'\n@SUM(1,1)"],
  ])("puts a quote before %j", (input, expected) => {
    expect(sanitizeCsvFormula(input)).toBe(expected);
  });

  it.each(["Current account", "2026-11-16", " a = b", ""])("leaves %j as it is", (input) => {
    expect(sanitizeCsvFormula(input)).toBe(input);
  });
});
