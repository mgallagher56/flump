import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The widest the dialog's card grows, on a tablet or a phone on its side. */
const CARD_MAX_WIDTH = 400;

/** Android's dialog only: iOS draws its own alert (CROSS-PLATFORM section 4). */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    page: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: theme.spacing["6"],
    },
    scrim: { ...StyleSheet.absoluteFill, backgroundColor: theme.colors["surface.scrim"] },
    // Shrinks to the screen, so the words scroll and both buttons stay in reach at 200% text.
    card: {
      flexShrink: 1,
      width: "100%",
      maxWidth: CARD_MAX_WIDTH,
      gap: theme.spacing["6"],
      padding: theme.spacing["6"],
      borderRadius: theme.radii.tray,
      borderWidth: 1,
      borderColor: theme.colors["border.subtle"],
      backgroundColor: theme.colors["surface.card"],
      boxShadow: theme.shadows.overlay,
    },
    words: { flexGrow: 0, flexShrink: 1 },
    wordsContent: { gap: theme.spacing["2"] },
    actions: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "flex-end",
      gap: theme.spacing["3"],
    },
  });
