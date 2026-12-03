import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    bar: { backgroundColor: theme.colors["surface.canvas"] },
    // The bar's buttons, with the border under them: the page title sits below it on the canvas,
    // as in the prototype's phone captures.
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["2"],
      paddingLeft: theme.spacing["page.gutter.sm"],
      paddingRight: theme.spacing["1"],
      paddingVertical: theme.spacing["1"],
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    // Back sits where the gutter would, at the start of the bar.
    rowWithBack: { paddingLeft: theme.spacing["1"] },
    spacer: { flex: 1 },
    // The page title, at web's pageTitle size; it wraps at large text rather than clip.
    title: {
      paddingHorizontal: theme.spacing["page.gutter.sm"],
      paddingTop: theme.spacing["4"],
      paddingBottom: theme.spacing["2"],
    },
    // The glyph keeps this padding inside the button: at 200% text the icon fills 48 points, so the
    // button grows rather than put the glyph against the screen edge (ThemeCycleButton matches).
    menu: {
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radii.full,
      padding: theme.spacing["2"],
    },
  });
