import { zIndex } from "@flump/tokens/native";
import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const stickySlotStyle = { zIndex: zIndex.sticky } as const;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: theme.colors["surface.canvas"],
    },
    content: {
      flexGrow: 1,
      paddingHorizontal: theme.spacing["page.gutter.sm"],
      paddingVertical: theme.spacing["page.top.sm"],
      gap: theme.spacing["density.gap"],
    },
    centred: { justifyContent: "center", alignItems: "center" },
    underHeader: { paddingTop: theme.spacing["density.gap"] },
    /** The same box pinned or not, so nothing below it moves when pinning flips. */
    stickyHeader: {
      marginHorizontal: -theme.spacing["page.gutter.sm"],
      paddingHorizontal: theme.spacing["page.gutter.sm"],
    },
    /** The pinned header's canvas and rule, taking no room: over the gap below it to the next item. */
    stickyBackdrop: {
      position: "absolute",
      left: 0,
      right: 0,
      top: 0,
      bottom: -theme.spacing["density.gap"],
      borderBottomWidth: 1,
      borderBottomColor: theme.colors["border.subtle"],
      backgroundColor: theme.colors["surface.canvas"],
    },
    /** With no title above, the backdrop also covers the page's top space. */
    stickyBackdropTop: { top: -theme.spacing["page.top.sm"] },
    header: {
      paddingHorizontal: theme.spacing["page.gutter.sm"],
      paddingTop: theme.spacing["page.top.sm"],
      paddingBottom: theme.spacing["density.gap"],
      borderBottomWidth: 1,
      borderBottomColor: theme.colors["border.subtle"],
    },
    overlay: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      paddingHorizontal: theme.spacing["page.gutter.sm"],
      paddingBottom: theme.spacing["4"],
      zIndex: zIndex.toast,
    },
  });
