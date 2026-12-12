import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The still orb in the card's corner (web's `errorStateOrb`): 44 points, 24 in from the corner. */
const STILL_ORB = { size: 44, inset: 24 } as const;
/** The orb picture is drawn at 140% of its disc, centred, as the header orbs (`OrbGroup`). */
const ORB_PICTURE_SCALE = 1.4;

/**
 * The way-in card's column (A4), shared by every way-in screen: the card and anything under it are
 * the full width up to 560, centred by the stack's `alignItems`. Never `alignSelf: "stretch"`: a
 * stretched child held to its `maxWidth` starts at the left edge, so on a tablet's 720 column the
 * card sat left of centre. Narrower than 560, as on every phone, it fills the width as before.
 */
export const WAY_IN_COLUMN = { maxWidth: 560, width: "100%" } as const;

/**
 * The status screens as web's error card (`RouteErrorState`, A4): the words and the way on in one
 * card, left aligned, 12 apart, at most 560 wide; one still orb in its top corner; anything that
 * belongs below the card (data rows, Sign out) under it.
 */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    stack: {
      alignSelf: "stretch",
      alignItems: "center",
      gap: theme.spacing["4"],
    },
    card: WAY_IN_COLUMN,
    content: { gap: theme.spacing["3"], alignItems: "flex-start" },
    // The words keep clear of the orb: its 44 points and the inset beside it.
    heading: { paddingRight: STILL_ORB.size },
    actions: { alignSelf: "stretch", gap: theme.spacing["3"], marginTop: theme.spacing["2"] },
    after: { ...WAY_IN_COLUMN, gap: theme.spacing["3"] },
    orb: {
      position: "absolute",
      top: STILL_ORB.inset,
      right: STILL_ORB.inset,
      width: STILL_ORB.size,
      height: STILL_ORB.size,
      borderRadius: STILL_ORB.size / 2,
      overflow: "hidden",
    },
    orbPicture: {
      position: "absolute",
      width: STILL_ORB.size * ORB_PICTURE_SCALE,
      height: STILL_ORB.size * ORB_PICTURE_SCALE,
      left: (STILL_ORB.size - STILL_ORB.size * ORB_PICTURE_SCALE) / 2,
      top: (STILL_ORB.size - STILL_ORB.size * ORB_PICTURE_SCALE) / 2,
    },
  });
