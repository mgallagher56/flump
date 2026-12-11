import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * The form's titled sections, as web's `sectionStack` and `formSection`: each heading groups its
 * own fields, and a wider gap between sections than between fields, so a heading opens its section
 * rather than sitting in the fields' own rhythm (phone look, PRs 1191 and 1213).
 */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    sections: { gap: theme.spacing["page.section"] },
    section: { gap: theme.spacing["density.gap"] },
  });
