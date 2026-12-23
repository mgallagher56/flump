import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * The data actions' spacing (A9; web's Data tab at 390): the delete action stands on its own below
 * a strong divider, a section apart.
 */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    page: { alignSelf: "stretch", gap: theme.spacing["page.section"] },
    delete: {
      gap: theme.spacing["3"],
      paddingTop: theme.spacing["4"],
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors["border.strong"],
    },
    // Sized to its button, as web's compact card (`compactCard({ fit: true })`).
    fit: { alignSelf: "flex-start" },
  });
