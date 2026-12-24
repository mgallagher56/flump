import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The narrowest a tile may be at the normal text size, in points: web's `featureTiles`, 6.5rem. */
const TILE_MIN = 104;

/**
 * How many tiles sit in a row of this width: three on most phones, two on the narrowest, and fewer
 * as the text grows, as web's rem does.
 */
export const tileColumns = (width: number, textScale: number): number =>
  Math.max(Math.floor(width / (TILE_MIN * Math.max(textScale, 1))), 1);

/** The More tab: web's All features grid (`AllFeatures.styles.ts`), then the app's own rows. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    page: { gap: theme.spacing["6"] },
    group: { gap: theme.spacing["2"] },
    heading: { paddingHorizontal: theme.spacing["1"] },
    tiles: { flexDirection: "row", flexWrap: "wrap" },
    // One page: its stamp over its name, like an app on a phone's home screen.
    tile: {
      alignItems: "center",
      gap: theme.spacing["2"],
      minHeight: theme.spacing["24"],
      paddingHorizontal: theme.spacing["1"],
      paddingVertical: theme.spacing["3"],
      borderRadius: theme.radii.lg,
    },
    tilePressed: { backgroundColor: theme.colors["surface.subtle"] },
    tileLabel: { textAlign: "center" },
    // A badge puts itself at the start of what holds it, so its own box is what the tile centres.
    tileBadge: { maxWidth: "100%" },
    // The colour theme, feedback and Sign out sit apart at the foot, under a hairline.
    footer: {
      gap: theme.spacing["2"],
      paddingTop: theme.spacing["4"],
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors["border.subtle"],
    },
    theme: { paddingHorizontal: theme.spacing["1"], paddingBottom: theme.spacing["2"] },
    // The build's version, quiet, under Sign out.
    version: { paddingHorizontal: theme.spacing["1"] },
  });
