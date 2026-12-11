import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** `side`: the room either side of the page's column (`useWindowPageSide`, theme/pageColumn.ts). */
export const createStyles = (theme: Theme, side: number = theme.spacing["page.gutter.sm"]) =>
  StyleSheet.create({
    frame: { flex: 1, backgroundColor: theme.colors["surface.canvas"] },
    notice: {
      marginHorizontal: side,
      marginTop: theme.spacing["3"],
      padding: theme.spacing["3"],
      gap: theme.spacing["2"],
      borderWidth: 1,
      borderRadius: theme.radii.card,
      backgroundColor: theme.colors["status.info.bg"],
      borderColor: theme.colors["status.info.border"],
    },
    action: { alignItems: "flex-start" },
    body: { flex: 1 },
  });
