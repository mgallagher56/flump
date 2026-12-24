import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Layout for the Profile screen's picture and money basics. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    picture: { alignItems: "center", flexDirection: "row", gap: theme.spacing["4"] },
    stacked: { alignItems: "flex-start", flexDirection: "column" },
    pictureWords: { flex: 1, gap: theme.spacing["1"] },
    pictureWordsStacked: { alignSelf: "stretch", gap: theme.spacing["1"] },
    pictureActions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: theme.spacing["2"],
      paddingTop: theme.spacing["1"],
    },
    basics: { gap: theme.spacing["3"] },
  });
