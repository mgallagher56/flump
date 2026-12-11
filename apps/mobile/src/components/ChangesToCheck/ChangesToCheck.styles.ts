import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    box: {
      marginHorizontal: theme.spacing["page.gutter.sm"],
      marginTop: theme.spacing["3"],
      padding: theme.spacing["3"],
      gap: theme.spacing["2"],
      borderWidth: 1,
      borderRadius: theme.radii.card,
      backgroundColor: theme.colors["status.info.bg"],
      borderColor: theme.colors["status.info.border"],
    },
    inline: { gap: theme.spacing["2"] },
    action: { alignItems: "flex-start" },
    list: {
      paddingHorizontal: theme.spacing["page.gutter.sm"],
      paddingVertical: theme.spacing["4"],
      gap: theme.spacing["5"],
    },
    item: { gap: theme.spacing["2"] },
    field: { gap: theme.spacing["1"] },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
  });
