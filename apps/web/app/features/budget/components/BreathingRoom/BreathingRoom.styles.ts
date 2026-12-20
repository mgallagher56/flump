import { cva } from "@repo/ui/styled-system/css";

/** The result card keeps to a readable width; the section header spans the page. */
export const breathingRoomResult = cva({
  base: { width: "100%", maxWidth: "28rem" },
});

export const breathingRoomFigure = cva({
  base: { fontVariantNumeric: "tabular-nums" },
});

/** "View your savings accounts" in the info button: the app's link ink, underlined. */
export const breathingRoomSavingsLink = cva({
  base: {
    color: "primary",
    fontWeight: "semibold",
    textDecoration: "underline",
    textUnderlineOffset: "3px",
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
      borderRadius: "sm",
    },
  },
});

/** The closed section's summary: it holds the saved figure, so its digits line up. */
export const breathingRoomSummary = cva({
  base: { fontVariantNumeric: "tabular-nums" },
});
