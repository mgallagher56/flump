import { type ComponentRef, type Ref, useMemo } from "react";
// The one place raw React Native text is allowed (biome.json, apps/mobile override).
import {
  Text as NativeText,
  type TextProps as NativeTextProps,
  StyleSheet,
  type TextStyle,
} from "react-native";
import { useTheme } from "../../theme/ThemeProvider";
import type { TextStyleKey } from "../../theme/textStyle";
import { createStyles, scaledTextStyle, type TextColor, wholeWordsFit } from "./Text.styles";

export interface TextProps
  extends Omit<NativeTextProps, "allowFontScaling" | "maxFontSizeMultiplier" | "numberOfLines"> {
  /** A token text style with a fixed size, or the page title. Defaults to `body.md`. */
  textStyle?: TextStyleKey;
  /** The web `Text` colour names. Defaults to `primary`. */
  color?: TextColor;
  /** Tabular numerals. Set it on every figure, date and percentage. */
  tabular?: boolean;
  /** One line with an ellipsis. */
  truncate?: boolean;
  /** At most this many lines. */
  lineClamp?: 1 | 2 | 3 | 4;
  /**
   * Never breaks inside a word (a title, a name, a button's words): it wraps between words, and a
   * word wider than the line shrinks the text to fit instead of splitting it ("Your accou / nts"
   * at the largest text size). The person's text size still applies: it only shrinks what cannot
   * fit, and never below `fontSizes.sm` at their size. Needs plain string children.
   */
  wholeWords?: boolean;
  /** For moving screen reader focus to a heading. */
  ref?: Ref<TextRef>;
}

/** What a `Text` ref holds. */
export type TextRef = ComponentRef<typeof NativeText>;

/**
 * All text in the app. Sizes follow the phone's text size setting, which cannot be turned off here.
 * Mirrors the web `Text` (CROSS-PLATFORM section 3): the same style, colour and tabular names.
 */
export function Text({
  textStyle = "body.md",
  color = "primary",
  tabular,
  truncate,
  lineClamp,
  wholeWords,
  style,
  ...props
}: TextProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const lines = truncate ? 1 : lineClamp;
  // A gallery preview draws the scale itself, so the phone's setting must not multiply it again.
  const preview = theme.textScale !== 1;
  // A style's own size (KpiStrip's words at 24) sets the floor's share, before the preview scale.
  const ownSize = wholeWords
    ? (StyleSheet.flatten(style) as TextStyle | undefined)?.fontSize
    : undefined;
  const drawnSize = typeof ownSize === "number" ? ownSize / theme.textScale : undefined;
  const fit =
    wholeWords && !lines ? wholeWordsFit(props.children, textStyle, theme, drawnSize) : null;

  return (
    <NativeText
      {...props}
      {...(lines ? { numberOfLines: lines, ellipsizeMode: "tail" as const } : {})}
      {...(fit ?? {})}
      {...(preview ? { allowFontScaling: false } : {})}
      style={[
        scaledTextStyle(textStyle, theme),
        styles[color],
        tabular ? styles.tabular : null,
        style,
      ]}
    />
  );
}
