import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    root: { gap: theme.spacing["4"] },
    wheel: { alignItems: "center" },
    samples: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["3"] },
    sample: {
      flexGrow: 1,
      flexBasis: "40%",
      alignItems: "flex-start",
      gap: theme.spacing["2"],
      padding: theme.spacing["3"],
      borderWidth: 1,
      borderRadius: theme.radii.card,
    },
    sampleCard: {
      alignSelf: "stretch",
      padding: theme.spacing["3"],
      borderWidth: 1,
      borderRadius: theme.radii.card,
    },
    sampleButton: {
      paddingHorizontal: theme.spacing["3"],
      paddingVertical: theme.spacing["1"],
      borderWidth: 1,
      borderRadius: theme.radii.full,
    },
  });
