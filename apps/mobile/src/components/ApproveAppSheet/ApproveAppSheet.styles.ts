import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    points: {
      paddingVertical: theme.spacing["3"],
      borderTopWidth: 1,
      borderBottomWidth: 1,
      borderColor: theme.colors.border,
    },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["3"] },
    approve: { flexGrow: 1 },
  });
