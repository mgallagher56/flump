import { css, cva } from "@repo/ui/styled-system/css";

export const mainContent = css({ flex: "1", _focus: { outline: "none" } });

export const hero = css({
  position: "relative",
  isolation: "isolate",
  overflow: "hidden",
  backgroundColor: "surface.canvas",
  px: "4",
  py: "clamp(3rem, 7vw, 6rem)",
  "@media (max-width: 63.99rem)": { pb: "8rem" },
});

export const heroOrb = cva({
  base: {
    position: "absolute",
    display: "block",
    lineHeight: "0",
    zIndex: "-1",
    pointerEvents: "none",
  },
  variants: {
    place: {
      left: {
        "--orb-size": "84px",
        left: "6%",
        bottom: "16px",
        "@media (min-width: 64rem)": { "--orb-size": "190px", left: "-40px", bottom: "-30px" },
      },
      leftSmall: {
        "--orb-size": "40px",
        left: "38%",
        bottom: "36px",
        "@media (min-width: 64rem)": { "--orb-size": "64px", left: "13%", bottom: "68%" },
      },
      right: {
        "--orb-size": "68px",
        right: "24%",
        bottom: "24px",
        "@media (min-width: 64rem)": { "--orb-size": "156px", right: "-24px", bottom: "44%" },
      },
      rightSmall: {
        "--orb-size": "28px",
        right: "8%",
        bottom: "56px",
        "@media (min-width: 64rem)": { "--orb-size": "56px", right: "13%", bottom: "12%" },
      },
    },
  },
});

export const heroInner = css({
  maxWidth: "42rem",
  mx: "auto",
  display: "grid",
  gap: "6",
});

export const heroTitle = css({
  textStyle: "display",
  color: "text.primary",
  margin: 0,
  textAlign: "center",
  textWrap: "balance",
});

export const popular = css({
  listStyle: "none",
  margin: 0,
  mt: "5",
  padding: 0,
  display: "flex",
  flexWrap: "wrap",
  justifyContent: "center",
  gap: "2",
});

export const topicGrid = css({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "grid",
  gap: "4",
  gridTemplateColumns: "minmax(0, 1fr)",
  "@media (min-width: 48rem)": { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
  "@media (min-width: 64rem)": {
    gridTemplateColumns: "repeat(6, minmax(0, 1fr))",
    "& > li": { gridColumn: "span 2" },
    "& > li:nth-child(n + 4)": { gridColumn: "span 3" },
  },
});

export const topicCard = css({
  display: "grid",
  gridTemplateColumns: "auto minmax(0, 1fr)",
  alignItems: "start",
  gap: "4",
  p: "5",
  scrollMarginTop: "24",
});

export const topicWords = css({ display: "grid", gap: "1" });

export const cardHeading = css({ textStyle: "heading.md", margin: 0, color: "text.primary" });

export const cardLine = css({ margin: 0, color: "text.secondary" });

export const articleList = css({ listStyle: "none", margin: 0, mt: "2", padding: 0 });

export const articleLink = css({
  display: "inline-flex",
  alignItems: "center",
  minHeight: "44px",
  color: "primary",
  fontWeight: "semibold",
  textUnderlineOffset: "3px",
  _hover: { color: "primary.emphasis" },
  _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
});

export const moreGrid = css({
  mt: "8",
  display: "grid",
  gap: "4",
  gridTemplateColumns: { base: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" },
});

export const moreCard = css({ display: "grid", justifyItems: "start", gap: "3", p: "6" });
