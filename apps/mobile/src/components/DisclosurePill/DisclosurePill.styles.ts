import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    place: { alignSelf: "flex-start", maxWidth: "100%" },
    target: {
      alignSelf: "flex-start",
      justifyContent: "center",
      maxWidth: "100%",
      marginVertical: -theme.spacing["2"],
    },
    targetQuiet: { marginVertical: -theme.spacing["3"] },
    targetLarge: { marginVertical: theme.spacing["0"] },
    pill: {
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "flex-start",
      maxWidth: "100%",
      gap: theme.spacing["1"],
      minHeight: theme.spacing["8"],
      paddingVertical: theme.spacing["1"],
      paddingHorizontal: theme.spacing["3"],
      borderWidth: 1,
      borderColor: theme.colors["border.strong"],
      borderRadius: theme.radii.lg,
    },
    pillQuiet: {
      minHeight: theme.spacing["6"],
      paddingVertical: theme.spacing["0"],
      paddingLeft: theme.spacing["3"],
      paddingRight: theme.spacing["2"],
      borderColor: theme.colors["border.subtle"],
      borderRadius: theme.radii.full,
    },
    pillPressed: { backgroundColor: theme.colors["surface.subtle"] },
    label: { flexShrink: 1 },
    up: { transform: [{ rotate: "180deg" }] },
  });
