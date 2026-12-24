// @vitest-environment node
import { FEATURE_KEYS } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import { hasBusinessSpace } from "./useSpaces";

const ON = { enabledPages: ["budget", "business"], country: "GB" };

describe("hasBusinessSpace", () => {
  it("needs the area to be known to be open, and Business to be switched on", () => {
    expect(hasBusinessSpace(ON, FEATURE_KEYS)).toBe(true);
    const closed = FEATURE_KEYS.filter((key) => key !== "business");
    expect(hasBusinessSpace(ON, closed)).toBe(false);
    expect(hasBusinessSpace(ON, null)).toBe(false);
    expect(hasBusinessSpace({ ...ON, enabledPages: ["budget"] }, FEATURE_KEYS)).toBe(false);
    expect(hasBusinessSpace(null, FEATURE_KEYS)).toBe(false);
  });
});
