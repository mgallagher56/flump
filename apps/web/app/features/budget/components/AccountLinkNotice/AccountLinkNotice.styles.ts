import { sva } from "@repo/ui/styled-system/css";

/**
 * An inset paper suggestion slip under a category row: indented to read as part of the row above,
 * holding Link (outlined) beside the quieter "Keep my own figure" action.
 */
export const accountLinkNotice = sva({
  slots: ["root", "copy", "entry", "text", "amount", "actions", "keepButton"],
  base: {
    root: {
      display: "grid",
      gridTemplateColumns: {
        base: "1fr",
        md: "minmax(0, 1fr) auto",
        _besideMenu: "1fr",
      },
      alignItems: "center",
      gap: { base: "2", md: "4", _besideMenu: "2" },
      mt: "0",
      mb: "3.5",
      ml: { base: "0", md: "12", _besideMenu: "0" },
      mr: "0",
      py: "3",
      px: "3.5",
      bg: "surface.slip",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "material.paper.edge",
      borderRadius: "lg",
      textStyle: "body.sm",
      color: "text.secondary",
      _highContrast: {
        bg: "Canvas",
        borderColor: "CanvasText",
      },
    },
    copy: { display: "flex", flexDirection: "column", gap: "0.5", minWidth: 0 },
    entry: { margin: "0", fontWeight: "semibold", color: "text.primary" },
    text: { margin: "0" },
    amount: { fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" },
    // 12px, stacked or not: at 8px the second button sat cramped under the first.
    actions: {
      display: "flex",
      flexDirection: { base: "column", md: "row", _besideMenu: "column" },
      alignItems: { base: "flex-start", md: "center", _besideMenu: "flex-start" },
      gap: "3",
    },
    // Its words on the slip's edge, as Button's `flush`: the start when stacked, else the end.
    keepButton: {
      marginInlineStart: { base: "-4", md: "0", _besideMenu: "-4" },
      marginInlineEnd: { md: "-4", _besideMenu: "0" },
      "&[data-variant='ghost']": {
        color: "primary",
        _enabled: {
          // primary on surface.subtle is in the contrast matrix; primary.emphasis is proven on the
          // canvas and the card only.
          _hover: { color: "primary", bg: "surface.subtle" },
        },
        _disabled: {
          color: "text.muted",
          bg: "transparent",
          transform: "none",
        },
      },
    },
  },
});
