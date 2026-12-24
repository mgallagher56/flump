import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    // Two fields side by side where both fit, one under the other where they do not.
    pair: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["3"] },
    half: { flexGrow: 1, flexShrink: 1, flexBasis: theme.spacing["32"] },
    changes: { gap: theme.spacing["2"] },
    buttons: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
    row: { gap: theme.spacing["3"] },
    actions: { gap: theme.spacing["2"] },
  });
