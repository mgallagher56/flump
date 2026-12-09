import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * The data actions' spacing (A6, A9; web's `dataGrid` at 390 and the terms screen's `dataStack`):
 * on the Data page the delete action stands on its own below a strong divider, a section apart;
 * under another card the two are quiet rows, close together.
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
    quiet: { alignSelf: "stretch", gap: theme.spacing["4"] },
    quietDelete: { gap: theme.spacing["2"] },
    // Sized to its button, as web's compact card (`compactCard({ fit: true })`).
    fit: { alignSelf: "flex-start" },
  });
