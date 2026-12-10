// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { formatEstimate, roundEstimate } from "./round-estimate.js";

describe("roundEstimate", () => {
  it("rounds to three significant figures from £1,000", () => {
    // 205,628: step 10^(5-2) = 1,000, 205.628 rounds to 206, so 206,000.
    expect(roundEstimate(205_628)).toBe(206_000);
    // 41,512: step 100, 415.12 rounds to 415, so 41,500.
    expect(roundEstimate(41_512)).toBe(41_500);
    // 1,000 is the edge: step 10, 100 exactly, so 1,000.
    expect(roundEstimate(1000)).toBe(1000);
    // 1,652: step 10, 165.2 rounds to 165, so 1,650.
    expect(roundEstimate(1652)).toBe(1650);
    // 1,000,499: step 10,000, 100.0499 rounds to 100, so 1,000,000.
    expect(roundEstimate(1_000_499)).toBe(1_000_000);
    // A negative figure rounds the same way: -13,852 to -13,900.
    expect(roundEstimate(-13_852)).toBe(-13_900);
  });

  it("keeps whole pounds under £1,000 and never gives -0", () => {
    // 999.6 is under the edge: whole pounds, 1,000.
    expect(roundEstimate(999.6)).toBe(1000);
    expect(roundEstimate(685.4)).toBe(685);
    expect(Object.is(roundEstimate(-0.4), 0)).toBe(true);
    expect(roundEstimate(0)).toBe(0);
  });

  it("reads a figure it cannot use as 0", () => {
    expect(roundEstimate(Number.NaN)).toBe(0);
    expect(roundEstimate(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

// A pounds formatter that writes a hyphen for a negative, as web's and the phone's do.
const pounds = (n: number) =>
  `${n < 0 ? "-" : ""}£${Math.abs(n).toLocaleString("en-GB", { maximumFractionDigits: 0 })}`;

describe("formatEstimate", () => {
  it("puts ~ before a rounded amount", () => {
    expect(formatEstimate(205_628, pounds)).toBe("~£206,000");
  });

  it("puts the minus sign before the ~ for a shortfall, never ~-£", () => {
    expect(formatEstimate(-2314, pounds)).toBe("−~£2,310");
    expect(formatEstimate(-486.2, pounds)).toBe("−~£486");
  });

  it("writes a nothing as ~£0, with no minus", () => {
    expect(formatEstimate(-0.4, pounds)).toBe("~£0");
  });
});
