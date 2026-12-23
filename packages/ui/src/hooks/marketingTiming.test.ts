import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { calmEase, calmInOutEase, cubicBezier, marketingMs } from "./marketingTiming";

// Expected points worked by hand from the curve's own definition. At parameter s, with control
// points a and b, each coordinate is 3(1-s)^2 s a + 3(1-s) s^2 b + s^3:
//   s = 0.2: 0.384a + 0.096b + 0.008     s = 0.3: 0.441a + 0.189b + 0.027
//   s = 0.5: 0.375a + 0.375b + 0.125     s = 0.7: 0.189a + 0.441b + 0.343
describe("cubicBezier", () => {
  it.each([
    // CSS "ease". s = 0.5: x = 0.375 x 0.25 x 2 + 0.125, y = 0.0375 + 0.375 + 0.125.
    { points: [0.25, 0.1, 0.25, 1], x: 0.3125, y: 0.5375 },
    // Steep in the middle: x = 0.441 + 0.027, y = 0.189 + 0.027, both at s = 0.3.
    { points: [1, 0, 0, 1], x: 0.468, y: 0.216 },
    // The same curve past the middle, s = 0.7: x = 0.189 + 0.343, y = 0.441 + 0.343.
    { points: [1, 0, 0, 1], x: 0.532, y: 0.784 },
    // Flat at the start: x = 0.008 and 0.027, y = 0.096 + 0.008 and 0.189 + 0.027.
    { points: [0, 0, 0, 1], x: 0.008, y: 0.104 },
    { points: [0, 0, 0, 1], x: 0.027, y: 0.216 },
    { points: [0, 0, 0, 1], x: 0.343, y: 0.784 },
  ] as const)("is at $y when a move on $points is at $x of its time", ({ points, x, y }) => {
    const [x1, y1, x2, y2] = points;
    expect(cubicBezier(x1, y1, x2, y2)(x)).toBeCloseTo(y, 5);
  });

  it("holds the ends before the start and after the end", () => {
    const ease = cubicBezier(0.25, 0.1, 0.25, 1);
    expect(ease(-0.5)).toBe(0);
    expect(ease(1.5)).toBe(1);
  });
});

describe("the marketing tokens", () => {
  afterEach(() => {
    vi.doUnmock("@flump/tokens");
    vi.resetModules();
  });

  it("follows the calm curves", () => {
    // cubic-bezier(0.25, 0.1, 0.2, 1) at s = 0.5: x = 0.09375 + 0.075 + 0.125, y = 0.5375.
    expect(calmEase(0.29375)).toBeCloseTo(0.5375, 5);
    // cubic-bezier(0.45, 0, 0.3, 1) at s = 0.5: x = 0.16875 + 0.1125 + 0.125, y = 0.375 + 0.125.
    expect(calmInOutEase(0.40625)).toBeCloseTo(0.5, 5);
    expect(marketingMs("count")).toBe(2240);
  });

  it.each(["linear", "cubic-bezier(0.25, 0.1, 0.2)"])(
    "refuses a token that is not a full curve: %s",
    async (value) => {
      vi.resetModules();
      vi.doMock("@flump/tokens", () => ({
        marketingDurations: {},
        marketingEasings: { calm: { value }, calmInOut: { value } },
      }));
      await expect(import("./marketingTiming")).rejects.toThrow(
        `Not a cubic-bezier easing: ${value}`,
      );
    },
  );
});
