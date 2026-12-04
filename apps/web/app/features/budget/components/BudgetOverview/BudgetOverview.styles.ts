import { cva } from "@repo/ui/styled-system/css";

/** Hero then strip, at the page's 32px section gap, as on every other page (P13). */
export const overviewRoot = cva({
  base: { display: "flex", flexDirection: "column", gap: "page.section" },
});

/** A link inside the hero's sub-line: the surrounding ink, underlined. */
export const inlineLink = cva({
  base: {
    color: "inherit",
    textDecoration: "underline",
    textUnderlineOffset: "3px",
    fontWeight: "semibold",
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
      borderRadius: "sm",
    },
  },
});

/** Every figure on this page is tabular (AGENTS.md section 2). */
export const figure = cva({
  base: { fontVariantNumeric: "tabular-nums" },
});

/** FigureWorking trigger inside the dark-ink hero sub-line stays light for AA contrast. */
export const heroWorkingButton = cva({
  base: {
    "&&": { color: "text.onHero" },
    "&&:hover": { color: "text.onHero" },
    "&&[data-state='open']": {
      color: "text.onHero",
      backgroundColor: "transparent",
      outline: "1px solid currentColor",
    },
    // The trigger closes the sentence, so on touch it keeps its 44px target without the
    // primitive's negative side margins pulling it over the full stop.
    "@media (any-pointer: coarse)": {
      "&&&": { marginInline: "0" },
    },
  },
});
