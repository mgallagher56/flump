import { css } from "@repo/ui/styled-system/css";

export const mainContent = css({ flex: "1", _focus: { outline: "none" } });

/** More air before the index than between the other bands (the approved prototype: 2rem more). */
export const indexBand = css({ pt: { base: "20", md: "24" } });

export const helpLine = css({ margin: 0, mt: "8", color: "text.primary" });

export const helpLink = css({
  color: "primary",
  fontWeight: "semibold",
  textUnderlineOffset: "3px",
  _hover: { color: "primary.emphasis" },
  _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
});
