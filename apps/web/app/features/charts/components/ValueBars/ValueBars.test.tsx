import { describe, expect, it } from "vite-plus/test";
import { barAxis } from "./ValueBars";

describe("barAxis", () => {
  it("always holds zero and every bar", () => {
    expect(barAxis([4200, 9300])).toEqual([0, 9300]);
    expect(barAxis([-6200, 7100])).toEqual([-6200, 7100]);
    expect(barAxis([-900, null, -300])).toEqual([-900, 0]);
  });

  it("still has a height when every value is 0", () => {
    expect(barAxis([0, 0])).toEqual([0, 1]);
  });
});
