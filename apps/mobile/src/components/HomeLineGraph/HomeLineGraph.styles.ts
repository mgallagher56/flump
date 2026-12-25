import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const STROKE = 2;
export const DOTS = "0.1 5";
export const DOT_RADIUS = 4;
export const TICK = 4;
export const INSET = 6;
export const RULE_OPACITY = { line: 0.35, tick: 0.7 } as const;

const PLOT = { share: 0.18, min: 50, max: 96 } as const;
const TINT = { light: 0.09, dark: 0.13 } as const satisfies Record<Theme["scheme"], number>;
const LABEL_WIDTH = { char: 0.53, base: 0.65 } as const;
const LABEL_GAP = 5;

export const plotHeight = (width: number): number =>
  Math.min(PLOT.max, Math.max(PLOT.min, Math.round(width * PLOT.share)));

interface AxisWords {
  start: string | null;
  now: string;
  end: string | null;
}

export function monthsThatFit(
  theme: Theme,
  { start, now, end }: AxisWords,
  { width, nowAt, textScale }: { width: number; nowAt: number; textScale: number },
): { start: boolean; nowLeft: number | null } {
  const size = (words: string) =>
    (words.length * LABEL_WIDTH.char + LABEL_WIDTH.base) *
    theme.textStyles["label.sm"].fontSize *
    textScale;
  const room = (words: string | null) => (words === null ? 0 : size(words) + LABEL_GAP);
  const startFits = start !== null && room(start) + size(end ?? now) <= width;
  const tick = nowAt * width;
  const least = startFits ? room(start) : 0;
  const most = width - room(end) - size(now);
  const left = Math.min(most, Math.max(least, tick - size(now) / 2));
  const touchesTick = left <= tick && left + size(now) >= tick - 1;
  return { start: startFits, nowLeft: left >= least && touchesTick ? left : null };
}

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    panel: {
      alignSelf: "stretch",
      overflow: "hidden",
      borderRadius: theme.radii.lg,
      paddingHorizontal: theme.spacing["4"],
      paddingTop: theme.spacing["3"],
      paddingBottom: theme.spacing["2"],
    },
    tint: { ...StyleSheet.absoluteFill, opacity: TINT[theme.scheme] },
    plot: { marginTop: -INSET, marginHorizontal: -INSET },
    row: { flexDirection: "row", justifyContent: "space-between" },
    now: { position: "absolute", top: 0 },
  });
