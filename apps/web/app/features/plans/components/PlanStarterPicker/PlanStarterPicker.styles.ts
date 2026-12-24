import { sva } from "@repo/ui/styled-system/css";

export const starterPicker = sva({
  className: "plan-starters",
  slots: ["list", "starter", "name", "detail"],
  base: {
    list: {
      display: "flex",
      flexDirection: "column",
      gap: "2",
      margin: 0,
      padding: 0,
      listStyle: "none",
    },
    starter: {
      display: "flex",
      flexDirection: "column",
      gap: "0.5",
      width: "100%",
      minHeight: "touch",
      paddingInline: "4",
      paddingBlock: "3",
      textAlign: "start",
      cursor: "pointer",
      backgroundColor: "surface.card",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "border.subtle",
      borderRadius: "xl",
      _hover: { backgroundColor: "surface.hover" },
      _focusVisible: {
        outline: "2px solid",
        outlineColor: "border.focusRing",
        outlineOffset: "2px",
      },
    },
    name: { textStyle: "label.md", color: "text.primary" },
    detail: { textStyle: "body.sm", color: "text.secondary" },
  },
});
