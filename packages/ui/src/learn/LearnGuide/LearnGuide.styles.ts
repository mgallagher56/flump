import { cva } from "../../../styled-system/css";

/** The guide: a single reading column, sections stacked with room between them. */
export const learnRoot = cva({
  base: { display: "flex", flexDirection: "column", gap: "8", width: "100%", maxWidth: "46rem" },
});

export const learnSection = cva({
  base: { display: "flex", flexDirection: "column", gap: "3", scrollMarginTop: "6rem" },
});

export const learnParagraph = cva({
  base: {
    textStyle: "body.md",
    color: "text.secondary",
    margin: 0,
    fontVariantNumeric: "tabular-nums",
  },
});

export const learnPoints = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2",
    margin: 0,
    paddingInlineStart: "5",
    listStyleType: "disc",
    textStyle: "body.md",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
    "& li::marker": { color: "text.secondary" },
  },
});

/** Calculators and outside pages for the topic: a quiet card under the sections. */
export const learnRelated = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "3",
    p: { base: "4", md: "5" },
    borderRadius: "2xl",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border",
    backgroundColor: "surface.card",
  },
});

export const learnLinkList = cva({
  base: { display: "flex", flexDirection: "column", gap: "2", listStyle: "none", margin: 0, p: 0 },
});

export const learnLink = cva({
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "1",
    minHeight: "touch",
    textStyle: "body.md",
    fontWeight: "semibold",
    color: "primary",
    textDecoration: "underline",
    textUnderlineOffset: "3px",
    _hover: { color: "primary.emphasis" },
    _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
  },
});

export const learnSrOnly = cva({ base: { srOnly: true } });

/** The guidance line and the month it was checked, at the foot of the guide. */
export const learnNotice = cva({
  base: {
    textStyle: "body.sm",
    color: "text.secondary",
    margin: 0,
    fontVariantNumeric: "tabular-nums",
  },
});
