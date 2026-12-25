import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const PAPER_WIDTH = 128;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    card: { gap: theme.spacing["3"], padding: theme.spacing["4"] },
    top: { flexDirection: "row", alignItems: "center", gap: theme.spacing["3"] },
    words: { flex: 1, alignItems: "flex-start", gap: theme.spacing["1"] },
    chip: {
      paddingHorizontal: theme.spacing["3"],
      paddingVertical: theme.spacing["1"],
      borderWidth: 1,
      borderColor: theme.colors["border.strong"],
      borderRadius: theme.radii.panel,
      backgroundColor: theme.colors["surface.card"],
    },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["3"] },
    open: { flexGrow: 1 },
  });
