import { sva } from "@repo/ui/styled-system/css";

/** A quiet line in body text: the figure in tabular numbers, the link in the primary ink. */
export const breathingRoomLine = sva({
  slots: ["root", "figure", "link"],
  base: {
    root: { margin: "0", textStyle: "body.sm", color: "text.secondary" },
    figure: { color: "text.primary", fontVariantNumeric: "tabular-nums" },
    link: {
      color: "primary",
      textDecoration: "underline",
      textUnderlineOffset: "2px",
      _hover: { textDecorationThickness: "2px" },
      _focusVisible: {
        outline: "2px solid",
        outlineColor: "border.focusRing",
        outlineOffset: "2px",
        borderRadius: "sm",
      },
    },
  },
});
