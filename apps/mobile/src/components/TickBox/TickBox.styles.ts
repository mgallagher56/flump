import { Platform, StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The box's side: the radio mark's 24 (`OptionList`), so the two controls line up in a list. */
export const BOX = 24;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // At least the 48 point target; the words wrap at large text rather than clip.
    row: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: theme.spacing["3"],
      minHeight: theme.sizes["control.lg"],
      // Centres one line in the target, so the words sit level with a figure beside the row.
      paddingVertical: theme.spacing["3"],
    },
    // With a stamp: a card of its own, its edge in primary once ticked.
    card: {
      alignItems: "center",
      padding: theme.spacing["3"],
      borderWidth: 1,
      borderColor: theme.colors["border.subtle"],
      borderRadius: theme.radii.lg,
      backgroundColor: theme.colors["surface.card"],
      // Clips the ripple to the corners. On iOS, which has none, it would cut a tile's shadow.
      ...(Platform.OS === "android" ? { overflow: "hidden" as const } : null),
    },
    tile: {
      flex: 1,
      flexDirection: "column",
      alignItems: "stretch",
      justifyContent: "space-between",
      padding: theme.spacing["4"],
      borderWidth: 2,
      borderColor: theme.colors.border,
      borderRadius: theme.radii.panel,
      backgroundColor: theme.colors[theme.scheme === "dark" ? "surface.overlay" : "surface.card"],
      boxShadow: theme.shadows.depth,
    },
    tileBackdrop: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      overflow: "hidden",
      borderRadius: theme.radii.panel - 2,
    },
    tileWash: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      opacity: 0.45,
      backgroundColor: theme.colors["surface.tint.teal"],
    },
    tileTop: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
    },
    cardChecked: { borderColor: theme.colors.primary },
    box: {
      width: BOX,
      height: BOX,
      borderRadius: theme.radii.sm,
      borderWidth: 2,
      borderColor: theme.colors["border.strong"],
      backgroundColor: theme.colors["surface.card"],
      alignItems: "center",
      justifyContent: "center",
    },
    boxChecked: {
      borderColor: theme.colors["primary.solid"],
      backgroundColor: theme.colors["primary.solid"],
    },
    boxDisabled: { borderColor: theme.colors["border.subtle"] },
    // A tick from the bottom and right borders of a small box turned a quarter and a bit.
    tick: {
      width: 7,
      height: 13,
      marginTop: -2,
      borderBottomWidth: 2.5,
      borderRightWidth: 2.5,
      borderColor: theme.colors["primary.foreground"],
      transform: [{ rotate: "45deg" }],
    },
    dash: {
      width: 12,
      height: 2.5,
      backgroundColor: theme.colors["primary.foreground"],
    },
    words: { flex: 1, minWidth: 0, gap: theme.spacing["1"] },
  });
