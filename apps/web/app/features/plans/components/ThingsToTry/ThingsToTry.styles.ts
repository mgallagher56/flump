import { sva } from "@repo/ui/styled-system/css";

export const thingsToTry = sva({
  className: "things-to-try",
  slots: ["list", "link", "name", "detail", "plus"],
  base: {
    list: {
      display: "flex",
      flexDirection: "column",
      gap: "2",
      margin: 0,
      padding: 0,
      listStyle: "none",
    },
    link: {
      display: "flex",
      flexDirection: "column",
      gap: "0.5",
      minHeight: "touch",
      paddingInline: "4",
      paddingBlock: "3",
      textDecoration: "none",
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
    plus: { textStyle: "body.sm", color: "text.secondary" },
  },
});
