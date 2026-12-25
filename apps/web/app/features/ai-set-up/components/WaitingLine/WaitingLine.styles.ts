import { sva } from "@repo/ui/styled-system/css";

export const waitingLine = sva({
  slots: ["root", "dot"],
  base: {
    root: {
      display: "flex",
      alignItems: "center",
      gap: "3",
      paddingInline: "1",
      textStyle: "body.md",
      color: "text.secondary",
    },
    dot: {
      flexShrink: 0,
      width: "10px",
      height: "10px",
      borderRadius: "full",
      backgroundColor: "primary.solid",
      boxShadow: "0 0 0 4px token(colors.primary.subtle)",
      _highContrast: { backgroundColor: "CanvasText" },
    },
  },
});
