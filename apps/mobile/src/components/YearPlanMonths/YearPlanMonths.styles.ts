import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

const BAR_WIDTH = 64;
const BAR_HEIGHT = 12;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    divided: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors["border.subtle"],
    },
    head: {
      paddingHorizontal: theme.spacing["4"],
      paddingVertical: theme.spacing["density.rowPadY"],
      gap: theme.spacing["1"],
    },
    headOpen: { backgroundColor: theme.colors["primary.subtle"] },
    line: { flexDirection: "row", alignItems: "center", gap: theme.spacing["3"] },
    lineStacked: { flexDirection: "column", alignItems: "stretch", gap: theme.spacing["1"] },
    name: { flex: 1 },
    result: { minWidth: 112, textAlign: "right" },
    strong: { fontWeight: "600" },
    bar: { width: BAR_WIDTH, height: BAR_HEIGHT, flexDirection: "row" },
    half: { flex: 1, height: BAR_HEIGHT },
    shortHalf: { alignItems: "flex-end" },
    middle: { width: 1, height: BAR_HEIGHT, backgroundColor: theme.colors["chart.baseline"] },
    leftOver: { height: BAR_HEIGHT, backgroundColor: theme.colors["chart.primary"] },
    short: { height: BAR_HEIGHT, backgroundColor: theme.colors["chart.other"] },
    detail: { padding: theme.spacing["4"], gap: theme.spacing["4"] },
    group: { gap: theme.spacing["1"] },
  });
