import { sva } from "@repo/ui/styled-system/css";

/** Under the header on a wide page. Below that, above the bottom bar and quick actions button. */
export const plusBuyBar = sva({
  slots: ["root", "bar", "words", "name"],
  base: {
    root: {
      position: "fixed",
      insetInline: "0",
      top: { lg: "calc(var(--app-header-offset, 0px) + token(spacing.4))" },
      bottom:
        "calc(token(spacing.4) + var(--app-bottom-bar-offset, 0px) + var(--app-quick-actions-offset, 0px) + env(safe-area-inset-bottom, 0px))",
      zIndex: "docked",
      px: "3",
      pointerEvents: "none",
    },
    bar: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "3",
      width: "100%",
      maxWidth: "720px",
      marginInline: "auto",
      p: "3",
      borderRadius: "card",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "border",
      backgroundColor: "surface.card",
      boxShadow: "floating",
      pointerEvents: "auto",
    },
    words: {
      display: "flex",
      flexDirection: "column",
      margin: 0,
      textStyle: "body.sm",
      color: "text.secondary",
      fontVariantNumeric: "tabular-nums",
    },
    name: { textStyle: "label.md", color: "text.primary" },
  },
});
