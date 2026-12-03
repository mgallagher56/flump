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
export type TextStyleKey = FixedTextStyleKey | "pageTitle";

/**
 * A token text style as a React Native style. The token's `fontFamily` is a role name ("body",
 * "heading"), not an installed font, so it is left out and the system font is used until the brand
 * fonts are bundled. Sizes follow the system text size because React Native scales them by default.
 */
export function textStyle(key: TextStyleKey): TextStyle {
  if (key === "pageTitle") {
    const { fontSize, fontWeight, lineHeight, letterSpacing } = textStyles.pageTitle;
    return {
      fontSize: fontSize.min,
      fontWeight,
      lineHeight: lineHeight.min,
      letterSpacing: letterSpacing.min,
    };
  }
  const { fontFamily: _role, ...style } = textStyles[key];
  return style as TextStyle;
}
