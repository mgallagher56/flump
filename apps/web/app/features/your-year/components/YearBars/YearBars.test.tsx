import { describe, expect, it } from "vite-plus/test";
import { labelsEveryYear, yearAxis } from "./YearBars";

describe("yearAxis", () => {
  it("always holds zero and every bar", () => {
    expect(yearAxis([4200, 9300])).toEqual([0, 9300]);
    expect(yearAxis([-6200, 7100])).toEqual([-6200, 7100]);
    expect(yearAxis([-900, -300])).toEqual([-900, 0]);
  });

  it("still has a height when every year is £0", () => {
    expect(yearAxis([0, 0])).toEqual([0, 1]);
  });
});

describe("labelsEveryYear", () => {
  it("fits six years on a wide screen and four on a phone", () => {
    expect([6, 7].map((n) => labelsEveryYear(n, false))).toEqual([true, false]);
    expect([4, 5].map((n) => labelsEveryYear(n, true))).toEqual([true, false]);
  });
});
