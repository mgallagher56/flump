import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    /** The space between the page's sections, as `Screen` puts between its own children. */
    page: { gap: theme.spacing["6"] },
    section: { gap: theme.spacing["4"] },
    intro: { gap: theme.spacing["2"], alignItems: "flex-start" },
    names: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
  });
