import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * The narrowest a footer tile may be at the normal text size, in points: web's `footerGrid`
 * (`MobileNavDrawer.styles.ts`) asks 8.5rem, room for "Calculators" on one line beside its 24 point
 * stamp. It grows with the text size, so at large text the set drops to one column sooner, as web's
 * rem does.
 */
export const FOOTER_TILE_MIN = 136;

/**
 * The More tab in the slide-out menu's grouping (A8; web's `MobileNavDrawer` and `NavMenu` at 390):
 * the groups as labelled sections on one card, the Settings set as compact tiles, Sign out apart.
 */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    page: { gap: theme.spacing["6"] },
    // Web's mobileMenuContainer: the groups 6 apart.
    sections: { gap: theme.spacing["2"] },
    section: { gap: theme.spacing["1"] },
    // Web's mobileSectionHeading: a quiet sentence-case label, 12 in from the card's rows.
    heading: {
      paddingHorizontal: theme.spacing["4"],
      paddingTop: theme.spacing["2"],
    },
    footer: { gap: theme.spacing["2"] },
    footerHeading: { paddingHorizontal: theme.spacing["1"] },
    // Web's footerGrid: two columns while two tiles fit, one below, 6 apart.
    grid: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
    // Web's footerGridLink: a small bordered tile on the canvas, at least the 44 point target.
    tile: {
      flexGrow: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["2"],
      minHeight: theme.sizes.touch,
      paddingHorizontal: theme.spacing["3"],
      paddingVertical: theme.spacing["3"],
      borderRadius: theme.radii.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors["surface.canvas"],
    },
    tilePressed: { backgroundColor: theme.colors["surface.subtle"] },
    // The word may wrap inside its tile, never run past the border.
    tileLabel: { flexShrink: 1 },
    // A tile's label with its "Coming soon" tag under it.
    tileText: { flexShrink: 1, alignItems: "flex-start", gap: theme.spacing["1"] },
    // The colour theme switch under the tiles, its words lined up with the heading's.
    theme: {
      paddingHorizontal: theme.spacing["1"],
      paddingVertical: theme.spacing["2"],
    },
    // Send feedback and Sign out sit apart at the foot, under a hairline, as web's drawer footer.
    signOut: {
      paddingTop: theme.spacing["3"],
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors["border.subtle"],
    },
    // The build's version, quiet, under Sign out.
    version: { paddingHorizontal: theme.spacing["1"] },
  });
