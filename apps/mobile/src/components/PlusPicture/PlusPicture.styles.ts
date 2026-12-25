import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    stack: { gap: theme.spacing["2"] },
    row: { flexDirection: "row", alignItems: "center", gap: theme.spacing["3"] },
    words: { flex: 1, gap: theme.spacing["1"] },
    item: {
      padding: theme.spacing["3"],
      borderWidth: 1,
      borderColor: theme.colors.border,
      borderRadius: theme.radii.lg,
      backgroundColor: theme.colors["surface.card"],
    },
    picked: {
      borderColor: theme.colors["primary.solid"],
      backgroundColor: theme.colors["primary.subtle"],
    },
    figure: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      columnGap: theme.spacing["3"],
    },
    said: { maxWidth: "88%", padding: theme.spacing["3"], borderRadius: theme.radii.lg },
    byPerson: { alignSelf: "flex-end", backgroundColor: theme.colors["primary.subtle"] },
    byApp: { alignSelf: "flex-start", backgroundColor: theme.colors["surface.sunken"] },
    months: { flexDirection: "row", gap: theme.spacing["3"] },
    monthsStacked: { flexDirection: "column" },
    month: { flexGrow: 1, flexBasis: 0 },
    monthStacked: { flexBasis: "auto" },
    amount: { fontVariant: ["tabular-nums"] },
    receipts: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
  });
