// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { isComingSoon } from "./openAreas";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("isComingSoon", () => {
  it("marks nothing when the build did not read the list", () => {
    expect(isComingSoon("accounts")).toBe(false);
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", null);
    expect(isComingSoon("accounts")).toBe(false);
  });

  it("marks an area whose rollout flag is not on for everyone (early access: Pay and Budget)", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["pay", "budget", "calculators"]);
    expect(isComingSoon("pay")).toBe(false);
    expect(isComingSoon("budget")).toBe(false);
    expect(isComingSoon("accounts")).toBe(true);
    expect(isComingSoon("savings-and-pension")).toBe(true);
    expect(isComingSoon("debt-and-borrowing")).toBe(true);
    expect(isComingSoon("ai-connection")).toBe(true);
  });

  it("shows a two-part area as open once either part is", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["savings", "mortgage"]);
    expect(isComingSoon("savings-and-pension")).toBe(false);
    expect(isComingSoon("debt-and-borrowing")).toBe(false);
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["pension", "debt"]);
    expect(isComingSoon("savings-and-pension")).toBe(false);
    expect(isComingSoon("debt-and-borrowing")).toBe(false);
  });

  it("ignores keys it does not know, so an unknown key opens nothing", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["accountsListV2"]);
    expect(isComingSoon("accounts")).toBe(true);
  });
});
