import { sva } from "../../../styled-system/css";

export const emptyStateRecipe = sva({
  slots: [
    "root",
    "orbTopRight",
    "orbBottomLeft",
    "illustration",
    "icon",
    "title",
    "description",
    "action",
    "secondaryAction",
  ],
  base: {
    root: {
      position: "relative",
      isolation: "isolate",
      // Clips the corner orbs, which show from md only. Below md nothing needs clipping, and a
      // 280px picture's shadow can reach within 4px of a 288px panel at 320, so the panel never
      // crops the picture there (STYLE-GUIDE 8.3).
      overflow: { base: "visible", md: "hidden" },
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      textAlign: "center",
      borderRadius: "2xl",
    },
    orbTopRight: {
      display: { base: "none", md: "block" },
      position: "absolute",
      zIndex: -1,
      top: "3",
      right: "4%",
    },
    orbBottomLeft: {
      display: { base: "none", md: "block" },
      position: "absolute",
      zIndex: -1,
      bottom: "5",
      left: "6%",
    },
    illustration: {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      maxWidth: "100%",
      color: "text.secondary",
      "& svg, & img": { maxWidth: "100%", height: "auto" },
      mb: "2",
    },
    icon: {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      color: "text.secondary",
      fontSize: "3xl",
    },
    title: {
      margin: 0,
      color: "text.primary",
      // The heading styles track tighter (-0.01em at md), which closes the narrow word gaps of
      // the heading face. Reset to the `normal` token so the title keeps its spaces (R2-2).
      letterSpacing: "normal",
    },
    description: {
      margin: 0,
      maxWidth: "460px",
      color: "text.secondary",
    },
    action: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "center",
      gap: "2",
    },
    secondaryAction: {
      display: "inline-flex",
      alignItems: "center",
    },
  },
  variants: {
    tone: {
      default: {
        // a sunken mint panel with a large soft radius, no outline.
        root: { backgroundColor: "surface.sunken" },
      },
      muted: {
        root: {
          backgroundColor: "transparent",
          borderWidth: "1px",
          borderStyle: "dashed",
          borderColor: "border",
        },
        title: { color: "text.secondary" },
        description: { color: "text.muted" },
        icon: { color: "text.muted" },
        illustration: { color: "text.muted" },
      },
      card: {
        root: {
          // In dark a card fill reads as a raised slab on the canvas, so the card is flat there:
          // the canvas behind it, no shadow, the border alone.
          backgroundColor: {
            base: "surface.card",
            _dark: "surface.canvas",
            _systemDark: "surface.canvas",
          },
          boxShadow: { base: "none", _dark: "none", _systemDark: "none" },
          borderWidth: "1px",
          borderStyle: "solid",
          borderColor: "border.subtle",
        },
      },
    },
    size: {
      md: {
        root: { gap: "3", px: { base: "4", md: "8" }, py: { base: "10", md: "14" } },
        title: { textStyle: "heading.md" },
        description: { textStyle: "body.md" },
        action: { gap: "3", mt: "3" },
      },
      sm: {
        root: { gap: "2", px: "4", py: "6" },
        title: { textStyle: "heading.sm" },
        description: { textStyle: "body.sm" },
        action: { gap: "2", mt: "1" },
      },
    },
  },
  defaultVariants: { tone: "default", size: "md" },
});
