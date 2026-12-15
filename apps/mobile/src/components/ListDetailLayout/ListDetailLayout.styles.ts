import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * A list and detail page on a wide page: the list in a column of its own width on the left, a rule,
 * then the detail filling the rest. Each scrolls on its own and keeps the page's top space.
 */
export const createStyles = (theme: Theme, listWidth: number) =>
  StyleSheet.create({
    // Fills the page's height; outside a page (the gallery) as tall as its content.
    row: { flexGrow: 1, flexShrink: 1, flexDirection: "row", gap: theme.spacing["density.gap"] },
    list: { width: listWidth, flexGrow: 0, flexShrink: 0 },
    listContent: { paddingVertical: theme.spacing["page.top.sm"] },
    detail: {
      flex: 1,
      minWidth: 0,
      borderLeftWidth: 1,
      borderLeftColor: theme.colors["border.subtle"],
      paddingLeft: theme.spacing["density.gap"],
    },
    empty: { paddingVertical: theme.spacing["page.top.sm"] },
  });
