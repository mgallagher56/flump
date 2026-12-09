import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * The Data page's spacing (A9, web's Data tab at 390): its sections a section apart, the legal
 * links close under their heading.
 */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    page: { alignSelf: "stretch", gap: theme.spacing["page.section"] },
    legal: { gap: theme.spacing["1"], alignItems: "flex-start" },
  });
