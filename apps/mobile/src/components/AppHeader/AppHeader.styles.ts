import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider";
import { ORB_GROUP_BOX } from "../OrbGroup/OrbGroup.styles";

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
    // The page title, at web's pageTitle size; it wraps at large text rather than clip. The orbs
    // sit in its top right corner, inside the gutter.
    titleBlock: {
      marginHorizontal: theme.spacing["page.gutter.sm"],
      marginTop: theme.spacing["4"],
      marginBottom: theme.spacing["2"],
    },
    // Web's title stops the orb group's width short of the edge (PageHeader.styles, 112px).
    titleBesideOrbs: { paddingRight: ORB_GROUP_BOX.width },
    // The glyph keeps this padding inside the button: at 200% text the icon fills 48 points, so the
    // button grows rather than put the glyph against the screen edge (ThemeCycleButton matches).
    menu: {
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radii.full,
      padding: theme.spacing["2"],
    },
  });
