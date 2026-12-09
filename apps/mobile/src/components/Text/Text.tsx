import { useMemo, useState } from "react";
import type { ComponentRef, Ref } from "react";
// The one place raw React Native text is allowed (no-restricted-imports in .oxlintrc.json).
import { Text as NativeText, StyleSheet } from "react-native";
import type { TextProps as NativeTextProps, TextStyle } from "react-native";
import { SHRINK_FLOOR } from "../../theme/textStyle";
import type { TextStyleKey } from "../../theme/textStyle";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import {
  breaksInsideWord,
  createStyles,
  drawsOwnTextScale,
  scaledTextStyle,
  textDrawScale,
  WHOLE_WORDS_STEP,
  wholeWordsFloor,
} from "./Text.styles";
import type { TextColor } from "./Text.styles";

export interface TextProps extends Omit<
  NativeTextProps,
  "allowFontScaling" | "maxFontSizeMultiplier" | "numberOfLines"
> {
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
   * Never breaks inside a word (a title, a name, a button's words): it wraps between words, and
   * when a laid-out line breaks inside a word ("Persona / l current account" at the largest text
   * size) the text steps smaller until it does not, never below `wholeWordsFloor`. No line limit,
   * so nothing is cut off. The person's text size still applies.
   */
  wholeWords?: boolean;
  /**
   * Optional lower floor for `wholeWords`, clamped to `[SHRINK_FLOOR, 1]` so text at 200% is
   * never smaller than at the default size.
   */
  wholeWordsMinScale?: number;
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
  wholeWordsMinScale,
  style,
  ...props
}: TextProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const lines = truncate ? 1 : lineClamp;
  // A gallery preview or Android draws the scale itself, so the phone's setting must not multiply it again.
  const ownScale = drawsOwnTextScale(theme);
  const scale = textDrawScale(theme);
  const base = StyleSheet.flatten([scaledTextStyle(textStyle, theme), style]) as TextStyle;
  // A style's own size (KpiStrip's words at 24) sets the floor's share, before the draw scale.
  const ownSize = (StyleSheet.flatten(style) as TextStyle | undefined)?.fontSize;
  const drawnSize = typeof ownSize === "number" ? ownSize / scale : undefined;
  const fits = wholeWords === true && !lines;
  const defaultFloor = fits ? wholeWordsFloor(textStyle, theme, drawnSize) : 1;
  const floor =
    fits && wholeWordsMinScale !== undefined
      ? Math.max(SHRINK_FLOOR, Math.min(1, wholeWordsMinScale))
      : defaultFloor;
  const { children, onTextLayout } = props;
  // The step reached for these words at this size: new words or a new text size start at full size.
  const key = `${String(children)}@${String(base.fontSize)}@${String(theme.fontScale)}`;
  const [step, setStep] = useState({ key, shrink: 1 });
  const shrink = step.key === key ? step.shrink : 1;
  const shrunk =
    fits && shrink < 1 && typeof base.fontSize === "number"
      ? {
          fontSize: base.fontSize * shrink,
          ...(base.lineHeight !== undefined && { lineHeight: base.lineHeight * shrink }),
        }
      : null;

  return (
    <NativeText
      {...props}
      {...(lines ? { numberOfLines: lines, ellipsizeMode: "tail" as const } : {})}
      onTextLayout={(event) => {
        onTextLayout?.(event);
        if (!fits || shrink <= floor) {
          return;
        }
        if (breaksInsideWord(event.nativeEvent.lines.map((line) => line.text))) {
          setStep({ key, shrink: Math.max(floor, shrink * WHOLE_WORDS_STEP) });
        }
      }}
      {...(ownScale ? { allowFontScaling: false } : {})}
      style={[
        scaledTextStyle(textStyle, theme),
        styles[color],
        tabular ? styles.tabular : null,
        style,
        shrunk,
      ]}
    />
  );
}
