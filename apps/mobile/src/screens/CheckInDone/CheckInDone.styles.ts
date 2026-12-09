import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    block: { gap: theme.spacing["2"], alignSelf: "stretch" },
    // The month in brief on a paper slip (web's `briefBlock`): paper fill, its edge, the card shadow.
    slip: {
      gap: theme.spacing["1"],
      alignSelf: "stretch",
      paddingVertical: theme.spacing["4"],
      paddingHorizontal: theme.spacing["4"],
      borderRadius: theme.radii.lg,
      borderWidth: 1,
      borderColor: theme.colors["material.paper.edge"],
      backgroundColor: theme.colors["material.paper.fill"],
      boxShadow: theme.shadows.card,
    },
    // Net worth on the mint card (web's `netWorthBlock`): no grain, the card shadow.
    mint: {
      gap: theme.spacing["1"],
      alignSelf: "stretch",
      alignItems: "flex-start",
      paddingVertical: theme.spacing["4"],
      paddingHorizontal: theme.spacing["4"],
      borderRadius: theme.radii.xl,
      backgroundColor: theme.colors["surface.mintCard"],
      boxShadow: theme.shadows.card,
    },
    // Name above figure: holds at 200% text and 320 points wide without clipping.
    row: { gap: theme.spacing["1"], paddingVertical: theme.spacing["2"] },
    figure: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: theme.spacing["2"],
    },
    // The two actions on one line (web's `summaryActions`), wrapping when they cannot fit.
    actions: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: theme.spacing["3"],
      alignSelf: "stretch",
    },
  });
