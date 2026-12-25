import type { ColorKey } from "@flump/tokens/native";
import type { ReactNode } from "react";
import { StyleSheet } from "react-native";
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
  /** The hero's figure (web's `text.heroFigure`): the dark ink on the light mint, off-white in Midnight. */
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
    // React Native clips a text at its box unless told otherwise, and Android sets the last line's
    // box to the line height alone: on a line tighter than the font, as the page title's is, that cut
    // the bottom off "g" and "y". Only text with a line limit has anything to hide.
    unclipped: { overflow: "visible" },
    // Beside the text only while it is measured, before anything is drawn. Wide enough for any word.
    probe: { position: "absolute", flexDirection: "row", width: 10_000, opacity: 0 },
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
 * The token text style at the theme's preview scale. At scale 1 (the app) this is the token style,
 * and the system text size scales it as usual.
 */
export function scaledTextStyle(key: TextStyleKey, theme: Theme): TextStyle {
  const base = textStyle(key);
  if (theme.textScale === 1) {
    return base;
  }
  return {
    ...base,
    fontSize: base.fontSize * theme.textScale,
    ...(base.lineHeight !== undefined && { lineHeight: base.lineHeight * theme.textScale }),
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
 * The styles that name a page or a section. Their words are few and large, so they are the first to
 * run out of room at large text: `Text` keeps them whole unless told not to.
 */
export function namesSomething(key: TextStyleKey): boolean {
  return key === "pageTitle" || key.startsWith("heading.");
}

/** WCAG 1.4.4's mark: words resized to 200% are as large as it asks, so past it they have room to give. */
const RESIZED_SCALE = 2;

/**
 * `wholeWords`: the least the text may shrink, as a share of the size it is drawn at. The floor is
 * `fontSizes.sm` at the person's text size, as a share of `drawnSize` where a style overrides the
 * token's size (a KPI figure in words at 24, not `numeric.kpi`'s 32), else the token's. Past 200%
 * (iPhone goes to 312%) every style may also step down as far as its own size at 200%, or a 14 point
 * label could not step at all. Never under SHRINK_FLOOR (at 200% text never smaller than at the
 * default size). 1: never shrinks.
 */
export function wholeWordsFloor(
  key: TextStyleKey,
  theme: Theme,
  textScale: number,
  drawnSize?: number,
): number {
  const size = drawnSize ?? textStyle(key).fontSize;
  const share = Math.min(1, theme.fontSizes.sm / size, RESIZED_SCALE / textScale);
  return Math.max(SHRINK_FLOOR, share);
}

/**
 * How much smaller each step makes a `wholeWords` text that breaks inside a word after it is drawn (a
 * column that got narrower, or text at the default size, which is not measured). The first size is measured, not stepped to (`useWholeWords`).
 */
export const WHOLE_WORDS_STEP = 0.95;

/**
 * A text's words one to a line, split where a line may break: at a space (not a no-break one), and
 * after a dash, or a hyphen or slash with no figure after it ("2025-26"). Null when the children are not plain words.
 */
export function wordLines(children: ReactNode): string | null {
  const parts = Array.isArray(children) ? (children as ReadonlyArray<ReactNode>) : [children];
  if (!parts.every((part) => typeof part === "string" || typeof part === "number")) {
    return null;
  }
  const words = parts
    .join("")
    .split(/[^\S\u00a0\u202f]/u)
    .join("\n")
    .replaceAll(/[-/](?!\d)|[–—]/gu, "$&\n");
  return words.trim() === "" ? null : words;
}

/** The room a text's own side padding takes from its words. */
export function sidePadding(style: TextStyle): number {
  const side = (own: unknown) => {
    const value = own ?? style.paddingHorizontal ?? style.padding;
    return typeof value === "number" ? value : 0;
  };
  return side(style.paddingLeft) + side(style.paddingRight);
}

/** What no line chooses to end on: a mark that belongs to what follows it ("£", "("). */
const OPENS = /[\p{Sc}\p{Ps}\p{Pi}]/u;
/** What no line chooses to start on: a mark that belongs to what came before it (":", ")", "%"). */
const CLOSES = /[\p{Pe}\p{Pf}.,:;!?%'…]/u;
const ENDS_IN_WORD = /[\p{L}\p{N}'’]/u;
const STARTS_IN_WORD = /[\p{L}\p{N}]/u;
/** A mark inside a figure: "£641," / "700". */
const FIGURE_MARK = /\p{N}[.,:]/u;

/**
 * True when the laid-out lines break inside a word, its punctuation included: "Balanc" / "e", and
 * "MoneyHelper" / ": pensions" (iPhone's largest text, 23 Dec 2026). A break after a space or a
 * hyphen ("Debt-" / "free") is between words. Both platforms keep the space that ended a line in
 * that line's text.
 */
export function breaksInsideWord(lines: ReadonlyArray<string>): boolean {
  for (let i = 1; i < lines.length; i += 1) {
    // Only the characters either side of the break are looked at.
    const before = lines[i - 1] ?? "";
    const end = before.slice(-1);
    const start = (lines[i] ?? "").slice(0, 1);
    if (end === "" || start === "" || /\s/u.test(end)) {
      continue;
    }
    if (
      OPENS.test(end) ||
      CLOSES.test(start) ||
      (ENDS_IN_WORD.test(end) && STARTS_IN_WORD.test(start)) ||
      (FIGURE_MARK.test(before.slice(-2)) && /\p{N}/u.test(start))
    ) {
      return true;
    }
  }
  return false;
}
