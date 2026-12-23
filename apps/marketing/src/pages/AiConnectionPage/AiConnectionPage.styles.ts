import { css, cva } from "@repo/ui/styled-system/css";

/** "How to get it": the web app's Settings link lands here (#setup), below the sticky header. */
export const setupSection = cva({ base: { scrollMarginTop: "24" } });

export const inlineLink = cva({
  base: {
    color: "primary",
    fontWeight: "semibold",
    textDecoration: "underline",
    textUnderlineOffset: "3px",
    _hover: { color: "primary.emphasis" },
    _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
  },
});

/** The way to the prices, left out where the phone app opened the page (utils/appView.ts). */
export const outsideAppOnly = css({ "html[data-app-view] &": { display: "none" } });

/*
 * From the approved AI connection prototype (`others2.css`): the uses as cards with a small orb, what
 * a person controls beside one picture. "How to get it" was plain text there; it is three cards of
 * steps since 23 December 2026 (owner: the plain sections should look better).
 */

export const mainContent = css({ flex: "1", _focus: { outline: "none" } });

/** Layout a's small left bubble would drift up behind the heading here, so this band leaves it out. */
export const noLeftBubble = css({ "& [data-bubble-field] > :nth-child(3)": { display: "none" } });

export const split = css({
  display: "grid",
  gap: "6",
  alignItems: "center",
  "@media (min-width: 60rem)": {
    gridTemplateColumns: "minmax(0, 0.9fr) minmax(0, 1.1fr)",
    gap: "10",
  },
});

/** On the left from 60rem, the other way round from the Security and app pages; below on phones. */
export const splitPicture = css({
  justifySelf: "center",
  width: "min(100%, 22rem)",
  "@media (min-width: 60rem)": { order: -1 },
});

/** The three uses, side by side where there is room. */
export const cards = cva({
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "grid",
    gap: "3",
    gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 16rem), 1fr))",
  },
});

export const card = css({
  display: "flex",
  gap: "3",
  alignItems: "flex-start",
  height: "100%",
  py: "4",
  px: "5",
  color: "text.primary",
});

export const cardBody = css({ display: "flex", flexDirection: "column", gap: "2" });

export const cardTitle = css({ textStyle: "heading.sm", color: "text.primary", margin: 0 });

export const cardText = css({ textStyle: "body.md", color: "text.primary", margin: 0 });

/** The example request: quieter than the sentence above it. */
export const cardExample = css({ textStyle: "body.sm", color: "text.secondary", margin: 0 });

export const cardOrb = css({ "--orb-size": "20px", mt: "2px" });

/** What a person controls: one card of stamped lines beside the picture. */
export const trustCard = css({ p: { base: "5", md: "6" } });

/** The line saying who can use it, a step larger than the cards under it. */
export const access = css({
  margin: 0,
  maxWidth: "46rem",
  textStyle: "body.lg",
  color: "text.primary",
});

/** What every way needs first. */
export const first = css({ margin: 0, maxWidth: "46rem", color: "text.secondary" });

/** The ways in: one column, then three side by side once each has room for its steps. */
export const ways = css({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "grid",
  gap: "4",
  gridTemplateColumns: { base: "minmax(0, 1fr)", lg: "repeat(3, minmax(0, 1fr))" },
});

export const wayCard = css({
  display: "flex",
  flexDirection: "column",
  gap: "5",
  p: { base: "5", md: "6" },
});

export const wayHead = css({ display: "flex", alignItems: "center", gap: "3" });

export const wayTitle = css({ textStyle: "heading.md", color: "text.primary", margin: 0 });

/** The technical details' drawer, lifted like the page's other cards. */
export const techCard = css({ boxShadow: "card" });

export const techGrid = css({
  margin: 0,
  display: "grid",
  columnGap: "8",
  rowGap: "5",
  gridTemplateColumns: { base: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" },
});

/** One fact: a mint rule, the plain word, then the sentence. */
export const techFact = css({
  pl: "4",
  borderLeftWidth: "2px",
  borderLeftStyle: "solid",
  borderLeftColor: "chart.primary",
});

export const techTerm = css({ textStyle: "heading.sm", color: "text.primary" });

export const techText = css({ margin: 0, mt: "1", textStyle: "body.sm", color: "text.secondary" });

export const heroBadge = css({ justifySelf: "start" });
