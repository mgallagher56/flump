import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Green for something done, the neutral info surface for a notice. Never red: a toast reports. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: {
      alignSelf: "stretch",
      borderWidth: 1,
      borderRadius: theme.radii.card,
      padding: theme.spacing["3"],
    },
    done: {
      backgroundColor: theme.colors["status.positive.bg"],
      borderColor: theme.colors["status.positive.border"],
    },
    notice: {
      backgroundColor: theme.colors["status.info.bg"],
      borderColor: theme.colors["status.info.border"],
    },
    overlay: {
      boxShadow: theme.shadows.overlay,
    },
  });
