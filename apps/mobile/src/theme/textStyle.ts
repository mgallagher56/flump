import { textStyles } from "@flump/tokens/native";
import type { TextStyle } from "react-native";

type TokenTextStyleKey = keyof typeof textStyles;

/** The token text styles with one fixed size. Other fluid styles (display, heading.xl, numeric.hero) need the screen width and come later. */
export type FixedTextStyleKey = {
  [K in TokenTextStyleKey]: (typeof textStyles)[K]["fontSize"] extends number ? K : never;
}[TokenTextStyleKey];

/**
 * The text styles the app can draw: the fixed ones and the page title. Web sizes the page title
 * with `clamp(2rem, 1.45rem + 1.8vw, 3rem)` (packages/tokens typography.ts), which stays at its
 * minimum below 489 points wide. The app runs on phones only (`supportsTablet: false`), all
 * narrower than that, so it takes the token's minimum size, line height and letter spacing.
 */
export type TextStyleKey = FixedTextStyleKey | FluidTextStyleKey;

/**
 * The fluid styles a phone draws at their minimum. `numeric.hero` is web's
 * `clamp(2.25rem, 1.75rem + 2vw, 3rem)`, which stays at 36 below 400 points wide; a 430 point
 * phone would draw 36.6, so the minimum stands for every phone, as for the page title.
 */
type FluidTextStyleKey = "pageTitle" | "numeric.hero";

/**
 * A token text style as a React Native style. The token's `fontFamily` is a role name ("body",
 * "heading"), not an installed font, so it is left out and the system font is used until the brand
 * fonts are bundled. Sizes follow the system text size because React Native scales them by default.
 */
/** A text style whose size, line height and letter spacing are set, as every token style's are. */
export type SizedTextStyle = TextStyle & {
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
};

export function textStyle(key: TextStyleKey): SizedTextStyle {
  if (key === "pageTitle" || key === "numeric.hero") {
    const { fontFamily: _role, fontSize, lineHeight, letterSpacing, ...rest } = textStyles[key];
    return {
      ...(rest as TextStyle),
      fontSize: fontSize.min,
      lineHeight: lineHeight.min,
      letterSpacing: letterSpacing.min,
    };
  }
  const { fontFamily: _role, ...style } = textStyles[key];
  return style;
}

/**
 * The least a text kept to its lines may shrink (`minimumFontScale`): half its drawn size, so at 200%
 * text it is never smaller than at the default size (coordinator, 3 Dec 2026). Where that is not
 * enough, the text wraps instead.
 */
export const SHRINK_FLOOR = 0.5;
