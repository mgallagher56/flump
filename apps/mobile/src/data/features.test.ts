import { isFeatureOn } from "./features";

describe("isFeatureOn", () => {
  it("counts every area as open while the flags are not known", () => {
    expect(isFeatureOn(null, "debt")).toBe(true);
    expect(isFeatureOn(undefined, "debt")).toBe(true);
  });

  it("follows the list once it is read", () => {
    expect(isFeatureOn(["pay", "budget"], "budget")).toBe(true);
    expect(isFeatureOn(["pay", "budget"], "debt")).toBe(false);
    expect(isFeatureOn([], "pay")).toBe(false);
  });
});
