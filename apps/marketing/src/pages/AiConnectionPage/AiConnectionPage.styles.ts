import { css, cva } from "@repo/ui/styled-system/css";

export const techBody = cva({
  base: { display: "flex", flexDirection: "column", gap: "6", pt: "2" },
});

export const techList = cva({
  base: {
    margin: 0,
    paddingLeft: "5",
    listStyleType: "disc",
    display: "flex",
    flexDirection: "column",
    gap: "2",
    textStyle: "body.sm",
    color: "text.secondary",
  },
});

/** A quiet but obvious disclosure row: hairlines above and below, no trailing gap. */
export const techDisclosure = cva({
  base: {
    py: "3",
    borderBlockWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.subtle",
    "& > div > button": { textStyle: "body.md", fontWeight: "semibold", color: "text.primary" },
  },
});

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

/*
 * From the approved AI connection prototype (`others2.css`): the uses as cards with a small orb, what
 * a person controls beside one picture, "How to get it" as plain text.
 */

export const mainContent = css({ flex: "1", _focus: { outline: "none" } });

/** Layout a's small left bubble would drift up behind the heading here, so this band leaves it out. */
export const noLeftBubble = css({ "& [data-bubble-field] > :nth-child(3)": { display: "none" } });

export const split = css({
  display: "grid",
  gap: "6",
  alignItems: "center",
  "@media (min-width: 60rem)": {
    gridTemplateColumns: "minmax(0, 1.1fr) minmax(0, 0.9fr)",
    gap: "10",
  },
});

export const splitPicture = css({ justifySelf: "center", width: "min(100%, 22rem)" });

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

/** What a person controls: a plain list, one point a line. */
export const trustList = css({
  margin: 0,
  paddingLeft: "5",
  listStyleType: "disc",
  display: "flex",
  flexDirection: "column",
  gap: "3",
  textStyle: "body.md",
  color: "text.primary",
});

/** The two setup lines under "How to get it". */
export const setupList = css({
  margin: 0,
  paddingLeft: "5",
  listStyleType: "disc",
  display: "flex",
  flexDirection: "column",
  gap: "2",
});

export const cardOrb = css({ "--orb-size": "20px", mt: "2px" });

export const prose = css({
  maxWidth: "46rem",
  display: "flex",
  flexDirection: "column",
  gap: "4",
  color: "text.primary",
  "& p": { margin: 0 },
});

export const heroBadge = css({ justifySelf: "start" });
