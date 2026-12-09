import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Web's stack: groups a little apart, lines in a group closer; links at their own width. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    body: { gap: theme.spacing["4"], paddingTop: theme.spacing["2"] },
    group: { gap: theme.spacing["2"] },
    link: { alignSelf: "flex-start" },
  });
