import { describe, expect, it } from "vite-plus/test";
import { PHONE, PRODUCT } from "./index.js";

describe("PRODUCT", () => {
  it("has https addresses with no path, so a path can be added to each", () => {
    for (const origin of Object.values(PRODUCT.origins)) {
      expect(new URL(origin).origin).toBe(origin);
      expect(origin.startsWith("https://")).toBe(true);
    }
  });

  it("keeps the names that live prices are found by", () => {
    // Stripe holds these: a different value here would sell nothing.
    expect(PRODUCT.paidPlan.priceKey).toBe("flump_plus");
  });

  it("gives a file name start that is safe on every system", () => {
    expect(PRODUCT.fileSlug).toMatch(/^[a-z0-9-]+$/);
  });
});

describe("PHONE", () => {
  it("keeps the names the store set-up and the sign-in service are given", () => {
    expect(PHONE.appId).toBe("io.flump.app");
    expect(PHONE.scheme).toBe("flump");
  });
});
