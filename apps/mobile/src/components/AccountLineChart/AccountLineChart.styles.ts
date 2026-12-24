import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const DOTS = { now: 5, month: 2.5, crowded: 1 } as const;
export const DOTTED = "0.1 6";
export const LINE = 2.5;
/** The drawing reaches this far past its plot, so a dot at an edge is whole. */
export const BLEED = 8;
/** Between a point and its amount, clear of the dot. */
export const AMOUNT_GAP = 8;
export const TICK = 6;
const LABEL_GAP = 8;
/** Into the panel's 16 points of padding, so a label stays 8 clear of the edge that cuts it. */
const PAST_PLOT = 8;

interface Placed {
  x: number;
  anchor: "start" | "middle" | "end";
  wideOnly: boolean;
  /** This month's: kept before the first month's. */
  now?: boolean;
}

/** A label's left edge in points, for the part of it that sits at its point. */
export const labelLeft = ({ x, anchor }: Placed, plotWidth: number, labelWidth: number): number =>
  x * plotWidth - (anchor === "end" ? labelWidth : anchor === "middle" ? labelWidth / 2 : 0);

const rank = ({ x, wideOnly, now }: Placed): number =>
  x === 1 ? 0 : now ? 1 : x === 0 ? 2 : wideOnly ? 4 : 3;

const ONE_LINE = { topOf: () => 0, height: 1 };

/**
 * The labels with room on this screen at this text size: the last first, then now, the first and
 * the rest. Only the last may run past the panel. Labels at their own heights (`rows`) may stand
 * one over the other.
 */
export function labelsThatFit<T extends Placed>(
  labels: ReadonlyArray<T>,
  plotWidth: number,
  widthOf: (label: T) => number,
  rows: { topOf: (label: T) => number; height: number } = ONE_LINE,
): Array<T> {
  const kept: Array<T> = [];
  for (const label of [...labels].sort((a, b) => rank(a) - rank(b))) {
    const left = labelLeft(label, plotWidth, widthOf(label));
    const inside =
      label.x === 1 || (left >= -PAST_PLOT && left + widthOf(label) <= plotWidth + PAST_PLOT);
    const clear = kept.every((other) => {
      const otherLeft = labelLeft(other, plotWidth, widthOf(other));
      return (
        Math.abs(rows.topOf(label) - rows.topOf(other)) >= rows.height ||
        left >= otherLeft + widthOf(other) + LABEL_GAP ||
        left + widthOf(label) + LABEL_GAP <= otherLeft
      );
    });
    if (inside && clear) {
      kept.push(label);
    }
  }
  return labels.filter((label) => kept.includes(label));
}

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    words: { gap: theme.spacing["1"] },
    figure: { gap: theme.spacing["3"] },
    panel: {
      padding: theme.spacing["4"],
      borderRadius: theme.radii.lg,
      overflow: "hidden",
    },
    tint: { ...StyleSheet.absoluteFill, opacity: theme.scheme === "dark" ? 0.13 : 0.09 },
    drawing: { position: "absolute", left: -BLEED, top: -BLEED },
    label: { position: "absolute" },
    axis: { marginTop: theme.spacing["1"] },
    key: { flexDirection: "row", flexWrap: "wrap", columnGap: theme.spacing["4"] },
    keyItem: { flexDirection: "row", alignItems: "center", gap: theme.spacing["2"] },
  });
