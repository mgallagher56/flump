import { Platform, StyleSheet } from "react-native";
import { CONTROL_BORDER_WIDTH } from "../../theme/borders";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["1"] },
    months: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
    month: {
      justifyContent: "center",
      paddingHorizontal: theme.spacing["4"],
      paddingVertical: theme.spacing["2"],
      borderWidth: CONTROL_BORDER_WIDTH,
      borderColor: theme.colors["border.input"],
      borderRadius: theme.radii.panel,
      backgroundColor: theme.colors["surface.card"],
      ...(Platform.OS === "android" ? { overflow: "hidden" as const } : null),
    },
    picked: {
      backgroundColor: theme.colors["primary.solid"],
      borderColor: theme.colors["primary.solid"],
    },
    pickedLabel: { color: theme.colors["primary.foreground"], fontWeight: "600" },
  });
