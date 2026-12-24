import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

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
    // Buttons only, over a title that scrolls with the page: the line is `line`'s, drawn only once
    // the title is under the bar, so at the top of the page the buttons and title read as one band.
    barOverTitle: { borderBottomColor: "transparent" },
    line: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: -1,
      height: 1,
      backgroundColor: theme.colors.border,
    },
    // The name in the bar, on one line in the room between Back and the actions.
    barTitle: { flex: 1 },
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
    // The switch has an outline, so the title under it needs room that a bare glyph does not.
    rowWithSwitch: { paddingBottom: theme.spacing["2"] },
    spacer: { flex: 1 },
    // A long business name is cut short, so the bar's buttons keep their room.
    switch: { flexShrink: 1 },
    // At large text: over the area's pages and the title, inside the gutter.
    switchRow: {
      flexDirection: "row",
      paddingHorizontal: side,
      marginBottom: theme.spacing["4"],
    },
    // The page title where the header keeps it, inside the gutter.
    titleBlock: {
      marginHorizontal: side,
      marginTop: theme.spacing["4"],
      marginBottom: theme.spacing["1"],
    },
    // Under the buttons the title sits close, in the same band; with no buttons it keeps the full
    // space under the status bar.
    titleBlockUnderButtons: { marginTop: theme.spacing["0"] },
    // The glyph keeps this padding inside the button: at 200% text the icon fills 48 points, so the
    // button grows rather than put the glyph against the screen edge (PauseMotionButton matches).
    menu: {
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radii.full,
      padding: theme.spacing["2"],
    },
  });
