import type { BudgetGroupKey, BudgetRingSlice } from "@flump/finance-engine/budget";
import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import type { IconTileTone } from "../IconTile/IconTile.styles";

export const RING_SIZE = 208;
export const RING_THICKNESS = 20;
export const CHOSEN_THICKNESS = 29;
export const RING_GAP = 3;
export const RING_RADIUS = (RING_SIZE - CHOSEN_THICKNESS) / 2;
const MAX_GROWTH = { text: 1.2, width: 1.35 } as const;
const WIDTH_SHARE = 0.55;
const TOUCH_THICKNESS = 48;

export const BUDGET_SLICE_TONE = {
  housing: "teal",
  debt: "apricot",
  bills: "violet",
  expenses: "rose",
  other: "slate",
} as const satisfies Record<BudgetGroupKey, IconTileTone>;

/** The ring's size as a multiple of 208 points, for the row it is in and the text inside it. */
export const ringScale = (rowWidth: number, textScale: number): number =>
  Math.max(
    1,
    Math.min(textScale, MAX_GROWTH.text),
    Math.min((rowWidth * WIDTH_SHARE) / RING_SIZE, MAX_GROWTH.width),
  );

/** The slice under a touch, or null in the middle or outside the ring. */
export function sliceAt(
  slices: ReadonlyArray<BudgetRingSlice>,
  touchX: number,
  touchY: number,
): BudgetGroupKey | null {
  const x = touchX - RING_SIZE / 2;
  const y = touchY - RING_SIZE / 2;
  if (Math.abs(Math.hypot(x, y) - RING_RADIUS) > TOUCH_THICKNESS / 2) {
    return null;
  }
  const turn = (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1;
  return slices.find(({ start, end }) => turn >= start && turn < end)?.key ?? null;
}

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignItems: "center", gap: theme.spacing["2"], padding: theme.spacing["4"] },
    touch: StyleSheet.absoluteFill,
    middle: { alignItems: "center" },
    inside: {
      ...StyleSheet.absoluteFill,
      justifyContent: "center",
      paddingHorizontal: theme.spacing["10"],
    },
    centred: { textAlign: "center" },
  });
