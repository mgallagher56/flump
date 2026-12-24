import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // The page scrolls inside this list, so a long history is drawn a screenful at a time.
    list: { flex: 1 },
    header: { gap: theme.spacing["4"] },
    content: { gap: theme.spacing["3"], paddingBottom: theme.spacing["6"] },
  });
