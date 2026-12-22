import { StyleSheet } from "react-native";
import { MOBILE_WIDTH_STEPS } from "../../theme/pageColumn";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // Rises from the bottom over the form, which stays in view above it.
    page: { flex: 1, justifyContent: "flex-end", paddingTop: theme.spacing["12"] },
    scrim: { ...StyleSheet.absoluteFill, backgroundColor: theme.colors["surface.scrim"] },
    // Shrinks to the screen, so the choices scroll and Cancel stays in reach at 200% text.
    sheet: {
      flexShrink: 1,
      alignSelf: "center",
      width: "100%",
      maxWidth: MOBILE_WIDTH_STEPS.tablet,
      borderTopLeftRadius: theme.radii.tray,
      borderTopRightRadius: theme.radii.tray,
      backgroundColor: theme.colors["surface.card"],
      boxShadow: theme.shadows.overlay,
    },
    list: { flexGrow: 0, flexShrink: 1 },
    listContent: {
      gap: theme.spacing["3"],
      paddingHorizontal: theme.spacing["page.gutter.sm"],
      paddingTop: theme.spacing["5"],
      paddingBottom: theme.spacing["3"],
    },
    foot: {
      paddingHorizontal: theme.spacing["page.gutter.sm"],
      paddingBottom: theme.spacing["4"],
    },
  });
