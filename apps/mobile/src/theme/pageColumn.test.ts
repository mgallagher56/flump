import { breakpoints, spacing } from "@flump/tokens/native";
import { PAGE_COLUMN_MAX, pageGutter, pageSide } from "./pageColumn";

const theme = { spacing };
const SM = spacing["page.gutter.sm"];
const MD = spacing["page.gutter.md"];
const LG = spacing["page.gutter.lg"];

describe("pageGutter", () => {
  it.each([
    [320, SM],
    [430, SM],
    [breakpoints.md - 1, SM],
    [breakpoints.md, MD],
    [breakpoints.lg - 1, MD],
    [breakpoints.lg, LG],
    [1376, LG],
  ])("at %i points is %i", (width, gutter) => {
    expect(pageGutter(theme, width)).toBe(gutter);
  });

  it("steps with the web's page gutters", () => {
    expect([SM, MD, LG]).toEqual([16, 24, 40]);
  });
});

describe("pageSide", () => {
  it("is the phone gutter on every phone, so phone pages do not move", () => {
    for (const width of [320, 360, 393, 402, 430, 440]) {
      expect(pageSide(theme, width)).toBe(SM);
    }
  });

  it("keeps the gutter while the column still fills the width (iPad mini portrait, Split View)", () => {
    expect(pageSide(theme, 744)).toBe(SM);
    expect(pageSide(theme, breakpoints.md)).toBe(MD);
  });

  it("centres the column once the width is wider than the column", () => {
    for (const width of [1024, 1180, 1376]) {
      const side = pageSide(theme, width);
      expect(side).toBeGreaterThanOrEqual(LG);
      expect(width - 2 * side).toBeLessThanOrEqual(PAGE_COLUMN_MAX + 1);
      expect(width - 2 * side).toBeGreaterThanOrEqual(PAGE_COLUMN_MAX);
    }
  });

  it("never goes below the gutter, at any width", () => {
    for (let width = 0; width <= 2000; width += 7) {
      expect(pageSide(theme, width)).toBeGreaterThanOrEqual(pageGutter(theme, width));
      expect(Number.isInteger(pageSide(theme, width))).toBe(true);
    }
  });
});
