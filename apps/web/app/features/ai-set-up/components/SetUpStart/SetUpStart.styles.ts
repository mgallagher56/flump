import { cva, sva } from "@repo/ui/styled-system/css";

export const ways = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" },
    gap: "5",
  },
});

export const wayCard = sva({
  slots: ["root", "art", "largeOrb", "smallOrb", "words", "chip", "title", "line", "go"],
  base: {
    root: {
      position: "relative",
      display: "flex",
      flexDirection: "column",
      gap: "4",
      minWidth: 0,
      padding: "5",
      overflow: "hidden",
      borderRadius: "tray",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "border",
      backgroundImage: "var(--grain-standard, none)",
      boxShadow: "card",
      color: "text.primary",
      textDecoration: "none",
      _hover: { borderColor: "primary.emphasis" },
      _focusVisible: {
        outline: "2px solid",
        outlineColor: "border.focusRing",
        outlineOffset: "2px",
      },
      _highContrast: { backgroundImage: "none" },
    },
    art: {
      position: "relative",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      height: "12.5rem",
    },
    largeOrb: {
      position: "absolute",
      right: "0",
      top: "0",
      margin: "-2.5",
    },
    smallOrb: {
      position: "absolute",
      left: "2",
      top: "3",
    },
    words: {
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-start",
      gap: "1.5",
      paddingInlineEnd: "10",
    },
    chip: {
      paddingBlock: "1",
      paddingInline: "2.5",
      borderRadius: "full",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "border",
      backgroundColor: "surface.card",
      textStyle: "label.sm",
      fontVariantNumeric: "tabular-nums",
    },
    title: { textStyle: "heading.lg" },
    line: { textStyle: "body.md", color: "text.secondary" },
    go: {
      position: "absolute",
      right: "3",
      bottom: "3",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      width: "44px",
      height: "44px",
      borderRadius: "full",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "border",
      backgroundColor: "surface.card",
      color: "primary",
    },
  },
  variants: {
    tone: {
      teal: { root: { backgroundColor: "surface.tint.teal" } },
      sky: { root: { backgroundColor: "surface.tint.sky" } },
    },
  },
});
