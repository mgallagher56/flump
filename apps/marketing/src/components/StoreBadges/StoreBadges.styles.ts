import { css, cva } from "@repo/ui/styled-system/css";

export const root = cva({
  base: { display: "grid", gap: "3" },
  variants: {
    size: { full: {}, compact: { gap: "2" } },
    /** `centre`: centred on phones, as in the home bands and the menu; `start`: under left-aligned copy. */
    align: {
      centre: { justifyItems: { base: "center", lg: "start" } },
      start: { justifyItems: "start" },
    },
  },
  compoundVariants: [{ size: "full", align: "centre", css: { justifyItems: "stretch" } }],
});

/**
 * The badges with the line that explains them directly underneath, then the sign-up button: below
 * them on a phone, beside the badges and as tall as they are from `md`.
 */
export const badgeRow = css({
  display: "flex",
  flexDirection: { base: "column", md: "row" },
  alignItems: "flex-start",
  gap: "4",
});

export const badgeGroup = css({ display: "grid", gap: "3" });

/** The badges' own height from `md`. */
export const signUpButton = css({ md: { minHeight: "48px", height: "48px" } });
