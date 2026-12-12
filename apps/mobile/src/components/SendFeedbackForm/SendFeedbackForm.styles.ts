import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["4"] },
    field: { gap: theme.spacing["1"] },
    // The message down to the buttons, spaced as the rest of the form.
    reach: { gap: theme.spacing["4"] },
    // Cancel then Send, wrapping onto two lines at large text rather than clipping.
    actions: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "flex-end",
      gap: theme.spacing["2"],
    },
  });
