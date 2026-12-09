import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Quiet: the page's own surface, no fill, no border, no status colour (web's `MtdNotice`). */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["2"] },
    links: { gap: theme.spacing["1"] },
    link: { alignSelf: "flex-start" },
  });
