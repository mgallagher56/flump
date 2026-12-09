import type { ColorKey } from "@flump/tokens/native";
import { Platform, StyleSheet } from "react-native";
import type { TextStyle } from "react-native";
import { SHRINK_FLOOR, textStyle } from "../../theme/textStyle";
import type { TextStyleKey } from "../../theme/textStyle";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The same colour names as the web `Text` (packages/ui Text.styles.ts), each a token. */
const TEXT_COLORS = {
  primary: "text.primary",
  secondary: "text.secondary",
  muted: "text.muted",
  onContrast: "text.onContrast",
  onHero: "text.onHero",
  /** The hero's figure (web's `text.heroFigure`): the dark ink on the light mint, mint in Midnight. */
  heroFigure: "text.heroFigure",
  /** Secondary text on a grained card (W1 spec 6, ruling 5): lifted in Midnight. */
  onCardSecondary: "text.onCard.secondary",
  positive: "status.positive.text",
  warning: "status.warning.text",
  danger: "status.danger.text",
  info: "status.info.text",
} as const satisfies Record<string, ColorKey>;

export type TextColor = keyof typeof TEXT_COLORS;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    tabular: { fontVariant: ["tabular-nums"] },
    primary: { color: theme.colors[TEXT_COLORS.primary] },
    secondary: { color: theme.colors[TEXT_COLORS.secondary] },
    muted: { color: theme.colors[TEXT_COLORS.muted] },
    onContrast: { color: theme.colors[TEXT_COLORS.onContrast] },
    onHero: { color: theme.colors[TEXT_COLORS.onHero] },
    heroFigure: { color: theme.colors[TEXT_COLORS.heroFigure] },
    onCardSecondary: { color: theme.colors[TEXT_COLORS.onCardSecondary] },
    positive: { color: theme.colors[TEXT_COLORS.positive] },
    warning: { color: theme.colors[TEXT_COLORS.warning] },
    danger: { color: theme.colors[TEXT_COLORS.danger] },
    info: { color: theme.colors[TEXT_COLORS.info] },
  });

/**
 * Whether JS multiplies font sizes itself (turning `allowFontScaling` off): always in a gallery
 * preview, and on Android so live fontScale changes repaint open screens without waiting for
 * remounts. On iOS, native Dynamic Type updates text sizes directly.
 */
export function drawsOwnTextScale(theme: Theme): boolean {
  return theme.textScale !== 1 || Platform.OS === "android";
}

/** The font-size multiplier applied in JS for this theme and platform. */
export function textDrawScale(theme: Theme): number {
  if (theme.textScale !== 1) {
    return theme.textScale;
  }
  return Platform.OS === "android" ? (theme.fontScale ?? 1) : 1;
}

/**
 * The token text style at the active JS draw scale. On iOS at scale 1 this is the token style, and
 * the system text size scales it as usual.
 */
export function scaledTextStyle(key: TextStyleKey, theme: Theme): TextStyle {
  const base = textStyle(key);
  const scale = textDrawScale(theme);
  if (scale === 1) {
    return base;
  }
  return {
    ...base,
    fontSize: base.fontSize * scale,
    ...(base.lineHeight !== undefined && { lineHeight: base.lineHeight * scale }),
  };
}

/**
 * The text style for a single-line text input: body.md at the preview scale, without its line
 * height. iOS draws a single-line input's text at the bottom of a line height taller than the
 * font, so a typed "90" sat below "Until age", "£" and "%" beside it (iPhone check, 6 Dec 2026).
 * Without it iOS centres the text in the box by the font's own height, as the affix text
 * beside it is. Android already centred it; `textAlignVertical` keeps it so.
 */
export function inputTextStyle(theme: Theme): TextStyle {
  const { lineHeight: _dropped, ...style } = scaledTextStyle("body.md", theme);
  return { ...style, textAlignVertical: "center" };
}

/**
 * `wholeWords`: the least the text may shrink, as a share of the size it is drawn at. The floor is
 * `fontSizes.sm` at the person's text size, as a share of `drawnSize` where a style overrides the
 * token's size (a KPI figure in words at 24, not `numeric.kpi`'s 32), else the token's, and never
 * under SHRINK_FLOOR (at 200% text never smaller than at the default size). 1: never shrinks.
 */
export function wholeWordsFloor(key: TextStyleKey, theme: Theme, drawnSize?: number): number {
  const size = drawnSize ?? textStyle(key).fontSize;
  return Math.max(SHRINK_FLOOR, Math.min(1, theme.fontSizes.sm / size));
}

/** How much smaller each step makes a `wholeWords` text that broke inside a word. */
export const WHOLE_WORDS_STEP = 0.9;

/**
 * True when the laid-out lines break inside a word: a line ends on a letter or digit and the next
 * starts on one. A break after a space or a hyphen ("Debt-" / "free") is between words. Both
 * platforms keep the space that ended a line in that line's text.
 */
export function breaksInsideWord(lines: ReadonlyArray<string>): boolean {
  for (let i = 0; i < lines.length - 1; i += 1) {
    const end = (lines[i] ?? "").slice(-1);
    const start = (lines[i + 1] ?? "").slice(0, 1);
    if (/[\p{L}\p{N}]/u.test(end) && /[\p{L}\p{N}]/u.test(start)) {
      return true;
    }
  }
  return false;
}
