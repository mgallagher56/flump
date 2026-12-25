import type { ColorKey } from "@flump/tokens/native";
import { Platform, StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const PANEL_TINT = {
  teal: "surface.tint.teal",
  sage: "surface.tint.sage",
  sky: "surface.tint.sky",
} as const satisfies Record<string, ColorKey>;
export type PanelTint = keyof typeof PANEL_TINT;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    panel: {
      borderWidth: 1,
      borderColor: theme.colors.border,
      borderRadius: theme.radii.panel,
      backgroundColor: theme.colors["surface.card"],
      boxShadow: theme.shadows.depth,
    },
    pressable: Platform.OS === "android" ? { overflow: "hidden" } : {},
    backdrop: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      overflow: "hidden",
      borderRadius: theme.radii.panel - 1,
    },
    tint: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, opacity: 0.45 },
  });
