import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // A line of its own once open, beside nothing.
    group: { width: "100%", gap: theme.spacing["density.gap"] },
    open: { alignSelf: "flex-start" },
    // Side by side while they fit; at large text they wrap rather than clip.
    actions: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["density.gap"] },
  });
