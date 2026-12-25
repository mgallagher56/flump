import { zIndex } from "@flump/tokens/native";
import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const stickySlotStyle = { zIndex: zIndex.sticky } as const;

/** What a title keeps under itself past the page's gap, so its first line stands clear of it. */
const underTitle = (theme: Theme) =>
  theme.spacing["page.top.sm"] + theme.spacing["1"] - theme.spacing["density.gap"];

/**
 * `side` is the room either side of the content: the phone gutter, or more on a tablet so one
 * column sits in the middle (`pageSide`, theme/pageColumn.ts).
 */
export const createStyles = (theme: Theme, side: number = theme.spacing["page.gutter.sm"]) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: theme.colors["surface.canvas"],
    },
    content: {
      flexGrow: 1,
      paddingHorizontal: side,
      paddingVertical: theme.spacing["page.top.sm"],
      gap: theme.spacing["density.gap"],
    },
    centred: { justifyContent: "center", alignItems: "center" },
    // Centred content under a scrolling title: centred in the room the title leaves.
    centredUnderTitle: {
      flexGrow: 1,
      justifyContent: "center",
      alignItems: "center",
      gap: theme.spacing["density.gap"],
    },
    // The title right under the header's buttons: up over the page's top space, which it puts back
    // below itself, so the title and buttons read as one band.
    titleUnderButtons: {
      marginTop: -theme.spacing["page.top.sm"],
      marginBottom: underTitle(theme),
    },
    // The row of the area's pages runs edge to edge over the page's gutters. The row keeps its own
    // room before the title, as it may draw nothing.
    areaPages: { marginHorizontal: -side },
    // A larger title with no buttons over it keeps the page's top space, and the same room below.
    largeTitleAlone: { marginBottom: underTitle(theme) },
    // A wide page of panes: the panes keep the top and bottom space, each in its own scroll.
    fill: { flexGrow: 1, flexShrink: 1, paddingVertical: 0 },
    underHeader: { paddingTop: theme.spacing["density.gap"] },
    /** The same box pinned or not, so nothing below it moves when pinning flips. */
    stickyHeader: {
      marginHorizontal: -side,
      paddingHorizontal: side,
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
    /** The backdrop also covers the page's top space, or under a title the gap below it. */
    stickyBackdropTop: { top: -theme.spacing["page.top.sm"] },
    stickyBackdropUnderTitle: { top: -theme.spacing["density.gap"] },
    header: {
      paddingHorizontal: side,
      paddingTop: theme.spacing["page.top.sm"],
      paddingBottom: theme.spacing["density.gap"],
      borderBottomWidth: 1,
      borderBottomColor: theme.colors["border.subtle"],
    },
    /** The set-up form's bar on its own wash: no rule, and only the room its buttons need. */
    headerOnBackdrop: { paddingTop: 0, paddingBottom: 0, borderBottomWidth: 0 },
    backdrop: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
    foot: { position: "absolute", right: 0, bottom: 0, left: 0 },
    /** The content ends where the footer starts. */
    overFooter: { paddingBottom: 0 },
    footer: { paddingHorizontal: side, paddingBottom: theme.spacing["3"] },
    overlay: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      paddingHorizontal: side,
      paddingBottom: theme.spacing["4"],
      zIndex: zIndex.toast,
    },
  });
