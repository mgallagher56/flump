import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Web's rule under a section header: 2px in `border.section`, 3:1 or more in both themes. */
const RULE_WIDTH = 2;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: {
      alignSelf: "stretch",
      flexDirection: "row",
      alignItems: "flex-start",
      gap: theme.spacing["3"],
      paddingBottom: theme.spacing["3"],
      borderBottomWidth: RULE_WIDTH,
      borderBottomColor: theme.colors["border.section"],
    },
    // The title and description wrap beside the tile at large text.
    text: { flex: 1, gap: theme.spacing["1"] },
    // Shorter than the tile, so it is centred beside it; once it wraps past the tile, it is not.
    textAlone: { alignSelf: "center" },
  });
