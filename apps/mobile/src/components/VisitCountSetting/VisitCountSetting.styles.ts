import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The switch row, its status line and the link under it. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["2"], alignSelf: "stretch" },
    link: { alignSelf: "flex-start" },
  });
