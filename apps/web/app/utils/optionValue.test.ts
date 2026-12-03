// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { oneOf, optionValue } from "./optionValue";

const OPTIONS = [
  { value: "monthly", label: "a month" },
  { value: "annual", label: "a year" },
] as const;

describe("optionValue", () => {
  it("returns the matching option's value", () => {
    expect(optionValue(OPTIONS, "annual")).toBe("annual");
  });
  it("returns undefined for a value that is not an option", () => {
    expect(optionValue(OPTIONS, "weekly")).toBeUndefined();
    expect(optionValue(OPTIONS, "")).toBeUndefined();
  });
});

describe("oneOf", () => {
  it("returns the member that equals the value", () => {
    expect(oneOf(["a", "b"] as const, "b")).toBe("b");
  });
  it("returns undefined for a non-member", () => {
    expect(oneOf(["a", "b"] as const, "c")).toBeUndefined();
  });
});
