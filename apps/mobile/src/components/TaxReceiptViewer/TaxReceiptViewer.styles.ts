import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The preview frame's height: room for a till receipt, the whole of it shown (contain). */
const PREVIEW_HEIGHT = 360;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    preview: {
      minHeight: PREVIEW_HEIGHT,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radii.panel,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors["surface.subtle"],
      overflow: "hidden",
    },
    image: { width: "100%", height: PREVIEW_HEIGHT },
    tile: { padding: theme.spacing["4"], alignItems: "center" },
    actions: { gap: theme.spacing["2"] },
  });
