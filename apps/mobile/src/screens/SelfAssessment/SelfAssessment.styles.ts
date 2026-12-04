import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    section: { gap: theme.spacing["3"] },
    group: { gap: theme.spacing["2"] },
    links: { gap: theme.spacing["1"], alignItems: "flex-start" },
    // At least the 48 point target; the name and count wrap at large text rather than clip.
    sourceRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["3"],
      minHeight: theme.sizes["control.lg"],
      paddingVertical: theme.spacing["density.rowPadY"],
    },
    pressed: { backgroundColor: theme.colors["surface.subtle"] },
    sourceText: { flex: 1, gap: theme.spacing["1"] },
    sourceTotal: { alignItems: "flex-end" },
    menu: { gap: theme.spacing["2"] },
    menuButton: { alignSelf: "flex-start" },
    menuItems: { gap: theme.spacing["2"], alignItems: "flex-start" },
  });
