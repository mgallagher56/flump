import { StyleSheet } from "react-native";
import { PAGE_COLUMN_MAX } from "../../theme/pageColumn";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // At most the page's one column, from the start, so on a wide page it reads as on any other.
    base: { gap: theme.spacing["3"], alignSelf: "stretch", maxWidth: PAGE_COLUMN_MAX },
  });
