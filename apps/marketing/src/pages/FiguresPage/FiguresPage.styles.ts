import { css } from "@repo/ui/styled-system/css";

export const mainContent = css({ flex: "1", _focus: { outline: "none" } });

const cardGrid = {
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "grid",
  gap: "3",
} as const;

/** The three steps: one column on phones, three side by side from 60rem. */
export const stepGrid = css({
  ...cardGrid,
  gridTemplateColumns: "minmax(0, 1fr)",
  "@media (min-width: 60rem)": { gridTemplateColumns: "repeat(3, minmax(0, 1fr))" },
});

/** Five cards: one column on phones, then rows of three and two that both fill the width. */
export const factGrid = css({
  ...cardGrid,
  gridTemplateColumns: "minmax(0, 1fr)",
  "@media (min-width: 60rem)": {
    gridTemplateColumns: "repeat(6, minmax(0, 1fr))",
    "& > li": { gridColumn: "span 2" },
    "& > li:nth-child(n + 4)": { gridColumn: "span 3" },
  },
});

export const card = css({
  display: "grid",
  alignContent: "start",
  gap: "2",
  p: "5",
  color: "text.primary",
});

export const cardOrb = css({ "--orb-size": "24px", mb: "1" });

export const cardHeading = css({ textStyle: "heading.md", margin: 0, color: "text.primary" });

export const cardText = css({
  display: "grid",
  gap: "2",
  color: "text.secondary",
  "& p": { margin: 0 },
});

export const bandLead = css({ margin: 0, mb: "5", maxWidth: "42rem", color: "text.secondary" });

export const notice = css({ mt: "5" });

export const cardLink = css({
  color: "primary",
  fontWeight: "semibold",
  textUnderlineOffset: "3px",
  _hover: { color: "primary.emphasis" },
  _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
});

export const correctionsCard = css({
  maxWidth: "46rem",
  p: "clamp(24px, 3vw, 48px)",
  display: "grid",
  gap: "3",
  color: "text.primary",
  "& p": { margin: 0 },
});
