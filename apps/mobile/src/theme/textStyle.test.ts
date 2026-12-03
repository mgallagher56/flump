import { textStyles } from "@flump/tokens/native";
import { textStyle } from "./textStyle";

describe("textStyle", () => {
  it("copies the token's size, weight and line height and drops the font role", () => {
    // body.md in the tokens: 16 px, weight 400, line height 24.
    expect(textStyle("body.md")).toEqual({
      fontSize: 16,
      fontWeight: "400",
      lineHeight: 24,
      letterSpacing: 0,
    });
  });

  it("keeps tabular numerals on numeric styles", () => {
    expect(textStyle("numeric.md").fontVariant).toEqual(["tabular-nums"]);
  });

  it("draws the page title at web's phone size: the clamp's minimum", () => {
    // pageTitle in the tokens: clamp(2rem, 1.45rem + 1.8vw, 3rem), line height 1.15 and -0.02em.
    // At 390 points 1.45rem + 1.8vw is 23.2 + 7.02 = 30.2, under 2rem, so 32; 32 x 1.15 = 36.8;
    // 32 x -0.02 = -0.64. The font role is dropped, as for the fixed styles.
    expect(textStyle("pageTitle")).toEqual({
      fontSize: 32,
      fontWeight: "700",
      lineHeight: 36.8,
      letterSpacing: -0.64,
    });
  });

  it("draws the hero figure at web's phone size: numeric.hero's minimum, tabular", () => {
    // numeric.hero: clamp(2.25rem, 1.75rem + 2vw, 3rem); at 390 points 28 + 7.8 = 35.8, so 36;
    // line 1.2 is 43.2; -0.02em is -0.72.
    expect(textStyle("numeric.hero")).toEqual({
      fontSize: 36,
      fontWeight: "700",
      lineHeight: 43.2,
      letterSpacing: -0.72,
      fontVariant: ["tabular-nums"],
    });
  });

  it("reads the tokens rather than a copy", () => {
    expect(textStyle("heading.lg").fontSize).toBe(textStyles["heading.lg"].fontSize);
  });
});
