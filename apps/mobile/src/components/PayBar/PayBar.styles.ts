import type { PayShare } from "@flump/finance-engine/pay";
import type { ColorKey } from "@flump/tokens/native";
import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

const HEIGHT = 28;
const SWATCH = 12;

export const PART_COLOUR = {
  takeHome: "chart.series1",
  incomeTax: "chart.series4",
  nationalInsurance: "chart.series5",
  pension: "chart.series6",
  studentLoan: "chart.other",
} as const satisfies Record<PayShare["part"], ColorKey>;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    stack: { gap: theme.spacing["4"] },
    track: {
      flexDirection: "row",
      gap: 3,
      height: HEIGHT,
      borderRadius: theme.radii.md,
      overflow: "hidden",
    },
    facts: { gap: theme.spacing["3"] },
    row: { flexDirection: "row", alignItems: "center", gap: theme.spacing["3"] },
    swatch: { width: SWATCH, height: SWATCH, borderRadius: theme.radii.sm },
    fact: {
      flex: 1,
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      columnGap: theme.spacing["3"],
    },
    amount: { alignItems: "flex-end" },
    figures: { flexDirection: "row", alignItems: "center", gap: theme.spacing["3"] },
  });
