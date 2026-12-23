import { css } from "@repo/ui/styled-system/css";

/* The approved contact prototype (`others2.css`, `o2-contact`): the email card, then what to know
 * before writing. */

export const mainContent = css({ flex: "1", _focus: { outline: "none" } });

export const card = css({
  display: "grid",
  gap: "4",
  height: "full",
  alignContent: "center",
  p: "clamp(24px, 3vw, 48px)",
  // Its 28px corner is SoftCard's `showcase` radius step.
});

/** The prototype names the card with the plan card's heading (`o1-plan__name`). */
export const cardHeading = css({
  margin: 0,
  fontWeight: "bold",
  fontSize: "2xl",
  lineHeight: "1.25",
  color: "text.primary",
});

export const addressLine = css({
  margin: 0,
  display: "flex",
  flexWrap: "wrap",
  alignItems: "baseline",
  rowGap: "2",
  columnGap: "3",
  fontSize: { base: "xl", md: "2xl" },
});

export const placeholderNote = css({ color: "text.secondary" });

export const prose = css({ margin: 0, maxWidth: "46rem", color: "text.primary" });

export const link = css({
  color: "primary",
  fontWeight: "semibold",
  overflowWrap: "anywhere",
  textUnderlineOffset: "3px",
  _hover: { color: "primary.emphasis" },
  _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
});

/** The email card beside the three lines from 60rem, above them on narrower screens. */
export const routes = css({
  display: "grid",
  gap: "8",
  alignItems: "center",
  "@media (min-width: 60rem)": { gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "12" },
});

/** How to delete an account, on the band under the email. */
export const deletion = css({ display: "grid", gap: "4", maxWidth: "46rem" });

export const steps = css({
  margin: 0,
  ps: "6",
  listStyleType: "decimal",
  display: "grid",
  gap: "2",
  color: "text.primary",
});

export const deletedList = css({
  margin: 0,
  ps: "6",
  listStyleType: "disc",
  display: "grid",
  gap: "1",
  color: "text.primary",
});
