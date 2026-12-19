import { cva } from "@repo/ui/styled-system/css";

/**
 * A list row's name that opens the item's own page (savings and pension accounts). The chevron
 * after the name is the resting cue that it opens something, as on the phone's rows and the
 * Accounts list: hover never comes on a touch screen (text-controls audit, 10 Dec 2026).
 */
export const rowNameLink = cva({
  base: {
    alignSelf: "flex-start",
    color: "text.primary",
    textStyle: "body.md",
    fontWeight: "semibold",
    textDecoration: "none",
    textUnderlineOffset: "3px",
    overflowWrap: "anywhere",
    borderRadius: "sm",
    _hover: { textDecoration: "underline", color: "primary" },
    _focusVisible: {
      textDecoration: "underline",
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
  },
});

/** Follows the name on its last line, muted until the row name is hovered. */
export const rowNameChevron = cva({
  base: {
    display: "inline-flex",
    verticalAlign: "middle",
    marginInlineStart: "1",
    color: "text.muted",
    "a:hover > &": { color: "primary" },
  },
});
