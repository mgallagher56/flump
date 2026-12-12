import { StyleSheet } from "react-native";
import { PAGE_COLUMN_MAX } from "../../theme/pageColumn";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // At most the page's one column, from the start, so on a wide page it reads as on any other.
    base: {
      alignSelf: "stretch",
      maxWidth: PAGE_COLUMN_MAX,
      gap: theme.spacing["3"],
      paddingVertical: theme.spacing["4"],
    },
    // The picture centred over the words, a little further from the heading than the words are
    // from each other (web's illustration slot: its margin under the gap).
    illustration: { alignSelf: "stretch", alignItems: "center", marginBottom: theme.spacing["2"] },
  });
