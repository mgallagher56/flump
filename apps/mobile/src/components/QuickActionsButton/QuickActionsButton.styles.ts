import { zIndex } from "@flump/tokens/native";
import { Platform, StyleSheet } from "react-native";
import type { ViewStyle } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The plus's size (build spec: 56 points), over the 48 point target. */
export const QUICK_ACTIONS_BUTTON_SIZE = 56;

/**
 * The gap between the plus and what it sits above (the tab bar, or the bottom safe area): 12
 * points, web's 12px gap above its bottom bar (spacing token 3).
 */
export const quickActionsGap = (theme: Theme) => theme.spacing["3"];

/**
 * The room the plus takes above the page's bottom edge, which a scrolling page adds below its
 * content so the last row can scroll clear of it: the plus and a gap above it.
 */
export const quickActionsRoom = (theme: Theme) =>
  QUICK_ACTIONS_BUTTON_SIZE + quickActionsGap(theme);

/**
 * The Android ripple over the plus's face: its ink at a quarter strength, so it lightens the dark
 * face while pressed and the plus stays readable through it.
 */
export const RIPPLE_ALPHA = 0.24;

/** The round primary face of the plus, here and in the collapsed sidebar. */
export const plusFace = (theme: Theme) =>
  ({
    alignItems: "center",
    justifyContent: "center",
    borderRadius: theme.radii.full,
    // Android: clips the ripple drawn over the face to the circle; the shadow is part of the
    // background, drawn before the clip, so it stays. iOS has no ripple, and clipping there
    // would cut off the shadow.
    ...(Platform.OS === "android" ? { overflow: "hidden" } : null),
    backgroundColor: theme.colors["primary.solid"],
    boxShadow: theme.shadows.buttonPrimary,
  }) satisfies ViewStyle;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    layer: { ...StyleSheet.absoluteFill, zIndex: zIndex.overlay },
    scrim: { ...StyleSheet.absoluteFill, backgroundColor: theme.colors["surface.scrim"] },
    menuArea: {
      ...StyleSheet.absoluteFill,
      justifyContent: "flex-end",
      paddingHorizontal: theme.spacing["page.gutter.sm"],
    },
    menuBox: { flexShrink: 1 },
    plus: {
      position: "absolute",
      width: QUICK_ACTIONS_BUTTON_SIZE,
      height: QUICK_ACTIONS_BUTTON_SIZE,
      ...plusFace(theme),
    },
    plusPressed: { backgroundColor: theme.colors["primary.hover"] },
  });
