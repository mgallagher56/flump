import { useMemo } from "react";
import type { ComponentRef, Ref } from "react";
// The one place raw React Native text is allowed (no-restricted-imports in .oxlintrc.json).
import { Text as NativeText, StyleSheet, useWindowDimensions, View } from "react-native";
import type { TextProps as NativeTextProps, TextStyle } from "react-native";
import type { TextStyleKey } from "../../theme/textStyle";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles, namesSomething, scaledTextStyle, wholeWordsFloor } from "./Text.styles";
import type { TextColor } from "./Text.styles";
import { useWholeWords } from "./useWholeWords";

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
   * when a word is wider than the text's box ("Persona / l current account" at the largest text
   * size) the text is drawn smaller, from its first frame, never below `wholeWordsFloor`. No line limit,
   * so nothing is cut off. The person's text size still applies. On by default for a heading or the
   * page title (`namesSomething`), off for everything else.
   */
  wholeWords?: boolean;
  /**
   * The largest multiple of the design size this text is drawn at, whatever the phone's text size
   * asks for. Only for words with no room to grow that can also be read at the person's own size
   * another way (a tab's label, shown full size while the tab is held). Anything else wraps.
   */
  maxTextScale?: number;
  /** For moving screen reader focus to a heading. */
  ref?: Ref<TextRef>;
}

/** What a `Text` ref holds. */
export type TextRef = ComponentRef<typeof NativeText>;

/**
 * All text in the app. Sizes follow the phone's text size setting, which cannot be turned off here;
 * `maxTextScale` limits how far a tab's label follows it.
 * Mirrors the web `Text` (CROSS-PLATFORM section 3): the same style, colour and tabular names.
 */
export function Text({
  textStyle = "body.md",
  color = "primary",
  tabular,
  truncate,
  lineClamp,
  wholeWords = namesSomething(textStyle),
  maxTextScale,
  style,
  ref,
  ...props
}: TextProps) {
  const current = useTheme();
  const { fontScale } = useWindowDimensions();
  // A gallery preview draws the scale itself, so the phone's setting must not multiply it again.
  const preview = current.textScale !== 1;
  // The native text limits the phone's setting, but never to under 100%. What is left of the limit
  // (all of it in a preview) sizes the style itself, less what a phone set under 100% already takes.
  const theme = useMemo(() => {
    if (maxTextScale === undefined) {
      return current;
    }
    const limit = preview ? maxTextScale : maxTextScale / Math.min(fontScale, 1);
    return limit >= current.textScale ? current : { ...current, textScale: limit };
  }, [current, fontScale, maxTextScale, preview]);
  const styles = useMemo(() => createStyles(theme), [theme]);
  const lines = truncate ? 1 : lineClamp;
  const base = StyleSheet.flatten([scaledTextStyle(textStyle, theme), style]) as TextStyle;
  // A style's own size (KpiStrip's words at 24) sets the floor's share, before the preview scale.
  const ownSize = (StyleSheet.flatten(style) as TextStyle | undefined)?.fontSize;
  const drawnSize = typeof ownSize === "number" ? ownSize / theme.textScale : undefined;
  const fits = wholeWords && !lines;
  const textScale = preview ? theme.textScale : fontScale;
  const floor = fits ? wholeWordsFloor(textStyle, theme, textScale, drawnSize) : 1;
  const { children, onTextLayout } = props;
  const { shrink, probe, box, words, onLines } = useWholeWords({
    on: fits,
    floor,
    textScale,
    children,
    base,
    fontScale,
    ref,
  });
  const shrunk =
    fits && shrink < 1 && typeof base.fontSize === "number"
      ? {
          fontSize: base.fontSize * shrink,
          ...(base.lineHeight !== undefined && { lineHeight: base.lineHeight * shrink }),
        }
      : null;

  const sizing: { allowFontScaling?: boolean; maxFontSizeMultiplier?: number } = {};
  if (preview) {
    sizing.allowFontScaling = false;
  } else if (maxTextScale !== undefined) {
    sizing.maxFontSizeMultiplier = Math.max(1, maxTextScale);
  }
  const { fontFamily, fontSize, fontStyle, fontWeight, letterSpacing, textTransform } = {
    ...base,
    ...shrunk,
  };

  return (
    <>
      <NativeText
        // With fontScale in Android's configChanges an open page kept its old text size until revisited
        // (S18 device check). A new native text, as a revisit makes, is built and measured at the
        // phone's new size. Remounting this leaf loses nothing: it holds no state.
        key={fontScale}
        ref={box}
        {...props}
        {...(lines ? { numberOfLines: lines, ellipsizeMode: "tail" as const } : {})}
        onTextLayout={(event) => {
          onTextLayout?.(event);
          onLines(event.nativeEvent.lines);
        }}
        {...sizing}
        style={[
          scaledTextStyle(textStyle, theme),
          styles[color],
          tabular ? styles.tabular : null,
          lines ? null : styles.unclipped,
          style,
          shrunk,
        ]}
      />
      {probe === null ? null : (
        <View
          style={styles.probe}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <NativeText
            ref={words}
            {...sizing}
            style={[
              { fontFamily, fontSize, fontStyle, fontWeight, letterSpacing, textTransform },
              tabular ? styles.tabular : null,
            ]}
          >
            {probe}
          </NativeText>
        </View>
      )}
    </>
  );
}
