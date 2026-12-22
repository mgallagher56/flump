import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { ORB_GROUP_BOX } from "../OrbGroup/OrbGroup.styles";

/**
 * The most of the screen's height the sticky header may take; past it the title scrolls with the
 * page instead (M1 step 5 round 2, iOS AX5: three title lines covered about 40%).
 */
export const HEADER_MAX_SHARE = 0.25;

/** `side`: the room either side of the page's column (`useWindowPageSides`, theme/pageColumn.ts). */
export const createStyles = (theme: Theme, side: number = theme.spacing["page.gutter.sm"]) =>
  StyleSheet.create({
    // The header stays put while the page scrolls under it, so its lower edge takes web's sticky
    // top bar edge (TopBar.styles: a 1px `border` line on the bar's own background): scrolled rows
    // pass under a line, not a bare cut.
    bar: {
      backgroundColor: theme.colors["surface.canvas"],
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    // The bar's buttons, at the top of the one band: no line between them and the title, so the
    // header reads as one bar, not a strip of buttons stacked on a title bar.
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["2"],
      paddingLeft: theme.spacing["page.gutter.sm"],
      paddingRight: theme.spacing["1"],
    },
    // Back sits where the gutter would, at the start of the bar.
    rowWithBack: { paddingLeft: theme.spacing["1"] },
    spacer: { flex: 1 },
    // The page title, at web's pageTitle size; it wraps at large text rather than clip. The orbs
    // sit in its top right corner, inside the gutter.
    titleBlock: {
      marginHorizontal: side,
      marginTop: theme.spacing["4"],
      marginBottom: theme.spacing["1"],
    },
    // Under the buttons the title sits close, in the same band; with no buttons it keeps the full
    // space under the status bar.
    titleBlockUnderButtons: { marginTop: theme.spacing["0"] },
    // With orbs the band is at least the orb group's height, so the orbs sit inside the header and
    // never hang over the rows scrolled under it; the clip keeps anything ornamental inside too.
    titleBlockWithOrbs: { minHeight: ORB_GROUP_BOX.height, overflow: "hidden" },
    // The title stops the orb group's width short of the edge, as web's does (PageHeader.styles).
    // The heading font's g and y reach a little below its tight line, so the clip leaves them room.
    titleBesideOrbs: {
      paddingRight: ORB_GROUP_BOX.width,
      paddingBottom: theme.spacing["1"],
    },
    // The glyph keeps this padding inside the button: at 200% text the icon fills 48 points, so the
    // button grows rather than put the glyph against the screen edge (PauseMotionButton matches).
    menu: {
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radii.full,
      padding: theme.spacing["2"],
    },
  });
