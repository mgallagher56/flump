import { css, cva } from "@repo/ui/styled-system/css";

/*
 * The approved pricing prototype (`others.css`, `o1-plan` and `o1-paid`): the plan as a glass card,
 * Flump Plus as a second card once it is open to everyone.
 */

export const mainContent = css({ flex: "1", _focus: { outline: "none" } });

/** No bubbles behind the price under 64rem, where the card fills the width. */
export const planBand = css({
  "@media (max-width: 63.99rem)": { "& [data-bubble-field]": { display: "none" } },
});

export const planCard = css({
  display: "grid",
  alignContent: "start",
  gap: "5",
  p: "clamp(24px, 3vw, 48px)",
  // Its 28px corner is SoftCard's `showcase` radius step.
});

/** The plan's button, then the quiet sign-in line under it, from the card's left edge. */
export const planActions = css({
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-start",
  gap: "3",
});

export const planName = css({
  margin: 0,
  fontWeight: "bold",
  fontSize: "2xl",
  lineHeight: "1.25",
  color: "text.primary",
});

export const featureList = css({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "grid",
  gap: "3",
});

export const featureItem = css({
  display: "flex",
  gap: "2.5",
  alignItems: "flex-start",
  color: "text.primary",
});

export const featureIcon = css({
  flex: "none",
  display: "inline-grid",
  placeItems: "center",
  mt: "0.5",
  color: "primary",
});

/** The plan's name with its price under it ("Flump", "Free"). */
export const planHeading = css({ display: "grid", gap: "3" });

/** A plan's price: the largest thing on its card, on both cards alike (design review, 22 Dec 2026). */
export const planPrice = css({
  margin: 0,
  color: "text.primary",
  fontWeight: "bold",
  fontSize: "4xl",
  lineHeight: "1.15",
  fontVariantNumeric: "tabular-nums",
});

/** Flump Plus's two prices side by side, each under its name. */
export const priceList = css({
  margin: 0,
  display: "flex",
  flexWrap: "wrap",
  columnGap: "8",
  rowGap: "3",
});

export const priceRow = css({ "& dt": { textStyle: "body.sm", color: "text.secondary" } });

/** "a month", "a year": quiet beside the amount. */
export const pricePeriod = css({
  fontSize: "sm",
  fontWeight: "normal",
  color: "text.secondary",
  whiteSpace: "nowrap",
});

export const planNote = css({ margin: 0, color: "text.secondary", fontSize: "sm" });

/** One plan in a reading column; two side by side from `md`, so they can be compared line by line. */
export const plans = cva({
  base: { display: "grid", gap: "6" },
  variants: {
    pair: {
      true: { md: { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" } },
      false: {},
    },
  },
});
