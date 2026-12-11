import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * `sides`: from the window's edges to the page's column, safe areas included (`useWindowPageSides`,
 * theme/pageColumn.ts). The notice sits outside the page's safe-area padding, so it pads both.
 */
export const createStyles = (
  theme: Theme,
  sides: { readonly left: number; readonly right: number } = {
    left: theme.spacing["page.gutter.sm"],
    right: theme.spacing["page.gutter.sm"],
  },
) =>
  StyleSheet.create({
    box: {
      marginLeft: sides.left,
      marginRight: sides.right,
      marginTop: theme.spacing["3"],
      padding: theme.spacing["3"],
      gap: theme.spacing["2"],
      borderWidth: 1,
      borderRadius: theme.radii.card,
      backgroundColor: theme.colors["status.info.bg"],
      borderColor: theme.colors["status.info.border"],
    },
    inline: { gap: theme.spacing["2"] },
    action: { alignItems: "flex-start" },
    list: {
      paddingHorizontal: theme.spacing["page.gutter.sm"],
      paddingVertical: theme.spacing["4"],
      gap: theme.spacing["5"],
    },
    item: { gap: theme.spacing["2"] },
    field: { gap: theme.spacing["1"] },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
  });
