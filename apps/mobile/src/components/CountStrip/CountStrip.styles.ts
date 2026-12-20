import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["3"] },
    // Two to a row; at large text a figure that does not fit takes the whole row.
    cell: { flexBasis: "45%", flexGrow: 1, minWidth: theme.spacing["32"] },
  });
