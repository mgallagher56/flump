import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    body: { gap: theme.spacing["4"] },
    /** Lines that belong together: a figure and its caption, the picker and its Save, the notes. */
    group: { gap: theme.spacing["2"] },
    /** The figure's name with its "Estimate" tag, wrapping where there is no room. */
    label: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: theme.spacing["2"],
    },
    action: { alignSelf: "flex-start" },
  });
