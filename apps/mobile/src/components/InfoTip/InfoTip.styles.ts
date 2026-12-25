import { StyleSheet } from "react-native";
import type { ViewStyle } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { ICON_SIZES, MAX_ICON_SCALE, SMALL_STAMP_PAD } from "../Icon/Icon.styles";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: {
      alignSelf: "stretch",
      gap: theme.spacing["2"],
    },
    // Web's KPI label row (KpiCard.styles kpiLabel): the "i" right after the label's words, not
    // pushed to the far edge; the label wraps before the "i" moves.
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["2"],
    },
    // The same row at large text with `reachBack` off: the words over the "i", which keeps its
    // leading edge and reaches forward (`rowTriggerBeside`).
    rowStacked: {
      alignItems: "flex-start",
      gap: theme.spacing["2"],
    },
    rowInRoom: { alignItems: "flex-end" },
    slotStacked: { alignSelf: "stretch" },
    endBeside: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: theme.spacing["3"],
    },
    // The column's width, so a long label wraps and keeps its "i" inside the card.
    overEnd: { alignSelf: "stretch" },
    besideEnd: { flexShrink: 1 },
    // Still at the far edge when a long label sends it to a line of its own.
    end: { marginLeft: "auto" },
    endUnder: { alignItems: "flex-start", gap: theme.spacing["1"] },
    labelSlot: {
      flexShrink: 1,
      minWidth: 0,
    },
    fill: { flexGrow: 1 },
    levelTrigger: { alignSelf: "flex-start", marginVertical: 0 },
    // Beside a label the "i" takes only its glyph's width in the row, so a short label beside it
    // stays on one line in a half-width card; its 48 point target reaches back over the gap and
    // the label's end, the glyph drawn at the target's trailing edge.
    rowTrigger: { alignItems: "flex-end" },
    trigger: {
      alignSelf: "flex-start",
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radii.control,
    },
    // Level with the words beside it. The button's own `flex-start`, which keeps one on its own from
    // stretching, put a 16 point glyph at the top of a 24 point line, 4 points above their middle.
    triggerInRow: { alignSelf: "center" },
    panel: {
      alignSelf: "stretch",
      backgroundColor: theme.colors["surface.subtle"],
      borderColor: theme.colors.border,
      borderWidth: 1,
      borderRadius: theme.radii.control,
      padding: theme.spacing["3"],
      gap: theme.spacing["1"],
    },
  });

/**
 * How far the "i" beside a label reaches back over it: its 48 point target less the glyph's width
 * at this text size (Icon grows the glyph with the text, up to twice), so the row keeps only the
 * glyph's width and the glyph never overlaps the words. Above and below it reaches out evenly, so
 * the row is only as tall as the label or the glyph, as web's one-line label row (KpiCard.styles
 * kpiLabel); the target stays 48 square, reaching into the card's padding and the gap under the
 * row, where nothing else takes a tap (M1 step 5 round 2, C: the label sat low in a KPI card).
 */
type TriggerOverlap = { marginLeft: number; marginVertical: number };

/**
 * A stamped "i" draws its paper disc `SMALL_STAMP_PAD` of the glyph beyond the glyph on each side,
 * so it reaches back that much less: the row's gap (`spacing.2`) then stays clear between the
 * label's end and the disc at every text size, as the device check at 200% text asked (S12).
 */
export function rowTriggerOverlap(theme: Theme, textScale: number, stamp = false): TriggerOverlap {
  const glyph = Math.round(ICON_SIZES.sm * Math.min(Math.max(textScale, 1), MAX_ICON_SCALE));
  const spare = Math.min(0, glyph - theme.sizes["control.lg"]);
  const disc = stamp ? glyph * SMALL_STAMP_PAD : 0;
  return { marginLeft: Math.min(0, spare + disc), marginVertical: spare / 2 };
}

export interface CornerPlace {
  pad: number;
  line: number;
}

const glyphAt = (textScale: number): number =>
  Math.round(ICON_SIZES.sm * Math.min(Math.max(textScale, 1), MAX_ICON_SCALE));

export function cornerTrigger(
  theme: Theme,
  textScale: number,
  { pad, line }: CornerPlace,
  after = 0,
): ViewStyle {
  const target = theme.sizes["control.lg"];
  return {
    position: "absolute",
    zIndex: 1,
    top: Math.max(0, pad + (line * textScale - target) / 2),
    right: Math.max(0, pad + (glyphAt(textScale) - target) / 2) + after * target,
  };
}

export function cornerRoom(theme: Theme, textScale: number, buttons: number): number {
  return buttons === 0
    ? 0
    : glyphAt(textScale) + theme.spacing["2"] + (buttons - 1) * theme.sizes["control.lg"];
}

/**
 * The "i" beside a label that must not reach back over it (`reachBack` off, the hero): the glyph
 * at the target's leading edge, right after the row's gap (and a stamp's disc), the 48 point
 * target reaching forward into the row's free end instead. Its pressed square (Android's ripple)
 * then never covers the label's words (S22 device check at 320 dp: "Left each month before
 * housing" lost its end under it). Above and below it reaches out as `rowTriggerOverlap`.
 */
export function rowTriggerBeside(
  theme: Theme,
  textScale: number,
  stamp = false,
): TriggerOverlap & { alignItems: "flex-start" } {
  const glyph = Math.round(ICON_SIZES.sm * Math.min(Math.max(textScale, 1), MAX_ICON_SCALE));
  const spare = Math.min(0, glyph - theme.sizes["control.lg"]);
  const disc = stamp ? glyph * SMALL_STAMP_PAD : 0;
  return { marginLeft: disc, marginVertical: spare / 2, alignItems: "flex-start" };
}

/**
 * The "i" under its words (a full-width row at large text): as `rowTriggerBeside`, but its target
 * reaches up only across the gap to the words, never over them.
 */
export function stackedTrigger(
  theme: Theme,
  textScale: number,
  stamp = false,
): ReturnType<typeof rowTriggerBeside> & { marginTop: number } {
  const beside = rowTriggerBeside(theme, textScale, stamp);
  return { ...beside, marginTop: Math.max(beside.marginVertical, -theme.spacing["2"]) };
}

/**
 * The "i" at the end of a full-width row, in line with one in the corner above it (`cornerTrigger`):
 * its target starts where the words end and reaches past the glyph into the card's padding.
 */
export function rowTriggerAtEnd(theme: Theme, textScale: number) {
  const spare = Math.min(0, glyphAt(textScale) - theme.sizes["control.lg"]) / 2;
  return {
    marginLeft: Math.max(spare, -theme.spacing["2"]),
    marginRight: spare,
    marginVertical: spare,
  };
}

/** `rowTriggerAtEnd` under its words at large text: at the row's end, never up over the words. */
export function stackedTriggerAtEnd(theme: Theme, textScale: number) {
  const atEnd = rowTriggerAtEnd(theme, textScale);
  return {
    ...atEnd,
    alignSelf: "flex-end",
    marginTop: Math.max(atEnd.marginVertical, -theme.spacing["2"]),
  } as const;
}

export interface RowRoom {
  above: number;
  below: number;
  line: number;
}

export function triggerInRoom(
  theme: Theme,
  textScale: number,
  { above, below, line }: RowRoom,
): ViewStyle {
  return {
    alignSelf: "flex-end",
    marginTop: -above,
    marginBottom: -below,
    minHeight: theme.sizes["control.lg"],
    alignItems: "flex-start",
    justifyContent: "flex-end",
    paddingBottom: Math.max(0, below + (line * textScale - glyphAt(textScale)) / 2),
  };
}
