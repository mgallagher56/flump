import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Web's rule under a section header: 2px in `border.section`, a quiet line in both themes. */
const RULE_WIDTH = 2;

const TEXT_MIN_WIDTH = 144;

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
    text: { flex: 1, minWidth: TEXT_MIN_WIDTH, gap: theme.spacing["1"] },
    textBesideAction: { flexGrow: 0, flexShrink: 1, flexBasis: "auto" },
    textLarge: { flex: 0, flexBasis: "auto", minWidth: 0, alignSelf: "stretch" },
    body: {
      flex: 1,
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "flex-start",
      justifyContent: "space-between",
      columnGap: theme.spacing["3"],
      rowGap: theme.spacing["2"],
    },
    bodyLarge: { flexDirection: "column", flexWrap: "nowrap" },
    action: { alignSelf: "center", maxWidth: "100%" },
    actionLarge: { alignSelf: "flex-start" },
    // Shorter than the tile, so it is centred beside it; once it wraps past the tile, it is not.
    textAlone: { alignSelf: "center" },
  });
