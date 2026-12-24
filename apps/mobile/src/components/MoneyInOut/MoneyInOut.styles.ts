import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

const BAR_HEIGHT = 28;
const SWATCH = 12;
const PART_GAP = 2;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    stack: { gap: theme.spacing["4"] },
    bars: { gap: theme.spacing["1"] },
    bar: {
      flexDirection: "row",
      gap: PART_GAP,
      height: BAR_HEIGHT,
      borderRadius: theme.radii.md,
      overflow: "hidden",
    },
    rest: { backgroundColor: "transparent" },
    income: { backgroundColor: theme.colors["chart.primary"] },
    goingOut: { backgroundColor: theme.colors["chart.other"] },
    saved: { backgroundColor: theme.colors["chart.series2"] },
    leftOver: { backgroundColor: theme.colors["chart.primary"] },
    legend: {
      flexDirection: "row",
      flexWrap: "wrap",
      columnGap: theme.spacing["5"],
      rowGap: theme.spacing["2"],
    },
    legendItem: { flexDirection: "row", alignItems: "center", gap: theme.spacing["2"] },
    swatch: { width: SWATCH, height: SWATCH, borderRadius: theme.radii.sm },
    divided: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors["border.subtle"],
    },
    opener: { minHeight: 48, justifyContent: "center" },
    lines: { paddingLeft: theme.spacing["4"] },
    down: { transform: [{ rotate: "90deg" }] },
    up: { transform: [{ rotate: "-90deg" }] },
  });
