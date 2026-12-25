import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: {
      gap: theme.spacing["2"],
      paddingHorizontal: theme.spacing["4"],
      paddingVertical: theme.spacing["3"],
    },
    divided: { borderTopWidth: 1, borderTopColor: theme.colors["border.subtle"] },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
    link: { alignSelf: "flex-start" },
  });
