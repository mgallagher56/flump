import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["3"] },
    header: { gap: theme.spacing["1"] },
    // The amount sits under its switch, so both wrap at large text.
    toggle: { gap: theme.spacing["1"] },
    fact: { gap: theme.spacing["1"] },
    // Each button at its own width, wrapping to a second line at large text.
    actions: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
  });
