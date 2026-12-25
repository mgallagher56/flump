import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The width of web's `md` dialog, which holds the same help there. */
const CARD_MAX_WIDTH = 480;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    page: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: theme.spacing["6"],
    },
    scrim: { ...StyleSheet.absoluteFill, backgroundColor: theme.colors["surface.scrim"] },
    // As tall as what it holds, up to the window, where the words scroll under the held header.
    card: {
      flexShrink: 1,
      width: "100%",
      maxWidth: CARD_MAX_WIDTH,
      borderRadius: theme.radii.tray,
      borderWidth: 1,
      borderColor: theme.colors["border.subtle"],
      backgroundColor: theme.colors["surface.card"],
      boxShadow: theme.shadows.overlay,
    },
    header: {
      paddingHorizontal: theme.spacing["6"],
      paddingVertical: theme.spacing["4"],
      borderBottomWidth: 1,
      borderBottomColor: theme.colors["border.subtle"],
    },
    words: { flexGrow: 0, flexShrink: 1 },
    wordsContent: { padding: theme.spacing["6"] },
  });
