import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * Settings' spacing (app redesign A9): the cards a section apart. On a wide page the picked page
 * fills the pane under its title, which keeps the page's top space as the list beside it does.
 */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    page: { gap: theme.spacing["6"] },
    pane: { flex: 1 },
    paneTitle: { paddingTop: theme.spacing["page.top.sm"] },
  });
