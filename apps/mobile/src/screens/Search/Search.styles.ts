import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

const FIELD_LEAST = 200;

export const createStyles = (theme: Theme, largeText = false) =>
  StyleSheet.create({
    bar: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: theme.spacing["2"] },
    field: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: largeText ? "100%" : FIELD_LEAST,
      flexDirection: "row",
    },
    page: { gap: theme.spacing["6"] },
    group: { gap: theme.spacing["2"] },
    heading: { paddingHorizontal: theme.spacing["1"] },
    nothing: { gap: theme.spacing["2"], paddingHorizontal: theme.spacing["1"] },
    missing: { gap: theme.spacing["3"] },
  });
