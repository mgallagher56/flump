import { cva } from "../../../styled-system/css";

/** The tool's card: one bordered surface holding the header (unless embedded) and the split. */
export const loanPensionRoot = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "5",
    width: "100%",
    minWidth: "0",
    backgroundColor: "surface.card",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border",
    borderRadius: "2xl",
    padding: { base: "4", sm: "8" },
  },
});

export const loanPensionHeader = cva({
  base: { display: "flex", flexDirection: "column", gap: "2" },
});

export const loanPensionTitle = cva({
  base: { textStyle: "heading.md", color: "text.primary", margin: "0" },
});

export const loanPensionIntro = cva({
  base: { textStyle: "body.md", color: "text.secondary", margin: "0", maxWidth: "70ch" },
});

export const loanPensionControls = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: "0" },
});

export const loanPensionContent = cva({
  base: { display: "flex", flexDirection: "column", gap: "5", minWidth: "0" },
});

export const loanPensionBadges = cva({
  base: { display: "flex", flexWrap: "wrap", gap: "2" },
});

export const loanPensionOutcome = cva({
  base: { fontVariantNumeric: "tabular-nums" },
});

/** What each side cannot show: two columns of the same width and weight, stacked on a phone. */
export const loanPensionSides = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" },
    gap: "5",
  },
});

export const loanPensionSide = cva({
  base: { display: "flex", flexDirection: "column", gap: "2", minWidth: "0" },
});

export const loanPensionSideTitle = cva({
  base: { textStyle: "heading.sm", color: "text.primary", margin: "0" },
});

/** Plain sentences: a side's lines, the working and the line in place of the figures. */
export const loanPensionNote = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2",
    margin: "0",
    minWidth: "0",
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
    "& p": { margin: "0" },
  },
});

export const loanPensionCta = cva({
  base: { alignSelf: { base: "stretch", sm: "flex-start" }, gap: "2" },
});
