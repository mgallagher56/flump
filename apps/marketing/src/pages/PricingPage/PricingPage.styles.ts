import { css } from "@repo/ui/styled-system/css";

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

/** The plan's name with its price beside it ("Flump", "Free"). */
export const planHeading = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "baseline",
  columnGap: "3",
  rowGap: "1",
});

export const planPrice = css({ color: "text.secondary", fontSize: "md" });

/** Flump Plus's three prices: name on the left, price on the right, one row each. */
export const priceList = css({ margin: 0, display: "grid", gap: "2" });

export const priceRow = css({
  display: "flex",
  justifyContent: "space-between",
  gap: "4",
  color: "text.primary",
  "& dd": { margin: 0 },
});

export const priceFigure = css({ fontWeight: "bold", fontVariantNumeric: "tabular-nums" });

export const planNote = css({ margin: 0, color: "text.secondary", fontSize: "sm" });

/** The band's own column gap (`SectionBand`'s 2rem), kept around the moment's wrapper. */
export const stack = css({ display: "flex", flexDirection: "column", gap: "8" });
