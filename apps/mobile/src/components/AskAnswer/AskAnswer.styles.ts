import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The answer's blocks a small step apart, its list as bullets, what was sent in label rows. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["3"], alignSelf: "stretch" },
    list: { gap: theme.spacing["2"] },
    item: { flexDirection: "row", gap: theme.spacing["2"] },
    itemText: { flex: 1 },
    sent: { gap: theme.spacing["2"] },
    sentRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      gap: theme.spacing["2"],
    },
    sentLabel: { flexShrink: 1 },
    start: { alignSelf: "flex-start" },
  });
