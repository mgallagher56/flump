// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { isTransparentColour } from "./colours";

describe("isTransparentColour", () => {
  it.each([
    "transparent",
    "rgba(0, 0, 0, 0)",
    "oklch(0 0 0 / 0)",
    "oklch(0.5 0.1 120 / 0%)",
    "color(srgb 0 0 0 / 0)",
  ])("counts %s as transparent", (colour) => {
    expect(isTransparentColour(colour)).toBe(true);
  });

  it.each([
    "rgb(0, 0, 0)",
    "rgba(0, 0, 0, 0.5)",
    "oklch(0.93 0.04 170)",
    "oklch(0.93 0.04 170 / 0.4)",
    "oklch(0 0 0 / 1%)",
    "",
  ])("counts %s as a colour", (colour) => {
    expect(isTransparentColour(colour)).toBe(false);
  });
});
