import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

const NUMBER = 30;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    steps: { gap: theme.spacing["4"] },
    step: { flexDirection: "row", gap: theme.spacing["3"] },
    number: {
      minWidth: NUMBER,
      minHeight: NUMBER,
      alignSelf: "flex-start",
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radii.full,
      backgroundColor: theme.colors["primary.subtle"],
    },
    strong: { fontWeight: "600" },
    words: { flex: 1, paddingTop: theme.spacing["1"] },
  });
