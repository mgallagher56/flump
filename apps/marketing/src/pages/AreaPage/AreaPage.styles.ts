import { css } from "@repo/ui/styled-system/css";

/*
 * The area page template (the approved Pay and Debt and borrowing prototypes, `others.css`). Every
 * size here is the prototype's own.
 */

export const mainContent = css({ flex: "1", _focus: { outline: "none" } });

/** The "Coming soon" tag under the lead, at its own width. */
export const heroBadge = css({ justifySelf: "start" });

/** "What you see": the facts beside the area's set piece from 60rem, stacked below. */
export const split = css({
  display: "grid",
  gap: "1.5rem",
  alignItems: "center",
  "@media (min-width: 60rem)": {
    gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
    gap: "3rem",
  },
});

/**
 * Pay only: the set piece above the three cards, one column (owner feedback, 20 Dec 2026), so the
 * payslip and its switch get the band's width.
 */
export const stacked = css({
  display: "grid",
  gap: "1.5rem",
  "@media (min-width: 60rem)": { gap: "2rem" },
});

/** The three cards under a stacked set piece: one row of three from 1024px, else one column. */
export const factsRow = css({
  gridTemplateColumns: { base: "minmax(0, 1fr)", lg: "repeat(3, minmax(0, 1fr))" },
});

export const facts = css({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "grid",
  gap: "0.85rem",
});

export const factCard = css({ py: "1.1rem", px: "1.25rem" });

export const factTitle = css({ margin: 0, textStyle: "heading.sm", color: "text.primary" });

export const factText = css({ margin: 0, mt: "1", color: "text.secondary" });

export const factFooter = css({ mt: "4" });

/** The set piece: the area's journey sample, at most 34rem, centred in its column. */
export const setPiece = css({
  minWidth: 0,
  maxWidth: "34rem",
  width: "full",
  justifySelf: "center",
});

/**
 * Retirement plan (Savings and retirement only): four short lines under the facts, where a band of
 * its own was mostly blank (design review, 22 Dec 2026).
 */
export const retirement = css({ display: "grid", gap: "3", mt: "6", px: "1.25rem" });

export const retirementText = css({ margin: 0, color: "text.secondary" });

/** "More detail when you want it": each deeper tool on a small card with its area's orb. */
export const depthList = css({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "grid",
  gap: "3",
  // One row of three, or one column: never two and an orphan (owner feedback, 20 Dec 2026). At
  // 1024px the band's column is wide enough for three cards of about 16rem.
  gridTemplateColumns: { base: "minmax(0, 1fr)", lg: "repeat(3, minmax(0, 1fr))" },
});

export const depthCard = css({
  display: "flex",
  alignItems: "center",
  gap: "3",
  py: "4",
  px: "1.15rem",
  color: "text.primary",
  fontWeight: "medium",
});

export const depthOrb = css({ "--orb-size": "18px" });

/** Titled groups of "More detail" (Income: PAYE, then self-employed), one under the other. */
export const depthGroups = css({ display: "grid", gap: "6" });

export const depthGroupTitle = css({
  margin: 0,
  mb: "3",
  textStyle: "heading.sm",
  color: "text.primary",
});
