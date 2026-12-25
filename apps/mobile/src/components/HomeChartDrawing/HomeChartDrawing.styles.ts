import type { ColorKey } from "@flump/tokens/native";
import type { SceneTone } from "@repo/ui/home-charts";
import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Each role a chart is drawn in, as a colour of the phone's theme. */
const TONE_COLOR: Readonly<Record<SceneTone, ColorKey>> = {
  series1: "chart.series1",
  series2: "chart.series2",
  series3: "chart.series3",
  series4: "chart.series4",
  series5: "chart.series5",
  series6: "chart.series6",
  series7: "chart.series7",
  series8: "chart.series8",
  other: "chart.other",
  leftOver: "chart.other",
  grid: "chart.grid",
  baseline: "chart.baseline",
  card: "surface.card",
  subtle: "surface.subtle",
  text: "text.primary",
  muted: "text.muted",
};

export const toneInk = (theme: Theme, tone: SceneTone): string => theme.colors[TONE_COLOR[tone]];

const SWATCH = 12;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    beside: { flexDirection: "row", alignItems: "center", gap: theme.spacing["6"] },
    rows: { gap: theme.spacing["2"] },
    rowsBeside: { flexGrow: 1, flexShrink: 1 },
    row: { flexDirection: "row", alignItems: "center", gap: theme.spacing["2"] },
    rowWords: {
      flexDirection: "row",
      flexGrow: 1,
      flexShrink: 1,
      gap: theme.spacing["2"],
    },
    /** At large text the amount goes under the name, so neither splits to make room. */
    rowWordsLarge: { flexDirection: "column", gap: 0 },
    rowLabel: { flexGrow: 1, flexShrink: 1 },
    rowDetail: { flexShrink: 0, textAlign: "right" },
    rowDetailLarge: { textAlign: "left" },
    key: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["3"] },
    keyItem: { flexDirection: "row", alignItems: "center", gap: theme.spacing["2"], flexShrink: 1 },
    swatch: {
      width: SWATCH,
      height: SWATCH,
      borderRadius: theme.radii.xs,
      borderWidth: 1.5,
      overflow: "hidden",
    },
    keyWords: { flexShrink: 1 },
    swatchFill: { flexGrow: 1 },
    ring: { borderRadius: SWATCH / 2 },
  });
