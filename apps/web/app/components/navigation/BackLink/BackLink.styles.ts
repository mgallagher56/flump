import { cva } from "@repo/ui/styled-system/css";

/**
 * The one way back from a page or flow that sits under a main page ("Back to accounts"), above
 * the page heading. Drawn the same as a link or a button, so a flow shown in place on its parent
 * page (the budget steps) reads like every other way back.
 */
export const backLink = cva({
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "2",
    width: "fit-content",
    padding: "0",
    border: "none",
    background: "none",
    cursor: "pointer",
    color: "text.secondary",
    textStyle: "label.md",
    textDecoration: "none",
    borderRadius: "sm",
    _hover: { color: "primary", textDecoration: "underline" },
    _disabled: { cursor: "not-allowed", color: "text.muted", textDecoration: "none" },
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
  },
});
