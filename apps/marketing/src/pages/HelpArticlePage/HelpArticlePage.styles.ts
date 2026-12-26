import { css } from "@repo/ui/styled-system/css";

const focusRing = {
  outline: "2px solid",
  outlineColor: "border.focusRing",
  outlineOffset: "2px",
} as const;

export const mainContent = css({
  flex: "1",
  backgroundColor: "surface.canvas",
  px: "4",
  py: "clamp(1.5rem, 4vw, 3rem)",
  _focus: { outline: "none" },
});

export const columns = css({
  width: "full",
  maxWidth: "72rem",
  mx: "auto",
  display: "grid",
  gap: "8",
  gridTemplateColumns: "minmax(0, 1fr)",
  alignItems: "start",
  "@media (min-width: 60rem)": { gridTemplateColumns: "15rem minmax(0, 1fr)", columnGap: "12" },
  "@media (min-width: 76rem)": { gridTemplateColumns: "15rem minmax(0, 1fr) 10rem" },
});

export const sideTopics = css({
  mt: "6",
  display: "grid",
  gap: "1",
  "@media (max-width: 59.99rem)": { display: "none" },
});

export const sideHeading = css({
  margin: 0,
  mb: "1",
  px: "3",
  fontWeight: "bold",
  color: "text.primary",
});

export const sideList = css({ listStyle: "none", margin: 0, padding: 0 });

export const articleLink = css({
  display: "flex",
  alignItems: "center",
  minHeight: "44px",
  px: "3",
  py: "1",
  borderRadius: "lg",
  textDecoration: "none",
  color: "text.secondary",
  _hover: { color: "text.primary", backgroundColor: "surface.subtle" },
  _focusVisible: focusRing,
  "&[aria-current]": {
    color: "primary",
    fontWeight: "semibold",
    backgroundColor: "primary.subtle",
  },
});

export const article = css({ minWidth: 0, display: "grid", gap: "8" });

export const crumbs = css({
  listStyle: "none",
  margin: 0,
  mb: "-5",
  padding: 0,
  display: "flex",
  flexWrap: "wrap",
  columnGap: "2",
  "& > li + li::before": { content: '"/" / ""', me: "2", color: "text.secondary" },
});

export const crumbLink = css({
  color: "primary",
  fontWeight: "semibold",
  textDecoration: "none",
  _hover: { textDecoration: "underline" },
  _focusVisible: focusRing,
});

export const heading = css({ display: "grid", gap: "3" });

export const title = css({
  textStyle: "display",
  fontSize: { base: "3xl", md: "4xl" },
  margin: 0,
  color: "text.primary",
  textWrap: "balance",
});

export const answer = css({ textStyle: "body.lg", margin: 0, color: "text.secondary" });

export const section = css({ scrollMarginTop: "24" });

export const sectionHeading = css({
  textStyle: "heading.lg",
  margin: 0,
  mb: "4",
  color: "text.primary",
});

export const questionList = css({ display: "grid" });

export const questionItem = css({
  display: "grid",
  gap: "1",
  py: "4",
  borderTopWidth: "1px",
  borderTopStyle: "solid",
  borderTopColor: "border",
});

export const question = css({
  textStyle: "body.md",
  fontWeight: "bold",
  margin: 0,
  color: "text.primary",
});

export const questionAnswer = css({ margin: 0, color: "text.secondary" });

export const contactCard = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "3",
  px: "5",
  py: "3",
});

export const stuckLink = css({
  display: "inline-flex",
  alignItems: "center",
  minHeight: "44px",
  color: "primary",
  fontWeight: "semibold",
  textUnderlineOffset: "3px",
  _focusVisible: focusRing,
});

export const nextGrid = css({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "grid",
  gap: "3",
  gridTemplateColumns: { base: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" },
});

export const nextCard = css({ display: "grid" });

export const nextLink = css({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "3",
  p: "5",
  borderRadius: "xl",
  textDecoration: "none",
  fontWeight: "semibold",
  color: "text.primary",
  _hover: { color: "primary" },
  _focusVisible: focusRing,
});

export const onThisPage = css({
  position: "sticky",
  top: "24",
  "@media (max-width: 75.99rem)": { display: "none" },
});

export const pageLink = css({
  display: "flex",
  alignItems: "center",
  minHeight: "44px",
  px: "3",
  color: "text.secondary",
  textDecoration: "none",
  _hover: { color: "primary", textDecoration: "underline" },
  _focusVisible: focusRing,
});
