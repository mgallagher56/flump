import { describe, expect, it } from "vite-plus/test";
import { marketingDeviceColors, marketingPhoneShadow } from "./device.js";
import { semanticTokens } from "./index.js";

describe("the marketing phone (owner, 11 Dec 2026)", () => {
  it("draws black glass and a black camera in both themes, as a real phone is", () => {
    for (const key of ["body", "camera"] as const) {
      const { base, _dark } = marketingDeviceColors[key].value;
      expect(_dark, key).toBe(base);
    }
  });

  it("keeps the phone out of the shared semantic tokens, so neither app nor phone gets it", () => {
    expect(semanticTokens.colors).not.toHaveProperty("device");
    expect(semanticTokens.shadows).not.toHaveProperty("phone");
  });

  it("follows the dark elevation rule: a lit hairline, and black at 0.3 at most", () => {
    const dark = marketingPhoneShadow.value._dark;
    expect(dark).toContain("inset 0 1px 0 rgba(255, 255, 255");
    const blacks = dark.split("rgba(0, 0, 0, ").slice(1);
    expect(blacks.length).toBeGreaterThan(0);
    for (const alpha of blacks) {
      expect(Number.parseFloat(alpha)).toBeLessThanOrEqual(0.3);
    }
  });
});
