import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: theme.colors["surface.canvas"] },
    list: { gap: theme.spacing["3"] },
    top: { flexDirection: "row", alignItems: "center", gap: theme.spacing["3"] },
    name: { flex: 1 },
  });
