import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // The page scrolls inside this list, so a long import is drawn a screenful at a time.
    list: { flex: 1 },
    content: { gap: theme.spacing["3"], paddingBottom: theme.spacing["4"] },
    block: { gap: theme.spacing["2"] },
    actions: { gap: theme.spacing["3"] },
  });
