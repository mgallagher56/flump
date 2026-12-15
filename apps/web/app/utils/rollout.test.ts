import { FEATURE_KEYS } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import { isFeatureOn, pageFeatureOf, shownPages } from "./rollout";

describe("rollout flags in the web app", () => {
  it("counts every area as on while the flags are unknown", () => {
    expect(FEATURE_KEYS.every((key) => isFeatureOn(null, key))).toBe(true);
    expect(shownPages(["budget", "tax", "custom"], null)).toEqual(["budget", "tax", "custom"]);
  });

  it("shows a chosen page only while its area is on, and passes other keys through", () => {
    const open = FEATURE_KEYS.filter((key) => key !== "selfAssessment" && key !== "debt");
    expect(shownPages(["budget", "tax", "debt", "custom"], open)).toEqual(["budget", "custom"]);
    expect(isFeatureOn(open, "debt")).toBe(false);
  });

  it("names each page's flag and none for a key that is not a page", () => {
    expect(pageFeatureOf("tax")).toBe("selfAssessment");
    expect(pageFeatureOf("accounts")).toBe("accountsList");
    expect(pageFeatureOf("takeHome")).toBeUndefined();
  });
});
