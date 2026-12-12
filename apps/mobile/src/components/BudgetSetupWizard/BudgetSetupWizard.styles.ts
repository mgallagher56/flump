import { StyleSheet } from "react-native";
import { PAGE_COLUMN_MAX } from "../../theme/pageColumn";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // Web's `wizardRoot`: at most 720 wide in the middle, so on a wide page (tablet plan, piece 3)
    // the steps keep the one column. Narrower than 720 (any phone) it is the whole width.
    root: {
      gap: theme.spacing["4"],
      alignSelf: "center",
      width: "100%",
      maxWidth: PAGE_COLUMN_MAX,
    },
    heading: { gap: theme.spacing["1"] },
    points: { gap: theme.spacing["2"] },
    point: { flexDirection: "row", alignItems: "flex-start", gap: theme.spacing["2"] },
    pointText: { flex: 1 },
    choice: { gap: theme.spacing["3"] },
    nav: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      gap: theme.spacing["2"],
    },
  });
