import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: {
      gap: theme.spacing["2"],
      paddingHorizontal: theme.spacing["4"],
      paddingBottom: theme.spacing["3"],
    },
    words: { gap: theme.spacing["0"] },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
  });
