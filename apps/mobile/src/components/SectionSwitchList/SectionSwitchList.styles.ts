import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    list: { alignSelf: "stretch", gap: theme.spacing["3"] },
    // The stamp at the start, the switch with its words taking the rest of the row.
    row: { flexDirection: "row", alignItems: "center", gap: theme.spacing["3"] },
    // Large text: the stamp stays by the name, as an account row's.
    rowLarge: { alignItems: "flex-start" },
    switch: { flex: 1, gap: theme.spacing["1"] },
    note: {
      padding: theme.spacing["3"],
      borderRadius: theme.radii.lg,
      backgroundColor: theme.colors["surface.subtle"],
    },
  });
