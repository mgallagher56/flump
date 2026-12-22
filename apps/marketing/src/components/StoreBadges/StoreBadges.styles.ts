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
 * The badges with the line that explains them directly underneath, then the waitlist button: below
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
export const waitlistButton = css({ md: { minHeight: "48px", height: "48px" } });

/**
 * The two badges side by side. Their 12px gap is at least a quarter of the badges' height (44 or
 * 48px), the clear space both stores ask for round their badges.
 */
export const badgeList = css({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "flex",
  flexWrap: "wrap",
  gap: "3",
});

export const badge = css({ display: "flex" });

/**
 * Both badges at 48px tall, 44px on a phone so they sit side by side (Apple's onscreen minimum is 40px, Google's 28px), keeping each one's
 * own shape. The artwork carries its own black and grey edge, so it reads on light and dark alike.
 */
export const badgeImage = cva({
  base: { display: "block", width: "auto" },
  variants: {
    size: {
      full: { height: { base: "44px", md: "48px" } },
      // Apple's onscreen minimum; the 12px gap is still more than a quarter of it.
      compact: { height: "40px" },
    },
  },
});

export const availability = css({ margin: 0, textStyle: "body.sm", color: "text.secondary" });
