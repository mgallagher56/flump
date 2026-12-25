import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // The outline is drawn inside the 48 point target, which leaves room over the title under it.
    // The switch comes once the business's name is read, so it must be no taller than the header's
    // other buttons: any more and the whole page drops as it appears.
    target: { flexShrink: 1, paddingVertical: theme.spacing["1"] },
    button: {
      flexDirection: "row",
      alignItems: "center",
      flexGrow: 1,
      flexShrink: 1,
      gap: theme.spacing["2"],
      paddingHorizontal: theme.spacing["3"],
      borderWidth: 1,
      borderColor: theme.colors.border,
      borderRadius: theme.radii.full,
      backgroundColor: theme.colors["surface.card"],
    },
    // A name of several lines: a corner that still fits it, and room above and below the words.
    targetLargeText: { paddingVertical: theme.spacing["0"] },
    buttonLargeText: {
      borderRadius: theme.radii.tray,
      paddingVertical: theme.spacing["1"],
    },
    pressed: { backgroundColor: theme.colors["surface.subtle"] },
    // A long business name is cut short before it pushes the bar's other buttons off the screen
    // (at large text it has a row of its own, and wraps).
    name: { flexShrink: 1 },
  });
